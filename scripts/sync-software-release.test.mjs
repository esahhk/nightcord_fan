import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  assertNoForbiddenUpdateJson,
  classifyAssetPlatform,
  compareVersionsDesc,
  mergeReleaseCatalog,
  normalizeVersionDir,
  pickManifestAssetFromRelease,
  resolveAssetExpectedSha256,
  syncSoftwareReleases,
} from './sync-software-release.mjs';

test('normalizeVersionDir and compareVersionsDesc handle versions safely', () => {
  assert.equal(normalizeVersionDir('v2.7.6'), '2.7.6');
  assert.equal(normalizeVersionDir('2.7.2'), '2.7.2');
  assert.throws(() => normalizeVersionDir('../bad'));
  assert.throws(() => normalizeVersionDir('a/b'));

  const sorted = ['2.7.1', 'v2.7.6', '2.7.2', 'v2.10.0'].sort(compareVersionsDesc);
  assert.deepEqual(sorted, ['v2.10.0', 'v2.7.6', '2.7.2', '2.7.1']);
});

test('classifyAssetPlatform identifies APK, Windows, macOS, Linux, iOS formats accurately', () => {
  assert.deepEqual(classifyAssetPlatform('Nightcord-v2.7.6-android-release.apk'), {
    platform: 'android',
    format: 'APK',
    isPrimary: true,
  });
  assert.deepEqual(classifyAssetPlatform('Nightcord-v2.7.6-android-release.aab'), {
    platform: 'android',
    format: 'AAB',
    isPrimary: false,
  });
  assert.deepEqual(classifyAssetPlatform('Nightcord-v2.7.6-windows-x64-setup.exe'), {
    platform: 'windows',
    format: 'EXE',
    isPrimary: true,
  });
  assert.deepEqual(classifyAssetPlatform('Nightcord-v2.7.6-windows-x64.msi'), {
    platform: 'windows',
    format: 'MSI',
    isPrimary: false,
  });
  assert.deepEqual(classifyAssetPlatform('Nightcord-v2.7.7-macos-universal.dmg'), {
    platform: 'macos',
    format: 'DMG',
    isPrimary: true,
  });
  assert.deepEqual(classifyAssetPlatform('Nightcord-v2.7.6-linux-x64.tar.gz'), {
    platform: 'linux',
    format: 'TAR.GZ',
    isPrimary: true,
  });
  assert.deepEqual(classifyAssetPlatform('Nightcord-v2.7.6-ios.ipa'), {
    platform: 'ios',
    format: 'IPA',
    isPrimary: true,
  });
});

test('pickManifestAssetFromRelease and resolveAssetExpectedSha256 read version.json/update.json metadata', () => {
  const release = {
    tag_name: 'v2.7.6',
    assets: [
      { name: 'update.json', browser_download_url: 'https://example.com/update.json' },
      { name: 'Nightcord-v2.7.6-android-release.apk', digest: `sha256:${'a'.repeat(64)}` },
    ],
  };
  assert.equal(pickManifestAssetFromRelease(release)?.name, 'update.json');

  const manifest = {
    schemaVersion: 1,
    platforms: {
      windows: {
        fileName: 'Nightcord-v2.7.6-windows-x64-setup.exe',
        sha256: 'b'.repeat(64),
        msiUrl: 'https://example.com/Nightcord-v2.7.6-windows-x64.msi',
        msiSha256: 'c'.repeat(64),
      },
    },
  };
  assert.equal(resolveAssetExpectedSha256(release.assets[1], manifest), 'a'.repeat(64));
  assert.equal(
    resolveAssetExpectedSha256({ name: 'Nightcord-v2.7.6-windows-x64-setup.exe' }, manifest),
    'b'.repeat(64)
  );
  assert.equal(
    resolveAssetExpectedSha256({ name: 'Nightcord-v2.7.6-windows-x64.msi' }, manifest),
    'c'.repeat(64)
  );
});

test('syncSoftwareReleases writes /app/version.json, preserves history, skips existing files, and never writes update.json', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nc-sync-test-'));
  const outDir = path.join(tmpDir, 'app');

  try {
    const apkBytes = Buffer.from('fake-apk-binary-content');
    const apkHash = createHash('sha256').update(apkBytes).digest('hex');
    const exeBytes = Buffer.from('fake-exe-binary-content');
    const exeHash = createHash('sha256').update(exeBytes).digest('hex');

    const manifestObj = {
      schemaVersion: 1,
      updatedAt: '2026-12-11T00:07:45.348Z',
      platforms: {
        android: {
          latestVersion: '2.7.6',
          fileName: 'Nightcord-v2.7.6-android-release.apk',
          sha256: apkHash,
          size: apkBytes.length,
        },
      },
    };
    const manifestRaw = JSON.stringify(manifestObj, null, 2);

    const downloadCalls = [];
    const fakeFetch = async (url) => {
      downloadCalls.push(url);
      if (url.includes('/releases?')) {
        return new Response(
          JSON.stringify([
            {
              tag_name: 'v2.7.6',
              name: 'v2.7.6',
              published_at: '2026-12-11T00:07:53Z',
              html_url: 'https://github.com/esahhk/nightcord-software/releases/tag/v2.7.6',
              body: 'Release 2.7.6',
              assets: [
                {
                  name: 'update.json',
                  browser_download_url: 'https://dl.test/v2.7.6/update.json',
                  size: Buffer.byteLength(manifestRaw),
                },
                {
                  name: 'Nightcord-v2.7.6-android-release.apk',
                  browser_download_url: 'https://dl.test/v2.7.6/app.apk',
                  size: apkBytes.length,
                  digest: `sha256:${apkHash}`,
                },
              ],
            },
            {
              tag_name: '2.7.1',
              name: '2.7.1',
              published_at: '2026-12-08T15:03:36Z',
              html_url: 'https://github.com/esahhk/nightcord-software/releases/tag/2.7.1',
              body: 'Old release',
              assets: [
                {
                  name: 'Nightcord-2.7.1-setup.exe',
                  browser_download_url: 'https://dl.test/2.7.1/setup.exe',
                  size: exeBytes.length,
                  digest: `sha256:${exeHash}`,
                },
              ],
            },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (url.endsWith('/update.json')) {
        return new Response(manifestRaw, { status: 200 });
      }
      if (url.endsWith('/app.apk')) {
        return new Response(apkBytes, { status: 200 });
      }
      if (url.endsWith('/setup.exe')) {
        return new Response(exeBytes, { status: 200 });
      }
      return new Response('not found', { status: 404 });
    };

    const silentLogger = { log: () => {}, warn: () => {}, error: () => {} };
    const first = await syncSoftwareReleases(
      { outDir, maxRetries: 2 },
      { fetchImpl: fakeFetch, logger: silentLogger, retryBaseMs: 1, nowIso: '2026-12-11T12:00:00.000Z' }
    );

    assert.equal(first.latestVersion, '2.7.6');
    assert.equal(first.downloadedFiles.length, 2);
    assert.equal(first.skippedFiles.length, 0);
    assert.equal(first.manifestUpdated, true);

    const savedManifestText = await fs.readFile(path.join(outDir, 'version.json'), 'utf8');
    assert.deepEqual(JSON.parse(savedManifestText), manifestObj);
    await assertNoForbiddenUpdateJson(outDir);

    const savedCatalog = JSON.parse(await fs.readFile(path.join(outDir, 'releases/catalog.json'), 'utf8'));
    assert.equal(savedCatalog.releases.length, 2);
    assert.equal(savedCatalog.releases[0].version, '2.7.6');
    assert.equal(savedCatalog.releases[1].version, '2.7.1');

    // Second run skips already-synced files
    downloadCalls.length = 0;
    const second = await syncSoftwareReleases(
      { outDir, maxRetries: 2 },
      { fetchImpl: fakeFetch, logger: silentLogger, retryBaseMs: 1, nowIso: '2026-12-11T12:30:00.000Z' }
    );
    assert.equal(second.downloadedFiles.length, 0);
    assert.equal(second.skippedFiles.length, 2);
    assert.equal(second.manifestUpdated, false);
    assert.equal(downloadCalls.some((u) => u.endsWith('/app.apk') || u.endsWith('/setup.exe')), false);

    // Failed sync on corrupted SHA-256 preserves old files untouched
    const badFetch = async (url) => {
      if (url.includes('/releases?')) {
        return new Response(
          JSON.stringify([
            {
              tag_name: 'v2.8.0',
              published_at: '2026-12-12T00:00:00Z',
              assets: [
                {
                  name: 'version.json',
                  browser_download_url: 'https://dl.test/v2.8.0/version.json',
                },
                {
                  name: 'Nightcord-v2.8.0.apk',
                  browser_download_url: 'https://dl.test/v2.8.0/bad.apk',
                  size: 4,
                  digest: `sha256:${'f'.repeat(64)}`,
                },
              ],
            },
          ]),
          { status: 200 }
        );
      }
      if (url.endsWith('/version.json')) {
        return new Response(JSON.stringify({ schemaVersion: 2, updatedAt: '2026-12-12' }), { status: 200 });
      }
      return new Response(Buffer.from('test'), { status: 200 });
    };

    await assert.rejects(
      () =>
        syncSoftwareReleases(
          { outDir, maxRetries: 1 },
          { fetchImpl: badFetch, logger: silentLogger, retryBaseMs: 1 }
        ),
      /SHA-256 mismatch/
    );

    const preservedManifest = JSON.parse(await fs.readFile(path.join(outDir, 'version.json'), 'utf8'));
    assert.equal(preservedManifest.platforms.android.latestVersion, '2.7.6');

    const merged = mergeReleaseCatalog({
      existingCatalog: savedCatalog,
      syncedReleases: [],
      sourceRepo: 'esahhk/nightcord-software',
      syncedAt: '2026-12-12T00:00:00Z',
    });
    assert.equal(merged.releases.length, 2);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
