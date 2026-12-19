import test from 'node:test';
import assert from 'node:assert/strict';
import { getUiText } from './i18n';
import { DEFAULT_AI_GLOBAL_CONFIG } from './aiClient';
import {
  INITIAL_CHARACTERS,
  INITIAL_MESSAGES,
  INITIAL_VOICE_MEMBERS,
  MAX_PLAYBACK_INTERVAL_MS,
  TEMPLATE_CONVERSATION_ID,
  addMemberStatusEvent,
  appendInputToken,
  applyCharacterGlobally,
  buildPlaybackTimeline,
  collectReferencedMediaIds,
  computeDisplayMessagesForPlayback,
  computePlaybackDelayMs,
  computePlaybackStepDelayMs,
  computePlaybackStepState,
  computeVisualViewportLayout,
  createFileMessage,
  createImageMessage,
  createInitialConversations,
  createNewConversation,
  createOutgoingMessage,
  deleteMessageAndRebuildDividers,
  detectFileMediaKind,
  extractFileType,
  formatDuration,
  formatJapaneseTime,
  formatNightcordFileMeta,
  getInitialPlaybackCursor,
  getSuggestedStatusEventTime,
  hydrateLegacyMessagesSentAt,
  invokeAction,
  isEditableFieldElement,
  parseNightcordBackup,
  removeCharacterAndMember,
  removeCharacterGlobally,
  removeMemberStatusEvent,
  resolveClampedOutgoingTimestamp,
  resolveConversationAiConfigs,
  resolveConversationRoster,
  resolveOutgoingTimestamp,
  setMemberOnlineStatus,
  setMemberPresenceStatus,
  syncMembersWithCharacters,
  syncUpsertMemberFromCharacter,
  toggleMemberMute,
  updateConversationRoster,
  upsertCharacter,
} from './nightcordState';
import {
  NIGHTCORD_CHANGELOG,
  dispatchAnalyticsHit,
  parseAnalyticsCountResponse,
  shouldDispatchAnalyticsHit,
} from './analyticsCount';
import {
  NIGHTCORD_HTML_TEMPLATE,
  NIGHTCORD_PALETTE_TOKENS,
  NIGHTCORD_STYLE_SKILL_MD,
  NIGHTCORD_TSX_TEMPLATE,
  isAdminSubpageLocation,
  isStageSubpageLocation,
  isTemplateSubpageLocation,
} from './nightcordTemplateCode';

test('initial template conversation and voice members match reference', () => {
  const convs = createInitialConversations();
  assert.equal(convs.length, 1);
  assert.equal(convs[0].id, TEMPLATE_CONVERSATION_ID);
  assert.equal(convs[0].isTemplate, true);
  assert.equal(convs[0].messages.length, INITIAL_MESSAGES.length);
  assert.equal(INITIAL_VOICE_MEMBERS.length, 4);
  assert.deepEqual(
    INITIAL_VOICE_MEMBERS.map((m) => m.name),
    ['K', '雪', 'えななん', 'Amia']
  );
});

test('createNewConversation rejects empty title and creates blank or templated conversation', () => {
  assert.equal(createNewConversation('   '), null);
  const blank = createNewConversation('雑談', false, new Date(2026, 10, 18, 2, 0));
  assert.ok(blank);
  assert.equal(blank.title, '雑談');
  assert.equal(blank.messages.length, 0);

  const copied = createNewConversation('コピー作業', true, new Date(2026, 10, 18, 2, 1));
  assert.ok(copied);
  assert.equal(copied.messages.length, INITIAL_MESSAGES.length);
  assert.equal(copied.isTemplate, false);
});

test('upsertCharacter creates new character and edits existing character', () => {
  const createdRes = upsertCharacter(INITIAL_CHARACTERS, {
    name: 'ミク',
    avatarType: 'amia',
  });
  assert.ok(createdRes.saved);
  assert.equal(createdRes.characters.length, INITIAL_CHARACTERS.length + 1);
  assert.equal(createdRes.saved.name, 'ミク');

  const editedRes = upsertCharacter(createdRes.characters, {
    id: createdRes.saved.id,
    name: '初音ミク',
    avatarType: 'yuki',
    customAvatarMediaId: 'media-1',
  });
  assert.ok(editedRes.saved);
  assert.equal(editedRes.characters.length, createdRes.characters.length);
  assert.equal(editedRes.saved.name, '初音ミク');
  assert.equal(editedRes.saved.customAvatarMediaId, 'media-1');
});

test('createOutgoingMessage and createFileMessage preserve sender and format Nightcord file cards', () => {
  assert.equal(createOutgoingMessage('   '), null);
  const sender = { id: 'c1', name: 'ミク', avatarType: 'enanan' as const, customAvatarMediaId: 'av-1' };
  const fixedDate = new Date(2026, 10, 18, 1, 5);
  const msg = createOutgoingMessage('  おつかれ  ', sender, fixedDate);
  assert.ok(msg);
  assert.equal(msg.username, 'ミク');
  assert.equal(msg.customAvatarMediaId, 'av-1');
  assert.equal(msg.timestamp, formatJapaneseTime(fixedDate));

  assert.equal(detectFileMediaKind('Vrough01.mp4', 'video/mp4'), 'video');
  assert.equal(detectFileMediaKind('MIX1_oke.mp3', 'audio/mpeg'), 'audio');
  assert.equal(detectFileMediaKind('歌詞_調整版01.txt', 'text/plain'), 'text');
  assert.equal(detectFileMediaKind('ラフA_04.jpg', 'image/jpeg'), 'image');

  const mp4Meta = formatNightcordFileMeta(220 * 1024 * 1024, 'Vrough01.mp4', 'video');
  assert.equal(mp4Meta.sizeLabel, '220MB MP4 ビデオ');
  const mp3Meta = formatNightcordFileMeta(7 * 1024 * 1024, 'MIX1_oke.mp3', 'audio');
  assert.equal(mp3Meta.sizeLabel, '7MB MP3');
  const txtMeta = formatNightcordFileMeta(1024, '歌詞_調整版01.txt', 'text');
  assert.equal(txtMeta.sizeLabel, '1KB テキスト');
  const jpgMeta = formatNightcordFileMeta(7 * 1024 * 1024, 'ラフA_04.jpg', 'image');
  assert.equal(jpgMeta.sizeLabel, '7MB JPG');

  const fileMsg = createFileMessage(
    {
      mediaId: 'vid-1',
      kind: 'video',
      filename: 'Vrough01.mp4',
      sizeLabel: mp4Meta.sizeLabel,
      fileType: mp4Meta.fileType,
      displayMode: 'card',
    },
    sender,
    '今の進捗',
    fixedDate
  );
  assert.equal(fileMsg.fileMedia?.kind, 'video');
  assert.equal(fileMsg.fileMedia?.filename, 'Vrough01.mp4');
  assert.equal(fileMsg.text, '今の進捗');
  assert.equal(extractFileType('ラフC.jpg'), 'JPG');
  assert.equal(formatDuration(65), '1:05');
});

test('i18n dictionary provides distinct zh, ja, and en control text with 6 onboarding steps and 5 AI guide steps', () => {
  const zh = getUiText('zh');
  const ja = getUiText('ja');
  const en = getUiText('en');
  assert.equal(zh.stepBadges.length, 6);
  assert.equal(ja.stepBadges.length, 6);
  assert.equal(en.stepBadges.length, 6);
  assert.equal(zh.stepBadges[5], '步骤 6 / 6');
  assert.equal(ja.stepBadges[5], 'ステップ 6 / 6');
  assert.equal(en.stepBadges[5], 'Step 6 / 6');
  assert.equal(zh.aiGuideBadges.length, 5);
  assert.equal(ja.aiGuideBadges.length, 5);
  assert.equal(en.aiGuideBadges.length, 5);
  assert.equal(zh.editChar, '编辑');
  assert.equal(ja.editChar, '編集');
  assert.equal(en.editChar, 'Edit');
  assert.equal(zh.emptyConvTitle('雑談'), '开始「雑談」的对话吧');
  assert.equal(en.emptyConvTitle('雑談'), 'Start chatting in "雑談"');
  assert.ok(zh.youtubeTutorialTitle.includes('YouTube'));
  assert.ok(ja.youtubeTutorialTitle.includes('YouTube'));
  assert.ok(en.youtubeTutorialTitle.includes('YouTube'));
  assert.equal(Boolean(INITIAL_MESSAGES[0].topClipped), false);
});

test('toggleMemberMute, setMemberOnlineStatus, appendInputToken, and invokeAction work', () => {
  const first = toggleMemberMute(INITIAL_VOICE_MEMBERS, 'k');
  assert.equal(first.updated?.muted, true);

  const offlineRes = setMemberOnlineStatus(INITIAL_VOICE_MEMBERS, 'k', false);
  assert.equal(offlineRes.updated?.online, false);
  assert.equal(offlineRes.updated?.status, 'offline');
  const onlineOnlyRes = setMemberPresenceStatus(offlineRes.members, 'k', 'online');
  assert.equal(onlineOnlyRes.updated?.online, true);
  assert.equal(onlineOnlyRes.updated?.status, 'online');
  const voiceRes = setMemberPresenceStatus(onlineOnlyRes.members, 'k', 'voice');
  assert.equal(voiceRes.updated?.online, true);
  assert.equal(voiceRes.updated?.status, 'voice');

  assert.equal(appendInputToken('了解', '♪'), '了解♪');

  let received = '';
  const fired = invokeAction(
    {
      onChannelSelect: (id) => {
        received = id;
      },
    },
    'onChannelSelect',
    'work'
  );
  assert.equal(fired, true);
  assert.equal(received, 'work');
});

test('custom date-time validation prevents earlier dates and supports 2000-3000 range', () => {
  const refNow = new Date(2026, 5, 18, 12, 0);

  const earlier = resolveOutgoingTimestamp(
    INITIAL_MESSAGES,
    { enabled: true, year: 2026, month: 6, day: 18, time: '01:35' },
    refNow
  );
  assert.equal(earlier.ok, false);

  const earlierYear = resolveOutgoingTimestamp(
    INITIAL_MESSAGES,
    { enabled: true, year: 2021, month: 6, day: 17, time: '23:59' },
    refNow
  );
  assert.equal(earlierYear.ok, false);

  const sameTime = resolveOutgoingTimestamp(
    INITIAL_MESSAGES,
    { enabled: true, year: 2026, month: 6, day: 18, time: '01:36' },
    refNow
  );
  assert.equal(sameTime.ok, true);
  if (sameTime.ok) {
    assert.equal(sameTime.timestamp, '今日 1:36');
  }

  const futureYear = resolveOutgoingTimestamp(
    INITIAL_MESSAGES,
    { enabled: true, year: 2999, month: 12, day: 31, time: '23:59' },
    refNow
  );
  assert.equal(futureYear.ok, true);
  if (futureYear.ok) {
    assert.equal(futureYear.timestamp, '2999年12月31日 23:59');
  }

  const yesterdayOnly = INITIAL_MESSAGES.slice(0, 7);
  const crossing = resolveOutgoingTimestamp(
    yesterdayOnly,
    { enabled: true, year: 2026, month: 6, day: 18, time: '00:10' },
    refNow
  );
  assert.equal(crossing.ok, true);
  if (crossing.ok) {
    assert.equal(crossing.timestamp, '今日 0:10');
    assert.equal(crossing.dividerBefore, '今日');
  }
});

test('computeDisplayMessagesForPlayback handles anchored-to-today and unanchored day rollover with message time preserved', () => {
  const baseNow = new Date(2026, 5, 18, 12, 0);
  const sender = INITIAL_CHARACTERS[0];
  const m1 = createOutgoingMessage('old year', sender, baseNow, {
    sentAt: { year: 2021, month: 6, day: 17, hour: 15, minute: 30 },
    timestamp: '2021年6月17日 15:30',
  })!;
  const m2 = createOutgoingMessage('same month', sender, baseNow, {
    sentAt: { year: 2026, month: 6, day: 13, hour: 23, minute: 13 },
    timestamp: '13日 23:13',
  })!;
  const m3 = createOutgoingMessage('next day', sender, baseNow, {
    sentAt: { year: 2026, month: 6, day: 14, hour: 0, minute: 5 },
    timestamp: '14日 0:05',
  })!;

  const anchored = computeDisplayMessagesForPlayback([m1, m2, m3], true, baseNow);
  assert.equal(anchored[0].timestamp, '2021年6月17日 15:30');
  assert.equal(anchored[1].timestamp, '13日 23:13');
  assert.equal(anchored[1].dividerBefore, '13日');
  assert.equal(anchored[2].timestamp, '14日 0:05');
  assert.equal(anchored[2].dividerBefore, '14日');

  const unanchoredStep2 = computeDisplayMessagesForPlayback([m1, m2], false, baseNow);
  assert.equal(unanchoredStep2[0].timestamp, '2021年6月17日 15:30');
  assert.equal(unanchoredStep2[1].timestamp, '今日 23:13');
  assert.equal(unanchoredStep2[1].dividerBefore, '今日');

  const unanchoredStep3 = computeDisplayMessagesForPlayback([m1, m2, m3], false, baseNow);
  assert.equal(unanchoredStep3[0].timestamp, '2021年6月17日 15:30');
  assert.equal(unanchoredStep3[1].timestamp, '昨日 23:13');
  assert.equal(unanchoredStep3[1].dividerBefore, '昨日');
  assert.equal(unanchoredStep3[2].timestamp, '今日 0:05');
  assert.equal(unanchoredStep3[2].dividerBefore, '今日');
});

test('collectReferencedMediaIds and parseNightcordBackup handle valid and invalid payloads', () => {
  const convs = createInitialConversations();
  const extraConv = createNewConversation('雑談', false);
  assert.ok(extraConv);
  extraConv.messages.push(
    createImageMessage(
      {
        mediaId: 'img-99',
        filename: 'a.jpg',
        sizeLabel: '1MB JPG',
        fileType: 'JPG',
        displayMode: 'card',
      },
      { id: 'c-custom', name: 'ミク', avatarType: 'k', customAvatarMediaId: 'av-99' }
    )
  );
  const allConvs = [...convs, extraConv];
  const ids = collectReferencedMediaIds(allConvs, [
    ...INITIAL_CHARACTERS,
    { id: 'c-custom', name: 'ミク', avatarType: 'k', customAvatarMediaId: 'av-99' },
  ]);
  assert.ok(ids.includes('img-99'));
  assert.ok(ids.includes('av-99'));

  const payload = JSON.stringify({
    version: 1,
    exportedAt: '2026-11-18T00:00:00.000Z',
    conversations: [extraConv],
    characters: INITIAL_CHARACTERS,
    activeConversationId: extraConv.id,
    activeCharacterId: 'yuki',
    media: { 'img-99': { mimeType: 'image/png', dataBase64: 'AAAA' } },
  });
  const parsed = parseNightcordBackup(payload);
  assert.ok(parsed);
  assert.equal(parsed.conversations.length, 2);
  assert.equal(parsed.activeConversationId, extraConv.id);
  assert.equal(parsed.activeCharacterId, 'yuki');
  assert.equal(parsed.media['img-99'].mimeType, 'image/png');

  assert.equal(parseNightcordBackup('not json'), null);
  assert.equal(parseNightcordBackup('{"conversations":[]}'), null);
});

test('computePlaybackDelayMs respects exact flow, proportional flow, fixed 0.5s-60s interval, and 0.5s floor', () => {
  assert.equal(computePlaybackDelayMs(INITIAL_MESSAGES, 0, 'timeline'), 1000);
  assert.equal(computePlaybackDelayMs(INITIAL_MESSAGES, 1, 'timeline', 2.5, 'proportional', 60), 2000);
  assert.equal(
    computePlaybackDelayMs(INITIAL_MESSAGES, 2, 'timeline', 2.5, 'proportional', 60),
    MAX_PLAYBACK_INTERVAL_MS
  );
  assert.equal(computePlaybackDelayMs(INITIAL_MESSAGES, 4, 'timeline', 2.5, 'proportional', 60), 1000);
  assert.equal(computePlaybackDelayMs(INITIAL_MESSAGES, 4, 'timeline', 2.5, 'proportional', 300), 500);
  assert.equal(computePlaybackDelayMs(INITIAL_MESSAGES, 1, 'timeline', 2.5, 'exact'), 120000);
  assert.equal(computePlaybackDelayMs(INITIAL_MESSAGES, 4, 'timeline', 2.5, 'exact'), 60000);

  assert.equal(computePlaybackDelayMs(INITIAL_MESSAGES, 2, 'even', 3), 3000);
  assert.equal(computePlaybackDelayMs(INITIAL_MESSAGES, 2, 'even', 60), 60000);
  assert.equal(computePlaybackDelayMs(INITIAL_MESSAGES, 2, 'even', 99), MAX_PLAYBACK_INTERVAL_MS);
  assert.equal(computePlaybackDelayMs(INITIAL_MESSAGES, 2, 'even', 0.1), 500);
});

test('UI template subpage routing and standalone template exports are valid', () => {
  assert.equal(
    isTemplateSubpageLocation({ pathname: '/', search: '?view=template', hash: '' }),
    true
  );
  assert.equal(
    isTemplateSubpageLocation({ pathname: '/', search: '', hash: '#template' }),
    true
  );
  assert.equal(
    isTemplateSubpageLocation({ pathname: '/template', search: '', hash: '' }),
    true
  );
  assert.equal(
    isTemplateSubpageLocation({ pathname: '/', search: '?autostart=1', hash: '' }),
    false
  );
  assert.ok(NIGHTCORD_PALETTE_TOKENS.some((t) => t.hex === '#3E365B'));
  assert.ok(NIGHTCORD_PALETTE_TOKENS.some((t) => t.hex === '#51476A'));
  assert.ok(NIGHTCORD_PALETTE_TOKENS.some((t) => t.hex === '#6B6483'));
  assert.ok(NIGHTCORD_TSX_TEMPLATE.includes('export function NightcordTemplate'));
  assert.ok(NIGHTCORD_HTML_TEMPLATE.includes('25時、ナイトコードで。'));
  assert.ok(NIGHTCORD_STYLE_SKILL_MD.startsWith('---'));
  assert.ok(NIGHTCORD_STYLE_SKILL_MD.includes('name: nightcord-ui-style'));
  assert.ok(NIGHTCORD_STYLE_SKILL_MD.includes('#3E365B'));
  assert.ok(NIGHTCORD_STYLE_SKILL_MD.includes('#51476A'));
  assert.ok(NIGHTCORD_STYLE_SKILL_MD.includes('#6B6483'));
  assert.ok(NIGHTCORD_STYLE_SKILL_MD.includes('#45DDFD'));
  assert.ok(NIGHTCORD_STYLE_SKILL_MD.includes('#FFDD57'));
  assert.ok(NIGHTCORD_STYLE_SKILL_MD.includes('#FE55A8'));
  assert.ok(NIGHTCORD_STYLE_SKILL_MD.includes('#29203B'));
  assert.ok(NIGHTCORD_STYLE_SKILL_MD.includes('#2C2946'));
  assert.ok(NIGHTCORD_STYLE_SKILL_MD.includes('228px'));
  assert.ok(NIGHTCORD_STYLE_SKILL_MD.includes('52px'));
  assert.ok(NIGHTCORD_STYLE_SKILL_MD.includes('M 50 7 A 43 43'));
  assert.ok(NIGHTCORD_STYLE_SKILL_MD.includes('M 59.3 11.8 A 32.5 38.2'));
  assert.ok(getUiText('zh').templateSkillTab.includes('SKILL.md'));
  assert.ok(getUiText('ja').templateSkillDownloadBtn.includes('SKILL.md'));
  assert.ok(getUiText('en').templateSkillJumpBtn.includes('SKILL.md'));
});

test('deleteMessageAndRebuildDividers keeps day dividers accurate after deletions', () => {
  const baseNow = new Date(2026, 10, 21, 10, 0);
  const sender = INITIAL_CHARACTERS[0];
  const yesterdayMsg = createOutgoingMessage('yesterday', sender, baseNow, {
    sentAt: { year: 2026, month: 11, day: 20, hour: 23, minute: 0 },
    timestamp: '昨日 23:00',
  })!;
  const todayFirst = createOutgoingMessage('today 1', sender, baseNow, {
    sentAt: { year: 2026, month: 11, day: 21, hour: 1, minute: 10 },
    timestamp: '今日 1:10',
    dividerBefore: '今日',
  })!;
  const todaySecond = createOutgoingMessage('today 2', sender, baseNow, {
    sentAt: { year: 2026, month: 11, day: 21, hour: 2, minute: 20 },
    timestamp: '今日 2:20',
  })!;

  const afterDeletingBoundary = deleteMessageAndRebuildDividers(
    [yesterdayMsg, todayFirst, todaySecond],
    todayFirst.id,
    baseNow
  );
  assert.equal(afterDeletingBoundary.length, 2);
  assert.equal(afterDeletingBoundary[0].dividerBefore, undefined);
  assert.equal(afterDeletingBoundary[1].dividerBefore, '今日');

  const afterDeletingYesterday = deleteMessageAndRebuildDividers(
    afterDeletingBoundary,
    yesterdayMsg.id,
    baseNow
  );
  assert.equal(afterDeletingYesterday.length, 1);
  assert.equal(afterDeletingYesterday[0].dividerBefore, undefined);
});

test('syncUpsertMemberFromCharacter, syncMembersWithCharacters, and removeCharacterAndMember keep sidebar in sync', () => {
  const createdRes = upsertCharacter(INITIAL_CHARACTERS, {
    name: 'ミク',
    avatarType: 'amia',
    customAvatarMediaId: 'av-miku',
  });
  assert.ok(createdRes.saved);

  const syncedOnAdd = syncUpsertMemberFromCharacter(INITIAL_VOICE_MEMBERS, createdRes.saved);
  assert.equal(syncedOnAdd.length, INITIAL_VOICE_MEMBERS.length + 1);
  const addedMember = syncedOnAdd.find((m) => m.id === createdRes.saved!.id);
  assert.ok(addedMember);
  assert.equal(addedMember.name, 'ミク');
  assert.equal(addedMember.status, 'online');
  assert.equal(addedMember.customAvatarMediaId, 'av-miku');

  const editedRes = upsertCharacter(createdRes.characters, {
    id: createdRes.saved.id,
    name: '初音ミク',
    avatarType: 'yuki',
    customAvatarMediaId: 'av-miku-2',
  });
  assert.ok(editedRes.saved);
  const syncedOnEdit = syncUpsertMemberFromCharacter(syncedOnAdd, editedRes.saved);
  assert.equal(syncedOnEdit.length, syncedOnAdd.length);
  const editedMember = syncedOnEdit.find((m) => m.id === editedRes.saved!.id);
  assert.equal(editedMember?.name, '初音ミク');
  assert.equal(editedMember?.avatar, 'yuki');
  assert.equal(editedMember?.customAvatarMediaId, 'av-miku-2');

  const reconciled = syncMembersWithCharacters(INITIAL_VOICE_MEMBERS, editedRes.characters);
  assert.equal(reconciled.length, INITIAL_VOICE_MEMBERS.length + 1);
  assert.equal(reconciled.find((m) => m.id === 'k')?.avatar, 'k-pink');

  const removedActive = removeCharacterAndMember(
    editedRes.characters,
    syncedOnEdit,
    editedRes.saved.id,
    editedRes.saved.id
  );
  assert.equal(removedActive.removed, true);
  assert.equal(removedActive.characters.length, INITIAL_CHARACTERS.length);
  assert.equal(removedActive.members.length, INITIAL_VOICE_MEMBERS.length);
  assert.equal(removedActive.activeCharacterId, INITIAL_CHARACTERS[0].id);

  const singleChar = [INITIAL_CHARACTERS[0]];
  const singleMember = [INITIAL_VOICE_MEMBERS[0]];
  const blocked = removeCharacterAndMember(
    singleChar,
    singleMember,
    singleChar[0].id,
    singleChar[0].id
  );
  assert.equal(blocked.removed, false);
  assert.equal(blocked.characters.length, 1);
});

test('timed member status events merge chronologically with messages and respect includeStatusEvents', () => {
  const baseNow = new Date(2026, 10, 22, 9, 0);
  const hydrated = hydrateLegacyMessagesSentAt(INITIAL_MESSAGES, baseNow);
  assert.ok(hydrated.every((m) => Boolean(m.sentAt)));
  assert.equal(hydrated[2].sentAt?.hour, 20);
  assert.equal(hydrated[2].sentAt?.minute, 36);

  const ev1Res = addMemberStatusEvent(
    [],
    'enanan',
    'offline',
    { year: 2026, month: 11, day: 21, hour: 20, minute: 37 },
    baseNow
  );
  const ev2Res = addMemberStatusEvent(
    ev1Res.events,
    'enanan',
    'voice',
    { year: 2026, month: 11, day: 22, hour: 1, minute: 35 },
    baseNow
  );
  assert.equal(ev2Res.events.length, 2);

  const suggested = getSuggestedStatusEventTime(hydrated, ev2Res.events, baseNow);
  assert.equal(suggested.day, 22);

  const mergedSteps = buildPlaybackTimeline(hydrated, ev2Res.events, true, baseNow);
  assert.equal(mergedSteps.length, hydrated.length + 2);
  assert.equal(mergedSteps[3].kind, 'status');
  if (mergedSteps[3].kind === 'status') {
    assert.equal(mergedSteps[3].event.memberId, 'enanan');
    assert.equal(mergedSteps[3].event.status, 'offline');
  }
  assert.equal(mergedSteps[8].kind, 'status');
  if (mergedSteps[8].kind === 'status') {
    assert.equal(mergedSteps[8].event.status, 'voice');
  }

  const stateAfterOffline = computePlaybackStepState(
    mergedSteps,
    4,
    hydrated,
    INITIAL_VOICE_MEMBERS,
    true,
    baseNow
  );
  assert.equal(stateAfterOffline.messages.length, 3);
  assert.equal(
    stateAfterOffline.members.find((m) => m.id === 'enanan')?.status,
    'offline'
  );
  assert.equal(stateAfterOffline.hasOfflineTransition, true);

  const stateAfterComeback = computePlaybackStepState(
    mergedSteps,
    9,
    hydrated,
    INITIAL_VOICE_MEMBERS,
    true,
    baseNow
  );
  assert.equal(stateAfterComeback.messages.length, 7);
  assert.equal(
    stateAfterComeback.members.find((m) => m.id === 'enanan')?.status,
    'voice'
  );

  const startFromMsg4 = getInitialPlaybackCursor(mergedSteps, 3);
  assert.equal(startFromMsg4, 3);

  const delayToOffline = computePlaybackStepDelayMs(mergedSteps, 3, 'timeline', 2.5, 'exact');
  assert.equal(delayToOffline, 60000);

  const messagesOnlySteps = buildPlaybackTimeline(hydrated, ev2Res.events, false, baseNow);
  assert.equal(messagesOnlySteps.length, hydrated.length);
  assert.ok(messagesOnlySteps.every((s) => s.kind === 'message'));

  const remaining = removeMemberStatusEvent(ev2Res.events, ev1Res.created.id);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].status, 'voice');
});

// 校验 Cloudflare Pages 配置、静态管理页文件以及无循环的路由重写规则
test('Cloudflare Pages wrangler.jsonc, public/admin/index.html, and public/_redirects have valid Pages config', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const rootDir = path.resolve(import.meta.dirname, '../..');

  const wranglerRaw = fs.readFileSync(path.join(rootDir, 'wrangler.jsonc'), 'utf-8');
  const wranglerConfig = JSON.parse(wranglerRaw) as {
    pages_build_output_dir?: string;
    main?: unknown;
    assets?: unknown;
    observability?: unknown;
    analytics_engine_datasets?: unknown;
    d1_databases?: Array<{ binding?: string; database_name?: string; database_id?: string }>;
  };
  assert.equal(wranglerConfig.pages_build_output_dir, './dist');
  assert.equal(wranglerConfig.main, undefined);
  assert.equal(wranglerConfig.assets, undefined);
  assert.equal(wranglerConfig.observability, undefined);
  assert.equal(wranglerConfig.analytics_engine_datasets, undefined);
  assert.deepEqual(wranglerConfig.d1_databases, [
    {
      binding: 'DB',
      database_name: 'nightcord-db',
      database_id: '74239489-3781-4761-af3b-4d136d6bff2f',
    },
  ]);
  assert.equal(fs.existsSync(path.join(rootDir, 'wrangler.toml')), false);

  const migrationPath = path.join(rootDir, 'migrations/0001_create_site_stats.sql');
  assert.equal(fs.existsSync(migrationPath), true);
  const migrationSql = fs.readFileSync(migrationPath, 'utf-8');
  assert.ok(migrationSql.includes('CREATE TABLE site_stats'));
  assert.ok(migrationSql.includes('CHECK (id = 1)'));
  assert.ok(migrationSql.includes('INSERT INTO site_stats (id, total)'));
  assert.ok(migrationSql.includes('VALUES (1, 0)'));

  const adminHtmlPath = path.join(rootDir, 'public/admin/index.html');
  assert.equal(fs.existsSync(adminHtmlPath), true);
  const adminHtml = fs.readFileSync(adminHtmlPath, 'utf-8');
  assert.ok(adminHtml.includes('/api/count'));
  assert.ok(adminHtml.includes('admin-visit-count'));

  const redirectsRaw = fs.readFileSync(path.join(rootDir, 'public/_redirects'), 'utf-8');
  const rules = redirectsRaw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'))
    .map((line) => line.split(/\s+/));

  assert.ok(rules.length > 0);
  const adminRule = rules.find(([source]) => source === '/admin');
  assert.deepEqual(adminRule, ['/admin', '/admin/index.html', '200']);

  const sources = new Set<string>();
  for (const parts of rules) {
    const [source, destination] = parts;
    assert.ok(source && destination);
    assert.notEqual(source, '/*');
    assert.notEqual(source, destination);
    assert.notEqual(destination, '/index.html');
    sources.add(source);
  }
  for (const [, destination] of rules) {
    assert.equal(sources.has(destination), false);
  }
});

test('resolveClampedOutgoingTimestamp clamps earlier dates and collectReferencedMediaIds includes user avatar extras', () => {
  const refNow = new Date(2026, 10, 22, 1, 0);
  const k = INITIAL_CHARACTERS[0];
  const prevMsg = createOutgoingMessage('前条', k, new Date(2026, 10, 22, 3, 15))!;

  const clampedPast = resolveClampedOutgoingTimestamp(
    [prevMsg],
    { year: 2026, month: 10, day: 21, hour: 23, minute: 0 },
    refNow
  );
  assert.equal(clampedPast.sentAt.year, 2026);
  assert.equal(clampedPast.sentAt.month, 11);
  assert.equal(clampedPast.sentAt.day, 22);
  assert.equal(clampedPast.sentAt.hour, 3);
  assert.equal(clampedPast.sentAt.minute, 15);
  assert.equal(clampedPast.dividerBefore, undefined);

  const nextDay = resolveClampedOutgoingTimestamp(
    [prevMsg],
    { year: 2026, month: 11, day: 23, hour: 0, minute: 5 },
    refNow
  );
  assert.equal(nextDay.sentAt.day, 23);
  assert.equal(nextDay.sentAt.minute, 5);
  assert.equal(nextDay.dividerBefore, '23日');

  const realtimeClamped = resolveClampedOutgoingTimestamp([prevMsg], undefined, refNow);
  assert.equal(realtimeClamped.sentAt.hour, 3);
  assert.equal(realtimeClamped.sentAt.minute, 15);

  const ids = collectReferencedMediaIds([], INITIAL_CHARACTERS, INITIAL_VOICE_MEMBERS, [
    'ai-user-avatar-1',
    undefined,
  ]);
  assert.ok(ids.includes('ai-user-avatar-1'));
});

test('parseNightcordBackup preserves aiConversations with statusEvents, sanitized AI configs, lang, and collectReferencedMediaIds captures AI media', () => {
  const baseNow = new Date(2026, 10, 22, 1, 20);
  const convs = createInitialConversations();
  const k = INITIAL_CHARACTERS[0];
  const aiMsg = createFileMessage(
    {
      mediaId: 'ai-file-1',
      kind: 'text',
      filename: 'lyrics_v2.txt',
      sizeLabel: '1KB テキスト',
      fileType: 'TXT',
      displayMode: 'card',
      textPreview: '夜明けのメロディ',
    },
    k,
    '仮歌詞',
    baseNow
  );
  const aiConv = {
    id: 'ai-conv-room',
    title: '深夜AIルーム',
    isTemplate: false,
    messages: [aiMsg],
    statusEvents: [
      {
        id: 'stat-ai-1',
        memberId: 'enanan',
        status: 'offline' as const,
        sentAt: { year: 2026, month: 11, day: 22, hour: 1, minute: 25 },
      },
    ],
  };

  const referencedIds = collectReferencedMediaIds(
    [...convs, aiConv],
    INITIAL_CHARACTERS,
    INITIAL_VOICE_MEMBERS,
    ['ai-user-av-77']
  );
  assert.ok(referencedIds.includes('ai-file-1'));
  assert.ok(referencedIds.includes('ai-user-av-77'));

  const backupJson = JSON.stringify({
    version: 1,
    exportedAt: '2026-11-22T01:30:00.000Z',
    conversations: convs,
    aiConversations: [aiConv],
    characters: INITIAL_CHARACTERS,
    members: INITIAL_VOICE_MEMBERS,
    activeConversationId: convs[0].id,
    activeAiConversationId: aiConv.id,
    activeCharacterId: 'k',
    lang: 'zh',
    aiCharacterConfigs: {
      k: {
        protocol: 'deepseek',
        baseUrl: 'https://api.deepseek.com/v1',
        apiKey: 'ds-char-key',
        model: 'deepseek-chat',
        systemPrompt: '静かな作曲家',
        temperature: 4.5,
      },
    },
    aiGlobalConfig: {
      useGlobalApi: true,
      protocol: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'global-key',
      model: 'gpt-4o-mini',
      aiFollowUpEnabled: true,
      aiFollowUpProbability: 65,
      userDisplayName: '奏ファン',
      userAvatar: 'amia',
      userAvatarMediaId: 'ai-user-av-77',
      userPersona: '深夜作词同伴',
      worldviewPrompt: '25時にナイトコードで作業する世界',
      timeMode: 'ai_inferred',
      replyLength: 'detailed',
      temperature: -1,
    },
    media: {
      'ai-file-1': { mimeType: 'text/plain', dataBase64: 'SGVsbG8=' },
      'ai-user-av-77': { mimeType: 'image/png', dataBase64: 'AAAA' },
    },
  });

  const parsed = parseNightcordBackup(backupJson);
  assert.ok(parsed);
  assert.equal(parsed.lang, 'zh');
  assert.equal(parsed.activeAiConversationId, 'ai-conv-room');
  assert.equal(parsed.aiConversations?.length, 1);
  assert.equal(parsed.aiConversations?.[0].messages.length, 1);
  assert.equal(parsed.aiConversations?.[0].statusEvents?.length, 1);
  assert.equal(parsed.aiConversations?.[0].statusEvents?.[0].memberId, 'enanan');
  assert.equal(parsed.aiConversations?.[0].statusEvents?.[0].status, 'offline');
  assert.equal(parsed.aiCharacterConfigs?.k.protocol, 'deepseek');
  assert.equal(parsed.aiCharacterConfigs?.k.temperature, 1.5);
  assert.equal(parsed.aiGlobalConfig?.userAvatar, 'amia');
  assert.equal(parsed.aiGlobalConfig?.userAvatarMediaId, 'ai-user-av-77');
  assert.equal(parsed.aiGlobalConfig?.replyLength, 'detailed');
  assert.equal(parsed.aiGlobalConfig?.temperature, 0);
  assert.equal(parsed.aiGlobalConfig?.timeMode, 'ai_inferred');
  assert.equal(parsed.aiGlobalConfig?.worldviewPrompt, '25時にナイトコードで作業する世界');
  assert.equal(parsed.aiGlobalConfig?.userPersona, '深夜作词同伴');
  assert.equal(parsed.media['ai-file-1'].mimeType, 'text/plain');
  assert.equal(parsed.media['ai-user-av-77'].mimeType, 'image/png');
});

test('createOutgoingMessage, createFileMessage, and parseNightcordBackup preserve isBold flag', () => {
  const now = new Date(2026, 10, 24, 2, 15);
  const k = INITIAL_CHARACTERS[0];
  const boldText = createOutgoingMessage('重要な連絡', k, now, { isBold: true })!;
  assert.equal(boldText.isBold, true);

  const normalText = createOutgoingMessage('普通の連絡', k, now)!;
  assert.equal(normalText.isBold, undefined);

  const boldFile = createFileMessage(
    {
      mediaId: 'img-b1',
      kind: 'image',
      filename: 'rough.jpg',
      sizeLabel: '2MB JPG',
      fileType: 'JPG',
      displayMode: 'card',
    },
    k,
    'これ確認して',
    now,
    { isBold: true }
  );
  assert.equal(boldFile.isBold, true);

  const convs = createInitialConversations();
  convs[0].messages.push(boldText);
  const backupStr = JSON.stringify({
    version: 1,
    exportedAt: now.toISOString(),
    conversations: convs,
    characters: INITIAL_CHARACTERS,
    members: INITIAL_VOICE_MEMBERS,
    activeConversationId: convs[0].id,
    activeCharacterId: 'k',
    media: {},
  });
  const parsed = parseNightcordBackup(backupStr);
  assert.ok(parsed);
  const restoredBold = parsed.conversations[0].messages.find((m) => m.id === boldText.id);
  assert.equal(restoredBold?.isBold, true);
});

test('isAdminSubpageLocation, parseAnalyticsCountResponse, and NIGHTCORD_CHANGELOG validate cleanly', () => {
  assert.equal(isAdminSubpageLocation({ pathname: '/admin', search: '', hash: '' }), true);
  assert.equal(isAdminSubpageLocation({ pathname: '/admin/', search: '', hash: '' }), true);
  assert.equal(isAdminSubpageLocation({ pathname: '/', search: '?view=admin', hash: '' }), true);
  assert.equal(isAdminSubpageLocation({ pathname: '/', search: '', hash: '#admin' }), true);
  assert.equal(isAdminSubpageLocation({ pathname: '/', search: '', hash: '' }), false);
  assert.equal(isAdminSubpageLocation({ pathname: '/template', search: '', hash: '' }), false);

  assert.equal(parseAnalyticsCountResponse({ count: 123 }), 123);
  assert.equal(parseAnalyticsCountResponse({ count: '45.6' }), 46);
  assert.equal(parseAnalyticsCountResponse({ count: 0 }), 0);
  assert.equal(parseAnalyticsCountResponse({ count: -1 }), null);
  assert.equal(parseAnalyticsCountResponse({ count: null }), null);
  assert.equal(parseAnalyticsCountResponse('bad'), null);

  assert.deepEqual(
    NIGHTCORD_CHANGELOG.map((entry) => entry.version),
    ['v2.8', 'v2.7', 'v2.6', 'v2.5', 'v2.4', 'v2.3', 'v2.2', 'v2.1', 'v2.0']
  );
  for (const entry of NIGHTCORD_CHANGELOG) {
    assert.ok(entry.version);
    assert.ok(entry.date);
    assert.ok(entry.locales.zh.items.length >= 3);
    assert.ok(entry.locales.ja.items.length >= 3);
    assert.ok(entry.locales.en.items.length >= 3);
  }
});

test('Cloudflare Pages Functions hit.js and count.js increment and query D1 site_stats safely', async () => {
  const path = await import('node:path');
  const { pathToFileURL } = await import('node:url');
  const rootDir = path.resolve(import.meta.dirname, '../..');

  const hitModule = (await import(pathToFileURL(path.join(rootDir, 'functions/api/hit.js')).href)) as {
    onRequest: (ctx: unknown) => Promise<Response>;
  };
  const countModule = (await import(pathToFileURL(path.join(rootDir, 'functions/api/count.js')).href)) as {
    onRequest: (ctx: unknown) => Promise<Response>;
  };

  // 1. 缺少 DB binding 时 hit/count 均明确返回 HTTP 500，不伪装成功或 0
  const hitMissingDb = await hitModule.onRequest({ env: {} });
  assert.equal(hitMissingDb.status, 500);
  assert.equal(hitMissingDb.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await hitMissingDb.json(), { ok: false, error: 'MISSING_DB_BINDING' });

  const countMissingDb = await countModule.onRequest({ env: {} });
  assert.equal(countMissingDb.status, 500);
  assert.equal(countMissingDb.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await countMissingDb.json(), { count: null, error: 'MISSING_DB_BINDING' });

  // 2. 模拟正常 D1 原子累加与查询
  let total = 42;
  const hitStatements: string[] = [];
  const countStatements: string[] = [];
  const okDb = {
    prepare(sql: string) {
      return {
        async run() {
          hitStatements.push(sql);
          total += 1;
          return { success: true, meta: { changes: 1 } };
        },
        async first() {
          countStatements.push(sql);
          return { total };
        },
      };
    },
  };

  const hitRes = await hitModule.onRequest({ env: { DB: okDb } });
  assert.equal(hitRes.status, 204);
  assert.equal(hitRes.headers.get('Cache-Control'), 'no-store');
  assert.equal(await hitRes.text(), '');
  assert.equal(hitStatements.length, 1);
  assert.ok(hitStatements[0].includes('UPDATE site_stats'));
  assert.ok(hitStatements[0].includes('total = total + 1'));

  const countRes = await countModule.onRequest({ env: { DB: okDb } });
  assert.equal(countRes.status, 200);
  assert.equal(countRes.headers.get('Cache-Control'), 'no-store');
  assert.equal(countStatements.length, 1);
  assert.ok(countStatements[0].includes('SELECT total'));
  assert.deepEqual(await countRes.json(), { count: 43 });

  // 3. 数据行未初始化时返回 500，绝不伪装成功或返回 0
  const emptyRowDb = {
    prepare() {
      return {
        async run() {
          return { success: true, meta: { changes: 0 } };
        },
        async first() {
          return null;
        },
      };
    },
  };

  const unseededHitRes = await hitModule.onRequest({ env: { DB: emptyRowDb } });
  assert.equal(unseededHitRes.status, 500);
  assert.deepEqual(await unseededHitRes.json(), { ok: false, error: 'SITE_STATS_NOT_INITIALIZED' });

  const unseededCountRes = await countModule.onRequest({ env: { DB: emptyRowDb } });
  assert.equal(unseededCountRes.status, 500);
  assert.deepEqual(await unseededCountRes.json(), { count: null, error: 'SITE_STATS_NOT_FOUND' });

  // 4. D1 抛出异常时返回 500 与明确错误
  const brokenDb = {
    prepare() {
      return {
        async run() {
          throw new Error('no such table: site_stats');
        },
        async first() {
          throw new Error('no such table: site_stats');
        },
      };
    },
  };

  const failHitRes = await hitModule.onRequest({ env: { DB: brokenDb } });
  assert.equal(failHitRes.status, 500);
  assert.deepEqual(await failHitRes.json(), {
    ok: false,
    error: 'D1_WRITE_FAILED',
    detail: 'no such table: site_stats',
  });

  const failCountRes = await countModule.onRequest({ env: { DB: brokenDb } });
  assert.equal(failCountRes.status, 500);
  assert.deepEqual(await failCountRes.json(), {
    count: null,
    error: 'D1_QUERY_FAILED',
    detail: 'no such table: site_stats',
  });
});

test('iOS viewport helpers reset cleanly when keyboard dismisses and private oldcolor.skill stays outside public/', async () => {
  assert.equal(isEditableFieldElement('INPUT'), true);
  assert.equal(isEditableFieldElement('textarea'), true);
  assert.equal(isEditableFieldElement('Select'), true);
  assert.equal(isEditableFieldElement('button'), false);
  assert.equal(isEditableFieldElement(null), false);

  const openKeyboard = computeVisualViewportLayout({
    layoutHeight: 844,
    visualHeight: 500,
    visualOffsetTop: 12,
    hasFocusedInput: true,
  });
  assert.deepEqual(openKeyboard, {
    keyboardOpen: true,
    heightPx: 500,
    offsetTopPx: 12,
  });

  const dismissedKeyboard = computeVisualViewportLayout({
    layoutHeight: 844,
    visualHeight: 500,
    visualOffsetTop: 12,
    hasFocusedInput: false,
  });
  assert.deepEqual(dismissedKeyboard, {
    keyboardOpen: false,
    heightPx: null,
    offsetTopPx: 0,
  });

  const restoredFullViewport = computeVisualViewportLayout({
    layoutHeight: 844,
    visualHeight: 844,
    visualOffsetTop: 0,
    hasFocusedInput: true,
  });
  assert.deepEqual(restoredFullViewport, {
    keyboardOpen: false,
    heightPx: null,
    offsetTopPx: 0,
  });

  const fs = await import('node:fs');
  const path = await import('node:path');
  const rootDir = path.resolve(import.meta.dirname, '../..');
  assert.equal(fs.existsSync(path.join(rootDir, 'oldcolor.skill')), true);
  assert.equal(fs.existsSync(path.join(rootDir, 'public/oldcolor.skill')), false);
  const oldSkillContent = fs.readFileSync(path.join(rootDir, 'oldcolor.skill'), 'utf-8');
  assert.ok(oldSkillContent.includes('#211A2C'));
  assert.ok(oldSkillContent.includes('#2E243D'));
  assert.ok(oldSkillContent.includes('#3F3352'));
});

test('Studio default mode fallback, i18n copy, and separated tri-lingual README files validate cleanly', async () => {
  const { loadSavedMode } = await import('./localStorageStore');
  assert.equal(loadSavedMode(), 'studio');

  for (const lang of ['zh', 'ja', 'en'] as const) {
    const t = getUiText(lang);
    assert.ok(t.switchImmersiveBtn.trim().length > 0);
    assert.ok(t.emptyConvSubStudio.trim().length > 0);
    assert.ok(t.studioSpeakerLabel.trim().length > 0);
    assert.ok(t.studioGestureHint.trim().length > 0);
  }

  const fs = await import('node:fs');
  const path = await import('node:path');
  const rootDir = path.resolve(import.meta.dirname, '../..');

  const zhReadme = fs.readFileSync(path.join(rootDir, 'README.md'), 'utf-8');
  const jaReadme = fs.readFileSync(path.join(rootDir, 'README.ja.md'), 'utf-8');
  const enReadme = fs.readFileSync(path.join(rootDir, 'README.en.md'), 'utf-8');

  assert.ok(zhReadme.includes('README.ja.md'));
  assert.ok(zhReadme.includes('README.en.md'));
  assert.ok(zhReadme.includes('## 一、主页面功能'));
  assert.equal(zhReadme.includes('## 日本語ガイド'), false);
  assert.equal(zhReadme.includes('## English Guide'), false);

  assert.ok(jaReadme.includes('README.md'));
  assert.ok(jaReadme.includes('README.en.md'));
  assert.ok(jaReadme.includes('## 1. メイン画面の機能'));
  assert.equal(jaReadme.includes('## 一、主页面功能'), false);
  assert.equal(jaReadme.includes('## 1. Main Workspace'), false);

  assert.ok(enReadme.includes('README.md'));
  assert.ok(enReadme.includes('README.ja.md'));
  assert.ok(enReadme.includes('## 1. Main Workspace'));
  assert.equal(enReadme.includes('## 一、主页面功能'), false);
  assert.equal(enReadme.includes('## 1. メイン画面の機能'), false);
});

test('per-conversation independent rosters, global character add/remove, per-conversation AI configs, and Stage routing work cleanly', () => {
  const convA = createInitialConversations()[0];
  const convB = createNewConversation('別ルーム', false, new Date(2026, 11, 1, 2, 0))!;
  assert.ok(convB.characters && convB.characters.length === 4);

  // Scoped add/edit in convB does not mutate convA
  let list = [convA, convB];
  list = updateConversationRoster(list, convB.id, INITIAL_CHARACTERS, INITIAL_VOICE_MEMBERS, 'k', (base) => {
    const added = upsertCharacter(base.characters, {
      name: 'ミク',
      avatarType: 'amia',
      customAvatarMediaId: 'miku-av-b',
    });
    assert.ok(added.saved);
    return {
      characters: added.characters,
      members: syncUpsertMemberFromCharacter(base.members, added.saved),
      activeCharacterId: added.saved.id,
    };
  });

  const rosterA = resolveConversationRoster(list[0], INITIAL_CHARACTERS, INITIAL_VOICE_MEMBERS, 'k');
  const rosterB = resolveConversationRoster(list[1], INITIAL_CHARACTERS, INITIAL_VOICE_MEMBERS, 'k');
  assert.equal(rosterA.characters.length, 4);
  assert.equal(rosterB.characters.length, 5);
  assert.equal(rosterB.characters.some((c) => c.name === 'ミク'), true);
  assert.equal(rosterA.characters.some((c) => c.name === 'ミク'), false);

  // Global add applies same shared character ID to both convA and convB
  const globalAdd = applyCharacterGlobally(
    list,
    { name: 'リン', avatarType: 'enanan', customAvatarMediaId: 'rin-av' },
    INITIAL_CHARACTERS,
    INITIAL_VOICE_MEMBERS,
    'k',
    new Date(2026, 11, 1, 2, 5)
  );
  assert.ok(globalAdd.saved);
  assert.equal(globalAdd.conversations[0].characters?.length, 5);
  assert.equal(globalAdd.conversations[1].characters?.length, 6);
  assert.ok(globalAdd.conversations[0].characters?.some((c) => c.id === globalAdd.saved!.id));
  assert.ok(globalAdd.conversations[1].characters?.some((c) => c.id === globalAdd.saved!.id));

  // Global remove strips shared character across all conversations
  const globalRemove = removeCharacterGlobally(
    globalAdd.conversations,
    globalAdd.saved.id,
    INITIAL_CHARACTERS,
    INITIAL_VOICE_MEMBERS,
    'k'
  );
  assert.equal(globalRemove.removedCount, 2);
  assert.equal(globalRemove.conversations[0].characters?.length, 4);
  assert.equal(globalRemove.conversations[1].characters?.length, 5);

  // Global remove refuses to drop a 1-character conversation below 1 member
  const singleConv = {
    ...convB,
    characters: [INITIAL_CHARACTERS[0]],
    members: [INITIAL_VOICE_MEMBERS[0]],
    activeCharacterId: INITIAL_CHARACTERS[0].id,
  };
  const guardedRemove = removeCharacterGlobally(
    [singleConv],
    INITIAL_CHARACTERS[0].id,
    INITIAL_CHARACTERS,
    INITIAL_VOICE_MEMBERS,
    'k'
  );
  assert.equal(guardedRemove.removedCount, 0);
  assert.equal(guardedRemove.conversations[0].characters?.length, 1);

  // Per-conversation AI API configs + backup round-trip + media scan
  const aiConvWithScopedCfg = {
    ...list[1],
    aiCharacterConfigs: {
      k: {
        protocol: 'deepseek' as const,
        baseUrl: 'https://api.deepseek.com/v1',
        apiKey: 'sk-scoped-k',
        model: 'deepseek-chat',
        systemPrompt: '部屋B専用プロンプト',
        temperature: 0.7,
      },
    },
    aiGlobalConfig: {
      ...DEFAULT_AI_GLOBAL_CONFIG,
      useGlobalApi: true,
      protocol: 'openai' as const,
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-room-b-global',
      model: 'gpt-4o-mini',
      aiFollowUpEnabled: false,
      aiFollowUpProbability: 20,
      userDisplayName: '部屋Bユーザー',
      userAvatar: 'yuki' as const,
      userAvatarMediaId: 'scoped-user-av',
      userPersona: '',
      worldviewPrompt: '',
      timeMode: 'realtime' as const,
      replyLength: 'short' as const,
      detailedMaxChars: 200,
      webSearchEnabled: false,
      thinkingEnabled: false,
      temperature: 0.6,
      timeFrequency: 'balanced' as const,
      outputLanguage: 'auto' as const,
    },
  };
  const resolvedAi = resolveConversationAiConfigs(aiConvWithScopedCfg, {}, {
    ...DEFAULT_AI_GLOBAL_CONFIG,
    useGlobalApi: false,
    protocol: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    apiKey: '',
    model: 'gemini-2.5-flash',
    aiFollowUpEnabled: true,
    aiFollowUpProbability: 30,
    userDisplayName: 'あなた',
    userAvatar: 'k',
    userPersona: '',
    worldviewPrompt: '',
    timeMode: 'realtime',
    replyLength: 'short',
    detailedMaxChars: 200,
    webSearchEnabled: false,
    thinkingEnabled: false,
    temperature: 0.85,
    timeFrequency: 'balanced',
    outputLanguage: 'auto',
  });
  assert.equal(resolvedAi.aiCharacterConfigs.k.model, 'deepseek-chat');
  assert.equal(resolvedAi.aiGlobalConfig.userDisplayName, '部屋Bユーザー');

  const collected = collectReferencedMediaIds([list[0], aiConvWithScopedCfg], INITIAL_CHARACTERS);
  assert.ok(collected.includes('miku-av-b'));
  assert.ok(collected.includes('scoped-user-av'));

  const backupParsed = parseNightcordBackup(
    JSON.stringify({
      version: 1,
      exportedAt: '2026-12-11T10:00:00.000Z',
      conversations: [list[0], aiConvWithScopedCfg],
      characters: INITIAL_CHARACTERS,
      members: INITIAL_VOICE_MEMBERS,
      activeConversationId: list[0].id,
      activeCharacterId: 'k',
      media: {},
    })
  );
  assert.ok(backupParsed);
  assert.equal(backupParsed.conversations[1].characters?.length, 5);
  assert.equal(backupParsed.conversations[1].aiCharacterConfigs?.k.model, 'deepseek-chat');
  assert.equal(backupParsed.conversations[1].aiGlobalConfig?.userDisplayName, '部屋Bユーザー');

  // Stage routing checks
  assert.equal(isStageSubpageLocation({ pathname: '/stage', search: '', hash: '' }), true);
  assert.equal(isStageSubpageLocation({ pathname: '/stage/', search: '', hash: '' }), true);
  assert.equal(isStageSubpageLocation({ pathname: '/', search: '?view=stage', hash: '' }), true);
  assert.equal(isStageSubpageLocation({ pathname: '/', search: '', hash: '#stage' }), true);
  assert.equal(isStageSubpageLocation({ pathname: '/', search: '', hash: '' }), false);
  assert.equal(isStageSubpageLocation({ pathname: '/template', search: '', hash: '' }), false);
});

test('vite.config.ts enforces ES2015 / Chrome 74 syntax lowering via built-in esbuild without plugin-legacy', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const rootDir = path.resolve(import.meta.dirname, '../..');
  const viteConfigText = fs.readFileSync(path.join(rootDir, 'vite.config.ts'), 'utf-8');
  const pkgJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf-8'));

  assert.match(viteConfigText, /target:\s*['"]es2015['"]/);
  assert.match(viteConfigText, /cssTarget:\s*['"]chrome74['"]/);
  assert.match(viteConfigText, /minify:\s*['"]esbuild['"]/);
  assert.match(viteConfigText, /optimizeDeps:\s*\{/);

  assert.equal(Boolean(pkgJson.dependencies?.['@vitejs/plugin-legacy']), false);
  assert.equal(Boolean(pkgJson.devDependencies?.['@vitejs/plugin-legacy']), false);
});

test('Cloudflare Pages Functions support CORS and safe OPTIONS/HEAD methods without spurious D1 writes', async () => {
  const path = await import('node:path');
  const { pathToFileURL } = await import('node:url');
  const rootDir = path.resolve(import.meta.dirname, '../..');

  const hitModule = (await import(pathToFileURL(path.join(rootDir, 'functions/api/hit.js')).href)) as {
    onRequest: (ctx: unknown) => Promise<Response>;
  };
  const countModule = (await import(pathToFileURL(path.join(rootDir, 'functions/api/count.js')).href)) as {
    onRequest: (ctx: unknown) => Promise<Response>;
  };

  let hitWrites = 0;
  let countReads = 0;
  const okDb = {
    prepare() {
      return {
        async run() {
          hitWrites += 1;
          return { success: true, meta: { changes: 1 } };
        },
        async first() {
          countReads += 1;
          return { total: 88 };
        },
      };
    },
  };

  const optHit = await hitModule.onRequest({ request: new Request('https://example.com/api/hit', { method: 'OPTIONS' }), env: { DB: okDb } });
  assert.equal(optHit.status, 204);
  assert.equal(optHit.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(hitWrites, 0);

  const headHit = await hitModule.onRequest({ request: new Request('https://example.com/api/hit', { method: 'HEAD' }), env: { DB: okDb } });
  assert.equal(headHit.status, 204);
  assert.equal(headHit.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(hitWrites, 0);

  const postHit = await hitModule.onRequest({
    request: new Request('https://example.com/api/hit', { method: 'POST', body: 'ping=1' }),
    env: { DB: okDb },
  });
  assert.equal(postHit.status, 200);
  assert.equal(postHit.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(postHit.headers.get('Alt-Svc'), 'clear');
  assert.equal(postHit.headers.get('Vary'), 'Origin');
  assert.deepEqual(await postHit.json(), { ok: true });
  assert.equal(hitWrites, 1);

  const delHit = await hitModule.onRequest({ request: new Request('https://example.com/api/hit', { method: 'DELETE' }), env: { DB: okDb } });
  assert.equal(delHit.status, 405);
  assert.equal(delHit.headers.get('Access-Control-Allow-Origin'), '*');

  const optCount = await countModule.onRequest({ request: new Request('https://example.com/api/count', { method: 'OPTIONS' }), env: { DB: okDb } });
  assert.equal(optCount.status, 204);
  assert.equal(optCount.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(countReads, 0);

  const headCount = await countModule.onRequest({ request: new Request('https://example.com/api/count', { method: 'HEAD' }), env: { DB: okDb } });
  assert.equal(headCount.status, 200);
  assert.equal(headCount.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(await headCount.text(), '');
  assert.equal(countReads, 1);

  const postCount = await countModule.onRequest({ request: new Request('https://example.com/api/count', { method: 'POST' }), env: { DB: okDb } });
  assert.equal(postCount.status, 405);
});

test('analytics hit dispatch guards offline/admin/non-http contexts and prefers sendBeacon', async () => {
  assert.equal(shouldDispatchAnalyticsHit({ isAdmin: true, onLine: true, protocol: 'https:' }), false);
  assert.equal(shouldDispatchAnalyticsHit({ isAdmin: false, onLine: false, protocol: 'https:' }), false);
  assert.equal(shouldDispatchAnalyticsHit({ isAdmin: false, onLine: true, protocol: 'capacitor:' }), false);
  assert.equal(shouldDispatchAnalyticsHit({ isAdmin: false, onLine: true, protocol: 'https:' }), true);

  let beaconCalled = 0;
  let beaconPayload: unknown = null;
  let fetchCalled = 0;
  assert.equal(
    dispatchAnalyticsHit({
      isAdmin: false,
      onLine: true,
      protocol: 'https:',
      sendBeacon: (_url, data) => {
        beaconCalled += 1;
        beaconPayload = data;
        return true;
      },
      fetchFn: async () => {
        fetchCalled += 1;
        return new Response(null, { status: 204 });
      },
    }),
    'beacon'
  );
  assert.equal(beaconCalled, 1);
  assert.equal(beaconPayload, '');
  assert.equal(fetchCalled, 0);

  assert.equal(
    dispatchAnalyticsHit({
      isAdmin: false,
      onLine: true,
      protocol: 'http:',
      sendBeacon: () => false,
      fetchFn: async () => {
        fetchCalled += 1;
        return new Response(null, { status: 204 });
      },
    }),
    'fetch'
  );
  assert.equal(fetchCalled, 1);

  assert.equal(
    dispatchAnalyticsHit({
      isAdmin: false,
      onLine: false,
      protocol: 'https:',
      sendBeacon: () => true,
      fetchFn: async () => {
        fetchCalled += 1;
        return new Response(null, { status: 204 });
      },
    }),
    'skipped'
  );
  assert.equal(fetchCalled, 1);
});

test('public/_headers, public/favicon.ico, and version metadata separation validate cleanly', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const rootDir = path.resolve(import.meta.dirname, '../..');

  const headersTxt = fs.readFileSync(path.join(rootDir, 'public/_headers'), 'utf-8');
  assert.ok(headersTxt.includes('/version.json'));
  assert.ok(headersTxt.includes('/app/*.json'));
  assert.ok(headersTxt.includes('Content-Type: application/json; charset=utf-8'));
  assert.ok(headersTxt.includes('Access-Control-Allow-Origin: *'));
  assert.ok(headersTxt.includes('no-store'));

  const icoBuf = fs.readFileSync(path.join(rootDir, 'public/favicon.ico'));
  assert.ok(icoBuf.length > 22);
  assert.equal(icoBuf.readUInt16LE(0), 0);
  assert.equal(icoBuf.readUInt16LE(2), 1);

  const webVersion = JSON.parse(fs.readFileSync(path.join(rootDir, 'version.json'), 'utf-8')) as {
    version?: string;
    platforms?: unknown;
  };
  assert.equal(typeof webVersion.version, 'string');
  assert.equal(webVersion.platforms, undefined);

  const appVersionRaw = fs.readFileSync(path.join(rootDir, 'public/app/version.json'), 'utf-8');
  const appUpdateRaw = fs.readFileSync(path.join(rootDir, 'public/app/update.json'), 'utf-8');
  assert.equal(appVersionRaw, appUpdateRaw);
  const appUpdate = JSON.parse(appUpdateRaw) as { platforms?: Record<string, { latestVersion?: string }> };
  assert.ok(appUpdate.platforms?.android?.latestVersion);
});

test('privacy policy i18n, verbatim zh visit-count note, onboarding link, and sidebar downloads placement validate cleanly', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const rootDir = path.resolve(import.meta.dirname, '../..');

  for (const lang of ['zh', 'ja', 'en'] as const) {
    const t = getUiText(lang);
    assert.ok(t.privacyLinkLabel.trim().length > 0);
    assert.ok(t.privacyGuideHint.trim().length > 0);
    assert.ok(t.privacyModalTitle.trim().length > 0);
    assert.ok(t.privacyModalSubtitle.trim().length > 0);
    assert.equal(t.privacySections.length, 5);
    for (const sec of t.privacySections) {
      assert.ok(sec.title.trim().length > 0);
      assert.ok(sec.body.trim().length > 0);
      assert.match(sec.dotColor, /^#[0-9A-Fa-f]{6}$/);
    }
  }

  const zhCombined = getUiText('zh')
    .privacySections.map((s) => `${s.title} ${s.body}`)
    .join('\n');
  assert.ok(zhCombined.includes('（为了统计来访数量嘛！这样很好玩儿）'));
  assert.equal(getUiText('zh').privacyGuideHint.includes('不收集个人信息'), false);
  assert.equal(getUiText('ja').privacyGuideHint.includes('個人情報の収集'), false);
  assert.equal(getUiText('en').privacyGuideHint.includes('No personal info'), false);

  const readmeZh = fs.readFileSync(path.join(rootDir, 'README.md'), 'utf-8');
  assert.equal(readmeZh.includes('纳尼尼'), false);
  assert.ok(readmeZh.includes('/downloads'));
  assert.ok(readmeZh.includes('#stage'));

  const sidebarSrc = fs.readFileSync(path.join(rootDir, 'src/components/Sidebar.tsx'), 'utf-8');
  const clearIdx = sidebarSrc.indexOf('data-action="clear-local-cache"');
  const downloadsIdx = sidebarSrc.indexOf('data-action="open-downloads"');
  const githubIdx = sidebarSrc.indexOf('data-action="link-github"');
  const mailIdx = sidebarSrc.indexOf('mailto:esahhk@outlook.com');
  const privacyDropdownIdx = sidebarSrc.indexOf('data-action="dropdown-privacy"');

  assert.ok(clearIdx > -1 && downloadsIdx > clearIdx);
  assert.ok(githubIdx > downloadsIdx);
  assert.ok(mailIdx > githubIdx);
  assert.ok(privacyDropdownIdx > mailIdx);

  const onboardingSrc = fs.readFileSync(path.join(rootDir, 'src/components/OnboardingModal.tsx'), 'utf-8');
  assert.ok(onboardingSrc.includes('data-action="onboarding-privacy"'));
});

test('AI settings naming, per-chat member management isolation, and README sync validate cleanly', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const rootDir = path.resolve(import.meta.dirname, '../..');

  const expectedTitles = {
    zh: '设置',
    ja: '設定',
    en: 'Settings',
  } as const;
  const expectedCopyAll = {
    zh: '应用到全局',
    ja: '全 AI 会話に適用',
    en: 'Apply to All AI Chats',
  } as const;

  for (const lang of ['zh', 'ja', 'en'] as const) {
    const t = getUiText(lang);
    assert.equal(t.aiGlobalModalTitle, expectedTitles[lang]);
    assert.equal(t.aiDropdownSettingsBtn, expectedTitles[lang]);
    assert.equal(t.aiHeaderSettingsBtn, expectedTitles[lang]);
    assert.ok(t.aiOpenGlobalQuickBtn.includes(expectedTitles[lang]));
    assert.ok(t.aiGuideOpenConfigBtn.includes(expectedTitles[lang]));
    assert.equal(t.aiGlobalCopyAllBtn, expectedCopyAll[lang]);
    assert.ok(t.addMemberSidebarBtn.trim().length > 0);
    assert.ok(t.editCharMenuBtn.trim().length > 0);
    assert.ok(t.charEditorCreateTitle.trim().length > 0);
    assert.ok(t.charEditorEditTitle.trim().length > 0);
    assert.ok(t.charEditorScopedHint('Demo').includes('Demo'));
    for (const label of [
      t.aiGlobalModalTitle,
      t.aiDropdownSettingsBtn,
      t.aiHeaderSettingsBtn,
      t.aiOpenGlobalQuickBtn,
      t.aiGuideOpenConfigBtn,
    ]) {
      assert.equal(label.includes('全局'), false);
      assert.equal(label.includes('Global'), false);
      assert.equal(label.includes('全体'), false);
    }
  }

  // upsertCharacter preserves caller-provided id for per-chat AI member creation
  const upsertRes = upsertCharacter(INITIAL_CHARACTERS, {
    id: 'custom_rin',
    name: 'リン',
    avatarType: 'amia',
  });
  const createdRin = upsertRes.saved;
  assert.ok(createdRin);
  assert.equal(createdRin?.id, 'custom_rin');
  assert.equal(createdRin?.name, 'リン');
  assert.equal(upsertRes.characters.some((c) => c.id === 'custom_rin'), true);

  // Per-chat AI conversation roster updates stay isolated unless applied globally
  const aiChatA = createNewConversation('AI房间A', true, new Date('2026-12-15T00:00:00Z'))!;
  const aiChatB = createNewConversation('AI房间B', true, new Date('2026-12-15T00:01:00Z'))!;
  assert.ok(aiChatA && aiChatB);
  let conversations = [aiChatA, aiChatB];

  conversations = updateConversationRoster(
    conversations,
    aiChatA.id,
    INITIAL_CHARACTERS,
    INITIAL_VOICE_MEMBERS,
    'k',
    ({ characters, members, activeCharacterId }) => {
      const res = upsertCharacter(characters, {
        id: 'custom_rin',
        name: 'リン',
        avatarType: 'amia',
      });
      const nextMems = res.saved ? syncUpsertMemberFromCharacter(members, res.saved) : members;
      return { characters: res.characters, members: nextMems, activeCharacterId };
    }
  );

  const rosterA1 = resolveConversationRoster(conversations[0], INITIAL_CHARACTERS, INITIAL_VOICE_MEMBERS, 'k');
  const rosterB1 = resolveConversationRoster(conversations[1], INITIAL_CHARACTERS, INITIAL_VOICE_MEMBERS, 'k');
  assert.equal(rosterA1.characters.some((c) => c.id === 'custom_rin'), true);
  assert.equal(rosterA1.members.some((m) => m.id === 'custom_rin'), true);
  assert.equal(rosterB1.characters.some((c) => c.id === 'custom_rin'), false);
  assert.equal(rosterB1.members.some((m) => m.id === 'custom_rin'), false);

  // Scoped remove leaves other AI chats untouched
  conversations = updateConversationRoster(
    conversations,
    aiChatA.id,
    INITIAL_CHARACTERS,
    INITIAL_VOICE_MEMBERS,
    'k',
    ({ characters, members, activeCharacterId }) => {
      const res = removeCharacterAndMember(characters, members, activeCharacterId, 'custom_rin');
      return {
        characters: res.characters,
        members: res.members,
        activeCharacterId: res.activeCharacterId,
      };
    }
  );
  assert.equal(
    resolveConversationRoster(conversations[0], INITIAL_CHARACTERS, INITIAL_VOICE_MEMBERS, 'k').characters.some(
      (c) => c.id === 'custom_rin'
    ),
    false
  );
  assert.equal(
    resolveConversationRoster(conversations[1], INITIAL_CHARACTERS, INITIAL_VOICE_MEMBERS, 'k').characters.length,
    INITIAL_CHARACTERS.length
  );

  // Optional global apply syncs across all conversations when requested
  const globalSynced = applyCharacterGlobally(
    conversations,
    createdRin!,
    INITIAL_CHARACTERS,
    INITIAL_VOICE_MEMBERS,
    'k'
  ).conversations;
  assert.equal(
    resolveConversationRoster(globalSynced[0], INITIAL_CHARACTERS, INITIAL_VOICE_MEMBERS, 'k').characters.some(
      (c) => c.id === 'custom_rin'
    ),
    true
  );
  assert.equal(
    resolveConversationRoster(globalSynced[1], INITIAL_CHARACTERS, INITIAL_VOICE_MEMBERS, 'k').characters.some(
      (c) => c.id === 'custom_rin'
    ),
    true
  );

  const readmeZh = fs.readFileSync(path.join(rootDir, 'README.md'), 'utf-8');
  const readmeJa = fs.readFileSync(path.join(rootDir, 'README.ja.md'), 'utf-8');
  const readmeEn = fs.readFileSync(path.join(rootDir, 'README.en.md'), 'utf-8');

  assert.ok(readmeZh.includes('设置（蓝色圆点）与成员管理'));
  assert.ok(readmeZh.includes('应用到全局'));
  assert.equal(readmeZh.includes('AI 全局设置'), false);

  assert.ok(readmeJa.includes('設定（青い点）と会話ごとのメンバー管理'));
  assert.ok(readmeJa.includes('全 AI 会話に適用'));
  assert.equal(readmeJa.includes('AI 全体設定'), false);

  assert.ok(readmeEn.includes('Settings (Cyan Dot) & Per-Chat Member Management'));
  assert.ok(readmeEn.includes('Apply to All AI Chats'));
  assert.equal(readmeEn.includes('AI Global Settings'), false);

  const sidebarSrc = fs.readFileSync(path.join(rootDir, 'src/components/Sidebar.tsx'), 'utf-8');
  const settingsSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/AiGlobalSettingsModal.tsx'),
    'utf-8'
  );
  assert.equal(sidebarSrc.includes('data-action="ai-add-member"'), false);
  assert.ok(settingsSrc.includes('data-action="settings-add-member"'));
  assert.ok(settingsSrc.includes('data-action="global-ai-txt-enable"'));
  assert.ok(settingsSrc.includes('data-action="global-ai-media-image-display-card"'));
});

test('computeVisualViewportLayout strictly clamps height and offsetTop within layout viewport bounds', () => {
  const clamped = computeVisualViewportLayout({
    layoutHeight: 844,
    visualHeight: 920,
    visualOffsetTop: 50,
    hasFocusedInput: true,
  });
  assert.equal(clamped.keyboardOpen, false);
  assert.equal(clamped.heightPx, null);
  assert.equal(clamped.offsetTopPx, 0);

  const shrunkClampedOffset = computeVisualViewportLayout({
    layoutHeight: 844,
    visualHeight: 460,
    visualOffsetTop: 500,
    hasFocusedInput: true,
  });
  assert.equal(shrunkClampedOffset.keyboardOpen, true);
  assert.equal(shrunkClampedOffset.heightPx, 460);
  assert.equal(shrunkClampedOffset.offsetTopPx, 384);
  assert.ok(shrunkClampedOffset.offsetTopPx + (shrunkClampedOffset.heightPx ?? 0) <= 844);

  const tinyHeightClamped = computeVisualViewportLayout({
    layoutHeight: 844,
    visualHeight: 80,
    visualOffsetTop: 10,
    hasFocusedInput: true,
  });
  assert.equal(tinyHeightClamped.keyboardOpen, true);
  assert.equal(tinyHeightClamped.heightPx, 220);
  assert.equal(tinyHeightClamped.offsetTopPx, 10);
});

