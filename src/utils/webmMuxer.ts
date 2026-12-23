// Zero-dependency WebM / Matroska (EBML) muxer for deterministic WebCodecs exports.
// Supports VP8/VP9 video + optional Opus audio, exact Duration metadata, Cues seeking index,
// and chunked Blob assembly so long 1080p/2K/4K exports avoid giant contiguous reallocations.

export type WebmVideoCodecId = 'V_VP9' | 'V_VP8';
export type WebmDocType = 'webm' | 'matroska';

export interface WebmMuxerOptions {
  docType?: WebmDocType;
  videoCodecId: WebmVideoCodecId;
  width: number;
  height: number;
  frameRate: number;
  hasAudio?: boolean;
  audioSampleRate?: number;
  audioChannels?: number;
  muxingApp?: string;
}

export interface WebmEncodedChunk {
  track: 'video' | 'audio';
  data: Uint8Array;
  timestampMs: number;
  keyFrame: boolean;
}

const EBML_ID_EBML = [0x1a, 0x45, 0xdf, 0xa3];
const EBML_ID_VERSION = [0x42, 0x86];
const EBML_ID_READ_VERSION = [0x42, 0xf7];
const EBML_ID_MAX_ID_LENGTH = [0x42, 0xf2];
const EBML_ID_MAX_SIZE_LENGTH = [0x42, 0xf3];
const EBML_ID_DOC_TYPE = [0x42, 0x82];
const EBML_ID_DOC_TYPE_VERSION = [0x42, 0x87];
const EBML_ID_DOC_TYPE_READ_VERSION = [0x42, 0x85];

const EBML_ID_SEGMENT = [0x18, 0x53, 0x80, 0x67];
const EBML_ID_INFO = [0x15, 0x49, 0xa9, 0x66];
const EBML_ID_TIMECODE_SCALE = [0x2a, 0xd7, 0xb1];
const EBML_ID_MUXING_APP = [0x4d, 0x80];
const EBML_ID_WRITING_APP = [0x57, 0x41];
const EBML_ID_DURATION = [0x44, 0x89];

const EBML_ID_TRACKS = [0x16, 0x54, 0xae, 0x6b];
const EBML_ID_TRACK_ENTRY = [0xae];
const EBML_ID_TRACK_NUMBER = [0xd7];
const EBML_ID_TRACK_UID = [0x73, 0xc5];
const EBML_ID_TRACK_TYPE = [0x83];
const EBML_ID_FLAG_LACING = [0x9c];
const EBML_ID_CODEC_ID = [0x86];
const EBML_ID_CODEC_PRIVATE = [0x63, 0xa2];
const EBML_ID_CODEC_DELAY = [0x56, 0xaa];
const EBML_ID_SEEK_PRE_ROLL = [0x56, 0xbb];
const EBML_ID_DEFAULT_DURATION = [0x23, 0xe3, 0x83];
const EBML_ID_VIDEO = [0xe0];
const EBML_ID_PIXEL_WIDTH = [0xb0];
const EBML_ID_PIXEL_HEIGHT = [0xba];
const EBML_ID_AUDIO = [0xe1];
const EBML_ID_SAMPLING_FREQUENCY = [0xb5];
const EBML_ID_CHANNELS = [0x9f];

const EBML_ID_CLUSTER = [0x1f, 0x43, 0xb6, 0x75];
const EBML_ID_TIMESTAMP = [0xe7];
const EBML_ID_SIMPLE_BLOCK = [0xa3];

const EBML_ID_CUES = [0x1c, 0x53, 0xbb, 0x6b];
const EBML_ID_CUE_POINT = [0xbb];
const EBML_ID_CUE_TIME = [0xb3];
const EBML_ID_CUE_TRACK_POSITIONS = [0xb7];
const EBML_ID_CUE_TRACK = [0xf7];
const EBML_ID_CUE_CLUSTER_POSITION = [0xf1];

const EBML_ID_SEEK_HEAD = [0x11, 0x4d, 0x9b, 0x74];
const EBML_ID_SEEK = [0x4d, 0xbb];
const EBML_ID_SEEK_ID = [0x53, 0xab];
const EBML_ID_SEEK_POSITION = [0x53, 0xac];

const VIDEO_TRACK_NUM = 1;
const AUDIO_TRACK_NUM = 2;
const OPUS_PRE_SKIP_SAMPLES = 312; // 6.5 ms at 48 kHz (standard WebM/Opus recommendation)
const OPUS_CODEC_DELAY_NS = 6_500_000;
const OPUS_SEEK_PRE_ROLL_NS = 80_000_000;
const MAX_CLUSTER_DURATION_MS = 5000;
const KEYFRAME_CLUSTER_MIN_MS = 900;

export function encodeEbmlVintSize(value: number): Uint8Array {
  const safe = Math.max(0, Math.floor(value));
  if (safe < 0x7f) {
    return new Uint8Array([0x80 | safe]);
  }
  if (safe < 0x3fff) {
    return new Uint8Array([0x40 | (safe >> 8), safe & 0xff]);
  }
  if (safe < 0x1fffff) {
    return new Uint8Array([0x20 | (safe >> 16), (safe >> 8) & 0xff, safe & 0xff]);
  }
  if (safe < 0x0fffffff) {
    return new Uint8Array([
      0x10 | (safe >>> 24),
      (safe >>> 16) & 0xff,
      (safe >>> 8) & 0xff,
      safe & 0xff,
    ]);
  }
  // 8-byte VINT for very large segments (> 256 MiB)
  const hi = Math.floor(safe / 0x100000000);
  const lo = safe >>> 0;
  return new Uint8Array([
    0x01,
    (hi >>> 16) & 0xff,
    (hi >>> 8) & 0xff,
    hi & 0xff,
    (lo >>> 24) & 0xff,
    (lo >>> 16) & 0xff,
    (lo >>> 8) & 0xff,
    lo & 0xff,
  ]);
}

function encodeUintBytes(value: number): Uint8Array {
  const safe = Math.max(0, Math.floor(value));
  if (safe === 0) {
    return new Uint8Array([0]);
  }
  const bytes: number[] = [];
  let n = safe;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n = Math.floor(n / 256);
  }
  return new Uint8Array(bytes);
}

function encodeFixedUint32(value: number): Uint8Array {
  const safe = Math.max(0, Math.floor(value)) >>> 0;
  return new Uint8Array([
    (safe >>> 24) & 0xff,
    (safe >>> 16) & 0xff,
    (safe >>> 8) & 0xff,
    safe & 0xff,
  ]);
}

function encodeFloat64(value: number): Uint8Array {
  const buf = new ArrayBuffer(8);
  new DataView(buf).setFloat64(0, value, false);
  return new Uint8Array(buf);
}

function encodeAscii(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) {
    out[i] = text.charCodeAt(i) & 0x7f;
  }
  return out;
}

function concatBytes(parts: readonly Uint8Array[]): Uint8Array {
  let total = 0;
  for (let i = 0; i < parts.length; i += 1) {
    total += parts[i].byteLength;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (let i = 0; i < parts.length; i += 1) {
    out.set(parts[i], offset);
    offset += parts[i].byteLength;
  }
  return out;
}

function ebmlElement(id: readonly number[], payload: Uint8Array): Uint8Array {
  const idBytes = new Uint8Array(id);
  const sizeBytes = encodeEbmlVintSize(payload.byteLength);
  return concatBytes([idBytes, sizeBytes, payload]);
}

function ebmlUint(id: readonly number[], value: number): Uint8Array {
  return ebmlElement(id, encodeUintBytes(value));
}

function ebmlFloat64(id: readonly number[], value: number): Uint8Array {
  return ebmlElement(id, encodeFloat64(value));
}

function ebmlString(id: readonly number[], text: string): Uint8Array {
  return ebmlElement(id, encodeAscii(text));
}

export function buildOpusHead(sampleRate: number, channels: number): Uint8Array {
  const buf = new ArrayBuffer(19);
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);
  const magic = 'OpusHead';
  for (let i = 0; i < magic.length; i += 1) {
    bytes[i] = magic.charCodeAt(i);
  }
  bytes[8] = 1; // Version
  bytes[9] = Math.max(1, Math.min(255, Math.round(channels)));
  view.setUint16(10, OPUS_PRE_SKIP_SAMPLES, true);
  view.setUint32(12, Math.max(8000, Math.round(sampleRate)), true);
  view.setInt16(16, 0, true); // Output gain
  bytes[18] = 0; // Channel mapping family 0 (mono/stereo)
  return bytes;
}

function buildEbmlHeader(docType: WebmDocType): Uint8Array {
  const payload = concatBytes([
    ebmlUint(EBML_ID_VERSION, 1),
    ebmlUint(EBML_ID_READ_VERSION, 1),
    ebmlUint(EBML_ID_MAX_ID_LENGTH, 4),
    ebmlUint(EBML_ID_MAX_SIZE_LENGTH, 8),
    ebmlString(EBML_ID_DOC_TYPE, docType),
    ebmlUint(EBML_ID_DOC_TYPE_VERSION, 4),
    ebmlUint(EBML_ID_DOC_TYPE_READ_VERSION, 2),
  ]);
  return ebmlElement(EBML_ID_EBML, payload);
}

function buildSeekEntry(targetId: readonly number[], segmentOffset: number): Uint8Array {
  return ebmlElement(
    EBML_ID_SEEK,
    concatBytes([
      ebmlElement(EBML_ID_SEEK_ID, new Uint8Array(targetId)),
      ebmlElement(EBML_ID_SEEK_POSITION, encodeFixedUint32(segmentOffset)),
    ])
  );
}

function buildSimpleBlock(
  trackNumber: number,
  relativeTimestampMs: number,
  keyFrame: boolean,
  data: Uint8Array
): Uint8Array {
  const rel = Math.max(-32768, Math.min(32767, Math.round(relativeTimestampMs)));
  const header = new Uint8Array(4);
  header[0] = 0x80 | (trackNumber & 0x7f);
  header[1] = (rel >> 8) & 0xff;
  header[2] = rel & 0xff;
  header[3] = keyFrame ? 0x80 : 0x00;
  return ebmlElement(EBML_ID_SIMPLE_BLOCK, concatBytes([header, data]));
}

export class WebmMuxer {
  private readonly opts: Required<WebmMuxerOptions>;
  private readonly pendingChunks: WebmEncodedChunk[] = [];
  private maxTimestampMs = 0;

  constructor(options: WebmMuxerOptions) {
    this.opts = {
      docType: options.docType ?? 'webm',
      videoCodecId: options.videoCodecId,
      width: Math.max(2, Math.round(options.width)),
      height: Math.max(2, Math.round(options.height)),
      frameRate: Math.max(1, options.frameRate),
      hasAudio: Boolean(options.hasAudio),
      audioSampleRate: Math.round(options.audioSampleRate ?? 48000),
      audioChannels: Math.max(1, Math.min(2, Math.round(options.audioChannels ?? 2))),
      muxingApp: options.muxingApp ?? 'nightcord',
    };
  }

  addVideoChunk(data: Uint8Array, timestampUs: number, keyFrame: boolean): void {
    const timestampMs = Math.max(0, Math.round(timestampUs / 1000));
    if (timestampMs > this.maxTimestampMs) {
      this.maxTimestampMs = timestampMs;
    }
    this.pendingChunks.push({
      track: 'video',
      data,
      timestampMs,
      keyFrame,
    });
  }

  addAudioChunk(data: Uint8Array, timestampUs: number): void {
    if (!this.opts.hasAudio) {
      return;
    }
    const timestampMs = Math.max(0, Math.round(timestampUs / 1000));
    if (timestampMs > this.maxTimestampMs) {
      this.maxTimestampMs = timestampMs;
    }
    this.pendingChunks.push({
      track: 'audio',
      data,
      timestampMs,
      keyFrame: true,
    });
  }

  finalizeParts(durationMsOverride?: number): Uint8Array[] {
    const frameDurMs = 1000 / this.opts.frameRate;
    const totalDurationMs = Math.max(
      durationMsOverride ?? 0,
      this.maxTimestampMs + frameDurMs
    );

    // Strictly order interleaved chunks by timestamp (video before audio on ties)
    this.pendingChunks.sort((a, b) => {
      if (a.timestampMs !== b.timestampMs) {
        return a.timestampMs - b.timestampMs;
      }
      if (a.track === b.track) {
        return 0;
      }
      return a.track === 'video' ? -1 : 1;
    });

    const ebmlHeader = buildEbmlHeader(this.opts.docType);
    const info = ebmlElement(
      EBML_ID_INFO,
      concatBytes([
        ebmlUint(EBML_ID_TIMECODE_SCALE, 1_000_000),
        ebmlString(EBML_ID_MUXING_APP, this.opts.muxingApp),
        ebmlString(EBML_ID_WRITING_APP, this.opts.muxingApp),
        ebmlFloat64(EBML_ID_DURATION, totalDurationMs),
      ])
    );

    const videoTrack = ebmlElement(
      EBML_ID_TRACK_ENTRY,
      concatBytes([
        ebmlUint(EBML_ID_TRACK_NUMBER, VIDEO_TRACK_NUM),
        ebmlUint(EBML_ID_TRACK_UID, VIDEO_TRACK_NUM),
        ebmlUint(EBML_ID_TRACK_TYPE, 1),
        ebmlUint(EBML_ID_FLAG_LACING, 0),
        ebmlString(EBML_ID_CODEC_ID, this.opts.videoCodecId),
        ebmlUint(EBML_ID_DEFAULT_DURATION, Math.round(1_000_000_000 / this.opts.frameRate)),
        ebmlElement(
          EBML_ID_VIDEO,
          concatBytes([
            ebmlUint(EBML_ID_PIXEL_WIDTH, this.opts.width),
            ebmlUint(EBML_ID_PIXEL_HEIGHT, this.opts.height),
          ])
        ),
      ])
    );

    const trackEntries: Uint8Array[] = [videoTrack];
    if (this.opts.hasAudio) {
      const audioTrack = ebmlElement(
        EBML_ID_TRACK_ENTRY,
        concatBytes([
          ebmlUint(EBML_ID_TRACK_NUMBER, AUDIO_TRACK_NUM),
          ebmlUint(EBML_ID_TRACK_UID, AUDIO_TRACK_NUM),
          ebmlUint(EBML_ID_TRACK_TYPE, 2),
          ebmlUint(EBML_ID_FLAG_LACING, 0),
          ebmlString(EBML_ID_CODEC_ID, 'A_OPUS'),
          ebmlElement(
            EBML_ID_CODEC_PRIVATE,
            buildOpusHead(this.opts.audioSampleRate, this.opts.audioChannels)
          ),
          ebmlUint(EBML_ID_CODEC_DELAY, OPUS_CODEC_DELAY_NS),
          ebmlUint(EBML_ID_SEEK_PRE_ROLL, OPUS_SEEK_PRE_ROLL_NS),
          ebmlElement(
            EBML_ID_AUDIO,
            concatBytes([
              ebmlFloat64(EBML_ID_SAMPLING_FREQUENCY, this.opts.audioSampleRate),
              ebmlUint(EBML_ID_CHANNELS, this.opts.audioChannels),
            ])
          ),
        ])
      );
      trackEntries.push(audioTrack);
    }
    const tracks = ebmlElement(EBML_ID_TRACKS, concatBytes(trackEntries));

    // Pre-compute fixed-width SeekHead size so Info / Tracks / Cues offsets stay exact
    const placeholderSeekHead = ebmlElement(
      EBML_ID_SEEK_HEAD,
      concatBytes([
        buildSeekEntry(EBML_ID_INFO, 0),
        buildSeekEntry(EBML_ID_TRACKS, 0),
        buildSeekEntry(EBML_ID_CUES, 0),
      ])
    );
    const infoOffset = placeholderSeekHead.byteLength;
    const tracksOffset = infoOffset + info.byteLength;
    const clustersStartOffset = tracksOffset + tracks.byteLength;

    // Partition chunks into seekable Clusters
    const clusterBuffers: Uint8Array[] = [];
    const cuePoints: Array<{ timeMs: number; clusterOffset: number }> = [];
    let currentClusterTimeMs = -1;
    let currentClusterBlocks: Uint8Array[] = [];
    let runningOffset = clustersStartOffset;

    const flushCluster = () => {
      if (currentClusterBlocks.length === 0) {
        return;
      }
      const cluster = ebmlElement(
        EBML_ID_CLUSTER,
        concatBytes([
          ebmlUint(EBML_ID_TIMESTAMP, currentClusterTimeMs),
          ...currentClusterBlocks,
        ])
      );
      cuePoints.push({ timeMs: currentClusterTimeMs, clusterOffset: runningOffset });
      clusterBuffers.push(cluster);
      runningOffset += cluster.byteLength;
      currentClusterBlocks = [];
      currentClusterTimeMs = -1;
    };

    for (let i = 0; i < this.pendingChunks.length; i += 1) {
      const ch = this.pendingChunks[i];
      const shouldSplit =
        currentClusterBlocks.length === 0 ||
        ch.timestampMs - currentClusterTimeMs >= MAX_CLUSTER_DURATION_MS ||
        (ch.track === 'video' &&
          ch.keyFrame &&
          ch.timestampMs - currentClusterTimeMs >= KEYFRAME_CLUSTER_MIN_MS);

      if (shouldSplit) {
        flushCluster();
        currentClusterTimeMs = ch.timestampMs;
      }

      const relMs = ch.timestampMs - currentClusterTimeMs;
      const trackNum = ch.track === 'video' ? VIDEO_TRACK_NUM : AUDIO_TRACK_NUM;
      currentClusterBlocks.push(buildSimpleBlock(trackNum, relMs, ch.keyFrame, ch.data));
    }
    flushCluster();
    this.pendingChunks.length = 0;

    const cuesOffset = runningOffset;
    const cueElements = cuePoints.map((cp) =>
      ebmlElement(
        EBML_ID_CUE_POINT,
        concatBytes([
          ebmlUint(EBML_ID_CUE_TIME, cp.timeMs),
          ebmlElement(
            EBML_ID_CUE_TRACK_POSITIONS,
            concatBytes([
              ebmlUint(EBML_ID_CUE_TRACK, VIDEO_TRACK_NUM),
              ebmlUint(EBML_ID_CUE_CLUSTER_POSITION, cp.clusterOffset),
            ])
          ),
        ])
      )
    );
    const cues = ebmlElement(EBML_ID_CUES, concatBytes(cueElements));

    const seekHead = ebmlElement(
      EBML_ID_SEEK_HEAD,
      concatBytes([
        buildSeekEntry(EBML_ID_INFO, infoOffset),
        buildSeekEntry(EBML_ID_TRACKS, tracksOffset),
        buildSeekEntry(EBML_ID_CUES, cuesOffset),
      ])
    );

    const segmentPayloadLength =
      seekHead.byteLength +
      info.byteLength +
      tracks.byteLength +
      clusterBuffers.reduce((sum, b) => sum + b.byteLength, 0) +
      cues.byteLength;

    const segmentHeader = concatBytes([
      new Uint8Array(EBML_ID_SEGMENT),
      encodeEbmlVintSize(segmentPayloadLength),
    ]);

    return [ebmlHeader, segmentHeader, seekHead, info, tracks, ...clusterBuffers, cues];
  }

  finalizeBlob(mimeType: string, durationMsOverride?: number): Blob {
    const parts = this.finalizeParts(durationMsOverride);
    return new Blob(parts as BlobPart[], { type: mimeType });
  }
}
