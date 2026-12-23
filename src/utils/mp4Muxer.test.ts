import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Mp4Muxer } from './mp4Muxer';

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

function findAscii(haystack: Uint8Array, tag: string): number {
  const bytes = Array.from(tag).map((c) => c.charCodeAt(0));
  outer: for (let i = 0; i <= haystack.length - bytes.length; i += 1) {
    for (let j = 0; j < bytes.length; j += 1) {
      if (haystack[i + j] !== bytes[j]) continue outer;
    }
    return i;
  }
  return -1;
}

describe('mp4Muxer', () => {
  it('writes fast-start ftyp -> moov -> mdat with valid avc1/avcC and exact stco offsets', () => {
    const fakeAvcC = new Uint8Array([1, 100, 12, 42, 255, 225, 0, 2, 103, 100, 1, 0, 1, 104]);
    const muxer = new Mp4Muxer({
      width: 1920,
      height: 1080,
      frameRate: 60,
      avcDescription: fakeAvcC,
    });
    const s0 = new Uint8Array([0, 0, 0, 4, 0x65, 1, 2, 3]);
    const s1 = new Uint8Array([0, 0, 0, 3, 0x41, 4, 5]);
    muxer.addVideoChunk(s0, 0, 16_667, true);
    muxer.addVideoChunk(s1, 16_667, 16_667, false);

    const file = concat(muxer.finalizeParts(2000));
    const view = new DataView(file.buffer, file.byteOffset, file.byteLength);

    // Top-level boxes must be ftyp -> moov -> mdat (fast-start)
    const ftypSize = view.getUint32(0, false);
    assert.equal(String.fromCharCode(...file.slice(4, 8)), 'ftyp');
    const moovSize = view.getUint32(ftypSize, false);
    assert.equal(String.fromCharCode(...file.slice(ftypSize + 4, ftypSize + 8)), 'moov');
    const mdatOffset = ftypSize + moovSize;
    assert.equal(String.fromCharCode(...file.slice(mdatOffset + 4, mdatOffset + 8)), 'mdat');

    assert.ok(findAscii(file, 'avc1') > 0);
    assert.ok(findAscii(file, 'avcC') > 0);
    assert.ok(findAscii(file, 'stss') > 0);

    // stco chunk offset 0 must point directly to s0 bytes inside mdat
    const stcoIdx = findAscii(file, 'stco');
    assert.ok(stcoIdx > 0);
    const firstChunkOffset = view.getUint32(stcoIdx + 12, false);
    assert.equal(firstChunkOffset, mdatOffset + 8);
    assert.deepEqual(Array.from(file.slice(firstChunkOffset, firstChunkOffset + s0.length)), Array.from(s0));
    assert.deepEqual(
      Array.from(file.slice(firstChunkOffset + s0.length, firstChunkOffset + s0.length + s1.length)),
      Array.from(s1)
    );
  });

  it('includes mp4a + esds audio track when AAC audio chunks are provided', () => {
    const fakeAvcC = new Uint8Array([1, 100, 12, 32, 255, 225, 0, 1, 103, 1, 0, 1, 104]);
    const muxer = new Mp4Muxer({
      width: 1280,
      height: 720,
      frameRate: 60,
      avcDescription: fakeAvcC,
      hasAudio: true,
      audioSampleRate: 48000,
      audioChannels: 2,
    });
    muxer.addVideoChunk(new Uint8Array([0, 0, 0, 2, 0x65, 9]), 0, 16_667, true);
    muxer.addAudioChunk(new Uint8Array([0x21, 0x10, 0x05]), 0, 21_333);

    const file = concat(muxer.finalizeParts(1000));
    assert.ok(findAscii(file, 'mp4a') > 0);
    assert.ok(findAscii(file, 'esds') > 0);
    assert.ok(findAscii(file, 'soun') > 0);
  });
});
