export interface ParsedAppVersion {
  raw: string;
  core: number[];
  prerelease: string;
}

const APP_VERSION_PATTERN = /^v?(\d+\.\d+\.\d+(?:\.\d+)?)(?:-([0-9A-Za-z.-]+))?$/i;

export function isValidAppVersion(raw: unknown): raw is string {
  if (typeof raw !== 'string') {
    return false;
  }
  return APP_VERSION_PATTERN.test(raw.trim());
}

export function parseAppVersion(raw: string): ParsedAppVersion | null {
  const trimmed = String(raw ?? '').trim();
  const match = APP_VERSION_PATTERN.exec(trimmed);
  if (!match) {
    return null;
  }
  const core = match[1].split('.').map((part) => Number.parseInt(part, 10));
  if (core.length < 3 || core.length > 4 || core.some((n) => !Number.isFinite(n) || n < 0)) {
    return null;
  }
  return {
    raw: trimmed,
    core,
    prerelease: match[2] ?? '',
  };
}

/**
 * Compares two 3- or 4-segment version strings (e.g. "2.7.6" vs "2.7.6.1").
 * Returns >0 if a > b, <0 if a < b, and 0 if equivalent.
 */
export function compareAppVersions(a: string, b: string): number {
  const parsedA = parseAppVersion(a);
  const parsedB = parseAppVersion(b);
  if (!parsedA && !parsedB) {
    return 0;
  }
  if (!parsedA) {
    return -1;
  }
  if (!parsedB) {
    return 1;
  }
  const maxLen = Math.max(parsedA.core.length, parsedB.core.length);
  for (let i = 0; i < maxLen; i += 1) {
    const numA = parsedA.core[i] ?? 0;
    const numB = parsedB.core[i] ?? 0;
    if (numA !== numB) {
      return numA - numB;
    }
  }
  if (parsedA.prerelease !== parsedB.prerelease) {
    if (!parsedA.prerelease) {
      return 1;
    }
    if (!parsedB.prerelease) {
      return -1;
    }
    const partsA = parsedA.prerelease.split('.');
    const partsB = parsedB.prerelease.split('.');
    const len = Math.max(partsA.length, partsB.length);
    for (let i = 0; i < len; i += 1) {
      const idA = partsA[i];
      const idB = partsB[i];
      if (idA === undefined) {
        return -1;
      }
      if (idB === undefined) {
        return 1;
      }
      if (idA === idB) {
        continue;
      }
      const isNumA = /^\d+$/.test(idA);
      const isNumB = /^\d+$/.test(idB);
      if (isNumA && isNumB) {
        return Number.parseInt(idA, 10) - Number.parseInt(idB, 10);
      }
      if (isNumA) {
        return -1;
      }
      if (isNumB) {
        return 1;
      }
      return idA.localeCompare(idB);
    }
  }
  return 0;
}

export function isNewerAppVersion(currentVersion: string, candidateVersion: string): boolean {
  if (!isValidAppVersion(candidateVersion)) {
    return false;
  }
  if (!isValidAppVersion(currentVersion)) {
    return true;
  }
  return compareAppVersions(candidateVersion, currentVersion) > 0;
}

export function formatVersionDisplay(raw: string): string {
  const parsed = parseAppVersion(raw);
  if (!parsed) {
    const trimmed = String(raw ?? '').trim();
    if (!trimmed) {
      return '';
    }
    return trimmed.startsWith('v') || trimmed.startsWith('V') ? trimmed : `v${trimmed}`;
  }
  const coreStr = parsed.core.join('.');
  return parsed.prerelease ? `v${coreStr}-${parsed.prerelease}` : `v${coreStr}`;
}
