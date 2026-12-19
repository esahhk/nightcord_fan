import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STRICT_PLATFORM_ORDER,
  buildCatalogFallbackFromManifest,
  buildPlatformDownloadGroups,
  detectUserPlatform,
  formatBinarySize,
  loadSyncedSoftwareData,
  resolveAssetDownloadUrls,
  resolveReleaseNotes,
  type SyncedReleaseEntry,
} from './softwareDownloads';
import { isDownloadsSubpageLocation } from './nightcordTemplateCode';

test('detectUserPlatform recognizes Android, Windows, macOS, Linux, and iOS', () => {
  assert.equal(
    detectUserPlatform({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)' }),
    'android'
  );
  assert.equal(
    detectUserPlatform({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }),
    'windows'
  );
  assert.equal(
    detectUserPlatform({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' }),
    'macos'
  );
  assert.equal(
    detectUserPlatform({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' }),
    'linux'
  );
  assert.equal(
    detectUserPlatform({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' }),
    'ios'
  );
  assert.equal(
    detectUserPlatform({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      platform: 'MacIntel',
      maxTouchPoints: 5,
    }),
    'ios'
  );
});

test('buildPlatformDownloadGroups enforces APK first, then Windows, macOS, Linux, iOS regardless of detected OS', () => {
  const sampleRelease: SyncedReleaseEntry = {
    version: '2.7.6',
    tagName: 'v2.7.6',
    name: 'Nightcord v2.7.6',
    prerelease: false,
    publishedAt: '2026-12-11T00:07:53Z',
    releaseUrl: 'https://github.com/esahhk/nightcord-software/releases/tag/v2.7.6',
    changelog: '**Full Changelog**: https://github.com/esahhk/nightcord-software/compare/2.7.2...v2.7.6',
    manifest: {
      schemaVersion: 1,
      platforms: {
        android: { minimumVersion: '2.7.0', changelog: 'debug，封装' },
        windows: { minimumVersion: '2.7.0', changelog: 'debug，封装' },
      },
    },
    assets: [
      {
        name: 'Nightcord-v2.7.6-ios.ipa',
        path: '/app/releases/2.7.6/Nightcord-v2.7.6-ios.ipa',
        size: 651294,
        sha256: '1'.repeat(64),
        platform: 'ios',
        format: 'IPA',
        isPrimary: true,
      },
      {
        name: 'Nightcord-v2.7.6-windows-x64.msi',
        path: '/app/releases/2.7.6/Nightcord-v2.7.6-windows-x64.msi',
        size: 2449408,
        sha256: '2'.repeat(64),
        platform: 'windows',
        format: 'MSI',
        isPrimary: false,
      },
      {
        name: 'Nightcord-v2.7.6-android-release.aab',
        path: '/app/releases/2.7.6/Nightcord-v2.7.6-android-release.aab',
        size: 7615207,
        sha256: '3'.repeat(64),
        platform: 'android',
        format: 'AAB',
        isPrimary: false,
      },
      {
        name: 'Nightcord-v2.7.6-android-release.apk',
        path: '/app/releases/2.7.6/Nightcord-v2.7.6-android-release.apk',
        size: 8857092,
        sha256: '4'.repeat(64),
        platform: 'android',
        format: 'APK',
        isPrimary: true,
      },
      {
        name: 'Nightcord-v2.7.6-windows-x64-setup.exe',
        path: '/app/releases/2.7.6/Nightcord-v2.7.6-windows-x64-setup.exe',
        size: 1736740,
        sha256: '5'.repeat(64),
        platform: 'windows',
        format: 'EXE',
        isPrimary: true,
      },
      {
        name: 'Nightcord-v2.7.6-linux-x64.tar.gz',
        path: '/app/releases/2.7.6/Nightcord-v2.7.6-linux-x64.tar.gz',
        size: 2251282,
        sha256: '6'.repeat(64),
        platform: 'linux',
        format: 'TAR.GZ',
        isPrimary: true,
      },
    ],
  };

  // Even when detected OS is Windows, APK (android) remains first in STRICT_PLATFORM_ORDER
  const groups = buildPlatformDownloadGroups(sampleRelease, 'windows');
  assert.deepEqual(
    groups.map((g) => g.platform),
    [...STRICT_PLATFORM_ORDER]
  );
  assert.deepEqual(
    groups.map((g) => g.isDetected),
    [false, true, false, false, false]
  );
  assert.deepEqual(
    groups[0].assets.map((a) => a.format),
    ['APK', 'AAB']
  );
  assert.deepEqual(
    groups[1].assets.map((a) => a.format),
    ['EXE', 'MSI']
  );
  assert.equal(groups[2].assets.length, 0);
  assert.equal(resolveReleaseNotes(sampleRelease), 'debug，封装');
});

test('resolveAssetDownloadUrls maps primary downloads to download.esahhk.xyz and backup to GitHub Releases', () => {
  const release277: SyncedReleaseEntry = {
    version: '2.7.7',
    tagName: 'v2.7.7',
    name: 'Nightcord v2.7.7',
    prerelease: false,
    publishedAt: '2026-12-13T07:23:40Z',
    releaseUrl: 'https://github.com/esahhk/nightcord-software/releases/tag/v2.7.7',
    changelog: '',
    manifest: {
      schemaVersion: 1,
      platforms: {
        android: {
          fileName: 'Nightcord-v2.7.7-android-release.apk',
          downloadUrl:
            'https://github.com/esahhk/nightcord-software/releases/download/v2.7.7/Nightcord-v2.7.7-android-release.apk',
        },
        windows: {
          fileName: 'Nightcord-v2.7.7-windows-x64-setup.exe',
          downloadUrl:
            'https://github.com/esahhk/nightcord-software/releases/download/v2.7.7/Nightcord-v2.7.7-windows-x64-setup.exe',
          msiUrl:
            'https://github.com/esahhk/nightcord-software/releases/download/v2.7.7/Nightcord-v2.7.7-windows-x64.msi',
        },
      },
    },
    assets: [],
  };

  assert.deepEqual(
    resolveAssetDownloadUrls(release277, {
      name: 'Nightcord-v2.7.7-android-release.apk',
      path: '/app/releases/2.7.7/Nightcord-v2.7.7-android-release.apk',
    }),
    {
      primaryUrl: 'https://download.esahhk.xyz/app/releases/2.7.7/Nightcord-v2.7.7-android-release.apk',
      githubUrl:
        'https://github.com/esahhk/nightcord-software/releases/download/v2.7.7/Nightcord-v2.7.7-android-release.apk',
    }
  );

  // AAB without explicit manifest downloadUrl falls back to canonical GitHub Release download URL
  assert.deepEqual(
    resolveAssetDownloadUrls(release277, {
      name: 'Nightcord-v2.7.7-android-release.aab',
      path: '/app/releases/2.7.7/Nightcord-v2.7.7-android-release.aab',
    }),
    {
      primaryUrl: 'https://download.esahhk.xyz/app/releases/2.7.7/Nightcord-v2.7.7-android-release.aab',
      githubUrl:
        'https://github.com/esahhk/nightcord-software/releases/download/v2.7.7/Nightcord-v2.7.7-android-release.aab',
    }
  );

  // MSI matches manifest msiUrl cleanly
  assert.deepEqual(
    resolveAssetDownloadUrls(release277, {
      name: 'Nightcord-v2.7.7-windows-x64.msi',
      path: '/app/releases/2.7.7/Nightcord-v2.7.7-windows-x64.msi',
    }),
    {
      primaryUrl: 'https://download.esahhk.xyz/app/releases/2.7.7/Nightcord-v2.7.7-windows-x64.msi',
      githubUrl:
        'https://github.com/esahhk/nightcord-software/releases/download/v2.7.7/Nightcord-v2.7.7-windows-x64.msi',
    }
  );

  // Historical release without manifest (e.g. v2.7.2) resolves both mirrors cleanly
  const historical272: SyncedReleaseEntry = {
    version: '2.7.2',
    tagName: 'v2.7.2',
    name: 'Nightcord v2.7.2',
    prerelease: false,
    publishedAt: '2026-12-09T18:29:30Z',
    releaseUrl: 'https://github.com/esahhk/nightcord-software/releases/tag/v2.7.2',
    changelog: '',
    manifest: null,
    assets: [],
  };
  assert.deepEqual(
    resolveAssetDownloadUrls(historical272, {
      name: 'Nightcord-v2.7.2-android-release.apk',
      path: '/app/releases/2.7.2/Nightcord-v2.7.2-android-release.apk',
    }),
    {
      primaryUrl: 'https://download.esahhk.xyz/app/releases/2.7.2/Nightcord-v2.7.2-android-release.apk',
      githubUrl:
        'https://github.com/esahhk/nightcord-software/releases/download/v2.7.2/Nightcord-v2.7.2-android-release.apk',
    }
  );
});

test('formatBinarySize, route matcher, and fallback manifest loader work accurately', async () => {
  assert.equal(formatBinarySize(512), '512 B');
  assert.equal(formatBinarySize(651294), '636 KB');
  assert.equal(formatBinarySize(8857092), '8.45 MB');

  assert.equal(isDownloadsSubpageLocation({ pathname: '/downloads', search: '', hash: '' }), true);
  assert.equal(isDownloadsSubpageLocation({ pathname: '/downloads/', search: '', hash: '' }), true);
  assert.equal(isDownloadsSubpageLocation({ pathname: '/', search: '?view=downloads', hash: '' }), true);
  assert.equal(isDownloadsSubpageLocation({ pathname: '/', search: '', hash: '#downloads' }), true);
  assert.equal(isDownloadsSubpageLocation({ pathname: '/app/version.json', search: '', hash: '' }), false);

  const fallback = buildCatalogFallbackFromManifest({
    schemaVersion: 1,
    updatedAt: '2026-12-11T00:07:45.348Z',
    platforms: {
      android: {
        latestVersion: '2.7.6',
        fileName: 'Nightcord-v2.7.6-android-release.apk',
        sha256: 'a'.repeat(64),
        size: 8857092,
      },
    },
  });
  assert.equal(fallback.latestVersion, '2.7.6');
  assert.equal(fallback.releases[0].assets[0].path, '/app/releases/2.7.6/Nightcord-v2.7.6-android-release.apk');

  const loaded = await loadSyncedSoftwareData(async (url) => {
    if (url === '/app/version.json') {
      return new Response(JSON.stringify({ schemaVersion: 1, platforms: {} }), { status: 200 });
    }
    return new Response(JSON.stringify(fallback), { status: 200 });
  });
  assert.equal(loaded.catalog.latestVersion, '2.7.6');

  const htmlFallbackLoaded = await loadSyncedSoftwareData(async (url) => {
    if (url === '/app/releases/catalog.json') {
      return new Response('<!doctype html><html><body>SPA</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    }
    return new Response(
      JSON.stringify({
        schemaVersion: 1,
        updatedAt: '2026-12-11T00:07:45.348Z',
        platforms: {
          android: {
            latestVersion: '2.7.6',
            fileName: 'Nightcord-v2.7.6-android-release.apk',
            sha256: 'b'.repeat(64),
            size: 8857092,
          },
        },
      }),
      {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }
    );
  });
  assert.equal(htmlFallbackLoaded.catalog.latestVersion, '2.7.6');
  assert.equal(htmlFallbackLoaded.catalog.releases[0].assets[0].sha256, 'b'.repeat(64));
});

