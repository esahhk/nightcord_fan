import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import type { NightcordBackupManifestEntry, NightcordBackupPayload } from '../types/nightcord';

export const BACKUP_JSON_ENTRY = 'backup.json';
export const BACKUP_FILES_DIR = 'files/';
export const MAX_BACKUP_ZIP_ENTRIES = 1000;
export const MAX_BACKUP_ZIP_TOTAL_BYTES = 512 * 1024 * 1024;

export interface BackupZipMediaInput {
  mediaId: string;
  mimeType: string;
  filename?: string;
  bytes: Uint8Array;
}

export interface ParsedBackupZipMedia {
  mimeType: string;
  filename?: string;
  bytes: Uint8Array;
}

export interface ParsedBackupZipResult {
  backupJsonText: string;
  mediaFiles: Record<string, ParsedBackupZipMedia>;
}

const MIME_EXT_MAP: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/webm': 'webm',
  'audio/mp4': 'm4a',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'application/json': 'json',
};

export function sanitizeArchiveSegment(raw: string, fallback = 'file'): string {
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[/\\:*?"<>|]/g, '_')
    .replace(/\.{2,}/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._]+/, '')
    .trim()
    .slice(0, 72);
  return cleaned || fallback;
}

export function isSafeArchivePath(entryPath: string): boolean {
  if (!entryPath || entryPath.includes('\0') || entryPath.includes('\\')) {
    return false;
  }
  if (entryPath.startsWith('/') || /^[a-zA-Z]:/.test(entryPath)) {
    return false;
  }
  const segments = entryPath.split('/');
  for (const seg of segments) {
    if (seg === '..') {
      return false;
    }
  }
  return true;
}

export function isZipMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 4) {
    return false;
  }
  return (
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    ((bytes[2] === 0x03 && bytes[3] === 0x04) ||
      (bytes[2] === 0x05 && bytes[3] === 0x06) ||
      (bytes[2] === 0x07 && bytes[3] === 0x08))
  );
}

function guessExtensionFromMime(mimeType: string): string {
  const normalized = mimeType.split(';')[0].trim().toLowerCase();
  return MIME_EXT_MAP[normalized] || 'bin';
}

function isLikelyCompressedMime(mimeType: string): boolean {
  const normalized = mimeType.split(';')[0].trim().toLowerCase();
  return (
    normalized.startsWith('image/') ||
    normalized.startsWith('video/') ||
    (normalized.startsWith('audio/') && normalized !== 'audio/wav' && normalized !== 'audio/x-wav')
  );
}

export function buildBackupZipBytes(
  payload: Omit<NightcordBackupPayload, 'media' | 'mediaManifest'>,
  mediaEntries: BackupZipMediaInput[]
): Uint8Array {
  const manifest: Record<string, NightcordBackupManifestEntry> = {};
  const usedPaths = new Set<string>();
  const zipEntries: Zippable = {};

  for (const entry of mediaEntries) {
    if (!entry.mediaId) {
      continue;
    }
    const mimeType = entry.mimeType || 'application/octet-stream';
    const safeId = sanitizeArchiveSegment(entry.mediaId, 'media');
    const rawName = entry.filename?.trim() || `${safeId}.${guessExtensionFromMime(mimeType)}`;
    const safeName = sanitizeArchiveSegment(rawName, `${safeId}.${guessExtensionFromMime(mimeType)}`);
    const hasExt = /\.[a-zA-Z0-9]{1,8}$/.test(safeName);
    const baseFilename = hasExt ? safeName : `${safeName}.${guessExtensionFromMime(mimeType)}`;
    let path = `${BACKUP_FILES_DIR}${safeId}_${baseFilename}`;
    let counter = 2;
    while (usedPaths.has(path)) {
      path = `${BACKUP_FILES_DIR}${safeId}_${counter}_${baseFilename}`;
      counter += 1;
    }
    usedPaths.add(path);

    manifest[entry.mediaId] = {
      path,
      mimeType,
      ...(entry.filename?.trim() ? { filename: entry.filename.trim() } : {}),
    };
    zipEntries[path] = [entry.bytes, { level: isLikelyCompressedMime(mimeType) ? 0 : 6 }];
  }

  const fullPayload: NightcordBackupPayload = {
    ...payload,
    version: 1,
    media: {},
    mediaManifest: manifest,
  };
  zipEntries[BACKUP_JSON_ENTRY] = [strToU8(JSON.stringify(fullPayload, null, 2)), { level: 6 }];

  return zipSync(zipEntries);
}

export function parseBackupZipBytes(zipBytes: Uint8Array): ParsedBackupZipResult {
  if (!isZipMagicBytes(zipBytes)) {
    throw new Error('INVALID_ZIP_MAGIC');
  }
  let entryCount = 0;
  let totalSize = 0;

  const unzipped = unzipSync(zipBytes, {
    filter: (file) => {
      if (!isSafeArchivePath(file.name)) {
        throw new Error(`UNSAFE_ZIP_PATH:${file.name}`);
      }
      entryCount += 1;
      if (entryCount > MAX_BACKUP_ZIP_ENTRIES) {
        throw new Error('ZIP_TOO_MANY_ENTRIES');
      }
      const declaredSize = typeof file.originalSize === 'number' ? file.originalSize : 0;
      if (declaredSize > 0) {
        totalSize += declaredSize;
        if (totalSize > MAX_BACKUP_ZIP_TOTAL_BYTES) {
          throw new Error('ZIP_SIZE_LIMIT_EXCEEDED');
        }
      }
      return true;
    },
  });

  // Re-verify actual decompressed bytes sum in case headers omitted/underreported originalSize
  let actualTotal = 0;
  for (const data of Object.values(unzipped)) {
    actualTotal += data.byteLength;
    if (actualTotal > MAX_BACKUP_ZIP_TOTAL_BYTES) {
      throw new Error('ZIP_SIZE_LIMIT_EXCEEDED');
    }
  }

  const jsonBytes = unzipped[BACKUP_JSON_ENTRY];
  if (!jsonBytes) {
    throw new Error('MISSING_BACKUP_JSON');
  }
  const backupJsonText = strFromU8(jsonBytes);
  const parsedRaw = JSON.parse(backupJsonText) as Record<string, unknown>;
  const mediaFiles: Record<string, ParsedBackupZipMedia> = {};

  if (
    parsedRaw &&
    typeof parsedRaw === 'object' &&
    parsedRaw.mediaManifest &&
    typeof parsedRaw.mediaManifest === 'object' &&
    !Array.isArray(parsedRaw.mediaManifest)
  ) {
    for (const [mediaId, rawEntry] of Object.entries(
      parsedRaw.mediaManifest as Record<string, unknown>
    )) {
      if (!rawEntry || typeof rawEntry !== 'object') {
        continue;
      }
      const entry = rawEntry as Record<string, unknown>;
      const path = typeof entry.path === 'string' ? entry.path : '';
      if (!path || !isSafeArchivePath(path)) {
        throw new Error(`UNSAFE_MANIFEST_PATH:${path}`);
      }
      const fileBytes = unzipped[path];
      if (!fileBytes) {
        continue;
      }
      mediaFiles[mediaId] = {
        mimeType:
          typeof entry.mimeType === 'string' && entry.mimeType.trim()
            ? entry.mimeType
            : 'application/octet-stream',
        ...(typeof entry.filename === 'string' && entry.filename.trim()
          ? { filename: entry.filename.trim() }
          : {}),
        bytes: fileBytes,
      };
    }
  }

  return { backupJsonText, mediaFiles };
}
