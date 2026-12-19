export type SoftwarePlatformId = 'android' | 'windows' | 'macos' | 'linux' | 'ios';
export type DownloadSourceMode = 'primary' | 'github';

export const PRIMARY_DOWNLOAD_ORIGIN = 'https://download.esahhk.xyz';
export const DEFAULT_UPSTREAM_REPO = 'esahhk/nightcord-software';

export const STRICT_PLATFORM_ORDER: readonly SoftwarePlatformId[] = [
  'android',
  'windows',
  'macos',
  'linux',
  'ios',
] as const;

export interface ResolvedAssetDownloadUrls {
  primaryUrl: string;
  githubUrl: string;
}

export interface UpstreamPlatformManifestEntry {
  latestVersion?: string;
  minimumVersion?: string;
  forceUpdate?: boolean;
  changelog?: string;
  releaseUrl?: string;
  downloadUrl?: string;
  sha256?: string;
  size?: number;
  fileName?: string;
  aabFileName?: string;
  aabSha256?: string;
  msiUrl?: string;
  msiSha256?: string;
  msiSize?: number;
  appStoreUrl?: string;
  publishedAt?: string;
}

export interface SoftwareVersionManifest {
  schemaVersion?: number;
  updatedAt?: string;
  platforms?: Record<string, UpstreamPlatformManifestEntry>;
}

export interface SyncedReleaseAsset {
  name: string;
  path: string;
  size: number;
  sha256: string;
  platform: SoftwarePlatformId | 'other';
  format: string;
  isPrimary: boolean;
}

export interface SyncedReleaseEntry {
  version: string;
  tagName: string;
  name: string;
  prerelease: boolean;
  publishedAt: string;
  releaseUrl: string;
  changelog: string;
  manifest: SoftwareVersionManifest | null;
  assets: SyncedReleaseAsset[];
}

export interface SoftwareReleaseCatalog {
  schemaVersion: number;
  sourceRepo: string;
  syncedAt: string;
  latestVersion: string | null;
  releases: SyncedReleaseEntry[];
}

export interface PlatformDownloadGroup {
  platform: SoftwarePlatformId;
  isDetected: boolean;
  assets: SyncedReleaseAsset[];
  minimumVersion?: string;
  forceUpdate?: boolean;
}

export interface LoadedSoftwareData {
  catalog: SoftwareReleaseCatalog;
  latestManifest: SoftwareVersionManifest | null;
}

export interface NavigatorPlatformInput {
  userAgent?: string;
  platform?: string;
  maxTouchPoints?: number;
  userAgentDataPlatform?: string;
}

function extractGithubRepoFromReleaseUrl(releaseUrl: string | undefined): string | null {
  if (!releaseUrl) return null;
  const match = releaseUrl.match(/^https?:\/\/github\.com\/([^/\s]+\/[^/\s]+?)(?:\/|$)/i);
  return match ? match[1] : null;
}

function findManifestGithubDownloadUrl(
  manifest: SoftwareVersionManifest | null | undefined,
  filename: string
): string | null {
  const platforms = manifest?.platforms;
  if (!platforms) return null;
  const target = filename.trim().toLowerCase();
  const entries = Object.values(platforms);
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (!entry) continue;
    if (entry.downloadUrl) {
      const urlName = deriveFilenameFromUrl(entry.downloadUrl, '').toLowerCase();
      const entryFile = (entry.fileName || '').trim().toLowerCase();
      if (urlName === target || entryFile === target) {
        return entry.downloadUrl;
      }
    }
    if (entry.msiUrl) {
      const msiName = deriveFilenameFromUrl(entry.msiUrl, '').toLowerCase();
      if (msiName === target) {
        return entry.msiUrl;
      }
    }
  }
  return null;
}

export function resolveAssetDownloadUrls(
  release: Pick<SyncedReleaseEntry, 'version' | 'tagName' | 'releaseUrl' | 'manifest'>,
  asset: Pick<SyncedReleaseAsset, 'name' | 'path'>,
  sourceRepo: string = DEFAULT_UPSTREAM_REPO,
  fallbackManifest: SoftwareVersionManifest | null = null
): ResolvedAssetDownloadUrls {
  const cleanVersion = String(release.version || '').trim().replace(/^v(?=\d)/i, '');
  const filename = String(asset.name || '').trim();
  const encodedFile = encodeURIComponent(filename);
  const encodedVersion = encodeURIComponent(cleanVersion);

  const primaryUrl = cleanVersion && filename
    ? `${PRIMARY_DOWNLOAD_ORIGIN}/app/releases/${encodedVersion}/${encodedFile}`
    : `${PRIMARY_DOWNLOAD_ORIGIN}${asset.path.startsWith('/') ? asset.path : `/${asset.path}`}`;

  const manifestUrl =
    findManifestGithubDownloadUrl(release.manifest, filename) ||
    findManifestGithubDownloadUrl(fallbackManifest, filename);
  if (manifestUrl) {
    return { primaryUrl, githubUrl: manifestUrl };
  }

  const repo =
    extractGithubRepoFromReleaseUrl(release.releaseUrl) ||
    (sourceRepo && sourceRepo.trim()) ||
    DEFAULT_UPSTREAM_REPO;
  const tag = String(release.tagName || (cleanVersion ? `v${cleanVersion}` : '')).trim();
  const githubUrl = `https://github.com/${repo}/releases/download/${encodeURIComponent(tag)}/${encodedFile}`;

  return {
    primaryUrl,
    githubUrl,
  };
}

export function detectUserPlatform(
  input: NavigatorPlatformInput
): SoftwarePlatformId | 'unknown' {
  const uaData = (input.userAgentDataPlatform || '').trim().toLowerCase();
  const ua = (input.userAgent || '').trim().toLowerCase();
  const plat = (input.platform || '').trim().toLowerCase();
  const maxTouchPoints = Number(input.maxTouchPoints || 0);

  if (uaData === 'android' || ua.includes('android')) {
    return 'android';
  }
  if (
    uaData === 'ios' ||
    /iphone|ipad|ipod/.test(ua) ||
    (plat === 'macintel' && maxTouchPoints > 1)
  ) {
    return 'ios';
  }
  if (uaData === 'windows' || ua.includes('windows') || plat.startsWith('win')) {
    return 'windows';
  }
  if (
    uaData === 'macos' ||
    ua.includes('mac os x') ||
    ua.includes('macintosh') ||
    plat.startsWith('mac')
  ) {
    return 'macos';
  }
  if (
    uaData === 'linux' ||
    ua.includes('linux') ||
    ua.includes('x11') ||
    plat.includes('linux')
  ) {
    return 'linux';
  }
  return 'unknown';
}

export function formatBinarySize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb >= 100 ? kb.toFixed(0) : kb.toFixed(1)} KB`;
  }
  const mb = kb / 1024;
  if (mb < 1024) {
    return `${mb.toFixed(2)} MB`;
  }
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

export function formatReleaseDateLabel(isoString: string, locale: 'zh' | 'ja' | 'en'): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString || '';
  }
  const loc = locale === 'zh' ? 'zh-CN' : locale === 'ja' ? 'ja-JP' : 'en-US';
  return new Intl.DateTimeFormat(loc, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

function getAssetSortScore(platform: SoftwarePlatformId, asset: SyncedReleaseAsset): number {
  const upperFormat = asset.format.toUpperCase();
  if (platform === 'android') {
    if (upperFormat === 'APK') return 0;
    if (upperFormat === 'AAB') return 2;
    return asset.isPrimary ? 1 : 3;
  }
  if (platform === 'windows') {
    if (upperFormat === 'EXE') return 0;
    if (upperFormat === 'MSI') return 1;
    return asset.isPrimary ? 2 : 3;
  }
  if (platform === 'macos') {
    if (upperFormat === 'DMG') return 0;
    if (upperFormat === 'PKG') return 1;
    return asset.isPrimary ? 2 : 3;
  }
  if (platform === 'linux') {
    if (upperFormat === 'APPIMAGE') return 0;
    if (upperFormat === 'DEB') return 1;
    if (upperFormat === 'TAR.GZ') return 2;
    return asset.isPrimary ? 3 : 4;
  }
  if (platform === 'ios') {
    if (upperFormat === 'IPA') return 0;
    return asset.isPrimary ? 1 : 2;
  }
  return asset.isPrimary ? 0 : 1;
}

export function buildPlatformDownloadGroups(
  release: SyncedReleaseEntry,
  detectedPlatform: SoftwarePlatformId | 'unknown',
  fallbackManifest: SoftwareVersionManifest | null = null
): PlatformDownloadGroup[] {
  const manifestPlatforms = release.manifest?.platforms || fallbackManifest?.platforms || {};

  return STRICT_PLATFORM_ORDER.map((platformId) => {
    const assets = release.assets
      .filter((asset) => asset.platform === platformId)
      .slice()
      .sort((a, b) => {
        const scoreDiff = getAssetSortScore(platformId, a) - getAssetSortScore(platformId, b);
        if (scoreDiff !== 0) {
          return scoreDiff;
        }
        return a.name.localeCompare(b.name);
      });

    const meta = manifestPlatforms[platformId];
    return {
      platform: platformId,
      isDetected: detectedPlatform !== 'unknown' && platformId === detectedPlatform,
      assets,
      minimumVersion: meta?.minimumVersion,
      forceUpdate: meta?.forceUpdate,
    };
  });
}

export function resolveReleaseNotes(
  release: SyncedReleaseEntry,
  fallbackManifest: SoftwareVersionManifest | null = null
): string {
  const body = (release.changelog || '').trim();
  const isOnlyCompareUrl = /^\*\*Full Changelog\*\*:\s*https?:\/\/\S+$/i.test(body);
  const manifestSource = release.manifest || fallbackManifest;
  const manifestNotes: string[] = [];

  if (manifestSource?.platforms) {
    const seen = new Set<string>();
    for (const entry of Object.values(manifestSource.platforms)) {
      const note = typeof entry?.changelog === 'string' ? entry.changelog.trim() : '';
      if (note && !seen.has(note)) {
        seen.add(note);
        manifestNotes.push(note);
      }
    }
  }

  if (body && !isOnlyCompareUrl) {
    return body;
  }
  if (manifestNotes.length > 0) {
    return manifestNotes.join('\n');
  }
  return body;
}

function deriveFilenameFromUrl(url: string | undefined, fallbackName: string): string {
  if (!url) {
    return fallbackName;
  }
  const clean = url.split('?')[0];
  const parts = clean.split('/');
  return parts[parts.length - 1] || fallbackName;
}

export function buildCatalogFallbackFromManifest(
  manifest: SoftwareVersionManifest
): SoftwareReleaseCatalog {
  const platforms = manifest.platforms || {};
  let version = '0.0.0';
  let publishedAt = manifest.updatedAt || '';
  let releaseUrl = '';
  let changelog = '';
  const assets: SyncedReleaseAsset[] = [];

  for (const [platformKey, entry] of Object.entries(platforms)) {
    if (!entry) continue;
    if (entry.latestVersion && version === '0.0.0') {
      version = entry.latestVersion.replace(/^v(?=\d)/i, '');
    }
    if (!publishedAt && entry.publishedAt) {
      publishedAt = entry.publishedAt;
    }
    if (!releaseUrl && entry.releaseUrl) {
      releaseUrl = entry.releaseUrl;
    }
    if (!changelog && entry.changelog) {
      changelog = entry.changelog;
    }
    const verDir = (entry.latestVersion || version).replace(/^v(?=\d)/i, '');
    const mappedPlatform: SoftwarePlatformId | 'other' = STRICT_PLATFORM_ORDER.includes(
      platformKey as SoftwarePlatformId
    )
      ? (platformKey as SoftwarePlatformId)
      : 'other';

    if (entry.fileName || entry.downloadUrl) {
      const name = entry.fileName || deriveFilenameFromUrl(entry.downloadUrl, platformKey);
      const ext = name.split('.').pop()?.toUpperCase() || 'FILE';
      assets.push({
        name,
        path: `/app/releases/${verDir}/${encodeURIComponent(name)}`,
        size: Number(entry.size) || 0,
        sha256: entry.sha256 || '',
        platform: mappedPlatform,
        format: name.toLowerCase().endsWith('.tar.gz') ? 'TAR.GZ' : ext,
        isPrimary: true,
      });
    }
    if (entry.aabFileName) {
      assets.push({
        name: entry.aabFileName,
        path: `/app/releases/${verDir}/${encodeURIComponent(entry.aabFileName)}`,
        size: 0,
        sha256: entry.aabSha256 || '',
        platform: 'android',
        format: 'AAB',
        isPrimary: false,
      });
    }
    if (entry.msiUrl) {
      const name = deriveFilenameFromUrl(entry.msiUrl, `Nightcord-${verDir}.msi`);
      assets.push({
        name,
        path: `/app/releases/${verDir}/${encodeURIComponent(name)}`,
        size: Number(entry.msiSize) || 0,
        sha256: entry.msiSha256 || '',
        platform: 'windows',
        format: 'MSI',
        isPrimary: false,
      });
    }
  }

  return {
    schemaVersion: 1,
    sourceRepo: 'esahhk/nightcord-software',
    syncedAt: manifest.updatedAt || '',
    latestVersion: version,
    releases: [
      {
        version,
        tagName: `v${version}`,
        name: `Nightcord v${version}`,
        prerelease: false,
        publishedAt,
        releaseUrl,
        changelog,
        manifest,
        assets,
      },
    ],
  };
}

async function tryParseJson<T>(res: Response): Promise<T | null> {
  if (!res.ok) {
    return null;
  }
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) {
    return null;
  }
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function loadSyncedSoftwareData(
  fetchImpl: typeof fetch = fetch
): Promise<LoadedSoftwareData> {
  const [manifestRes, catalogRes] = await Promise.all([
    fetchImpl('/app/version.json', { cache: 'no-store' }),
    fetchImpl('/app/releases/catalog.json', { cache: 'no-store' }),
  ]);

  const [latestManifest, parsedCatalog] = await Promise.all([
    tryParseJson<SoftwareVersionManifest>(manifestRes),
    tryParseJson<SoftwareReleaseCatalog>(catalogRes),
  ]);

  let catalog: SoftwareReleaseCatalog | null =
    parsedCatalog && Array.isArray(parsedCatalog.releases) ? parsedCatalog : null;

  if (!catalog && latestManifest && typeof latestManifest === 'object') {
    catalog = buildCatalogFallbackFromManifest(latestManifest);
  }

  if (!catalog || !Array.isArray(catalog.releases)) {
    const statusParts = [
      `/app/version.json -> HTTP ${manifestRes.status}`,
      `/app/releases/catalog.json -> HTTP ${catalogRes.status}`,
    ].join('; ');
    throw new Error(`Failed loading synced software metadata (${statusParts})`);
  }

  return {
    catalog,
    latestManifest,
  };
}
