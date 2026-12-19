import type {
  AiCharacterConfig,
  AiGlobalConfig,
  AvatarType,
  CharacterProfile,
  ChatFileMedia,
  ChatImageMedia,
  ChatMessage,
  ChatVoiceMedia,
  Conversation,
  FileMediaKind,
  MemberPresenceStatus,
  MemberStatusEvent,
  MessageDateTime,
  NightcordActions,
  UiLanguage,
  VoiceMember,
} from '../types/nightcord';
import { sanitizeAiCharacterConfigs, sanitizeAiGlobalConfig } from './aiClient';

export const INITIAL_VOICE_MEMBERS: VoiceMember[] = [
  { id: 'k', name: 'K', avatar: 'k-pink', muted: false, online: true, status: 'voice' },
  { id: 'yuki', name: '雪', avatar: 'yuki', muted: false, online: true, status: 'voice' },
  { id: 'enanan', name: 'えななん', avatar: 'enanan', muted: false, online: true, status: 'voice' },
  { id: 'amia', name: 'Amia', avatar: 'amia', muted: false, online: true, status: 'voice' },
];

export const INITIAL_CHARACTERS: CharacterProfile[] = [
  { id: 'k', name: 'K', avatarType: 'k' },
  { id: 'yuki', name: '雪', avatarType: 'yuki' },
  { id: 'enanan', name: 'えななん', avatarType: 'enanan' },
  { id: 'amia', name: 'Amia', avatarType: 'amia' },
];

export const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'msg-1',
    memberId: 'amia',
    username: 'Amia',
    avatar: 'amia',
    timestamp: '昨日 16:13',
    text: 'ありがと！',
  },
  {
    id: 'msg-2',
    memberId: 'yuki',
    username: '雪',
    avatar: 'yuki',
    timestamp: '昨日 16:15',
    text: '聴いとくね',
  },
  {
    id: 'msg-3',
    memberId: 'enanan',
    username: 'えななん',
    avatar: 'enanan',
    timestamp: '昨日 20:36',
    text: 'じゃ、一旦落ちる',
  },
  {
    id: 'msg-4',
    memberId: 'k',
    username: 'K',
    avatar: 'k',
    timestamp: '昨日 20:38',
    text: 'うん。また25時に',
  },
  {
    id: 'msg-5',
    memberId: 'enanan',
    username: 'えななん',
    avatar: 'enanan',
    timestamp: '昨日 20:39',
    text: 'はーい',
  },
  {
    id: 'msg-6',
    memberId: 'amia',
    username: 'Amia',
    avatar: 'amia',
    timestamp: '昨日 23:45',
    text: '誰かいるー？',
  },
  {
    id: 'msg-7',
    memberId: 'k',
    username: 'K',
    avatar: 'k',
    timestamp: '昨日 23:46',
    text: 'いるよ',
  },
  {
    id: 'msg-8',
    memberId: 'enanan',
    username: 'えななん',
    avatar: 'enanan',
    timestamp: '今日 1:36',
    dividerBefore: '今日',
    attachments: [
      { id: 'file-a', filename: 'ラフA.jpg', sizeLabel: '5MB JPG', fileType: 'JPG' },
      { id: 'file-b', filename: 'ラフB.jpg', sizeLabel: '3MB JPG', fileType: 'JPG' },
    ],
  },
];

export const TEMPLATE_CONVERSATION_ID = 'template-work';
export const AI_TEMPLATE_CONVERSATION_ID = 'ai-template-work';

export function createInitialConversations(): Conversation[] {
  return [
    {
      id: TEMPLATE_CONVERSATION_ID,
      title: '作業',
      isTemplate: true,
      messages: INITIAL_MESSAGES,
    },
  ];
}

export function createInitialAiConversations(): Conversation[] {
  return [
    {
      id: AI_TEMPLATE_CONVERSATION_ID,
      title: '作業',
      isTemplate: true,
      messages: [],
    },
  ];
}

export interface ConversationRosterSeed {
  characters?: CharacterProfile[];
  members?: VoiceMember[];
  activeCharacterId?: string;
  aiCharacterConfigs?: Record<string, AiCharacterConfig>;
  aiGlobalConfig?: AiGlobalConfig;
}

export function cloneCharacterProfiles(list: CharacterProfile[]): CharacterProfile[] {
  return list.map((c) => ({ ...c }));
}

export function cloneVoiceMembers(list: VoiceMember[]): VoiceMember[] {
  return list.map((m) => ({ ...m }));
}

export function cloneAiCharacterConfigsMap(
  configs: Record<string, AiCharacterConfig>
): Record<string, AiCharacterConfig> {
  const out: Record<string, AiCharacterConfig> = {};
  for (const [k, v] of Object.entries(configs)) {
    out[k] = { ...v };
  }
  return out;
}

export function cloneDefaultRoster(): {
  characters: CharacterProfile[];
  members: VoiceMember[];
  activeCharacterId: string;
} {
  return {
    characters: cloneCharacterProfiles(INITIAL_CHARACTERS),
    members: cloneVoiceMembers(INITIAL_VOICE_MEMBERS),
    activeCharacterId: INITIAL_CHARACTERS[0].id,
  };
}

export function createNewConversation(
  rawTitle: string,
  fromTemplate: boolean = false,
  now: Date = new Date(),
  seed?: ConversationRosterSeed
): Conversation | null {
  const title = rawTitle.trim();
  if (!title) {
    return null;
  }
  const baseRoster = cloneDefaultRoster();
  const characters =
    seed?.characters && seed.characters.length > 0
      ? cloneCharacterProfiles(seed.characters)
      : baseRoster.characters;
  const members = syncMembersWithCharacters(
    seed?.members && seed.members.length > 0
      ? cloneVoiceMembers(seed.members)
      : baseRoster.members,
    characters
  );
  const activeCharacterId =
    seed?.activeCharacterId && characters.some((c) => c.id === seed.activeCharacterId)
      ? seed.activeCharacterId
      : characters[0].id;

  return {
    id: `conv-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    isTemplate: false,
    messages: fromTemplate ? INITIAL_MESSAGES.map((m) => ({ ...m })) : [],
    characters,
    members,
    activeCharacterId,
    ...(seed?.aiCharacterConfigs
      ? { aiCharacterConfigs: cloneAiCharacterConfigsMap(seed.aiCharacterConfigs) }
      : {}),
    ...(seed?.aiGlobalConfig ? { aiGlobalConfig: { ...seed.aiGlobalConfig } } : {}),
  };
}

export function getDaysInMonth(year: number, month: number): number {
  const safeYear = Math.min(3000, Math.max(2000, Math.floor(year)));
  const safeMonth = Math.min(12, Math.max(1, Math.floor(month)));
  return new Date(Date.UTC(safeYear, safeMonth, 0)).getUTCDate();
}

export function dateToMessageDateTime(date: Date): MessageDateTime {
  return {
    year: Math.min(3000, Math.max(2000, date.getFullYear())),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
  };
}

export function dateTimeToEpochMinutes(dt: MessageDateTime): number {
  const utcMs = Date.UTC(dt.year, dt.month - 1, dt.day, dt.hour, dt.minute);
  return Math.floor(utcMs / 60000);
}

export function advanceMessageDateTimeByMinutes(
  dt: MessageDateTime,
  deltaMinutes: number
): MessageDateTime {
  const safeDelta = Number.isFinite(deltaMinutes) ? Math.max(0, Math.round(deltaMinutes)) : 0;
  const shifted = new Date(
    Date.UTC(dt.year, dt.month - 1, dt.day, dt.hour, dt.minute) + safeDelta * 60000
  );
  const clampedYear = Math.min(3000, Math.max(2000, shifted.getUTCFullYear()));
  return {
    year: clampedYear,
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  };
}

export function dayDiffBetween(
  target: { year: number; month: number; day: number },
  ref: { year: number; month: number; day: number }
): number {
  const targetUtc = Date.UTC(target.year, target.month - 1, target.day);
  const refUtc = Date.UTC(ref.year, ref.month - 1, ref.day);
  return Math.round((refUtc - targetUtc) / 86400000);
}

export function formatJapaneseTime(date: Date): string {
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `今日 ${hours}:${minutes}`;
}

export function formatTimestampRelativeToRef(
  dt: MessageDateTime,
  ref: { year: number; month: number; day: number }
): string {
  const mm = String(dt.minute).padStart(2, '0');
  const diff = dayDiffBetween(dt, ref);
  if (diff === 0) {
    return `今日 ${dt.hour}:${mm}`;
  }
  if (diff === 1) {
    return `昨日 ${dt.hour}:${mm}`;
  }
  if (dt.year === ref.year && dt.month === ref.month) {
    return `${dt.day}日 ${dt.hour}:${mm}`;
  }
  return `${dt.year}年${dt.month}月${dt.day}日 ${dt.hour}:${mm}`;
}

export function formatDateTimeBadge(dt: MessageDateTime): string {
  const mm = String(dt.minute).padStart(2, '0');
  return `${dt.year}/${dt.month}/${dt.day} ${dt.hour}:${mm}`;
}

export function parseCustomDateTimeInput(input: {
  year: number;
  month: number;
  day: number;
  time: string;
}): MessageDateTime | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(input.time.trim());
  if (!match) {
    return null;
  }
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }
  const year = Math.min(3000, Math.max(2000, Math.floor(input.year)));
  const month = Math.min(12, Math.max(1, Math.floor(input.month)));
  const maxDay = getDaysInMonth(year, month);
  const day = Math.min(maxDay, Math.max(1, Math.floor(input.day)));
  return { year, month, day, hour, minute };
}

export function parseLegacyJapaneseTimestamp(
  timestamp: string,
  baseNow: Date = new Date()
): MessageDateTime | null {
  const trimmed = timestamp.trim();
  const relMatch = /^(昨日|今日)\s+(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (relMatch) {
    const d = new Date(baseNow.getFullYear(), baseNow.getMonth(), baseNow.getDate());
    if (relMatch[1] === '昨日') {
      d.setDate(d.getDate() - 1);
    }
    return {
      year: d.getFullYear(),
      month: d.getMonth() + 1,
      day: d.getDate(),
      hour: Number(relMatch[2]),
      minute: Number(relMatch[3]),
    };
  }
  const dayMatch = /^(\d{1,2})[日号]\s+(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (dayMatch) {
    return {
      year: baseNow.getFullYear(),
      month: baseNow.getMonth() + 1,
      day: Number(dayMatch[1]),
      hour: Number(dayMatch[2]),
      minute: Number(dayMatch[3]),
    };
  }
  const fullMatch = /^(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})[日号](?:\s+(\d{1,2}):(\d{2}))?$/.exec(
    trimmed
  );
  if (fullMatch) {
    return {
      year: Number(fullMatch[1]),
      month: Number(fullMatch[2]),
      day: Number(fullMatch[3]),
      hour: fullMatch[4] ? Number(fullMatch[4]) : 0,
      minute: fullMatch[5] ? Number(fullMatch[5]) : 0,
    };
  }
  return null;
}

export function getMessageDateTime(
  msg: ChatMessage,
  baseNow: Date = new Date()
): MessageDateTime | null {
  if (msg.sentAt) {
    return msg.sentAt;
  }
  return parseLegacyJapaneseTimestamp(msg.timestamp, baseNow);
}

export function hydrateLegacyMessagesSentAt(
  messages: ChatMessage[],
  baseNow: Date = new Date()
): ChatMessage[] {
  let hasMissing = false;
  for (const m of messages) {
    if (!m.sentAt) {
      hasMissing = true;
      break;
    }
  }
  if (!hasMissing) {
    return messages;
  }

  let anchorMs = baseNow.getTime();
  const nextKnownSentAt: (MessageDateTime | null)[] = new Array(messages.length).fill(null);
  let lastSeen: MessageDateTime | null = null;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].sentAt) {
      lastSeen = messages[i].sentAt!;
    }
    nextKnownSentAt[i] = lastSeen;
  }

  return messages.map((msg, idx) => {
    if (msg.sentAt) {
      return msg;
    }
    const following = nextKnownSentAt[idx];
    let effectiveNow = new Date(anchorMs);
    if (following) {
      const followingDate = new Date(
        following.year,
        following.month - 1,
        following.day,
        following.hour,
        following.minute
      );
      if (followingDate.getTime() < effectiveNow.getTime()) {
        effectiveNow = followingDate;
      }
    }
    const resolved = parseLegacyJapaneseTimestamp(msg.timestamp, effectiveNow);
    if (!resolved) {
      return msg;
    }
    return {
      ...msg,
      sentAt: resolved,
    };
  });
}

export function getLastMessageDateTime(
  messages: ChatMessage[],
  baseNow: Date = new Date()
): MessageDateTime | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const dt = getMessageDateTime(messages[i], baseNow);
    if (dt) {
      return dt;
    }
  }
  return null;
}

export function getLastMessageTimestamp(
  messages: ChatMessage[],
  baseNow: Date = new Date()
): string | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (msg?.sentAt) {
      return formatTimestampRelativeToRef(msg.sentAt, dateToMessageDateTime(baseNow));
    }
    if (msg?.timestamp) {
      return msg.timestamp;
    }
  }
  return null;
}

export function getSuggestedCustomTime(
  messages: ChatMessage[],
  now: Date = new Date()
): { year: number; month: number; day: number; time: string } {
  const nowDt = dateToMessageDateTime(now);
  const lastDt = getLastMessageDateTime(messages, now);
  const chosen =
    lastDt && dateTimeToEpochMinutes(lastDt) > dateTimeToEpochMinutes(nowDt) ? lastDt : nowDt;
  return {
    year: chosen.year,
    month: chosen.month,
    day: chosen.day,
    time: `${String(chosen.hour).padStart(2, '0')}:${String(chosen.minute).padStart(2, '0')}`,
  };
}

export function resolveOutgoingTimestamp(
  messages: ChatMessage[],
  customTime?: { enabled: boolean; year: number; month: number; day: number; time: string },
  now: Date = new Date()
):
  | { ok: true; timestamp: string; sentAt: MessageDateTime; dividerBefore?: string }
  | { ok: false; minTimestamp: string } {
  const refNow = dateToMessageDateTime(now);
  const prevDt = getLastMessageDateTime(messages, now);
  let sentAt: MessageDateTime;

  if (customTime?.enabled) {
    const parsed = parseCustomDateTimeInput(customTime);
    if (
      !parsed ||
      (prevDt && dateTimeToEpochMinutes(parsed) < dateTimeToEpochMinutes(prevDt))
    ) {
      const minLabel = prevDt ? formatDateTimeBadge(prevDt) : formatDateTimeBadge(refNow);
      return { ok: false, minTimestamp: minLabel };
    }
    sentAt = parsed;
  } else {
    sentAt =
      prevDt && dateTimeToEpochMinutes(refNow) < dateTimeToEpochMinutes(prevDt)
        ? prevDt
        : refNow;
  }

  const timestamp = formatTimestampRelativeToRef(sentAt, refNow);
  let dividerBefore: string | undefined;
  if (
    prevDt &&
    (prevDt.year !== sentAt.year || prevDt.month !== sentAt.month || prevDt.day !== sentAt.day)
  ) {
    const diff = dayDiffBetween(sentAt, refNow);
    if (diff === 0) {
      dividerBefore = '今日';
    } else if (diff === 1) {
      dividerBefore = '昨日';
    } else if (sentAt.year === refNow.year && sentAt.month === refNow.month) {
      dividerBefore = `${sentAt.day}日`;
    } else {
      dividerBefore = `${sentAt.year}年${sentAt.month}月${sentAt.day}日`;
    }
  }

  return { ok: true, timestamp, sentAt, dividerBefore };
}

export function resolveClampedOutgoingTimestamp(
  messages: ChatMessage[],
  preferredDt?: MessageDateTime | null,
  now: Date = new Date()
): { timestamp: string; sentAt: MessageDateTime; dividerBefore?: string } {
  const refNow = dateToMessageDateTime(now);
  const prevDt = getLastMessageDateTime(messages, now);
  const candidate = preferredDt ?? refNow;
  const sentAt =
    prevDt && dateTimeToEpochMinutes(candidate) < dateTimeToEpochMinutes(prevDt)
      ? prevDt
      : candidate;

  const timestamp = formatTimestampRelativeToRef(sentAt, refNow);
  let dividerBefore: string | undefined;
  if (
    prevDt &&
    (prevDt.year !== sentAt.year || prevDt.month !== sentAt.month || prevDt.day !== sentAt.day)
  ) {
    const diff = dayDiffBetween(sentAt, refNow);
    if (diff === 0) {
      dividerBefore = '今日';
    } else if (diff === 1) {
      dividerBefore = '昨日';
    } else if (sentAt.year === refNow.year && sentAt.month === refNow.month) {
      dividerBefore = `${sentAt.day}日`;
    } else {
      dividerBefore = `${sentAt.year}年${sentAt.month}月${sentAt.day}日`;
    }
  }

  return { timestamp, sentAt, dividerBefore };
}

export function computeDisplayMessagesForPlayback(
  visibleMessages: ChatMessage[],
  anchorToToday: boolean,
  baseNow: Date = new Date()
): ChatMessage[] {
  if (visibleMessages.length === 0) {
    return [];
  }
  const refDate = anchorToToday
    ? dateToMessageDateTime(baseNow)
    : (getMessageDateTime(visibleMessages[visibleMessages.length - 1], baseNow) ??
      dateToMessageDateTime(baseNow));

  let prevDayKey: string | null = null;
  return visibleMessages.map((msg) => {
    const dt = getMessageDateTime(msg, baseNow);
    if (!dt) {
      return msg;
    }
    const dayKey = `${dt.year}-${dt.month}-${dt.day}`;
    let dividerBefore: string | undefined;
    if (prevDayKey !== null && prevDayKey !== dayKey) {
      const diff = dayDiffBetween(dt, refDate);
      if (diff === 0) {
        dividerBefore = '今日';
      } else if (diff === 1) {
        dividerBefore = '昨日';
      } else if (dt.year === refDate.year && dt.month === refDate.month) {
        dividerBefore = `${dt.day}日`;
      } else {
        dividerBefore = `${dt.year}年${dt.month}月${dt.day}日`;
      }
    }
    prevDayKey = dayKey;
    return {
      ...msg,
      timestamp: formatTimestampRelativeToRef(dt, refDate),
      dividerBefore,
    };
  });
}

export function deleteMessageAndRebuildDividers(
  messages: ChatMessage[],
  messageId: string,
  baseNow: Date = new Date()
): ChatMessage[] {
  const filtered = messages.filter((m) => m.id !== messageId);
  const refNow = dateToMessageDateTime(baseNow);
  let prevDayKey: string | null = null;
  return filtered.map((msg, idx) => {
    const dt = getMessageDateTime(msg, baseNow);
    if (!dt) {
      return idx === 0 && msg.dividerBefore ? { ...msg, dividerBefore: undefined } : msg;
    }
    const dayKey = `${dt.year}-${dt.month}-${dt.day}`;
    let dividerBefore: string | undefined;
    if (prevDayKey !== null && prevDayKey !== dayKey) {
      const diff = dayDiffBetween(dt, refNow);
      if (diff === 0) {
        dividerBefore = '今日';
      } else if (diff === 1) {
        dividerBefore = '昨日';
      } else if (dt.year === refNow.year && dt.month === refNow.month) {
        dividerBefore = `${dt.day}日`;
      } else {
        dividerBefore = `${dt.year}年${dt.month}月${dt.day}日`;
      }
    }
    prevDayKey = dayKey;
    if (msg.dividerBefore === dividerBefore) {
      return msg;
    }
    return {
      ...msg,
      dividerBefore,
    };
  });
}

export const MIN_PLAYBACK_INTERVAL_MS = 500;
export const MAX_PLAYBACK_INTERVAL_MS = 60000;

export function computePlaybackDelayMs(
  messages: ChatMessage[],
  nextIndex: number,
  pacingMode: 'timeline' | 'even',
  evenIntervalSec: number = 2.5,
  timelineSubMode: 'exact' | 'proportional' = 'proportional',
  timelineScale: number = 60,
  baseNow: Date = new Date()
): number {
  if (pacingMode === 'even') {
    const safeSec = Number.isFinite(evenIntervalSec) ? evenIntervalSec : 2.5;
    return Math.min(
      MAX_PLAYBACK_INTERVAL_MS,
      Math.max(MIN_PLAYBACK_INTERVAL_MS, Math.round(safeSec * 1000))
    );
  }

  if (nextIndex <= 0 || nextIndex >= messages.length) {
    return 1000;
  }

  const prevDt = getMessageDateTime(messages[nextIndex - 1], baseNow);
  const nextDt = getMessageDateTime(messages[nextIndex], baseNow);
  if (!prevDt || !nextDt) {
    return 1500;
  }

  const diffMin = Math.max(0, dateTimeToEpochMinutes(nextDt) - dateTimeToEpochMinutes(prevDt));

  if (timelineSubMode === 'exact') {
    if (diffMin === 0) {
      return MIN_PLAYBACK_INTERVAL_MS;
    }
    return Math.max(MIN_PLAYBACK_INTERVAL_MS, diffMin * 60000);
  }

  const safeScale = Number.isFinite(timelineScale) && timelineScale > 0 ? timelineScale : 60;
  const scaledMs = Math.round((diffMin * 60000) / safeScale);
  return Math.min(MAX_PLAYBACK_INTERVAL_MS, Math.max(MIN_PLAYBACK_INTERVAL_MS, scaledMs));
}

export type PlaybackStep =
  | {
      kind: 'message';
      messageIndex: number;
      dt: MessageDateTime | null;
    }
  | {
      kind: 'status';
      event: MemberStatusEvent;
      dt: MessageDateTime;
    };

export function sortStatusEvents(events: MemberStatusEvent[]): MemberStatusEvent[] {
  return [...events].sort(
    (a, b) => dateTimeToEpochMinutes(a.sentAt) - dateTimeToEpochMinutes(b.sentAt)
  );
}

export function addMemberStatusEvent(
  events: MemberStatusEvent[],
  memberId: string,
  status: MemberPresenceStatus,
  sentAt: MessageDateTime,
  now: Date = new Date()
): { events: MemberStatusEvent[]; created: MemberStatusEvent } {
  const created: MemberStatusEvent = {
    id: `stat-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
    memberId,
    status,
    sentAt,
  };
  return {
    events: sortStatusEvents([...events, created]),
    created,
  };
}

export function removeMemberStatusEvent(
  events: MemberStatusEvent[],
  eventId: string
): MemberStatusEvent[] {
  return events.filter((ev) => ev.id !== eventId);
}

export function getSuggestedStatusEventTime(
  messages: ChatMessage[],
  statusEvents: MemberStatusEvent[] = [],
  now: Date = new Date()
): { year: number; month: number; day: number; time: string } {
  const base = getSuggestedCustomTime(messages, now);
  const baseEpoch = dateTimeToEpochMinutes({
    year: base.year,
    month: base.month,
    day: base.day,
    hour: Number(base.time.split(':')[0] ?? 0),
    minute: Number(base.time.split(':')[1] ?? 0),
  });
  let chosenDt: MessageDateTime | null = null;
  let chosenEpoch = baseEpoch;
  for (const ev of statusEvents) {
    const ep = dateTimeToEpochMinutes(ev.sentAt);
    if (ep > chosenEpoch) {
      chosenEpoch = ep;
      chosenDt = ev.sentAt;
    }
  }
  if (!chosenDt) {
    return base;
  }
  return {
    year: chosenDt.year,
    month: chosenDt.month,
    day: chosenDt.day,
    time: `${String(chosenDt.hour).padStart(2, '0')}:${String(chosenDt.minute).padStart(2, '0')}`,
  };
}

export function buildPlaybackTimeline(
  messages: ChatMessage[],
  statusEvents: MemberStatusEvent[] = [],
  includeStatusEvents: boolean = true,
  baseNow: Date = new Date()
): PlaybackStep[] {
  const sortedEvents = includeStatusEvents ? sortStatusEvents(statusEvents) : [];
  const steps: PlaybackStep[] = [];
  let eventIdx = 0;

  for (let i = 0; i < messages.length; i += 1) {
    const msgDt = getMessageDateTime(messages[i], baseNow);
    const msgEpoch = msgDt ? dateTimeToEpochMinutes(msgDt) : null;
    while (
      msgEpoch !== null &&
      eventIdx < sortedEvents.length &&
      dateTimeToEpochMinutes(sortedEvents[eventIdx].sentAt) < msgEpoch
    ) {
      const ev = sortedEvents[eventIdx];
      steps.push({ kind: 'status', event: ev, dt: ev.sentAt });
      eventIdx += 1;
    }
    steps.push({ kind: 'message', messageIndex: i, dt: msgDt });
  }

  while (eventIdx < sortedEvents.length) {
    const ev = sortedEvents[eventIdx];
    steps.push({ kind: 'status', event: ev, dt: ev.sentAt });
    eventIdx += 1;
  }

  return steps;
}

export function getInitialPlaybackCursor(
  steps: PlaybackStep[],
  startMessageIndex: number
): number {
  if (startMessageIndex <= 0 || steps.length === 0) {
    return 0;
  }
  const targetPrevMsgIdx = startMessageIndex - 1;
  for (let i = 0; i < steps.length; i += 1) {
    const step = steps[i];
    if (step.kind === 'message' && step.messageIndex === targetPrevMsgIdx) {
      return i + 1;
    }
  }
  return 0;
}

export function computePlaybackStepState(
  steps: PlaybackStep[],
  cursor: number,
  allMessages: ChatMessage[],
  baselineMembers: VoiceMember[],
  anchorToToday: boolean,
  baseNow: Date = new Date()
): {
  messages: ChatMessage[];
  members: VoiceMember[];
  hasVoiceTransition: boolean;
  hasOfflineTransition: boolean;
} {
  const clampedCursor = Math.max(0, Math.min(cursor, steps.length));
  let visibleMsgCount = 0;
  let nextMembers = baselineMembers;
  let hasVoiceTransition = false;
  let hasOfflineTransition = false;

  for (let i = 0; i < clampedCursor; i += 1) {
    const step = steps[i];
    if (step.kind === 'message') {
      visibleMsgCount += 1;
    } else {
      const res = setMemberPresenceStatus(nextMembers, step.event.memberId, step.event.status);
      nextMembers = res.members;
      if (step.event.status === 'voice') {
        hasVoiceTransition = true;
      } else if (step.event.status === 'offline') {
        hasOfflineTransition = true;
      }
    }
  }

  const slicedMessages = allMessages.slice(0, visibleMsgCount);
  return {
    messages: computeDisplayMessagesForPlayback(slicedMessages, anchorToToday, baseNow),
    members: nextMembers,
    hasVoiceTransition,
    hasOfflineTransition,
  };
}

export function computePlaybackStepDelayMs(
  steps: PlaybackStep[],
  nextCursor: number,
  pacingMode: 'timeline' | 'even',
  evenIntervalSec: number = 2.5,
  timelineSubMode: 'exact' | 'proportional' = 'proportional',
  timelineScale: number = 60
): number {
  if (pacingMode === 'even') {
    const safeSec = Number.isFinite(evenIntervalSec) ? evenIntervalSec : 2.5;
    return Math.min(
      MAX_PLAYBACK_INTERVAL_MS,
      Math.max(MIN_PLAYBACK_INTERVAL_MS, Math.round(safeSec * 1000))
    );
  }

  if (nextCursor <= 0 || nextCursor >= steps.length) {
    return 1000;
  }

  const prevDt = steps[nextCursor - 1].dt;
  const nextDt = steps[nextCursor].dt;
  if (!prevDt || !nextDt) {
    return 1500;
  }

  const diffMin = Math.max(0, dateTimeToEpochMinutes(nextDt) - dateTimeToEpochMinutes(prevDt));

  if (timelineSubMode === 'exact') {
    if (diffMin === 0) {
      return MIN_PLAYBACK_INTERVAL_MS;
    }
    return Math.max(MIN_PLAYBACK_INTERVAL_MS, diffMin * 60000);
  }

  const safeScale = Number.isFinite(timelineScale) && timelineScale > 0 ? timelineScale : 60;
  const scaledMs = Math.round((diffMin * 60000) / safeScale);
  return Math.min(MAX_PLAYBACK_INTERVAL_MS, Math.max(MIN_PLAYBACK_INTERVAL_MS, scaledMs));
}

export function detectFileMediaKind(filename: string, mimeType: string = ''): FileMediaKind {
  const lowerName = filename.toLowerCase();
  const lowerMime = mimeType.toLowerCase();
  if (lowerMime.startsWith('video/') || /\.(mp4|mov|webm|mkv)$/.test(lowerName)) {
    return 'video';
  }
  if (lowerMime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac)$/.test(lowerName)) {
    return 'audio';
  }
  if (lowerMime.startsWith('text/') || /\.(txt|md|log|csv)$/.test(lowerName)) {
    return 'text';
  }
  return 'image';
}

export function formatNightcordFileMeta(
  bytes: number,
  filename: string,
  kind: FileMediaKind
): { sizeLabel: string; fileType: string } {
  const size = formatFileSize(bytes);
  const ext = extractFileType(filename);
  if (kind === 'video') {
    const labelType = ext === 'IMG' ? 'MP4' : ext;
    return { sizeLabel: `${size} ${labelType} ビデオ`, fileType: labelType };
  }
  if (kind === 'audio') {
    const labelType = ext === 'IMG' ? 'MP3' : ext;
    return { sizeLabel: `${size} ${labelType}`, fileType: labelType };
  }
  if (kind === 'text') {
    const labelType = ext === 'IMG' ? 'TXT' : ext;
    return { sizeLabel: `${size} テキスト`, fileType: labelType };
  }
  return { sizeLabel: `${size} ${ext}`, fileType: ext };
}

export function collectReferencedMediaIds(
  conversations: Conversation[],
  characters: CharacterProfile[],
  members: VoiceMember[] = [],
  extraMediaIds: (string | undefined)[] = []
): string[] {
  return collectReferencedMediaMeta(conversations, characters, members, extraMediaIds).map(
    (item) => item.mediaId
  );
}

export function collectReferencedMediaMeta(
  conversations: Conversation[],
  characters: CharacterProfile[],
  members: VoiceMember[] = [],
  extraMediaIds: (string | undefined)[] = []
): { mediaId: string; filename?: string }[] {
  const map = new Map<string, string | undefined>();
  const record = (mediaId?: string, filename?: string) => {
    if (!mediaId) {
      return;
    }
    const existing = map.get(mediaId);
    const cleaned = filename?.trim() || undefined;
    if (!map.has(mediaId) || (!existing && cleaned)) {
      map.set(mediaId, cleaned);
    }
  };
  for (const extraId of extraMediaIds) {
    record(extraId);
  }
  for (const char of characters) {
    record(char.customAvatarMediaId, `avatar_${char.id}`);
  }
  for (const member of members) {
    record(member.customAvatarMediaId, `avatar_${member.id}`);
  }
  for (const conv of conversations) {
    if (conv.characters) {
      for (const char of conv.characters) {
        record(char.customAvatarMediaId, `avatar_${char.id}`);
      }
    }
    if (conv.members) {
      for (const member of conv.members) {
        record(member.customAvatarMediaId, `avatar_${member.id}`);
      }
    }
    record(conv.aiGlobalConfig?.userAvatarMediaId, 'avatar_user');
    for (const msg of conv.messages) {
      record(msg.customAvatarMediaId, `avatar_${msg.memberId}`);
      if (msg.imageMedia?.mediaId) {
        record(msg.imageMedia.mediaId, msg.imageMedia.filename);
      }
      if (msg.voiceMedia?.mediaId) {
        record(msg.voiceMedia.mediaId, `voice_${msg.id}.webm`);
      }
      if (msg.fileMedia?.mediaId) {
        record(msg.fileMedia.mediaId, msg.fileMedia.filename);
      }
    }
  }
  return Array.from(map.entries()).map(([mediaId, filename]) =>
    filename ? { mediaId, filename } : { mediaId }
  );
}

function parseStatusEventsList(rawEvents: unknown): MemberStatusEvent[] {
  const parsedEvents: MemberStatusEvent[] = [];
  if (!Array.isArray(rawEvents)) {
    return parsedEvents;
  }
  for (const evItem of rawEvents) {
    if (!evItem || typeof evItem !== 'object') {
      continue;
    }
    const ev = evItem as Record<string, unknown>;
    const dt = ev.sentAt as Record<string, unknown> | undefined;
    if (
      typeof ev.id === 'string' &&
      typeof ev.memberId === 'string' &&
      (ev.status === 'online' || ev.status === 'voice' || ev.status === 'offline') &&
      dt &&
      typeof dt.year === 'number' &&
      typeof dt.month === 'number' &&
      typeof dt.day === 'number' &&
      typeof dt.hour === 'number' &&
      typeof dt.minute === 'number'
    ) {
      parsedEvents.push({
        id: ev.id,
        memberId: ev.memberId,
        status: ev.status,
        sentAt: {
          year: dt.year,
          month: dt.month,
          day: dt.day,
          hour: dt.hour,
          minute: dt.minute,
        },
      });
    }
  }
  return parsedEvents;
}

function parseCharactersListRaw(raw: unknown): CharacterProfile[] | undefined {
  if (!Array.isArray(raw)) {
    return undefined;
  }
  const out: CharacterProfile[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const char = item as Record<string, unknown>;
    if (
      typeof char.id === 'string' &&
      char.id.trim() &&
      typeof char.name === 'string' &&
      char.name.trim() &&
      typeof char.avatarType === 'string'
    ) {
      out.push({
        id: char.id,
        name: char.name,
        avatarType: char.avatarType as AvatarType,
        customAvatarMediaId:
          typeof char.customAvatarMediaId === 'string' ? char.customAvatarMediaId : undefined,
      });
    }
  }
  return out.length > 0 ? out : undefined;
}

function parseMembersListRaw(raw: unknown): VoiceMember[] | undefined {
  if (!Array.isArray(raw)) {
    return undefined;
  }
  const out: VoiceMember[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const m = item as Record<string, unknown>;
    if (typeof m.id === 'string' && m.id.trim() && typeof m.name === 'string' && m.name.trim()) {
      const status: MemberPresenceStatus =
        m.status === 'online' || m.status === 'voice' || m.status === 'offline'
          ? m.status
          : m.online === false
            ? 'offline'
            : 'voice';
      out.push({
        id: m.id,
        name: m.name,
        avatar: (typeof m.avatar === 'string' ? m.avatar : 'k') as AvatarType,
        customAvatarMediaId:
          typeof m.customAvatarMediaId === 'string' ? m.customAvatarMediaId : undefined,
        muted: Boolean(m.muted),
        online: status !== 'offline',
        status,
      });
    }
  }
  return out.length > 0 ? out : undefined;
}

function parseConversationListRaw(rawList: unknown): Conversation[] {
  const out: Conversation[] = [];
  if (!Array.isArray(rawList)) {
    return out;
  }
  for (const item of rawList) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const conv = item as Record<string, unknown>;
    if (
      typeof conv.id === 'string' &&
      conv.id.trim() &&
      typeof conv.title === 'string' &&
      conv.title.trim() &&
      Array.isArray(conv.messages)
    ) {
      const parsedEvents = parseStatusEventsList(conv.statusEvents);
      const parsedChars = parseCharactersListRaw(conv.characters);
      const parsedMembers = parseMembersListRaw(conv.members);
      const syncedMembers =
        parsedChars && parsedMembers
          ? syncMembersWithCharacters(parsedMembers, parsedChars)
          : parsedChars
            ? syncMembersWithCharacters(INITIAL_VOICE_MEMBERS, parsedChars)
            : parsedMembers;
      const activeCharId =
        typeof conv.activeCharacterId === 'string' &&
        (!parsedChars || parsedChars.some((c) => c.id === conv.activeCharacterId))
          ? conv.activeCharacterId
          : parsedChars?.[0]?.id;
      const aiCharConfigs =
        conv.aiCharacterConfigs &&
        typeof conv.aiCharacterConfigs === 'object' &&
        !Array.isArray(conv.aiCharacterConfigs)
          ? sanitizeAiCharacterConfigs(
              conv.aiCharacterConfigs as Record<string, Partial<AiCharacterConfig>>
            )
          : undefined;
      const aiGlobalCfg =
        conv.aiGlobalConfig &&
        typeof conv.aiGlobalConfig === 'object' &&
        !Array.isArray(conv.aiGlobalConfig)
          ? sanitizeAiGlobalConfig(conv.aiGlobalConfig as Partial<AiGlobalConfig>)
          : undefined;

      out.push({
        id: conv.id,
        title: conv.title,
        isTemplate: Boolean(conv.isTemplate),
        messages: conv.messages as ChatMessage[],
        ...(parsedEvents.length > 0 ? { statusEvents: parsedEvents } : {}),
        ...(parsedChars ? { characters: parsedChars } : {}),
        ...(syncedMembers ? { members: syncedMembers } : {}),
        ...(activeCharId ? { activeCharacterId: activeCharId } : {}),
        ...(aiCharConfigs ? { aiCharacterConfigs: aiCharConfigs } : {}),
        ...(aiGlobalCfg ? { aiGlobalConfig: aiGlobalCfg } : {}),
      });
    }
  }
  return out;
}

export function parseNightcordBackup(rawText: string): {
  conversations: Conversation[];
  aiConversations?: Conversation[];
  characters: CharacterProfile[];
  members: VoiceMember[];
  activeConversationId: string;
  activeAiConversationId?: string;
  activeCharacterId: string;
  aiCharacterConfigs?: Record<string, AiCharacterConfig>;
  aiGlobalConfig?: AiGlobalConfig;
  lang?: UiLanguage;
  media: Record<string, { mimeType: string; dataBase64: string }>;
} | null {
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    if (!Array.isArray(parsed.conversations) || parsed.conversations.length === 0) {
      return null;
    }

    const validConversations = parseConversationListRaw(parsed.conversations);
    if (validConversations.length === 0) {
      return null;
    }

    const hasTemplate = validConversations.some((c) => c.id === TEMPLATE_CONVERSATION_ID);
    const conversations = hasTemplate
      ? validConversations
      : [...createInitialConversations(), ...validConversations];

    const parsedTopChars = parseCharactersListRaw(parsed.characters);
    const characters = parsedTopChars ?? INITIAL_CHARACTERS;

    const requestedConvId =
      typeof parsed.activeConversationId === 'string' ? parsed.activeConversationId : '';
    const activeConversationId = conversations.some((c) => c.id === requestedConvId)
      ? requestedConvId
      : conversations[0].id;

    const requestedCharId =
      typeof parsed.activeCharacterId === 'string' ? parsed.activeCharacterId : '';
    const activeCharacterId = characters.some((c) => c.id === requestedCharId)
      ? requestedCharId
      : characters[0].id;

    const parsedTopMembers = parseMembersListRaw(parsed.members);
    const members = syncMembersWithCharacters(
      parsedTopMembers ?? INITIAL_VOICE_MEMBERS,
      characters
    );

    const media: Record<string, { mimeType: string; dataBase64: string }> = {};
    if (parsed.media && typeof parsed.media === 'object' && !Array.isArray(parsed.media)) {
      for (const [key, val] of Object.entries(parsed.media as Record<string, unknown>)) {
        if (!val || typeof val !== 'object') {
          continue;
        }
        const entry = val as Record<string, unknown>;
        if (typeof entry.dataBase64 === 'string' && typeof entry.mimeType === 'string') {
          media[key] = {
            mimeType: entry.mimeType,
            dataBase64: entry.dataBase64,
          };
        }
      }
    }

    const parsedAiConvs = parseConversationListRaw(parsed.aiConversations);
    const aiConversations = parsedAiConvs.length > 0 ? parsedAiConvs : undefined;

    const activeAiConversationId =
      aiConversations && typeof parsed.activeAiConversationId === 'string'
        ? aiConversations.some((c) => c.id === parsed.activeAiConversationId)
          ? parsed.activeAiConversationId
          : aiConversations[0].id
        : undefined;

    const aiCharacterConfigs =
      parsed.aiCharacterConfigs &&
      typeof parsed.aiCharacterConfigs === 'object' &&
      !Array.isArray(parsed.aiCharacterConfigs)
        ? sanitizeAiCharacterConfigs(
            parsed.aiCharacterConfigs as Record<string, Partial<AiCharacterConfig>>
          )
        : undefined;

    const aiGlobalConfig =
      parsed.aiGlobalConfig &&
      typeof parsed.aiGlobalConfig === 'object' &&
      !Array.isArray(parsed.aiGlobalConfig)
        ? sanitizeAiGlobalConfig(parsed.aiGlobalConfig as Partial<AiGlobalConfig>)
        : undefined;

    const lang: UiLanguage | undefined =
      parsed.lang === 'zh' || parsed.lang === 'en' || parsed.lang === 'ja'
        ? parsed.lang
        : undefined;

    return {
      conversations,
      aiConversations,
      characters,
      members,
      activeConversationId,
      activeAiConversationId,
      activeCharacterId,
      aiCharacterConfigs,
      aiGlobalConfig,
      lang,
      media,
    };
  } catch {
    return null;
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes}B`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  }
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1).replace(/\.0$/, '')}MB`;
}

export function extractFileType(filename: string): string {
  const parts = filename.trim().split('.');
  if (parts.length < 2) {
    return 'IMG';
  }
  const ext = parts[parts.length - 1].replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return ext ? ext.slice(0, 4) : 'IMG';
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function createOutgoingMessage(
  rawText: string,
  sender: CharacterProfile = INITIAL_CHARACTERS[0],
  now: Date = new Date(),
  override?: { timestamp?: string; sentAt?: MessageDateTime; dividerBefore?: string; isBold?: boolean }
): ChatMessage | null {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return null;
  }
  return {
    id: `msg-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    memberId: sender.id,
    username: sender.name,
    avatar: sender.avatarType,
    customAvatarMediaId: sender.customAvatarMediaId,
    timestamp: override?.timestamp ?? formatJapaneseTime(now),
    sentAt: override?.sentAt ?? dateToMessageDateTime(now),
    dividerBefore: override?.dividerBefore,
    text: trimmed,
    ...(override?.isBold ? { isBold: true } : {}),
  };
}

export function createImageMessage(
  imageMedia: ChatImageMedia,
  sender: CharacterProfile,
  caption?: string,
  now: Date = new Date(),
  override?: { timestamp?: string; sentAt?: MessageDateTime; dividerBefore?: string; isBold?: boolean }
): ChatMessage {
  const trimmed = caption?.trim();
  return {
    id: `msg-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    memberId: sender.id,
    username: sender.name,
    avatar: sender.avatarType,
    customAvatarMediaId: sender.customAvatarMediaId,
    timestamp: override?.timestamp ?? formatJapaneseTime(now),
    sentAt: override?.sentAt ?? dateToMessageDateTime(now),
    dividerBefore: override?.dividerBefore,
    text: trimmed || undefined,
    ...(override?.isBold && trimmed ? { isBold: true } : {}),
    imageMedia,
  };
}

export function createFileMessage(
  fileMedia: ChatFileMedia,
  sender: CharacterProfile,
  caption?: string,
  now: Date = new Date(),
  override?: { timestamp?: string; sentAt?: MessageDateTime; dividerBefore?: string; isBold?: boolean }
): ChatMessage {
  const trimmed = caption?.trim();
  return {
    id: `msg-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    memberId: sender.id,
    username: sender.name,
    avatar: sender.avatarType,
    customAvatarMediaId: sender.customAvatarMediaId,
    timestamp: override?.timestamp ?? formatJapaneseTime(now),
    sentAt: override?.sentAt ?? dateToMessageDateTime(now),
    dividerBefore: override?.dividerBefore,
    text: trimmed || undefined,
    ...(override?.isBold && trimmed ? { isBold: true } : {}),
    fileMedia,
  };
}

export function createVoiceMessage(
  voiceMedia: ChatVoiceMedia,
  sender: CharacterProfile,
  now: Date = new Date(),
  override?: { timestamp?: string; sentAt?: MessageDateTime; dividerBefore?: string }
): ChatMessage {
  return {
    id: `msg-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    memberId: sender.id,
    username: sender.name,
    avatar: sender.avatarType,
    customAvatarMediaId: sender.customAvatarMediaId,
    timestamp: override?.timestamp ?? formatJapaneseTime(now),
    sentAt: override?.sentAt ?? dateToMessageDateTime(now),
    dividerBefore: override?.dividerBefore,
    voiceMedia,
  };
}

export function upsertCharacter(
  characters: CharacterProfile[],
  draft: {
    id?: string;
    name: string;
    avatarType: AvatarType;
    customAvatarMediaId?: string;
  },
  now: Date = new Date()
): { characters: CharacterProfile[]; saved: CharacterProfile | null } {
  const trimmedName = draft.name.trim();
  if (!trimmedName) {
    return { characters, saved: null };
  }
  if (draft.id) {
    let saved: CharacterProfile | null = null;
    const next = characters.map((item) => {
      if (item.id !== draft.id) {
        return item;
      }
      saved = {
        ...item,
        name: trimmedName,
        avatarType: draft.avatarType,
        customAvatarMediaId: draft.customAvatarMediaId,
      };
      return saved;
    });
    if (saved) {
      return { characters: next, saved };
    }
  }
  const created: CharacterProfile = {
    id: draft.id?.trim() || `char-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
    name: trimmedName,
    avatarType: draft.avatarType,
    customAvatarMediaId: draft.customAvatarMediaId,
  };
  return { characters: [...characters, created], saved: created };
}

function resolveMemberAvatarForCharacter(
  char: CharacterProfile,
  existingAvatar?: AvatarType
): AvatarType {
  if (char.id === 'k' && char.avatarType === 'k' && (!existingAvatar || existingAvatar === 'k-pink')) {
    return 'k-pink';
  }
  return char.avatarType;
}

export function syncUpsertMemberFromCharacter(
  members: VoiceMember[],
  saved: CharacterProfile
): VoiceMember[] {
  const exists = members.some((m) => m.id === saved.id);
  if (exists) {
    return members.map((member) => {
      if (member.id !== saved.id) {
        return member;
      }
      return {
        ...member,
        name: saved.name,
        avatar: resolveMemberAvatarForCharacter(saved, member.avatar),
        customAvatarMediaId: saved.customAvatarMediaId,
      };
    });
  }
  return [
    ...members,
    {
      id: saved.id,
      name: saved.name,
      avatar: saved.avatarType,
      customAvatarMediaId: saved.customAvatarMediaId,
      muted: false,
      online: true,
      status: 'online',
    },
  ];
}

export function syncMembersWithCharacters(
  members: VoiceMember[],
  characters: CharacterProfile[]
): VoiceMember[] {
  const charIds = new Set(characters.map((c) => c.id));
  const charById = new Map(characters.map((c) => [c.id, c]));
  const syncedExisting = members
    .filter((m) => charIds.has(m.id))
    .map((m) => {
      const char = charById.get(m.id);
      if (!char) {
        return m;
      }
      return {
        ...m,
        name: char.name,
        avatar: resolveMemberAvatarForCharacter(char, m.avatar),
        customAvatarMediaId: char.customAvatarMediaId,
      };
    });
  const existingIds = new Set(syncedExisting.map((m) => m.id));
  const additions: VoiceMember[] = characters
    .filter((c) => !existingIds.has(c.id))
    .map((c) => ({
      id: c.id,
      name: c.name,
      avatar: resolveMemberAvatarForCharacter(c),
      customAvatarMediaId: c.customAvatarMediaId,
      muted: false,
      online: true,
      status: 'online',
    }));
  return [...syncedExisting, ...additions];
}

export function removeCharacterAndMember(
  characters: CharacterProfile[],
  members: VoiceMember[],
  activeCharacterId: string,
  targetId: string
): {
  removed: boolean;
  characters: CharacterProfile[];
  members: VoiceMember[];
  activeCharacterId: string;
} {
  if (characters.length <= 1 || members.length <= 1) {
    return { removed: false, characters, members, activeCharacterId };
  }
  const hasChar = characters.some((c) => c.id === targetId);
  const hasMember = members.some((m) => m.id === targetId);
  if (!hasChar && !hasMember) {
    return { removed: false, characters, members, activeCharacterId };
  }
  const nextCharacters = characters.filter((c) => c.id !== targetId);
  const nextMembers = members.filter((m) => m.id !== targetId);
  if (nextCharacters.length === 0 || nextMembers.length === 0) {
    return { removed: false, characters, members, activeCharacterId };
  }
  const nextActiveId = nextCharacters.some((c) => c.id === activeCharacterId)
    ? activeCharacterId
    : nextCharacters[0].id;
  return {
    removed: true,
    characters: nextCharacters,
    members: nextMembers,
    activeCharacterId: nextActiveId,
  };
}

export function toggleMemberMute(members: VoiceMember[], memberId: string): {
  members: VoiceMember[];
  updated: VoiceMember | null;
} {
  let updated: VoiceMember | null = null;
  const next = members.map((member) => {
    if (member.id !== memberId) {
      return member;
    }
    const nextMember = { ...member, muted: !member.muted };
    updated = nextMember;
    return nextMember;
  });
  return { members: next, updated };
}

export function setMemberPresenceStatus(
  members: VoiceMember[],
  memberId: string,
  status: MemberPresenceStatus
): {
  members: VoiceMember[];
  updated: VoiceMember | null;
} {
  let updated: VoiceMember | null = null;
  const next = members.map((member) => {
    if (member.id !== memberId) {
      return member;
    }
    const nextMember: VoiceMember = {
      ...member,
      status,
      online: status !== 'offline',
    };
    updated = nextMember;
    return nextMember;
  });
  return { members: next, updated };
}

export function setMemberOnlineStatus(
  members: VoiceMember[],
  memberId: string,
  online: boolean
): {
  members: VoiceMember[];
  updated: VoiceMember | null;
} {
  return setMemberPresenceStatus(members, memberId, online ? 'voice' : 'offline');
}

export function appendInputToken(current: string, token: string): string {
  if (!current) {
    return token;
  }
  return `${current}${token}`;
}

export function invokeAction<K extends keyof NightcordActions>(
  actions: Partial<NightcordActions>,
  key: K,
  ...args: Parameters<NonNullable<NightcordActions[K]>>
): boolean {
  const handler = actions[key] as ((...params: unknown[]) => void) | undefined;
  if (typeof handler === 'function') {
    handler(...args);
    return true;
  }
  return false;
}

export function isEditableFieldElement(tagName?: string | null): boolean {
  if (!tagName) {
    return false;
  }
  const upper = tagName.toUpperCase();
  return upper === 'INPUT' || upper === 'TEXTAREA' || upper === 'SELECT';
}

export function resolveConversationRoster(
  conv: Conversation | undefined,
  fallbackCharacters: CharacterProfile[],
  fallbackMembers: VoiceMember[],
  fallbackActiveCharacterId: string
): {
  characters: CharacterProfile[];
  members: VoiceMember[];
  activeCharacterId: string;
} {
  const characters =
    conv?.characters && conv.characters.length > 0
      ? conv.characters
      : fallbackCharacters.length > 0
        ? fallbackCharacters
        : INITIAL_CHARACTERS;
  const rawMembers =
    conv?.members && conv.members.length > 0
      ? conv.members
      : fallbackMembers.length > 0
        ? fallbackMembers
        : INITIAL_VOICE_MEMBERS;
  const members = syncMembersWithCharacters(rawMembers, characters);
  const candidateActiveId = conv?.activeCharacterId ?? fallbackActiveCharacterId;
  const activeCharacterId = characters.some((c) => c.id === candidateActiveId)
    ? candidateActiveId
    : characters[0].id;
  return { characters, members, activeCharacterId };
}

export function resolveConversationAiConfigs(
  conv: Conversation | undefined,
  fallbackCharConfigs: Record<string, AiCharacterConfig>,
  fallbackGlobalConfig: AiGlobalConfig
): {
  aiCharacterConfigs: Record<string, AiCharacterConfig>;
  aiGlobalConfig: AiGlobalConfig;
} {
  return {
    aiCharacterConfigs: conv?.aiCharacterConfigs
      ? sanitizeAiCharacterConfigs(conv.aiCharacterConfigs)
      : fallbackCharConfigs,
    aiGlobalConfig: conv?.aiGlobalConfig
      ? sanitizeAiGlobalConfig(conv.aiGlobalConfig)
      : fallbackGlobalConfig,
  };
}

export function updateConversationRoster(
  conversations: Conversation[],
  convId: string,
  fallbackCharacters: CharacterProfile[],
  fallbackMembers: VoiceMember[],
  fallbackActiveCharacterId: string,
  updater: (current: {
    characters: CharacterProfile[];
    members: VoiceMember[];
    activeCharacterId: string;
  }) => {
    characters: CharacterProfile[];
    members: VoiceMember[];
    activeCharacterId: string;
  }
): Conversation[] {
  return conversations.map((conv) => {
    if (conv.id !== convId) {
      return conv;
    }
    const base = resolveConversationRoster(
      conv,
      fallbackCharacters,
      fallbackMembers,
      fallbackActiveCharacterId
    );
    const next = updater(base);
    return {
      ...conv,
      characters: next.characters,
      members: syncMembersWithCharacters(next.members, next.characters),
      activeCharacterId: next.characters.some((c) => c.id === next.activeCharacterId)
        ? next.activeCharacterId
        : (next.characters[0]?.id ?? base.activeCharacterId),
    };
  });
}

export function applyCharacterGlobally(
  conversations: Conversation[],
  draft: {
    id?: string;
    name: string;
    avatarType: AvatarType;
    customAvatarMediaId?: string;
  },
  fallbackCharacters: CharacterProfile[],
  fallbackMembers: VoiceMember[],
  fallbackActiveCharacterId: string,
  now: Date = new Date()
): { conversations: Conversation[]; saved: CharacterProfile | null } {
  const trimmedName = draft.name.trim();
  if (!trimmedName) {
    return { conversations, saved: null };
  }
  const sharedTargetId =
    draft.id?.trim() || `char-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`;
  const targetProfile: CharacterProfile = {
    id: sharedTargetId,
    name: trimmedName,
    avatarType: draft.avatarType,
    customAvatarMediaId: draft.customAvatarMediaId,
  };

  const nextConversations = conversations.map((conv) => {
    const base = resolveConversationRoster(
      conv,
      fallbackCharacters,
      fallbackMembers,
      fallbackActiveCharacterId
    );
    const exists = base.characters.some((c) => c.id === sharedTargetId);
    const nextCharacters = exists
      ? base.characters.map((c) => (c.id === sharedTargetId ? { ...c, ...targetProfile } : c))
      : [...base.characters, { ...targetProfile }];
    const nextMembers = syncUpsertMemberFromCharacter(base.members, targetProfile);
    return {
      ...conv,
      characters: nextCharacters,
      members: nextMembers,
      activeCharacterId: base.activeCharacterId,
    };
  });

  return {
    conversations: nextConversations,
    saved: targetProfile,
  };
}

export function removeCharacterGlobally(
  conversations: Conversation[],
  targetId: string,
  fallbackCharacters: CharacterProfile[],
  fallbackMembers: VoiceMember[],
  fallbackActiveCharacterId: string
): { removedCount: number; conversations: Conversation[] } {
  let removedCount = 0;
  const nextConversations = conversations.map((conv) => {
    const base = resolveConversationRoster(
      conv,
      fallbackCharacters,
      fallbackMembers,
      fallbackActiveCharacterId
    );
    const res = removeCharacterAndMember(
      base.characters,
      base.members,
      base.activeCharacterId,
      targetId
    );
    if (!res.removed) {
      return conv;
    }
    removedCount += 1;
    return {
      ...conv,
      characters: res.characters,
      members: res.members,
      activeCharacterId: res.activeCharacterId,
    };
  });
  return { removedCount, conversations: nextConversations };
}

export function computeVisualViewportLayout(params: {
  layoutHeight: number;
  visualHeight: number;
  visualOffsetTop?: number;
  hasFocusedInput: boolean;
}): {
  keyboardOpen: boolean;
  heightPx: number | null;
  offsetTopPx: number;
} {
  const layoutHeight = Number.isFinite(params.layoutHeight) ? params.layoutHeight : 0;
  const visualHeight = Number.isFinite(params.visualHeight) ? params.visualHeight : 0;
  const visualOffsetTop = Number.isFinite(params.visualOffsetTop ?? 0)
    ? (params.visualOffsetTop ?? 0)
    : 0;

  const heightDrop = layoutHeight - visualHeight;
  const keyboardOpen =
    params.hasFocusedInput && layoutHeight > 0 && visualHeight > 0 && heightDrop > 110;

  if (!keyboardOpen) {
    return {
      keyboardOpen: false,
      heightPx: null,
      offsetTopPx: 0,
    };
  }

  const heightPx = Math.min(layoutHeight, Math.max(220, Math.round(visualHeight)));
  const maxOffsetTop = Math.max(0, layoutHeight - heightPx);
  const offsetTopPx = Math.min(maxOffsetTop, Math.max(0, Math.round(visualOffsetTop)));

  return {
    keyboardOpen: true,
    heightPx,
    offsetTopPx,
  };
}
