/**
 * Minimal pure-TypeScript EBML/WebM Duration patcher (zero external dependencies).
 *
 * Chromium's MediaRecorder omits the Info.Duration element when recording live
 * MediaStreams (e.g. canvas.captureStream), causing players and <video> elements
 * to report Infinity / NaN / truncated duration and breaking seek bars.
 */

const EBML_ID_HEADER = 0x1a45dfa3;
const EBML_ID_SEGMENT = 0x18538067;
const EBML_ID_INFO = 0x1549a966;
const EBML_ID_TIMECODE_SCALE = 0x2ad7b1;
const EBML_ID_DURATION = 0x4489;

const DEFAULT_TIMECODE_SCALE_NS = 1_000_000; // 1 ms

interface EbmlVint {
  value: number;
  length: number;
  unknown: boolean;
}

export function readEbmlId(bytes: Uint8Array, offset: number): { id: number; length: number } | null {
  if (offset >= bytes.length) {
    return null;
  }
  const first = bytes[offset];
  if (first === 0) {
    return null;
  }
  let mask = 0x80;
  let length = 1;
  while (length <= 4 && (first & mask) === 0) {
    mask >>= 1;
    length += 1;
  }
  if (length > 4 || offset + length > bytes.length) {
    return null;
  }
  let id = 0;
  for (let i = 0; i < length; i += 1) {
    id = id * 256 + bytes[offset + i];
  }
  return { id, length };
}

export function readEbmlSize(bytes: Uint8Array, offset: number): EbmlVint | null {
  if (offset >= bytes.length) {
    return null;
  }
  const first = bytes[offset];
  if (first === 0) {
    return null;
  }
  let mask = 0x80;
  let length = 1;
  while (length <= 8 && (first & mask) === 0) {
    mask >>= 1;
    length += 1;
  }
  if (length > 8 || offset + length > bytes.length) {
    return null;
  }
  let value = first & (mask - 1);
  let allOnes = value === mask - 1;
  for (let i = 1; i < length; i += 1) {
    const b = bytes[offset + i];
    value = value * 256 + b;
    if (b !== 0xff) {
      allOnes = false;
    }
  }
  return { value, length, unknown: allOnes };
}

export function encodeEbmlSize(value: number, minWidth = 1): Uint8Array {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error('INVALID_EBML_SIZE');
  }
  let width = Math.max(1, minWidth);
  while (width < 8) {
    const maxVal = Math.pow(2, 7 * width) - 2; // reserve all-ones for unknown
    if (value <= maxVal) {
      break;
    }
    width += 1;
  }
  const out = new Uint8Array(width);
  let rem = Math.floor(value);
  for (let i = width - 1; i >= 0; i -= 1) {
    out[i] = rem & 0xff;
    rem = Math.floor(rem / 256);
  }
  const marker = 1 << (8 - width);
  out[0] |= marker;
  return out;
}

function readUintBE(bytes: Uint8Array, offset: number, length: number): number {
  let val = 0;
  for (let i = 0; i < length; i += 1) {
    val = val * 256 + bytes[offset + i];
  }
  return val;
}

function writeFloat64BE(value: number): Uint8Array {
  const buf = new ArrayBuffer(8);
  new DataView(buf).setFloat64(0, value, false);
  return new Uint8Array(buf);
}

function readFloatBE(bytes: Uint8Array, offset: number, length: number): number | null {
  if (offset + length > bytes.length) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset + offset, length);
  if (length === 4) {
    return view.getFloat32(0, false);
  }
  if (length === 8) {
    return view.getFloat64(0, false);
  }
  return null;
}

interface LocatedInfo {
  segmentSizeOffset: number;
  segmentSize: EbmlVint;
  segmentBodyStart: number;
  infoOffset: number;
  infoSizeOffset: number;
  infoSize: EbmlVint;
  infoBodyStart: number;
  infoBodyEnd: number;
  timecodeScaleNs: number;
  durationElemOffset: number | null;
  durationValueOffset: number | null;
  durationValueLength: number | null;
}

function locateWebmInfo(bytes: Uint8Array): LocatedInfo | null {
  // Check EBML Header at byte 0
  const headerId = readEbmlId(bytes, 0);
  if (!headerId || headerId.id !== EBML_ID_HEADER) {
    return null;
  }
  const headerSize = readEbmlSize(bytes, headerId.length);
  if (!headerSize || headerSize.unknown) {
    return null;
  }
  let pos = headerId.length + headerSize.length + headerSize.value;

  // Locate top-level Segment
  while (pos < bytes.length) {
    const id = readEbmlId(bytes, pos);
    if (!id) {
      return null;
    }
    const sizeOffset = pos + id.length;
    const size = readEbmlSize(bytes, sizeOffset);
    if (!size) {
      return null;
    }
    const bodyStart = sizeOffset + size.length;
    if (id.id === EBML_ID_SEGMENT) {
      const segmentBodyEnd = size.unknown
        ? bytes.length
        : Math.min(bytes.length, bodyStart + size.value);

      // Scan top-level children of Segment for Info
      let segPos = bodyStart;
      while (segPos < segmentBodyEnd) {
        const childId = readEbmlId(bytes, segPos);
        if (!childId) {
          return null;
        }
        const infoSizeOffset = segPos + childId.length;
        const infoSize = readEbmlSize(bytes, infoSizeOffset);
        if (!infoSize) {
          return null;
        }
        const infoBodyStart = infoSizeOffset + infoSize.length;
        if (childId.id === EBML_ID_INFO) {
          if (infoSize.unknown) {
            return null;
          }
          const infoBodyEnd = Math.min(bytes.length, infoBodyStart + infoSize.value);
          let timecodeScaleNs = DEFAULT_TIMECODE_SCALE_NS;
          let durationElemOffset: number | null = null;
          let durationValueOffset: number | null = null;
          let durationValueLength: number | null = null;

          let infoPos = infoBodyStart;
          while (infoPos < infoBodyEnd) {
            const fieldId = readEbmlId(bytes, infoPos);
            if (!fieldId) {
              break;
            }
            const fieldSize = readEbmlSize(bytes, infoPos + fieldId.length);
            if (!fieldSize || fieldSize.unknown) {
              break;
            }
            const valStart = infoPos + fieldId.length + fieldSize.length;
            const valEnd = valStart + fieldSize.value;
            if (valEnd > infoBodyEnd) {
              break;
            }
            if (fieldId.id === EBML_ID_TIMECODE_SCALE && fieldSize.value > 0 && fieldSize.value <= 8) {
              timecodeScaleNs = readUintBE(bytes, valStart, fieldSize.value) || DEFAULT_TIMECODE_SCALE_NS;
            } else if (fieldId.id === EBML_ID_DURATION && (fieldSize.value === 4 || fieldSize.value === 8)) {
              durationElemOffset = infoPos;
              durationValueOffset = valStart;
              durationValueLength = fieldSize.value;
            }
            infoPos = valEnd;
          }

          return {
            segmentSizeOffset: sizeOffset,
            segmentSize: size,
            segmentBodyStart: bodyStart,
            infoOffset: segPos,
            infoSizeOffset,
            infoSize,
            infoBodyStart,
            infoBodyEnd,
            timecodeScaleNs,
            durationElemOffset,
            durationValueOffset,
            durationValueLength,
          };
        }
        if (infoSize.unknown) {
          return null;
        }
        segPos = infoBodyStart + infoSize.value;
      }
      return null;
    }
    if (size.unknown) {
      return null;
    }
    pos = bodyStart + size.value;
  }
  return null;
}

export function parseWebmDurationMs(bytes: Uint8Array): number | null {
  const info = locateWebmInfo(bytes);
  if (!info || info.durationValueOffset === null || info.durationValueLength === null) {
    return null;
  }
  const raw = readFloatBE(bytes, info.durationValueOffset, info.durationValueLength);
  if (raw === null || !Number.isFinite(raw) || raw < 0) {
    return null;
  }
  return (raw * info.timecodeScaleNs) / 1_000_000;
}

/**
 * Returns a new WebM/Matroska byte array with Info.Duration set to durationMs.
 * If the buffer is not a recognized EBML/WebM container, returns the original bytes untouched.
 */
export function patchWebmDurationBytes(input: Uint8Array, durationMs: number): Uint8Array {
  if (!Number.isFinite(durationMs) || durationMs <= 0) {
    return input;
  }
  const info = locateWebmInfo(input);
  if (!info) {
    return input;
  }

  const durationUnits = (durationMs * 1_000_000) / info.timecodeScaleNs;

  // Case 1: Duration element already exists — overwrite in place!
  if (info.durationValueOffset !== null && info.durationValueLength !== null) {
    const out = input.slice();
    const view = new DataView(out.buffer, out.byteOffset + info.durationValueOffset, info.durationValueLength);
    if (info.durationValueLength === 4) {
      view.setFloat32(0, durationUnits, false);
    } else {
      view.setFloat64(0, durationUnits, false);
    }
    return out;
  }

  // Case 2: Duration element is missing — insert [0x44, 0x89, 0x88, float64BE] at end of Info
  const durationElem = new Uint8Array(11);
  durationElem[0] = 0x44;
  durationElem[1] = 0x89;
  durationElem[2] = 0x88; // VINT size = 8
  durationElem.set(writeFloat64BE(durationUnits), 3);

  const newInfoBodyLen = info.infoSize.value + durationElem.length;
  const newInfoSizeBytes = encodeEbmlSize(newInfoBodyLen, info.infoSize.length);
  const infoSizeGrow = newInfoSizeBytes.length - info.infoSize.length;
  const totalDelta = durationElem.length + infoSizeGrow;

  // Only update Segment size header if Segment had a finite size AND its VINT width doesn't overflow
  let newSegmentSizeBytes: Uint8Array | null = null;
  if (!info.segmentSize.unknown) {
    const newSegBodyLen = info.segmentSize.value + totalDelta;
    newSegmentSizeBytes = encodeEbmlSize(newSegBodyLen, info.segmentSize.length);
  }
  const segSizeGrow = newSegmentSizeBytes ? newSegmentSizeBytes.length - info.segmentSize.length : 0;

  const out = new Uint8Array(input.length + totalDelta + segSizeGrow);
  let writePos = 0;

  // 1. Copy everything before Segment size header
  out.set(input.subarray(0, info.segmentSizeOffset), writePos);
  writePos += info.segmentSizeOffset;

  // 2. Write Segment size header
  if (newSegmentSizeBytes) {
    out.set(newSegmentSizeBytes, writePos);
    writePos += newSegmentSizeBytes.length;
  } else {
    out.set(input.subarray(info.segmentSizeOffset, info.segmentBodyStart), writePos);
    writePos += info.segmentSize.length;
  }

  // 3. Copy Segment content before Info size header
  out.set(input.subarray(info.segmentBodyStart, info.infoSizeOffset), writePos);
  writePos += info.infoSizeOffset - info.segmentBodyStart;

  // 4. Write new Info size header
  out.set(newInfoSizeBytes, writePos);
  writePos += newInfoSizeBytes.length;

  // 5. Copy existing Info body + append Duration element
  out.set(input.subarray(info.infoBodyStart, info.infoBodyEnd), writePos);
  writePos += info.infoBodyEnd - info.infoBodyStart;
  out.set(durationElem, writePos);
  writePos += durationElem.length;

  // 6. Copy rest of file after Info
  out.set(input.subarray(info.infoBodyEnd), writePos);

  return out;
}

export async function patchWebmDurationBlob(blob: Blob, durationMs: number): Promise<Blob> {
  try {
    if (!Number.isFinite(durationMs) || durationMs <= 0) {
      return blob;
    }
    const buf = new Uint8Array(await blob.arrayBuffer());
    const patched = patchWebmDurationBytes(buf, durationMs);
    if (patched === buf) {
      return blob;
    }
    const bufferSlice = patched.buffer.slice(
      patched.byteOffset,
      patched.byteOffset + patched.byteLength
    ) as ArrayBuffer;
    return new Blob([bufferSlice], { type: blob.type });
  } catch {
    return blob;
  }
}
