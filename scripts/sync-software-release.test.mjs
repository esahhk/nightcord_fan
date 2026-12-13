import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  classifyAssetPlatform,
  compareVersionsDesc,
  mergeReleaseCatalog,
  normalizeVersionDir,
  parseCliArgs,
  pickManifestAssetFromRelease,
  resolveAssetExpectedSha256,
  syncSoftwareReleases,
} from './sync-software-release.mjs';

test('normalizeVersionDir, compareVersionsDesc, and parseCliArgs handle versions and --branch safely', () => {
  assert.equal(normalizeVersionDir('v2.7.6'), '2.7.6');
  assert.equal(normalizeVersionDir('2.7.2'), '2.7.2');
  assert.throws(() => normalizeVersionDir('../bad'));
  assert.throws(() => normalizeVersionDir('a/b'));

  const sorted = ['2.7.1', 'v2.7.6', '2.7.2', 'v2.10.0'].sort(compareVersionsDesc);
  assert.deepEqual(sorted, ['v2.10.0', 'v2.7.6', '2.7.2', '2.7.1']);

  const parsed = parseCliArgs(['--branch', 'main', '--version=v2.7.6', '--dry-run']);
  assert.equal(parsed.branch, 'main');
  assert.equal(parsed.versionFilter, 'v2.7.6');
  assert.equal(parsed.dryRun, true);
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

test('syncSoftwareReleases syncs both version.json and update.json verbatim, preserves history & previous files on error', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nc-sync-test-'));
  const outDir = path.join(tmpDir, 'app');

  try {
    const apkBytes = Buffer.from('fake-apk-binary-content');
    const apkHash = createHash('sha256').update(apkBytes).digest('hex');
    const exeBytes = Buffer.from('fake-exe-binary-content');
    const exeHash = createHash('sha256').update(exeBytes).digest('hex');

    const versionManifestObj = {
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
    const versionManifestRaw = `${JSON.stringify(versionManifestObj, null, 2)}\n`;
    const versionManifestBytes = Buffer.from(versionManifestRaw, 'utf8');
    const versionManifestHash = createHash('sha256').update(versionManifestBytes).digest('hex');

    // Intentionally use CRLF and no trailing newline to verify byte-for-byte verbatim sync of update.json
    const updateManifestRaw =
      '{\r\n  "schemaVersion": 1,\r\n  "updatedAt": "2026-12-11T00:07:45.348Z",\r\n  "channel": "stable",\r\n  "platforms": {\r\n    "android": {\r\n      "latestVersion": "2.7.6"\r\n    }\r\n  }\r\n}';
    const updateManifestBytes = Buffer.from(updateManifestRaw, 'utf8');
    const updateManifestHash = createHash('sha256').update(updateManifestBytes).digest('hex');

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
                  size: updateManifestBytes.length,
                  digest: `sha256:${updateManifestHash}`,
                },
                {
                  name: 'version.json',
                  browser_download_url: 'https://dl.test/v2.7.6/version.json',
                  size: versionManifestBytes.length,
                  digest: `sha256:${versionManifestHash}`,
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
        return new Response(updateManifestBytes, { status: 200 });
      }
      if (url.endsWith('/version.json')) {
        return new Response(versionManifestBytes, { status: 200 });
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
    assert.equal(first.versionJsonUpdated, true);
    assert.equal(first.updateJsonUpdated, true);
    assert.equal(first.manifestUpdated, true);

    const savedVersionRaw = await fs.readFile(path.join(outDir, 'version.json'));
    const savedUpdateRaw = await fs.readFile(path.join(outDir, 'update.json'));
    assert.equal(Buffer.compare(savedVersionRaw, versionManifestBytes), 0);
    assert.equal(Buffer.compare(savedUpdateRaw, updateManifestBytes), 0);

    const outEntries = await fs.readdir(outDir);
    assert.deepEqual(outEntries.sort(), ['releases', 'update.json', 'version.json']);

    const savedCatalog = JSON.parse(await fs.readFile(path.join(outDir, 'releases/catalog.json'), 'utf8'));
    assert.equal(savedCatalog.releases.length, 2);
    assert.equal(savedCatalog.releases[0].version, '2.7.6');
    assert.equal(savedCatalog.releases[1].version, '2.7.1');

    // Second run skips already-synced files and leaves manifests untouched
    downloadCalls.length = 0;
    const second = await syncSoftwareReleases(
      { outDir, maxRetries: 2 },
      { fetchImpl: fakeFetch, logger: silentLogger, retryBaseMs: 1, nowIso: '2026-12-11T12:30:00.000Z' }
    );
    assert.equal(second.downloadedFiles.length, 0);
    assert.equal(second.skippedFiles.length, 2);
    assert.equal(second.versionJsonUpdated, false);
    assert.equal(second.updateJsonUpdated, false);
    assert.equal(second.manifestUpdated, false);
    assert.equal(downloadCalls.some((u) => u.endsWith('/app.apk') || u.endsWith('/setup.exe')), false);

    // Failed sync on corrupted SHA-256 preserves BOTH previous version.json and update.json untouched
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
                  name: 'update.json',
                  browser_download_url: 'https://dl.test/v2.8.0/update.json',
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
      if (url.endsWith('/version.json') || url.endsWith('/update.json')) {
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

    const preservedVersion = await fs.readFile(path.join(outDir, 'version.json'));
    const preservedUpdate = await fs.readFile(path.join(outDir, 'update.json'));
    assert.equal(Buffer.compare(preservedVersion, versionManifestBytes), 0);
    assert.equal(Buffer.compare(preservedUpdate, updateManifestBytes), 0);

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

test('syncSoftwareReleases supports pulling manifests from a specified branch and refuses to overwrite root version.json', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nc-branch-test-'));
  const outDir = path.join(tmpDir, 'app');

  try {
    const apkBytes = Buffer.from('branch-apk-bytes');
    const apkHash = createHash('sha256').update(apkBytes).digest('hex');
    const branchUpdateRaw = Buffer.from('{"schemaVersion":1,"source":"branch-update"}\n', 'utf8');
    const branchVersionRaw = Buffer.from('{"schemaVersion":1,"source":"branch-version"}\n', 'utf8');

    const branchFetch = async (url) => {
      if (url.includes('/releases?')) {
        return new Response(
          JSON.stringify([
            {
              tag_name: 'v2.7.6',
              published_at: '2026-12-11T00:07:53Z',
              assets: [
                {
                  name: 'update.json',
                  browser_download_url: 'https://dl.test/v2.7.6/update.json',
                },
                {
                  name: 'Nightcord-v2.7.6-android-release.apk',
                  browser_download_url: 'https://dl.test/v2.7.6/app.apk',
                  size: apkBytes.length,
                  digest: `sha256:${apkHash}`,
                },
              ],
            },
          ]),
          { status: 200 }
        );
      }
      if (url.includes('/raw.githubusercontent.com/') || url.includes('raw.githubusercontent.com')) {
        if (url.includes('/release-prep/update.json')) {
          return new Response(branchUpdateRaw, { status: 200 });
        }
        if (url.includes('/release-prep/version.json')) {
          return new Response(branchVersionRaw, { status: 200 });
        }
      }
      if (url.endsWith('/app.apk')) {
        return new Response(apkBytes, { status: 200 });
      }
      return new Response('not found', { status: 404 });
    };

    const silentLogger = { log: () => {}, warn: () => {}, error: () => {} };
    const result = await syncSoftwareReleases(
      { outDir, branch: 'release-prep', maxRetries: 1 },
      { fetchImpl: branchFetch, logger: silentLogger, retryBaseMs: 1 }
    );

    assert.equal(result.updateJsonUpdated, true);
    assert.equal(result.versionJsonUpdated, true);
    assert.equal(Buffer.compare(await fs.readFile(path.join(outDir, 'update.json')), branchUpdateRaw), 0);
    assert.equal(Buffer.compare(await fs.readFile(path.join(outDir, 'version.json')), branchVersionRaw), 0);

    // Guard against overwriting repository root version.json
    await assert.rejects(
      () =>
        syncSoftwareReleases(
          { outDir: process.cwd(), branch: 'release-prep', maxRetries: 1 },
          { fetchImpl: branchFetch, logger: silentLogger, retryBaseMs: 1 }
        ),
      /Refusing to overwrite website root version\.json/
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
