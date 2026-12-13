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

test('syncSoftwareReleases syncs version.json, update.json, and catalog metadata without downloading binaries, cleans stale binary dirs, and preserves history', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nc-sync-test-'));
  const outDir = path.join(tmpDir, 'app');

  try {
    const apkBytesLen = 55967532; // >25 MiB to verify large binary metadata is indexed without downloading
    const apkHash = 'a'.repeat(64);
    const exeBytesLen = 1710932;
    const exeHash = 'b'.repeat(64);

    // Pre-populate stale binary directory that must be removed on successful sync
    const staleBinDir = path.join(outDir, 'releases', '2.7.1');
    await fs.mkdir(staleBinDir, { recursive: true });
    await fs.writeFile(path.join(staleBinDir, 'Nightcord-2.7.1-setup.exe'), 'old-stale-binary');

    const versionManifestObj = {
      schemaVersion: 1,
      updatedAt: '2026-12-13T07:23:30.892Z',
      platforms: {
        android: {
          latestVersion: '2.7.7',
          fileName: 'Nightcord-v2.7.7-android-release.apk',
          downloadUrl:
            'https://github.com/esahhk/nightcord-software/releases/download/v2.7.7/Nightcord-v2.7.7-android-release.apk',
          sha256: apkHash,
          size: apkBytesLen,
        },
      },
    };
    const versionManifestRaw = `${JSON.stringify(versionManifestObj, null, 2)}\n`;
    const versionManifestBytes = Buffer.from(versionManifestRaw, 'utf8');
    const versionManifestHash = createHash('sha256').update(versionManifestBytes).digest('hex');

    // Intentionally use CRLF and no trailing newline to verify byte-for-byte verbatim sync of update.json
    const updateManifestRaw =
      '{\r\n  "schemaVersion": 1,\r\n  "updatedAt": "2026-12-13T07:23:30.892Z",\r\n  "channel": "stable",\r\n  "platforms": {\r\n    "android": {\r\n      "latestVersion": "2.7.7"\r\n    }\r\n  }\r\n}';
    const updateManifestBytes = Buffer.from(updateManifestRaw, 'utf8');
    const updateManifestHash = createHash('sha256').update(updateManifestBytes).digest('hex');

    const fetchCalls = [];
    const fakeFetch = async (url) => {
      fetchCalls.push(url);
      if (url.includes('/releases?')) {
        return new Response(
          JSON.stringify([
            {
              tag_name: 'v2.7.7',
              name: 'Nightcord v2.7.7',
              published_at: '2026-12-13T07:23:40Z',
              html_url: 'https://github.com/esahhk/nightcord-software/releases/tag/v2.7.7',
              body: 'Release 2.7.7',
              assets: [
                {
                  name: 'update.json',
                  browser_download_url: 'https://dl.test/v2.7.7/update.json',
                  size: updateManifestBytes.length,
                  digest: `sha256:${updateManifestHash}`,
                },
                {
                  name: 'version.json',
                  browser_download_url: 'https://dl.test/v2.7.7/version.json',
                  size: versionManifestBytes.length,
                  digest: `sha256:${versionManifestHash}`,
                },
                {
                  name: 'Nightcord-v2.7.7-android-release.apk',
                  browser_download_url: 'https://dl.test/v2.7.7/app.apk',
                  size: apkBytesLen,
                  digest: `sha256:${apkHash}`,
                },
              ],
            },
            {
              tag_name: 'v2.7.1',
              name: 'Nightcord v2.7.1',
              published_at: '2026-12-08T15:03:36Z',
              html_url: 'https://github.com/esahhk/nightcord-software/releases/tag/v2.7.1',
              body: 'Old release',
              assets: [
                {
                  name: 'Nightcord-2.7.1-setup.exe',
                  browser_download_url: 'https://dl.test/v2.7.1/setup.exe',
                  size: exeBytesLen,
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
      if (url.endsWith('.apk') || url.endsWith('.exe')) {
        throw new Error(`Binary download attempted unexpectedly for ${url}`);
      }
      return new Response('not found', { status: 404 });
    };

    const silentLogger = { log: () => {}, warn: () => {}, error: () => {} };
    const first = await syncSoftwareReleases(
      { outDir, maxRetries: 2 },
      { fetchImpl: fakeFetch, logger: silentLogger, retryBaseMs: 1, nowIso: '2026-12-13T12:00:00.000Z' }
    );

    assert.equal(first.latestVersion, '2.7.7');
    assert.equal(first.downloadedFiles.length, 0);
    assert.equal(first.metadataAssetsCount, 2);
    assert.equal(first.versionJsonUpdated, true);
    assert.equal(first.updateJsonUpdated, true);
    assert.equal(first.catalogUpdated, true);
    assert.deepEqual(first.removedBinaryDirs, ['2.7.1']);

    // Ensure zero installer binary URLs were fetched
    assert.equal(fetchCalls.some((u) => u.endsWith('.apk') || u.endsWith('.exe')), false);

    const savedVersionRaw = await fs.readFile(path.join(outDir, 'version.json'));
    const savedUpdateRaw = await fs.readFile(path.join(outDir, 'update.json'));
    assert.equal(Buffer.compare(savedVersionRaw, versionManifestBytes), 0);
    assert.equal(Buffer.compare(savedUpdateRaw, updateManifestBytes), 0);

    const outEntries = await fs.readdir(outDir);
    assert.deepEqual(outEntries.sort(), ['releases', 'update.json', 'version.json']);
    const releaseDirEntries = await fs.readdir(path.join(outDir, 'releases'));
    assert.deepEqual(releaseDirEntries, ['catalog.json']);

    const savedCatalog = JSON.parse(await fs.readFile(path.join(outDir, 'releases/catalog.json'), 'utf8'));
    assert.equal(savedCatalog.releases.length, 2);
    assert.equal(savedCatalog.releases[0].version, '2.7.7');
    assert.equal(savedCatalog.releases[0].assets[0].size, apkBytesLen);
    assert.equal(savedCatalog.releases[0].assets[0].sha256, apkHash);
    assert.equal(savedCatalog.releases[1].version, '2.7.1');

    // Second run keeps manifests & catalog unchanged and still preserves all historical releases
    const second = await syncSoftwareReleases(
      { outDir, maxRetries: 2 },
      { fetchImpl: fakeFetch, logger: silentLogger, retryBaseMs: 1, nowIso: '2026-12-13T12:30:00.000Z' }
    );
    assert.equal(second.versionJsonUpdated, false);
    assert.equal(second.updateJsonUpdated, false);
    assert.equal(second.catalogUpdated, false);

    // Partial single-version sync preserves historical releases in catalog.json even with no binary dirs
    const partial = await syncSoftwareReleases(
      { outDir, versionFilter: 'v2.7.7', maxRetries: 2 },
      { fetchImpl: fakeFetch, logger: silentLogger, retryBaseMs: 1, nowIso: '2026-12-13T12:45:00.000Z' }
    );
    assert.equal(partial.releasesProcessed, 1);
    const catalogAfterPartial = JSON.parse(await fs.readFile(path.join(outDir, 'releases/catalog.json'), 'utf8'));
    assert.deepEqual(
      catalogAfterPartial.releases.map((r) => r.version),
      ['2.7.7', '2.7.1']
    );

    // Failed sync on corrupted manifest preserves previous version.json, update.json, and catalog.json
    const badFetch = async (url) => {
      if (url.includes('/releases?')) {
        return new Response(
          JSON.stringify([
            {
              tag_name: 'v2.8.0',
              published_at: '2026-12-14T00:00:00Z',
              assets: [
                {
                  name: 'version.json',
                  browser_download_url: 'https://dl.test/v2.8.0/version.json',
                },
                {
                  name: 'update.json',
                  browser_download_url: 'https://dl.test/v2.8.0/update.json',
                  size: 100,
                  digest: `sha256:${'f'.repeat(64)}`,
                },
              ],
            },
          ]),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ schemaVersion: 2 }), { status: 200 });
    };

    await assert.rejects(
      () =>
        syncSoftwareReleases(
          { outDir, maxRetries: 1 },
          { fetchImpl: badFetch, logger: silentLogger, retryBaseMs: 1 }
        ),
      /Byte size mismatch/
    );

    const preservedVersion = await fs.readFile(path.join(outDir, 'version.json'));
    const preservedUpdate = await fs.readFile(path.join(outDir, 'update.json'));
    assert.equal(Buffer.compare(preservedVersion, versionManifestBytes), 0);
    assert.equal(Buffer.compare(preservedUpdate, updateManifestBytes), 0);

    const merged = mergeReleaseCatalog({
      existingCatalog: savedCatalog,
      syncedReleases: [],
      sourceRepo: 'esahhk/nightcord-software',
      syncedAt: '2026-12-14T00:00:00Z',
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
    const apkHash = 'd'.repeat(64);
    const branchUpdateRaw = Buffer.from('{"schemaVersion":1,"source":"branch-update"}\n', 'utf8');
    const branchVersionRaw = Buffer.from('{"schemaVersion":1,"source":"branch-version"}\n', 'utf8');

    const branchFetch = async (url) => {
      if (url.includes('/releases?')) {
        return new Response(
          JSON.stringify([
            {
              tag_name: 'v2.7.7',
              published_at: '2026-12-13T07:23:40Z',
              assets: [
                {
                  name: 'update.json',
                  browser_download_url: 'https://dl.test/v2.7.7/update.json',
                },
                {
                  name: 'Nightcord-v2.7.7-android-release.apk',
                  browser_download_url: 'https://dl.test/v2.7.7/app.apk',
                  size: 55967532,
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
