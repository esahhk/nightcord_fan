import assert from 'node:assert/strict';
import test from 'node:test';
import { zipSync, strToU8 } from 'fflate';
import {
  BACKUP_JSON_ENTRY,
  buildBackupZipBytes,
  isSafeArchivePath,
  isZipMagicBytes,
  parseBackupZipBytes,
  sanitizeArchiveSegment,
} from './backupArchive';
import {
  INITIAL_CHARACTERS,
  INITIAL_VOICE_MEMBERS,
  collectReferencedMediaMeta,
  createInitialAiConversations,
  createInitialConversations,
  parseNightcordBackup,
} from './nightcordState';

test('buildBackupZipBytes and parseBackupZipBytes round-trip chats, settings, and binary media files', () => {
  const conversations = createInitialConversations();
  const aiConversations = createInitialAiConversations();
  conversations[0].messages.push({
    id: 'm-img',
    memberId: 'k',
    username: 'K',
    avatar: 'k',
    timestamp: '25:10',
    sentAt: { year: 2026, month: 12, day: 19, hour: 1, minute: 10 },
    text: 'sketch ready',
    fileMedia: {
      mediaId: 'media-sketch-1',
      kind: 'image',
      filename: 'rough_sketch.png',
      sizeLabel: '1 KB',
      fileType: 'PNG',
      displayMode: 'card',
      mediaPrompt: 'late-night desk sketch with blue monitor glow',
    },
  });
  aiConversations[0].messages.push({
    id: 'm-txt',
    memberId: 'k',
    username: 'K',
    avatar: 'k',
    timestamp: '25:12',
    sentAt: { year: 2026, month: 12, day: 19, hour: 1, minute: 12 },
    text: 'lyrics draft',
    fileMedia: {
      mediaId: 'media-lyrics-1',
      kind: 'text',
      filename: 'lyrics.txt',
      sizeLabel: '12 B',
      fileType: 'TXT',
      displayMode: 'card',
      textPreview: 'night rain..',
    },
  });

  const metaList = collectReferencedMediaMeta(
    [...conversations, ...aiConversations],
    INITIAL_CHARACTERS,
    INITIAL_VOICE_MEMBERS
  );
  assert.ok(metaList.some((m) => m.mediaId === 'media-sketch-1' && m.filename === 'rough_sketch.png'));
  assert.ok(metaList.some((m) => m.mediaId === 'media-lyrics-1' && m.filename === 'lyrics.txt'));

  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const txtBytes = strToU8('night rain..\nchorus v2');

  const zipBytes = buildBackupZipBytes(
    {
      version: 1,
      exportedAt: '2026-12-19T14:30:00.000Z',
      lang: 'zh',
      conversations,
      aiConversations,
      characters: INITIAL_CHARACTERS,
      members: INITIAL_VOICE_MEMBERS,
      activeConversationId: conversations[0].id,
      activeAiConversationId: aiConversations[0].id,
      activeCharacterId: INITIAL_CHARACTERS[0].id,
    },
    [
      {
        mediaId: 'media-sketch-1',
        mimeType: 'image/png',
        filename: 'rough_sketch.png',
        bytes: pngBytes,
      },
      {
        mediaId: 'media-lyrics-1',
        mimeType: 'text/plain;charset=utf-8',
        filename: 'lyrics.txt',
        bytes: txtBytes,
      },
    ]
  );

  assert.equal(isZipMagicBytes(zipBytes), true);
  assert.equal(isZipMagicBytes(strToU8('{"version":1}')), false);

  const parsedZip = parseBackupZipBytes(zipBytes);
  assert.equal(Object.keys(parsedZip.mediaFiles).length, 2);
  assert.deepEqual(parsedZip.mediaFiles['media-sketch-1'].bytes, pngBytes);
  assert.equal(parsedZip.mediaFiles['media-sketch-1'].filename, 'rough_sketch.png');
  assert.equal(parsedZip.mediaFiles['media-lyrics-1'].mimeType, 'text/plain;charset=utf-8');
  assert.deepEqual(parsedZip.mediaFiles['media-lyrics-1'].bytes, txtBytes);

  const restored = parseNightcordBackup(parsedZip.backupJsonText);
  assert.ok(restored);
  assert.equal(restored.lang, 'zh');
  assert.equal(restored.conversations.length, conversations.length);
  assert.equal(restored.aiConversations?.length, aiConversations.length);
  assert.equal(restored.conversations[0].messages.at(-1)?.fileMedia?.mediaId, 'media-sketch-1');
  assert.equal(restored.aiConversations?.[0].messages.at(-1)?.fileMedia?.mediaId, 'media-lyrics-1');
});

test('parseBackupZipBytes rejects invalid magic bytes, missing backup.json, and path traversal', () => {
  assert.equal(isSafeArchivePath('files/ok_name.png'), true);
  assert.equal(isSafeArchivePath('../evil.txt'), false);
  assert.equal(isSafeArchivePath('/etc/passwd'), false);
  assert.equal(isSafeArchivePath('files/../../secret.txt'), false);
  assert.equal(sanitizeArchiveSegment('../../a/b:c?.png'), 'a_b_c_.png');

  assert.throws(() => parseBackupZipBytes(strToU8('not a zip')), /INVALID_ZIP_MAGIC/);

  const missingJson = zipSync({ 'files/only.txt': strToU8('hi') });
  assert.throws(() => parseBackupZipBytes(missingJson), /MISSING_BACKUP_JSON/);

  const traversalZip = zipSync({
    [BACKUP_JSON_ENTRY]: strToU8(JSON.stringify({ version: 1 })),
    '../evil.txt': strToU8('boom'),
  });
  assert.throws(() => parseBackupZipBytes(traversalZip), /UNSAFE_ZIP_PATH/);

  const badManifestZip = zipSync({
    [BACKUP_JSON_ENTRY]: strToU8(
      JSON.stringify({
        version: 1,
        mediaManifest: {
          bad: { path: '../../escape.png', mimeType: 'image/png' },
        },
      })
    ),
  });
  assert.throws(() => parseBackupZipBytes(badManifestZip), /UNSAFE_MANIFEST_PATH/);
});
