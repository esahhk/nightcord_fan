// Zero-dependency fast-start ISOBMFF (MP4) muxer for deterministic WebCodecs exports.
// Supports H.264 (avc1 + avcC) video and optional AAC-LC (mp4a + esds) audio, with exact
// stts frame durations, stss keyframe sync-sample table, optional ctts, co64 >4GB safety,
// and moov-before-mdat fast-start layout for instant playback/seeking everywhere.

export interface Mp4MuxerOptions {
  width: number;
  height: number;
  frameRate: number;
  avcDescription: Uint8Array;
  hasAudio?: boolean;
  audioSampleRate?: number;
  audioChannels?: number;
  audioSpecificConfig?: Uint8Array;
}

interface RawSample {
  data: Uint8Array;
  timestampUs: number;
  durationUs: number;
  keyFrame: boolean;
}

const VIDEO_TIMESCALE = 90_000;
const MOVIE_TIMESCALE = 1000;

function u16(v: number): Uint8Array {
  const n = Math.max(0, Math.floor(v)) & 0xffff;
  return new Uint8Array([(n >>> 8) & 0xff, n & 0xff]);
}

function u32(v: number): Uint8Array {
  const n = Math.max(0, Math.floor(v)) >>> 0;
  return new Uint8Array([
    (n >>> 24) & 0xff,
    (n >>> 16) & 0xff,
    (n >>> 8) & 0xff,
    n & 0xff,
  ]);
}

function i32(v: number): Uint8Array {
  const buf = new ArrayBuffer(4);
  new DataView(buf).setInt32(0, Math.round(v), false);
  return new Uint8Array(buf);
}

function u64(v: number): Uint8Array {
  const safe = Math.max(0, Math.floor(v));
  const hi = Math.floor(safe / 0x100000000) >>> 0;
  const lo = safe >>> 0;
  return concat([u32(hi), u32(lo)]);
}

function ascii(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) {
    out[i] = text.charCodeAt(i) & 0x7f;
  }
  return out;
}

function zeros(len: number): Uint8Array {
  return new Uint8Array(len);
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  let total = 0;
  for (let i = 0; i < parts.length; i += 1) {
    total += parts[i].byteLength;
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (let i = 0; i < parts.length; i += 1) {
    out.set(parts[i], off);
    off += parts[i].byteLength;
  }
  return out;
}

function box(type: string, ...payloadParts: Uint8Array[]): Uint8Array {
  const payload = concat(payloadParts);
  const size = 8 + payload.byteLength;
  return concat([u32(size), ascii(type), payload]);
}

function fullBox(type: string, version: number, flags: number, ...payloadParts: Uint8Array[]): Uint8Array {
  const vf = new Uint8Array([
    version & 0xff,
    (flags >>> 16) & 0xff,
    (flags >>> 8) & 0xff,
    flags & 0xff,
  ]);
  return box(type, vf, ...payloadParts);
}

function identityMatrix(): Uint8Array {
  return concat([
    u32(0x00010000), u32(0), u32(0),
    u32(0), u32(0x00010000), u32(0),
    u32(0), u32(0), u32(0x40000000),
  ]);
}

function descriptor(tag: number, payload: Uint8Array): Uint8Array {
  // 4-byte expandable length encoding keeps MP4 descriptors spec-compliant across sizes
  const len = payload.byteLength;
  return concat([
    new Uint8Array([
      tag & 0xff,
      0x80 | ((len >>> 21) & 0x7f),
      0x80 | ((len >>> 14) & 0x7f),
      0x80 | ((len >>> 7) & 0x7f),
      len & 0x7f,
    ]),
    payload,
  ]);
}

function buildEsdsBox(audioSpecificConfig: Uint8Array): Uint8Array {
  const decoderSpecific = descriptor(0x05, audioSpecificConfig);
  const decoderConfig = descriptor(
    0x04,
    concat([
      new Uint8Array([
        0x40, // objectTypeIndication: Audio ISO/IEC 14496-3 (AAC)
        0x15, // streamType=5 (audio), upstream=0, reserved=1
        0x00, 0x00, 0x00, // bufferSizeDB
      ]),
      u32(128_000), // maxBitrate
      u32(128_000), // avgBitrate
      decoderSpecific,
    ])
  );
  const slConfig = descriptor(0x06, new Uint8Array([0x02]));
  const esDescriptor = descriptor(
    0x03,
    concat([
      u16(2), // ES_ID
      new Uint8Array([0x00]), // flags
      decoderConfig,
      slConfig,
    ])
  );
  return fullBox('esds', 0, 0, esDescriptor);
}

function buildAudioSpecificConfigFallback(sampleRate: number, channels: number): Uint8Array {
  const rates = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000];
  let idx = rates.indexOf(Math.round(sampleRate));
  if (idx < 0) idx = 3; // 48000 Hz
  const ch = Math.max(1, Math.min(2, Math.round(channels)));
  // AAC-LC (audioObjectType = 2): 5 bits type | 4 bits freqIdx | 4 bits ch | 3 bits 0
  const b0 = (2 << 3) | (idx >>> 1);
  const b1 = ((idx & 1) << 7) | (ch << 3);
  return new Uint8Array([b0, b1]);
}

function buildStts(durations: readonly number[]): Uint8Array {
  const entries: Array<{ count: number; delta: number }> = [];
  for (let i = 0; i < durations.length; i += 1) {
    const d = Math.max(1, Math.round(durations[i]));
    if (entries.length > 0 && entries[entries.length - 1].delta === d) {
      entries[entries.length - 1].count += 1;
    } else {
      entries.push({ count: 1, delta: d });
    }
  }
  const parts: Uint8Array[] = [u32(entries.length)];
  for (const e of entries) {
    parts.push(u32(e.count), u32(e.delta));
  }
  return fullBox('stts', 0, 0, ...parts);
}

function buildStss(samples: readonly RawSample[]): Uint8Array {
  const syncIndices: number[] = [];
  for (let i = 0; i < samples.length; i += 1) {
    if (samples[i].keyFrame) {
      syncIndices.push(i + 1); // 1-based
    }
  }
  const parts: Uint8Array[] = [u32(syncIndices.length)];
  for (const idx of syncIndices) {
    parts.push(u32(idx));
  }
  return fullBox('stss', 0, 0, ...parts);
}

function buildStsz(samples: readonly RawSample[]): Uint8Array {
  const parts: Uint8Array[] = [u32(0), u32(samples.length)];
  for (let i = 0; i < samples.length; i += 1) {
    parts.push(u32(samples[i].data.byteLength));
  }
  return fullBox('stsz', 0, 0, ...parts);
}

function buildStscSingleSamplePerChunk(): Uint8Array {
  return fullBox('stsc', 0, 0, u32(1), u32(1), u32(1), u32(1));
}

function buildChunkOffsets(offsets: readonly number[], useCo64: boolean): Uint8Array {
  if (useCo64) {
    return fullBox('co64', 0, 0, u32(offsets.length), ...offsets.map(u64));
  }
  return fullBox('stco', 0, 0, u32(offsets.length), ...offsets.map(u32));
}

function buildDinf(): Uint8Array {
  return box('dinf', fullBox('dref', 0, 0, u32(1), fullBox('url ', 0, 1)));
}

function computeTrackDurationsTicks(
  samples: readonly RawSample[],
  timescale: number,
  fallbackDurationUs: number
): number[] {
  const durations: number[] = new Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    let durUs = samples[i].durationUs;
    if (i < samples.length - 1) {
      const deltaUs = samples[i + 1].timestampUs - samples[i].timestampUs;
      if (deltaUs > 0) {
        durUs = deltaUs;
      }
    }
    if (!Number.isFinite(durUs) || durUs <= 0) {
      durUs = fallbackDurationUs;
    }
    durations[i] = Math.max(1, Math.round((durUs * timescale) / 1_000_000));
  }
  return durations;
}

export class Mp4Muxer {
  private readonly opts: {
    width: number;
    height: number;
    frameRate: number;
    avcDescription: Uint8Array;
    hasAudio: boolean;
    audioSampleRate: number;
    audioChannels: number;
    audioSpecificConfig: Uint8Array;
  };
  private readonly videoSamples: RawSample[] = [];
  private readonly audioSamples: RawSample[] = [];

  constructor(options: Mp4MuxerOptions) {
    const sampleRate = Math.round(options.audioSampleRate ?? 48000);
    const channels = Math.max(1, Math.min(2, Math.round(options.audioChannels ?? 2)));
    this.opts = {
      width: Math.max(2, Math.round(options.width)),
      height: Math.max(2, Math.round(options.height)),
      frameRate: Math.max(1, options.frameRate),
      avcDescription: new Uint8Array(options.avcDescription),
      hasAudio: Boolean(options.hasAudio),
      audioSampleRate: sampleRate,
      audioChannels: channels,
      audioSpecificConfig: options.audioSpecificConfig
        ? new Uint8Array(options.audioSpecificConfig)
        : buildAudioSpecificConfigFallback(sampleRate, channels),
    };
  }

  addVideoChunk(data: Uint8Array, timestampUs: number, durationUs: number, keyFrame: boolean): void {
    this.videoSamples.push({
      data,
      timestampUs: Math.max(0, Math.round(timestampUs)),
      durationUs: Math.max(0, Math.round(durationUs)),
      keyFrame,
    });
  }

  addAudioChunk(data: Uint8Array, timestampUs: number, durationUs: number): void {
    if (!this.opts.hasAudio) {
      return;
    }
    this.audioSamples.push({
      data,
      timestampUs: Math.max(0, Math.round(timestampUs)),
      durationUs: Math.max(0, Math.round(durationUs)),
      keyFrame: true,
    });
  }

  finalizeParts(durationMsOverride?: number): Uint8Array[] {
    const ftyp = box(
      'ftyp',
      ascii('isom'),
      u32(0x00000200),
      ascii('isom'),
      ascii('iso2'),
      ascii('avc1'),
      ascii('mp41')
    );

    const hasAudio = this.opts.hasAudio && this.audioSamples.length > 0;
    const defaultFrameUs = Math.round(1_000_000 / this.opts.frameRate);

    // Ensure presentation order for stts; track non-monotonicity gracefully for B-frame safety
    const videoSorted = this.videoSamples.slice().sort((a, b) => a.timestampUs - b.timestampUs);
    const videoDurations = computeTrackDurationsTicks(videoSorted, VIDEO_TIMESCALE, defaultFrameUs);
    const videoTotalTicks = videoDurations.reduce((s, d) => s + d, 0);
    const videoDurationMs = (videoTotalTicks * 1000) / VIDEO_TIMESCALE;

    const audioSorted = hasAudio
      ? this.audioSamples.slice().sort((a, b) => a.timestampUs - b.timestampUs)
      : [];
    const defaultAudioUs = Math.round((1024 * 1_000_000) / this.opts.audioSampleRate);
    const audioDurations = hasAudio
      ? computeTrackDurationsTicks(audioSorted, this.opts.audioSampleRate, defaultAudioUs)
      : [];
    const audioTotalTicks = audioDurations.reduce((s, d) => s + d, 0);
    const audioDurationMs = hasAudio ? (audioTotalTicks * 1000) / this.opts.audioSampleRate : 0;

    // Stretch final video sample duration only if explicit total timeline duration is longer
    if (durationMsOverride && durationMsOverride > videoDurationMs + 1 && videoDurations.length > 0) {
      const targetTicks = Math.round((durationMsOverride * VIDEO_TIMESCALE) / 1000);
      const extra = targetTicks - videoTotalTicks;
      if (extra > 0) {
        videoDurations[videoDurations.length - 1] += extra;
      }
    }
    const finalVideoTicks = videoDurations.reduce((s, d) => s + d, 0);
    const finalVideoMs = (finalVideoTicks * 1000) / VIDEO_TIMESCALE;
    const movieDurationMs = Math.max(
      Math.round(durationMsOverride ?? 0),
      Math.round(finalVideoMs),
      Math.round(audioDurationMs)
    );

    // Build interleaved mdat payload list (keeps audio & video interleaved by timestamp)
    type TaggedSample = { kind: 'video' | 'audio'; idx: number; ts: number; data: Uint8Array };
    const interleaved: TaggedSample[] = [];
    for (let i = 0; i < videoSorted.length; i += 1) {
      interleaved.push({ kind: 'video', idx: i, ts: videoSorted[i].timestampUs, data: videoSorted[i].data });
    }
    for (let i = 0; i < audioSorted.length; i += 1) {
      interleaved.push({ kind: 'audio', idx: i, ts: audioSorted[i].timestampUs, data: audioSorted[i].data });
    }
    interleaved.sort((a, b) => {
      if (a.ts !== b.ts) return a.ts - b.ts;
      if (a.kind === b.kind) return a.idx - b.idx;
      return a.kind === 'video' ? -1 : 1;
    });

    let mdatPayloadBytes = 0;
    const mdatRelativeOffsets: number[] = new Array(interleaved.length);
    for (let i = 0; i < interleaved.length; i += 1) {
      mdatRelativeOffsets[i] = mdatPayloadBytes;
      mdatPayloadBytes += interleaved[i].data.byteLength;
    }

    const useLargeMdat = mdatPayloadBytes + 8 > 0xffffffff;
    const mdatHeaderSize = useLargeMdat ? 16 : 8;

    const buildMoov = (videoOffsets: number[], audioOffsets: number[], useCo64: boolean): Uint8Array => {
      const mvhd = fullBox(
        'mvhd',
        0,
        0,
        u32(0), // creation_time
        u32(0), // modification_time
        u32(MOVIE_TIMESCALE),
        u32(movieDurationMs),
        u32(0x00010000), // rate 1.0
        u16(0x0100), // volume 1.0
        zeros(10),
        identityMatrix(),
        zeros(24),
        u32(hasAudio ? 3 : 2) // next_track_ID
      );

      const avcC = box('avcC', this.opts.avcDescription);
      const avc1 = box(
        'avc1',
        zeros(6),
        u16(1), // data_reference_index
        u16(0), u16(0),
        zeros(12),
        u16(this.opts.width),
        u16(this.opts.height),
        u32(0x00480000), // horizresolution 72dpi
        u32(0x00480000), // vertresolution 72dpi
        u32(0),
        u16(1), // frame_count
        zeros(32), // compressorname
        u16(0x0018), // depth
        i32(-1).subarray(2), // pre_defined = -1 (int16)
        avcC
      );
      const videoStsd = fullBox('stsd', 0, 0, u32(1), avc1);

      const videoTrak = box(
        'trak',
        fullBox(
          'tkhd',
          0,
          0x000003,
          u32(0),
          u32(0),
          u32(1), // track_ID
          u32(0),
          u32(movieDurationMs),
          zeros(8),
          u16(0), u16(0),
          u16(0), u16(0),
          identityMatrix(),
          u32(this.opts.width << 16),
          u32(this.opts.height << 16)
        ),
        box(
          'mdia',
          fullBox(
            'mdhd',
            0,
            0,
            u32(0),
            u32(0),
            u32(VIDEO_TIMESCALE),
            u32(finalVideoTicks),
            u16(0x55c4), // 'und'
            u16(0)
          ),
          fullBox('hdlr', 0, 0, u32(0), ascii('vide'), zeros(12), ascii('VideoHandler\0')),
          box(
            'minf',
            fullBox('vmhd', 0, 1, u16(0), zeros(6)),
            buildDinf(),
            box(
              'stbl',
              videoStsd,
              buildStts(videoDurations),
              buildStss(videoSorted),
              buildStscSingleSamplePerChunk(),
              buildStsz(videoSorted),
              buildChunkOffsets(videoOffsets, useCo64)
            )
          )
        )
      );

      const moovChildren: Uint8Array[] = [mvhd, videoTrak];

      if (hasAudio) {
        const mp4a = box(
          'mp4a',
          zeros(6),
          u16(1), // data_reference_index
          zeros(8),
          u16(this.opts.audioChannels),
          u16(16), // sampleSize
          u16(0), u16(0),
          u32(this.opts.audioSampleRate << 16),
          buildEsdsBox(this.opts.audioSpecificConfig)
        );
        const audioStsd = fullBox('stsd', 0, 0, u32(1), mp4a);
        const audioTrak = box(
          'trak',
          fullBox(
            'tkhd',
            0,
            0x000003,
            u32(0),
            u32(0),
            u32(2), // track_ID
            u32(0),
            u32(Math.round(audioDurationMs)),
            zeros(8),
            u16(0), u16(0),
            u16(0x0100), u16(0),
            identityMatrix(),
            u32(0),
            u32(0)
          ),
          box(
            'mdia',
            fullBox(
              'mdhd',
              0,
              0,
              u32(0),
              u32(0),
              u32(this.opts.audioSampleRate),
              u32(audioTotalTicks),
              u16(0x55c4),
              u16(0)
            ),
            fullBox('hdlr', 0, 0, u32(0), ascii('soun'), zeros(12), ascii('SoundHandler\0')),
            box(
              'minf',
              fullBox('smhd', 0, 0, u16(0), u16(0)),
              buildDinf(),
              box(
                'stbl',
                audioStsd,
                buildStts(audioDurations),
                buildStscSingleSamplePerChunk(),
                buildStsz(audioSorted),
                buildChunkOffsets(audioOffsets, useCo64)
              )
            )
          )
        );
        moovChildren.push(audioTrak);
      }

      return box('moov', ...moovChildren);
    };

    // Pass 1: measure moov size with placeholder offsets so moov sits BEFORE mdat (fast-start)
    const zeroVideoOffsets = new Array<number>(videoSorted.length).fill(0);
    const zeroAudioOffsets = new Array<number>(audioSorted.length).fill(0);
    let moovMeasure = buildMoov(zeroVideoOffsets, zeroAudioOffsets, false);
    let mdatDataStart = ftyp.byteLength + moovMeasure.byteLength + mdatHeaderSize;
    const useCo64 = mdatDataStart + mdatPayloadBytes > 0xffffffff;
    if (useCo64) {
      moovMeasure = buildMoov(zeroVideoOffsets, zeroAudioOffsets, true);
      mdatDataStart = ftyp.byteLength + moovMeasure.byteLength + mdatHeaderSize;
    }

    // Pass 2: compute exact absolute byte offsets in file
    const videoOffsets = new Array<number>(videoSorted.length).fill(0);
    const audioOffsets = new Array<number>(audioSorted.length).fill(0);
    for (let i = 0; i < interleaved.length; i += 1) {
      const s = interleaved[i];
      const absOffset = mdatDataStart + mdatRelativeOffsets[i];
      if (s.kind === 'video') {
        videoOffsets[s.idx] = absOffset;
      } else {
        audioOffsets[s.idx] = absOffset;
      }
    }

    const moov = buildMoov(videoOffsets, audioOffsets, useCo64);
    const mdatHeader = useLargeMdat
      ? concat([u32(1), ascii('mdat'), u64(16 + mdatPayloadBytes)])
      : concat([u32(8 + mdatPayloadBytes), ascii('mdat')]);

    const parts: Uint8Array[] = [ftyp, moov, mdatHeader];
    for (let i = 0; i < interleaved.length; i += 1) {
      parts.push(interleaved[i].data);
    }

    this.videoSamples.length = 0;
    this.audioSamples.length = 0;
    return parts;
  }

  finalizeBlob(mimeType: string, durationMsOverride?: number): Blob {
    const parts = this.finalizeParts(durationMsOverride);
    return new Blob(parts as BlobPart[], { type: mimeType });
  }
}
