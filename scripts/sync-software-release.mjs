#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';

export const DEFAULT_SOURCE_REPO = 'esahhk/nightcord-software';
export const DEFAULT_OUT_DIR = path.resolve(process.cwd(), 'public/app');
export const CLOUDFLARE_PAGES_FILE_LIMIT_BYTES = 25 * 1024 * 1024;
const MANIFEST_FILENAMES = new Set(['version.json', 'update.json']);
const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_RETRY_BASE_MS = 800;

export function parseCliArgs(argv) {
  const options = {
    repo: process.env.NIGHTCORD_SOFTWARE_REPO || DEFAULT_SOURCE_REPO,
    outDir: process.env.NIGHTCORD_APP_OUT_DIR
      ? path.resolve(process.cwd(), process.env.NIGHTCORD_APP_OUT_DIR)
      : DEFAULT_OUT_DIR,
    versionFilter: process.env.NIGHTCORD_SYNC_VERSION?.trim() || '',
    branch: process.env.NIGHTCORD_SYNC_BRANCH?.trim() || '',
    maxRetries: Number(process.env.NIGHTCORD_SYNC_MAX_RETRIES || DEFAULT_MAX_RETRIES) || DEFAULT_MAX_RETRIES,
    force: process.env.NIGHTCORD_SYNC_FORCE === 'true' || process.env.NIGHTCORD_SYNC_FORCE === '1',
    latestOnly: false,
    dryRun: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--force') {
      options.force = true;
    } else if (arg === '--latest-only') {
      options.latestOnly = true;
    } else if (arg === '--repo' && argv[i + 1]) {
      options.repo = argv[++i].trim();
    } else if (arg.startsWith('--repo=')) {
      options.repo = arg.slice('--repo='.length).trim();
    } else if (arg === '--out-dir' && argv[i + 1]) {
      options.outDir = path.resolve(process.cwd(), argv[++i]);
    } else if (arg.startsWith('--out-dir=')) {
      options.outDir = path.resolve(process.cwd(), arg.slice('--out-dir='.length));
    } else if (arg === '--version' && argv[i + 1]) {
      options.versionFilter = argv[++i].trim();
    } else if (arg.startsWith('--version=')) {
      options.versionFilter = arg.slice('--version='.length).trim();
    } else if (arg === '--branch' && argv[i + 1]) {
      options.branch = argv[++i].trim();
    } else if (arg.startsWith('--branch=')) {
      options.branch = arg.slice('--branch='.length).trim();
    } else if (arg === '--max-retries' && argv[i + 1]) {
      options.maxRetries = Math.max(1, Number(argv[++i]) || DEFAULT_MAX_RETRIES);
    } else if (arg.startsWith('--max-retries=')) {
      options.maxRetries = Math.max(1, Number(arg.slice('--max-retries='.length)) || DEFAULT_MAX_RETRIES);
    }
  }

  return options;
}

export function normalizeVersionDir(tagOrVersion) {
  const cleaned = String(tagOrVersion || '')
    .trim()
    .replace(/^v(?=\d)/i, '');
  if (!cleaned || cleaned === '.' || cleaned === '..' || /[\\/\0]/.test(cleaned)) {
    throw new Error(`Invalid release version/tag: "${tagOrVersion}"`);
  }
  return cleaned;
}

export function sanitizeAssetFilename(filename) {
  const base = path.basename(String(filename || '').trim());
  if (!base || base === '.' || base === '..' || base.includes('\0')) {
    throw new Error(`Unsafe asset filename: "${filename}"`);
  }
  return base;
}

export function isManifestFilename(filename) {
  return MANIFEST_FILENAMES.has(String(filename || '').trim().toLowerCase());
}

export function compareVersionsDesc(a, b) {
  const normA = String(a || '').trim().replace(/^v/i, '');
  const normB = String(b || '').trim().replace(/^v/i, '');
  const [coreA, preA = ''] = normA.split('-', 2);
  const [coreB, preB = ''] = normB.split('-', 2);
  const partsA = coreA.split('.').map((n) => Number.parseInt(n, 10));
  const partsB = coreB.split('.').map((n) => Number.parseInt(n, 10));
  const len = Math.max(partsA.length, partsB.length);

  for (let i = 0; i < len; i += 1) {
    const numA = Number.isFinite(partsA[i]) ? partsA[i] : 0;
    const numB = Number.isFinite(partsB[i]) ? partsB[i] : 0;
    if (numA !== numB) {
      return numB - numA;
    }
  }

  if (preA !== preB) {
    if (!preA) return -1;
    if (!preB) return 1;
    return preB.localeCompare(preA);
  }
  return 0;
}

export function classifyAssetPlatform(filename) {
  const lower = String(filename || '').trim().toLowerCase();

  if (lower.endsWith('.apk')) {
    return { platform: 'android', format: 'APK', isPrimary: true };
  }
  if (lower.endsWith('.aab')) {
    return { platform: 'android', format: 'AAB', isPrimary: false };
  }
  if (lower.endsWith('.exe')) {
    return { platform: 'windows', format: 'EXE', isPrimary: true };
  }
  if (lower.endsWith('.msi')) {
    return { platform: 'windows', format: 'MSI', isPrimary: false };
  }
  if (lower.endsWith('.dmg')) {
    return { platform: 'macos', format: 'DMG', isPrimary: true };
  }
  if (lower.endsWith('.pkg')) {
    return { platform: 'macos', format: 'PKG', isPrimary: false };
  }
  if (
    (lower.includes('mac') || lower.includes('darwin') || lower.includes('osx')) &&
    (lower.endsWith('.zip') || lower.endsWith('.tar.gz') || lower.endsWith('.tgz'))
  ) {
    return {
      platform: 'macos',
      format: lower.endsWith('.zip') ? 'ZIP' : 'TAR.GZ',
      isPrimary: true,
    };
  }
  if (lower.endsWith('.ipa')) {
    return { platform: 'ios', format: 'IPA', isPrimary: true };
  }
  if (lower.endsWith('.appimage')) {
    return { platform: 'linux', format: 'AppImage', isPrimary: true };
  }
  if (lower.endsWith('.deb')) {
    return { platform: 'linux', format: 'DEB', isPrimary: false };
  }
  if (lower.endsWith('.rpm')) {
    return { platform: 'linux', format: 'RPM', isPrimary: false };
  }
  if (
    lower.endsWith('.tar.gz') ||
    lower.endsWith('.tgz') ||
    lower.endsWith('.tar.xz') ||
    lower.includes('linux')
  ) {
    return {
      platform: 'linux',
      format: lower.endsWith('.zip') ? 'ZIP' : 'TAR.GZ',
      isPrimary: true,
    };
  }
  if (lower.endsWith('.zip')) {
    if (lower.includes('win')) {
      return { platform: 'windows', format: 'ZIP', isPrimary: false };
    }
    if (lower.includes('android')) {
      return { platform: 'android', format: 'ZIP', isPrimary: false };
    }
  }
  return {
    platform: 'other',
    format: path.extname(lower).replace(/^\./, '').toUpperCase() || 'FILE',
    isPrimary: false,
  };
}

export function extractSha256FromDigest(digest) {
  if (typeof digest !== 'string') {
    return null;
  }
  const match = digest.trim().match(/^sha256:([a-f0-9]{64})$/i);
  return match ? match[1].toLowerCase() : null;
}

export function findSha256InManifest(manifestObj, filename) {
  if (!manifestObj || typeof manifestObj !== 'object' || !filename) {
    return null;
  }
  const platforms = manifestObj.platforms;
  if (!platforms || typeof platforms !== 'object') {
    return null;
  }

  const target = filename.trim().toLowerCase();
  for (const entry of Object.values(platforms)) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const primaryName = typeof entry.fileName === 'string' ? entry.fileName.trim().toLowerCase() : '';
    const primaryUrlName =
      typeof entry.downloadUrl === 'string'
        ? path.basename(entry.downloadUrl.split('?')[0]).toLowerCase()
        : '';
    if ((primaryName === target || primaryUrlName === target) && typeof entry.sha256 === 'string') {
      return entry.sha256.trim().toLowerCase();
    }

    const aabName = typeof entry.aabFileName === 'string' ? entry.aabFileName.trim().toLowerCase() : '';
    if (aabName === target && typeof entry.aabSha256 === 'string') {
      return entry.aabSha256.trim().toLowerCase();
    }

    const msiUrlName =
      typeof entry.msiUrl === 'string'
        ? path.basename(entry.msiUrl.split('?')[0]).toLowerCase()
        : '';
    const msiName = typeof entry.msiFileName === 'string' ? entry.msiFileName.trim().toLowerCase() : '';
    if ((msiUrlName === target || msiName === target) && typeof entry.msiSha256 === 'string') {
      return entry.msiSha256.trim().toLowerCase();
    }
  }
  return null;
}

export function resolveAssetExpectedSha256(asset, manifestObj) {
  return (
    extractSha256FromDigest(asset?.digest) ||
    findSha256InManifest(manifestObj, asset?.name || '') ||
    null
  );
}

export function findReleaseAssetByName(release, filename) {
  const assets = Array.isArray(release?.assets) ? release.assets : [];
  const target = String(filename || '').trim().toLowerCase();
  return assets.find((a) => String(a?.name || '').trim().toLowerCase() === target) || null;
}

export function pickManifestAssetFromRelease(release) {
  return (
    findReleaseAssetByName(release, 'version.json') ||
    findReleaseAssetByName(release, 'update.json') ||
    null
  );
}

export function buildReleaseRecord({
  release,
  version,
  manifest,
  assets,
  syncedAt,
}) {
  return {
    version,
    tagName: String(release?.tag_name || `v${version}`),
    name: String(release?.name || release?.tag_name || `v${version}`),
    prerelease: Boolean(release?.prerelease),
    publishedAt: String(release?.published_at || release?.created_at || syncedAt),
    releaseUrl: String(release?.html_url || ''),
    changelog: typeof release?.body === 'string' ? release.body.trim() : '',
    manifest: manifest ?? null,
    assets,
  };
}

export function mergeReleaseCatalog({ existingCatalog, syncedReleases, sourceRepo, syncedAt }) {
  const map = new Map();
  if (Array.isArray(existingCatalog?.releases)) {
    for (const rel of existingCatalog.releases) {
      if (rel && typeof rel.version === 'string' && rel.version) {
        map.set(rel.version, rel);
      }
    }
  }
  for (const rel of syncedReleases) {
    map.set(rel.version, rel);
  }

  const releases = Array.from(map.values()).sort((a, b) => {
    const cmp = compareVersionsDesc(a.version, b.version);
    if (cmp !== 0) return cmp;
    return String(b.publishedAt || '').localeCompare(String(a.publishedAt || ''));
  });

  return {
    schemaVersion: 1,
    sourceRepo,
    syncedAt,
    latestVersion: releases[0]?.version || null,
    releases,
  };
}

export function parseJsonManifestStrict(rawText, sourceLabel) {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (error) {
    throw new Error(`Invalid JSON in manifest (${sourceLabel}): ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Manifest (${sourceLabel}) must be a JSON object`);
  }
  return parsed;
}

function buildGitHubHeaders(url, token, accept) {
  const headers = {
    'User-Agent': 'nightcord-fan-release-sync/1.0',
  };
  if (accept) {
    headers.Accept = accept;
  }
  if (token) {
    try {
      const host = new URL(url).hostname.toLowerCase();
      if (host === 'api.github.com' || host === 'github.com' || host === 'raw.githubusercontent.com') {
        headers.Authorization = `Bearer ${token}`;
      }
    } catch {
    }
  }
  return headers;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchWithRetry(
  url,
  {
    fetchImpl = fetch,
    token = '',
    accept = '',
    maxRetries = DEFAULT_MAX_RETRIES,
    retryBaseMs = DEFAULT_RETRY_BASE_MS,
    label = url,
    logger = console,
  } = {}
) {
  let lastError = null;
  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    try {
      const response = await fetchImpl(url, {
        headers: buildGitHubHeaders(url, token, accept),
        redirect: 'follow',
      });
      if (response.ok) {
        return response;
      }

      const retryable = response.status === 429 || response.status >= 500;
      const bodyPreview = await response.text().catch(() => '');
      const error = new Error(
        `HTTP ${response.status} ${response.statusText} for ${label}${bodyPreview ? `: ${bodyPreview.slice(0, 220)}` : ''}`
      );
      error.status = response.status;
      if (!retryable || attempt >= maxRetries) {
        throw error;
      }
      lastError = error;

      const retryAfterSec = Number(response.headers.get('retry-after'));
      const waitMs =
        Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? Math.min(retryAfterSec * 1000, 15000)
          : retryBaseMs * Math.pow(2, attempt - 1);
      logger.warn?.(
        `[retry ${attempt}/${maxRetries}] ${label} failed with HTTP ${response.status}; waiting ${waitMs}ms...`
      );
      await sleep(waitMs);
    } catch (err) {
      lastError = err;
      if (err && typeof err.status === 'number' && err.status >= 400 && err.status < 500 && err.status !== 429) {
        throw err;
      }
      if (attempt >= maxRetries) {
        throw err;
      }
      const waitMs = retryBaseMs * Math.pow(2, attempt - 1);
      logger.warn?.(
        `[retry ${attempt}/${maxRetries}] ${label} error: ${err instanceof Error ? err.message : String(err)}; waiting ${waitMs}ms...`
      );
      await sleep(waitMs);
    }
  }
  throw lastError || new Error(`Failed fetching ${label}`);
}

export async function computeFileSha256AndSize(filePath) {
  const hash = createHash('sha256');
  let size = 0;
  const fh = await fs.open(filePath, 'r');
  try {
    const buf = Buffer.allocUnsafe(64 * 1024);
    while (true) {
      const { bytesRead } = await fh.read(buf, 0, buf.length, null);
      if (bytesRead === 0) {
        break;
      }
      const chunk = buf.subarray(0, bytesRead);
      hash.update(chunk);
      size += bytesRead;
    }
  } finally {
    await fh.close();
  }
  return {
    sha256: hash.digest('hex').toLowerCase(),
    size,
  };
}

export async function isExistingFileValid(filePath, expectedSize, expectedSha256) {
  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) {
      return { valid: false, reason: 'not-a-file' };
    }
    if (typeof expectedSize === 'number' && expectedSize > 0 && stat.size !== expectedSize) {
      return {
        valid: false,
        reason: `size mismatch (local=${stat.size}, expected=${expectedSize})`,
      };
    }
    const actual = await computeFileSha256AndSize(filePath);
    if (expectedSha256 && actual.sha256 !== expectedSha256.toLowerCase()) {
      return {
        valid: false,
        reason: `sha256 mismatch (local=${actual.sha256}, expected=${expectedSha256})`,
      };
    }
    return {
      valid: true,
      size: actual.size,
      sha256: actual.sha256,
    };
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return { valid: false, reason: 'missing' };
    }
    return { valid: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

export async function downloadAndVerifyToFile({
  url,
  destPath,
  expectedSize = 0,
  expectedSha256 = null,
  fetchImpl = fetch,
  token = '',
  maxRetries = DEFAULT_MAX_RETRIES,
  retryBaseMs = DEFAULT_RETRY_BASE_MS,
  logger = console,
}) {
  await fs.mkdir(path.dirname(destPath), { recursive: true });
  let lastError = null;

  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    try {
      const response = await fetchWithRetry(url, {
        fetchImpl,
        token,
        accept: 'application/octet-stream',
        maxRetries: 1,
        retryBaseMs,
        label: path.basename(destPath),
        logger,
      });

      if (!response.body) {
        throw new Error(`Empty response body downloading ${url}`);
      }

      const hash = createHash('sha256');
      let byteCount = 0;

      const nodeReadable = Readable.fromWeb(response.body);
      nodeReadable.on('data', (chunk) => {
        hash.update(chunk);
        byteCount += chunk.length;
      });

      const writeStream = createWriteStream(destPath);
      await pipeline(nodeReadable, writeStream);

      if (expectedSize > 0 && byteCount !== expectedSize) {
        throw new Error(
          `Byte size mismatch for ${path.basename(destPath)}: got ${byteCount}, expected ${expectedSize}`
        );
      }

      const actualSha256 = hash.digest('hex').toLowerCase();
      if (expectedSha256 && actualSha256 !== expectedSha256.toLowerCase()) {
        throw new Error(
          `SHA-256 mismatch for ${path.basename(destPath)}: got ${actualSha256}, expected ${expectedSha256}`
        );
      }

      return {
        size: byteCount,
        sha256: actualSha256,
      };
    } catch (err) {
      lastError = err;
      await fs.rm(destPath, { force: true }).catch(() => {});
      if (err && typeof err.status === 'number' && err.status >= 400 && err.status < 500 && err.status !== 429) {
        throw err;
      }
      if (attempt >= maxRetries) {
        throw err;
      }
      const waitMs = retryBaseMs * Math.pow(2, attempt - 1);
      logger.warn?.(
        `[download retry ${attempt}/${maxRetries}] ${path.basename(destPath)} failed: ${
          err instanceof Error ? err.message : String(err)
        }; waiting ${waitMs}ms...`
      );
      await sleep(waitMs);
    }
  }

  throw lastError || new Error(`Failed downloading ${destPath}`);
}

async function readManifestFromResponse(res, { expectedSize = 0, expectedSha256 = null, sourceLabel }) {
  const rawBuffer = Buffer.from(await res.arrayBuffer());
  if (rawBuffer.length === 0) {
    throw new Error(`Empty manifest response from ${sourceLabel}`);
  }
  if (expectedSize > 0 && rawBuffer.length !== expectedSize) {
    throw new Error(
      `Byte size mismatch for ${sourceLabel}: got ${rawBuffer.length}, expected ${expectedSize}`
    );
  }
  const actualSha256 = createHash('sha256').update(rawBuffer).digest('hex').toLowerCase();
  if (expectedSha256 && actualSha256 !== expectedSha256.toLowerCase()) {
    throw new Error(
      `SHA-256 mismatch for ${sourceLabel}: got ${actualSha256}, expected ${expectedSha256}`
    );
  }
  const rawText = rawBuffer.toString('utf8');
  const parsed = parseJsonManifestStrict(rawText, sourceLabel);
  return {
    rawBuffer,
    rawText,
    parsed,
    sha256: actualSha256,
    source: sourceLabel,
  };
}

async function fetchNamedManifestFile({
  repo,
  filename,
  release,
  branch,
  preferBranch = false,
  allowRepoFallback = true,
  fetchImpl,
  token,
  maxRetries,
  retryBaseMs,
  logger,
}) {
  const tryAsset = async () => {
    const asset = findReleaseAssetByName(release, filename);
    if (!asset?.browser_download_url) {
      return null;
    }
    const res = await fetchWithRetry(asset.browser_download_url, {
      fetchImpl,
      token,
      accept: 'application/json',
      maxRetries,
      retryBaseMs,
      label: `${release.tag_name}/${asset.name}`,
      logger,
    });
    return readManifestFromResponse(res, {
      expectedSize: Number(asset.size) || 0,
      expectedSha256: extractSha256FromDigest(asset.digest),
      sourceLabel: `${release.tag_name} asset (${asset.name})`,
    });
  };

  const tryBranches = async () => {
    if (!allowRepoFallback && !branch) {
      return null;
    }
    const candidates = preferBranch
      ? [branch, release?.tag_name, release?.target_commitish, 'main']
      : [release?.tag_name, release?.target_commitish, 'main'];
    const refs = Array.from(new Set(candidates.map((r) => String(r || '').trim()).filter(Boolean)));

    for (const ref of refs) {
      const rawUrl = `https://raw.githubusercontent.com/${repo}/${encodeURIComponent(ref)}/${filename}`;
      try {
        const res = await fetchWithRetry(rawUrl, {
          fetchImpl,
          token,
          accept: 'application/json',
          maxRetries: 1,
          retryBaseMs,
          label: `${ref}/${filename}`,
          logger,
        });
        return await readManifestFromResponse(res, {
          sourceLabel: `${ref} branch (${filename})`,
        });
      } catch (err) {
        if (err && err.status === 404) {
          continue;
        }
        throw err;
      }
    }
    return null;
  };

  if (preferBranch) {
    return (await tryBranches()) || (await tryAsset());
  }
  return (await tryAsset()) || (await tryBranches());
}

async function resolveManifestsForRelease({
  repo,
  release,
  branch,
  allowRepoFallback,
  requireUpdateJson,
  fetchImpl,
  token,
  maxRetries,
  retryBaseMs,
  logger,
}) {
  const preferBranch = Boolean(branch);

  const [directVersionRes, updateRes] = await Promise.all([
    fetchNamedManifestFile({
      repo,
      filename: 'version.json',
      release,
      branch,
      preferBranch,
      allowRepoFallback,
      fetchImpl,
      token,
      maxRetries,
      retryBaseMs,
      logger,
    }),
    fetchNamedManifestFile({
      repo,
      filename: 'update.json',
      release,
      branch,
      preferBranch,
      allowRepoFallback,
      fetchImpl,
      token,
      maxRetries,
      retryBaseMs,
      logger,
    }),
  ]);

  if (requireUpdateJson && !updateRes) {
    throw new Error(
      `Could not locate update.json for release ${release.tag_name}${branch ? ` or branch "${branch}"` : ''}`
    );
  }

  let versionRes = directVersionRes;
  let versionFallbackUsed = false;
  if (!versionRes && updateRes) {
    versionRes = {
      ...updateRes,
      source: `${updateRes.source} (fallback for version.json)`,
    };
    versionFallbackUsed = true;
  }

  return {
    versionRes,
    updateRes,
    versionFallbackUsed,
    parsed: versionRes?.parsed || updateRes?.parsed || null,
  };
}

async function readJsonIfExists(filePath) {
  try {
    const text = await fs.readFile(filePath, 'utf8');
    return JSON.parse(text);
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return null;
    }
    throw err;
  }
}

async function writeBufferIfChanged(targetPath, nextBuffer, { label, logger }) {
  const rootWebsiteVersionPath = path.resolve(process.cwd(), 'version.json');
  if (path.resolve(targetPath) === rootWebsiteVersionPath) {
    throw new Error(`Refusing to overwrite website root version.json (${targetPath})`);
  }

  const existingBuffer = await fs.readFile(targetPath).catch((err) => {
    if (err && err.code === 'ENOENT') {
      return null;
    }
    throw err;
  });

  if (existingBuffer && Buffer.compare(existingBuffer, nextBuffer) === 0) {
    logger.log(`[skip] ${label} already up to date (${nextBuffer.length} bytes)`);
    return false;
  }

  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  const tmpFile = `${targetPath}.tmp-${process.pid}-${Date.now()}`;
  try {
    await fs.writeFile(tmpFile, nextBuffer);
    await fs.rename(tmpFile, targetPath);
  } catch (err) {
    await fs.rm(tmpFile, { force: true }).catch(() => {});
    throw err;
  }
  logger.log(`[write] Updated ${label} (${nextBuffer.length} bytes)`);
  return true;
}

export async function syncSoftwareReleases(userOptions = {}, deps = {}) {
  const options = {
    repo: DEFAULT_SOURCE_REPO,
    outDir: DEFAULT_OUT_DIR,
    versionFilter: '',
    branch: '',
    maxRetries: DEFAULT_MAX_RETRIES,
    force: false,
    latestOnly: false,
    dryRun: false,
    ...userOptions,
  };
  const fetchImpl = deps.fetchImpl || fetch;
  const logger = deps.logger || console;
  const retryBaseMs = deps.retryBaseMs ?? DEFAULT_RETRY_BASE_MS;
  const token = deps.token ?? process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN ?? '';
  const syncedAt = deps.nowIso || new Date().toISOString();

  logger.log(`[sync] Source repo: ${options.repo}`);
  if (options.branch) {
    logger.log(`[sync] Source branch override: ${options.branch}`);
  }
  logger.log(`[sync] Target directory: ${options.outDir}`);

  const releasesUrl = `https://api.github.com/repos/${options.repo}/releases?per_page=100`;
  const listRes = await fetchWithRetry(releasesUrl, {
    fetchImpl,
    token,
    accept: 'application/vnd.github+json',
    maxRetries: options.maxRetries,
    retryBaseMs,
    label: `${options.repo} releases`,
    logger,
  });
  const allReleasesRaw = await listRes.json();
  if (!Array.isArray(allReleasesRaw)) {
    throw new Error(`Unexpected GitHub releases API response for ${options.repo}`);
  }

  let targetReleases = allReleasesRaw
    .filter((rel) => rel && !rel.draft && rel.tag_name)
    .sort((a, b) => {
      const cmp = compareVersionsDesc(a.tag_name, b.tag_name);
      if (cmp !== 0) return cmp;
      return String(b.published_at || '').localeCompare(String(a.published_at || ''));
    });

  if (options.versionFilter) {
    const normalizedFilter = normalizeVersionDir(options.versionFilter);
    targetReleases = targetReleases.filter(
      (rel) =>
        rel.tag_name === options.versionFilter ||
        normalizeVersionDir(rel.tag_name) === normalizedFilter
    );
    if (targetReleases.length === 0) {
      throw new Error(`Release "${options.versionFilter}" not found in ${options.repo}`);
    }
  } else if (options.latestOnly && targetReleases.length > 0) {
    targetReleases = [targetReleases[0]];
  }

  if (targetReleases.length === 0) {
    throw new Error(`No published releases found in ${options.repo}`);
  }

  const latestRelease = targetReleases[0];
  const latestVersion = normalizeVersionDir(latestRelease.tag_name);
  const releasesDir = path.join(options.outDir, 'releases');
  const catalogPath = path.join(releasesDir, 'catalog.json');
  const versionManifestPath = path.join(options.outDir, 'version.json');
  const updateManifestPath = path.join(options.outDir, 'update.json');
  const stagingRoot = path.join(options.outDir, `.sync-staging-${process.pid}-${Date.now()}`);

  const existingCatalog = await readJsonIfExists(catalogPath);
  let latestVersionRes = null;
  let latestUpdateRes = null;

  const summary = {
    latestVersion,
    releasesProcessed: 0,
    downloadedFiles: [],
    skippedFiles: [],
    manifestUpdated: false,
    versionJsonUpdated: false,
    updateJsonUpdated: false,
    dryRun: options.dryRun,
  };

  const stagedPromotions = [];
  const syncedReleaseRecords = [];

  try {
    for (let idx = 0; idx < targetReleases.length; idx += 1) {
      const release = targetReleases[idx];
      const version = normalizeVersionDir(release.tag_name);
      const isLatest = idx === 0 && (!options.versionFilter || targetReleases.length === 1);
      logger.log(`[release] Processing ${release.tag_name} -> /app/releases/${version}/`);

      const resolvedManifests = await resolveManifestsForRelease({
        repo: options.repo,
        release,
        branch: idx === 0 ? options.branch : '',
        allowRepoFallback: idx === 0,
        requireUpdateJson: idx === 0,
        fetchImpl,
        token,
        maxRetries: options.maxRetries,
        retryBaseMs,
        logger,
      });

      if (idx === 0) {
        if (!resolvedManifests.versionRes || !resolvedManifests.updateRes) {
          throw new Error(
            `Could not locate required software manifests (version.json & update.json) for latest release ${release.tag_name}`
          );
        }
        latestVersionRes = resolvedManifests.versionRes;
        latestUpdateRes = resolvedManifests.updateRes;
        logger.log(`[manifest] update.json resolved from ${latestUpdateRes.source}`);
        logger.log(`[manifest] version.json resolved from ${latestVersionRes.source}`);
      }

      const rawAssets = Array.isArray(release.assets) ? release.assets : [];
      const downloadableAssets = rawAssets.filter(
        (asset) => asset && asset.name && !isManifestFilename(asset.name)
      );

      const assetRecords = [];
      for (const asset of downloadableAssets) {
        const filename = sanitizeAssetFilename(asset.name);
        const destPath = path.join(releasesDir, version, filename);
        const stagedPath = path.join(stagingRoot, version, filename);
        const expectedSize = Number(asset.size) || 0;
        const expectedSha256 =
          resolveAssetExpectedSha256(asset, resolvedManifests.versionRes?.parsed) ||
          resolveAssetExpectedSha256(asset, resolvedManifests.updateRes?.parsed);
        const classification = classifyAssetPlatform(filename);

        if (expectedSize > CLOUDFLARE_PAGES_FILE_LIMIT_BYTES) {
          logger.warn?.(
            `[warn] ${filename} is ${(expectedSize / (1024 * 1024)).toFixed(2)} MiB (exceeds Cloudflare Pages 25 MiB per-file limit)`
          );
        }

        const existingCheck = !options.force
          ? await isExistingFileValid(destPath, expectedSize, expectedSha256)
          : { valid: false, reason: 'forced' };

        let verifiedSize;
        let verifiedSha256;

        if (existingCheck.valid) {
          logger.log(`  [skip] ${version}/${filename} (${existingCheck.size} bytes, sha256 verified)`);
          verifiedSize = existingCheck.size;
          verifiedSha256 = existingCheck.sha256;
          summary.skippedFiles.push(`${version}/${filename}`);
        } else if (options.dryRun) {
          logger.log(`  [dry-run download] ${version}/${filename} (${expectedSize} bytes; reason: ${existingCheck.reason})`);
          verifiedSize = expectedSize;
          verifiedSha256 = expectedSha256 || '';
          summary.downloadedFiles.push(`${version}/${filename}`);
        } else {
          logger.log(`  [download] ${version}/${filename} (${expectedSize} bytes; ${existingCheck.reason})`);
          const dlRes = await downloadAndVerifyToFile({
            url: asset.browser_download_url,
            destPath: stagedPath,
            expectedSize,
            expectedSha256,
            fetchImpl,
            token,
            maxRetries: options.maxRetries,
            retryBaseMs,
            logger,
          });
          verifiedSize = dlRes.size;
          verifiedSha256 = dlRes.sha256;
          stagedPromotions.push({ from: stagedPath, to: destPath });
          summary.downloadedFiles.push(`${version}/${filename}`);
          logger.log(`  [verified] ${version}/${filename} sha256=${verifiedSha256}`);
        }

        assetRecords.push({
          name: filename,
          path: `/app/releases/${version}/${encodeURIComponent(filename)}`,
          size: verifiedSize,
          sha256: verifiedSha256,
          platform: classification.platform,
          format: classification.format,
          isPrimary: classification.isPrimary,
        });
      }

      syncedReleaseRecords.push(
        buildReleaseRecord({
          release,
          version,
          manifest: resolvedManifests.parsed,
          assets: assetRecords,
          syncedAt,
        })
      );
      summary.releasesProcessed += 1;

      if (isLatest) {
        logger.log(`[release] Latest release ${version} staged/verified with ${assetRecords.length} asset(s)`);
      }
    }

    if (options.dryRun) {
      logger.log('[dry-run] All checks succeeded. No files written.');
      return summary;
    }

    await fs.mkdir(releasesDir, { recursive: true });

    for (const moveItem of stagedPromotions) {
      await fs.mkdir(path.dirname(moveItem.to), { recursive: true });
      const tmpInTarget = `${moveItem.to}.tmp-${process.pid}`;
      await fs.copyFile(moveItem.from, tmpInTarget);
      await fs.rename(tmpInTarget, moveItem.to);
    }

    const existingDirs = new Set();
    const releaseEntries = await fs.readdir(releasesDir, { withFileTypes: true }).catch(() => []);
    for (const entry of releaseEntries) {
      if (entry.isDirectory()) {
        existingDirs.add(entry.name);
      }
    }

    const filteredExistingCatalog = existingCatalog
      ? {
          ...existingCatalog,
          releases: Array.isArray(existingCatalog.releases)
            ? existingCatalog.releases.filter((r) => r?.version && existingDirs.has(r.version))
            : [],
        }
      : null;

    const mergedCatalog = mergeReleaseCatalog({
      existingCatalog: filteredExistingCatalog,
      syncedReleases: syncedReleaseRecords,
      sourceRepo: options.repo,
      syncedAt,
    });

    const shouldUpdateAppManifests =
      Boolean(options.branch) ||
      !options.versionFilter ||
      normalizeVersionDir(options.versionFilter) === mergedCatalog.latestVersion;

    if (shouldUpdateAppManifests) {
      if (latestVersionRes?.rawBuffer) {
        summary.versionJsonUpdated = await writeBufferIfChanged(
          versionManifestPath,
          latestVersionRes.rawBuffer,
          {
            label: path.relative(process.cwd(), versionManifestPath),
            logger,
          }
        );
      }
      if (latestUpdateRes?.rawBuffer) {
        summary.updateJsonUpdated = await writeBufferIfChanged(
          updateManifestPath,
          latestUpdateRes.rawBuffer,
          {
            label: path.relative(process.cwd(), updateManifestPath),
            logger,
          }
        );
      }
      summary.manifestUpdated = summary.versionJsonUpdated || summary.updateJsonUpdated;
    }

    const existingCatalogComparable = existingCatalog
      ? { ...existingCatalog, syncedAt: '' }
      : null;
    const nextCatalogComparable = { ...mergedCatalog, syncedAt: '' };
    if (JSON.stringify(existingCatalogComparable) !== JSON.stringify(nextCatalogComparable)) {
      const tmpCatalog = `${catalogPath}.tmp-${process.pid}`;
      await fs.writeFile(tmpCatalog, `${JSON.stringify(mergedCatalog, null, 2)}\n`, 'utf8');
      await fs.rename(tmpCatalog, catalogPath);
      logger.log(`[write] Updated ${path.relative(process.cwd(), catalogPath)}`);
    } else {
      logger.log(`[skip] ${path.relative(process.cwd(), catalogPath)} unchanged`);
    }

    return summary;
  } finally {
    await fs.rm(stagingRoot, { recursive: true, force: true }).catch(() => {});
  }
}

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectExecution) {
  const args = parseCliArgs(process.argv.slice(2));
  if (args.help) {
    console.log(
      [
        'Usage: node scripts/sync-software-release.mjs [options]',
        '',
        'Options:',
        '  --repo <owner/repo>     Source GitHub repository (default: esahhk/nightcord-software)',
        '  --out-dir <path>        Destination directory (default: public/app)',
        '  --version <tag>         Sync only a specific release tag (e.g. v2.7.6)',
        '  --branch <ref>          Prefer pulling version.json & update.json from a specific branch',
        '  --latest-only           Only check/sync the latest release',
        '  --max-retries <n>       Download retry attempts (default: 3)',
        '  --force                 Re-download and re-verify existing files',
        '  --dry-run               Check without writing files',
      ].join('\n')
    );
    process.exit(0);
  }

  syncSoftwareReleases(args)
    .then((summary) => {
      console.log(
        `[done] Synced ${summary.releasesProcessed} release(s), downloaded=${summary.downloadedFiles.length}, skipped=${summary.skippedFiles.length}, versionJsonUpdated=${summary.versionJsonUpdated}, updateJsonUpdated=${summary.updateJsonUpdated}, latest=${summary.latestVersion}`
      );
    })
    .catch((error) => {
      console.error(`[error] Sync failed: ${error instanceof Error ? error.stack || error.message : String(error)}`);
      process.exit(1);
    });
}
