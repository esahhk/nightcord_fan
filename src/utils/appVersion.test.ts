import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareAppVersions,
  formatVersionDisplay,
  isNewerAppVersion,
  isValidAppVersion,
  parseAppVersion,
} from './appVersion';

test('isValidAppVersion accepts 3-segment and 4-segment versions with optional v prefix or prerelease', () => {
  assert.equal(isValidAppVersion('2.7.5'), true);
  assert.equal(isValidAppVersion('v2.7.5'), true);
  assert.equal(isValidAppVersion('2.7.6.1'), true);
  assert.equal(isValidAppVersion('v2.7.6.10'), true);
  assert.equal(isValidAppVersion('2.7.6.1-beta.2'), true);

  assert.equal(isValidAppVersion(''), false);
  assert.equal(isValidAppVersion('2.7'), false);
  assert.equal(isValidAppVersion('2.7.6.1.0'), false);
  assert.equal(isValidAppVersion('abc'), false);
  assert.equal(isValidAppVersion('2.x.5'), false);
});

test('parseAppVersion extracts numeric core segments and prerelease tag', () => {
  assert.deepEqual(parseAppVersion('2.7.5'), {
    raw: '2.7.5',
    core: [2, 7, 5],
    prerelease: '',
  });
  assert.deepEqual(parseAppVersion('v2.7.6.1-rc.1'), {
    raw: 'v2.7.6.1-rc.1',
    core: [2, 7, 6, 1],
    prerelease: 'rc.1',
  });
  assert.equal(parseAppVersion('invalid'), null);
});

test('compareAppVersions orders 3-segment and 4-segment versions numerically', () => {
  assert.ok(compareAppVersions('2.7.5', '2.7.6') < 0);
  assert.ok(compareAppVersions('2.7.6', '2.7.6.1') < 0);
  assert.ok(compareAppVersions('2.7.6.1', '2.7.6.2') < 0);
  assert.ok(compareAppVersions('2.7.6.2', '2.7.6.10') < 0);
  assert.ok(compareAppVersions('2.7.6.10', '2.7.7') < 0);
  assert.equal(compareAppVersions('2.7.6', '2.7.6.0'), 0);
  assert.equal(compareAppVersions('v2.7.5', '2.7.5'), 0);
  assert.ok(compareAppVersions('2.7.6.1-beta.1', '2.7.6.1') < 0);
  assert.ok(compareAppVersions('2.7.6.1-beta.2', '2.7.6.1-beta.10') < 0);
});

test('isNewerAppVersion detects upgrades across 3- and 4-segment versions', () => {
  assert.equal(isNewerAppVersion('2.7.5', '2.7.6.1'), true);
  assert.equal(isNewerAppVersion('2.7.6', '2.7.6.1'), true);
  assert.equal(isNewerAppVersion('2.7.6.1', '2.7.6.1'), false);
  assert.equal(isNewerAppVersion('2.7.6.2', '2.7.6.1'), false);
  assert.equal(isNewerAppVersion('2.7.6.1', '2.7.7'), true);
  assert.equal(isNewerAppVersion('2.7.5', 'invalid'), false);
});

test('formatVersionDisplay normalizes v prefix cleanly', () => {
  assert.equal(formatVersionDisplay('2.7.5'), 'v2.7.5');
  assert.equal(formatVersionDisplay('v2.7.6.1'), 'v2.7.6.1');
  assert.equal(formatVersionDisplay('  V2.8.0.3  '), 'v2.8.0.3');
  assert.equal(formatVersionDisplay(''), '');
});
