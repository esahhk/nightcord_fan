import assert from 'node:assert/strict';
import test from 'node:test';
import {
  encodeEbmlSize,
  parseWebmDurationMs,
  patchWebmDurationBytes,
  readEbmlSize,
} from './webmDuration';

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

function buildEbmlElement(idBytes: number[], body: Uint8Array, sizeWidth = 1): Uint8Array {
  return concatBytes(new Uint8Array(idBytes), encodeEbmlSize(body.length, sizeWidth), body);
}

function buildSyntheticWebm(options: {
  unknownSegmentSize?: boolean;
  timecodeScaleNs?: number;
  existingDuration?: { length: 4 | 8; value: number };
}): Uint8Array {
  const ebmlBody = new Uint8Array([0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d]); // DocType "webm"
  const ebmlHeader = buildEbmlElement([0x1a, 0x45, 0xdf, 0xa3], ebmlBody);

  const scale = options.timecodeScaleNs ?? 1_000_000;
  const scaleBytes = new Uint8Array(4);
  new DataView(scaleBytes.buffer).setUint32(0, scale, false);
  const infoParts: Uint8Array[] = [buildEbmlElement([0x2a, 0xd7, 0xb1], scaleBytes)];

  if (options.existingDuration) {
    const durBytes = new Uint8Array(options.existingDuration.length);
    const dv = new DataView(durBytes.buffer);
    if (options.existingDuration.length === 4) {
      dv.setFloat32(0, options.existingDuration.value, false);
    } else {
      dv.setFloat64(0, options.existingDuration.value, false);
    }
    infoParts.push(buildEbmlElement([0x44, 0x89], durBytes));
  }

  const infoElem = buildEbmlElement([0x15, 0x49, 0xa9, 0x66], concatBytes(...infoParts));
  const dummyCluster = buildEbmlElement([0x1f, 0x43, 0xb6, 0x75], new Uint8Array([0xe7, 0x81, 0x00]));
  const segBody = concatBytes(infoElem, dummyCluster);

  if (options.unknownSegmentSize) {
    const unknownSize = new Uint8Array([0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
    return concatBytes(ebmlHeader, new Uint8Array([0x18, 0x53, 0x80, 0x67]), unknownSize, segBody);
  }
  const segElem = buildEbmlElement([0x18, 0x53, 0x80, 0x67], segBody, 4);
  return concatBytes(ebmlHeader, segElem);
}

test('encodeEbmlSize and readEbmlSize round-trip across widths', () => {
  for (const val of [0, 12, 126, 200, 16382, 100_000]) {
    const encoded = encodeEbmlSize(val);
    const decoded = readEbmlSize(encoded, 0);
    assert.ok(decoded);
    assert.equal(decoded.value, val);
    assert.equal(decoded.unknown, false);
    assert.equal(decoded.length, encoded.length);
  }
});

test('patchWebmDurationBytes inserts Duration when missing in unknown-size Segment', () => {
  const webm = buildSyntheticWebm({ unknownSegmentSize: true });
  assert.equal(parseWebmDurationMs(webm), null);

  const patched = patchWebmDurationBytes(webm, 4321.5);
  assert.ok(patched.length > webm.length);
  const readBack = parseWebmDurationMs(patched);
  assert.ok(readBack !== null);
  assert.ok(Math.abs(readBack - 4321.5) < 0.01);
});

test('patchWebmDurationBytes inserts Duration and updates finite Segment size', () => {
  const webm = buildSyntheticWebm({ unknownSegmentSize: false });
  const patched = patchWebmDurationBytes(webm, 12500);
  const readBack = parseWebmDurationMs(patched);
  assert.ok(readBack !== null);
  assert.ok(Math.abs(readBack - 12500) < 0.01);

  // Segment size must also match actual trailing bytes
  const headerSize = readEbmlSize(webm, 4)!;
  const segOffset = 4 + headerSize.length + headerSize.value;
  const newSegSize = readEbmlSize(patched, segOffset + 4)!;
  assert.equal(newSegSize.unknown, false);
  assert.equal(segOffset + 4 + newSegSize.length + newSegSize.value, patched.length);
});

test('patchWebmDurationBytes overwrites existing float32 and float64 Duration in place', () => {
  const webm32 = buildSyntheticWebm({ existingDuration: { length: 4, value: 100 } });
  const patched32 = patchWebmDurationBytes(webm32, 3456);
  assert.equal(patched32.length, webm32.length);
  assert.ok(Math.abs((parseWebmDurationMs(patched32) ?? 0) - 3456) < 1);

  const webm64 = buildSyntheticWebm({
    timecodeScaleNs: 500_000,
    existingDuration: { length: 8, value: 200 },
  });
  const patched64 = patchWebmDurationBytes(webm64, 7890.25);
  assert.equal(patched64.length, webm64.length);
  assert.ok(Math.abs((parseWebmDurationMs(patched64) ?? 0) - 7890.25) < 0.01);
});

test('patchWebmDurationBytes ignores non-WebM buffers safely', () => {
  const garbage = new Uint8Array([0x00, 0x01, 0x02, 0x03, 0x04]);
  assert.equal(patchWebmDurationBytes(garbage, 5000), garbage);
  assert.equal(parseWebmDurationMs(garbage), null);
});
