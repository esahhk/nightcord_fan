import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  WebmMuxer,
  buildOpusHead,
  encodeEbmlVintSize,
} from './webmMuxer';

function findBytes(haystack: Uint8Array, needle: readonly number[]): number {
  outer: for (let i = 0; i <= haystack.length - needle.length; i += 1) {
    for (let j = 0; j < needle.length; j += 1) {
      if (haystack[i + j] !== needle[j]) {
        continue outer;
      }
    }
    return i;
  }
  return -1;
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const total = parts.reduce((s, p) => s + p.byteLength, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.byteLength;
  }
  return out;
}

describe('webmMuxer', () => {
  it('encodes EBML variable-length sizes cleanly across boundaries', () => {
    assert.deepEqual(Array.from(encodeEbmlVintSize(0)), [0x80]);
    assert.deepEqual(Array.from(encodeEbmlVintSize(126)), [0xfe]);
    assert.deepEqual(Array.from(encodeEbmlVintSize(127)), [0x40, 0x7f]);
    assert.deepEqual(Array.from(encodeEbmlVintSize(16383)), [0x20, 0x3f, 0xff]);
  });

  it('builds a valid 19-byte RFC 7845 OpusHead header', () => {
    const head = buildOpusHead(48000, 2);
    assert.equal(head.byteLength, 19);
    assert.equal(String.fromCharCode(...head.slice(0, 8)), 'OpusHead');
    assert.equal(head[8], 1);
    assert.equal(head[9], 2);
    const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
    assert.equal(view.getUint16(10, true), 312);
    assert.equal(view.getUint32(12, true), 48000);
  });

  it('writes valid EBML/Segment/SeekHead/Info/Tracks/Clusters/Cues for VP9 silent WebM', () => {
    const muxer = new WebmMuxer({
      docType: 'webm',
      videoCodecId: 'V_VP9',
      width: 1920,
      height: 1080,
      frameRate: 60,
    });
    for (let i = 0; i < 6; i += 1) {
      muxer.addVideoChunk(new Uint8Array([0x01, 0x02, i]), i * 16_667, i === 0);
    }
    const parts = muxer.finalizeParts(4000);
    const file = concat(parts);

    // EBML header magic
    assert.deepEqual(Array.from(file.slice(0, 4)), [0x1a, 0x45, 0xdf, 0xa3]);
    // Segment magic
    assert.ok(findBytes(file, [0x18, 0x53, 0x80, 0x67]) > 0);
    // DocType 'webm'
    assert.ok(findBytes(file, [0x77, 0x65, 0x62, 0x6d]) > 0);
    // CodecID 'V_VP9'
    assert.ok(findBytes(file, [0x56, 0x5f, 0x56, 0x50, 0x39]) > 0);
    // Duration float64 = 4000.0 ms
    const durIdx = findBytes(file, [0x44, 0x89, 0x88]);
    assert.ok(durIdx > 0);
    const durMs = new DataView(file.buffer, file.byteOffset + durIdx + 3, 8).getFloat64(0, false);
    assert.equal(durMs, 4000);
    // SeekHead + Cluster + Cues present
    assert.ok(findBytes(file, [0x11, 0x4d, 0x9b, 0x74]) > 0);
    assert.ok(findBytes(file, [0x1f, 0x43, 0xb6, 0x75]) > 0);
    assert.ok(findBytes(file, [0x1c, 0x53, 0xbb, 0x6b]) > 0);
  });

  it('interleaves Opus audio and splits clusters cleanly on long timelines', () => {
    const muxer = new WebmMuxer({
      docType: 'matroska',
      videoCodecId: 'V_VP8',
      width: 1280,
      height: 720,
      frameRate: 30,
      hasAudio: true,
      audioSampleRate: 48000,
      audioChannels: 2,
    });
    // Add chunks out of order to verify chronological sorting
    muxer.addVideoChunk(new Uint8Array([0x10]), 2_000_000, true);
    muxer.addAudioChunk(new Uint8Array([0x20]), 20_000);
    muxer.addVideoChunk(new Uint8Array([0x11]), 0, true);
    muxer.addAudioChunk(new Uint8Array([0x21]), 0);

    const file = concat(muxer.finalizeParts());
    // CodecID 'A_OPUS'
    assert.ok(findBytes(file, [0x41, 0x5f, 0x4f, 0x50, 0x55, 0x53]) > 0);
    // DocType 'matroska'
    assert.ok(findBytes(file, [0x6d, 0x61, 0x74, 0x72, 0x6f, 0x73, 0x6b, 0x61]) > 0);

    // Count Cluster headers: 0ms and 2000ms keyframe should produce 2 Clusters
    let clusterCount = 0;
    for (let i = 0; i <= file.length - 4; i += 1) {
      if (
        file[i] === 0x1f &&
        file[i + 1] === 0x43 &&
        file[i + 2] === 0xb6 &&
        file[i + 3] === 0x75
      ) {
        clusterCount += 1;
      }
    }
    assert.equal(clusterCount, 2);
  });
});
