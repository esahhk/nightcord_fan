import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { AdminSubpage } from './components/AdminSubpage';
import { AiAutoChatModal } from './components/AiAutoChatModal';
import { AiGlobalSettingsModal } from './components/AiGlobalSettingsModal';
import { AiOnboardingModal } from './components/AiOnboardingModal';
import { AiUsageModal } from './components/AiUsageModal';
import { CharacterAiModal } from './components/CharacterAiModal';
import { CharacterEditorModal } from './components/CharacterEditorModal';
import type { CharacterEditorMode } from './components/CharacterEditorModal';
import { ChatArea } from './components/ChatArea';
import { ClearCacheModal } from './components/ClearCacheModal';
import { CopyAiToMainModal } from './components/CopyAiToMainModal';
import { ErrorDiagnosticsModal } from './components/ErrorDiagnosticsModal';
import { ImageSendModal } from './components/ImageSendModal';
import { WorkChannelIcon } from './components/NightcordArt';
import { NightcordStageSubpage } from './components/NightcordStageSubpage';
import { OnboardingModal } from './components/OnboardingModal';
import { PlaybackSetupModal } from './components/PlaybackSetupModal';
import { PrivacyModal } from './components/PrivacyModal';
import { Sidebar } from './components/Sidebar';
import { SoftwareDownloadPage } from './components/SoftwareDownloadPage';
import { UiTemplateSubpage } from './components/UiTemplateSubpage';
import { VideoExportModal } from './components/VideoExportModal';
import type {
  AiAutoChatConfig,
  AiCharacterConfig,
  AiGlobalConfig,
  AiUsageRecord,
  AiUsageState,
  AppMode,
  AvatarType,
  CharacterProfile,
  ChatAttachment,
  ChatFileMedia,
  ChatMessage,
  Conversation,
  CustomMessageTime,
  ErrorContextItem,
  ErrorDiagnosticReport,
  FileMediaKind,
  MemberPresenceStatus,
  MemberStatusEvent,
  MessageDateTime,
  NightcordActions,
  PlaybackConfig,
  UiLanguage,
  VoiceMember,
} from './types/nightcord';
import {
  AiRequestError,
  DEFAULT_AI_AUTO_CHAT_CONFIG,
  DEFAULT_AI_GLOBAL_CONFIG,
  appendUsageRecordToState,
  computeAiAutoChatDelayMs,
  createEmptyUsageState,
  editMessageText,
  formatAiConversationTranscript,
  generateAiMediaAttachment,
  getAiCharacterConfig,
  getEligibleAiCharacters,
  isMemberOnlineForAi,
  parseAiModelOutput,
  pickAiAutonomousSpeaker,
  pickAiFollowUpResponder,
  pickRandomMemberPresenceTransition,
  prepareRegenerateTarget,
  requestAiCompletion,
  resetSessionUsageState,
  resolveAiResponders,
  resolveCompanionMessageSentAt,
  resolveEffectiveAiCredentials,
  resolveEffectiveReplyCadence,
  sanitizeAiAutoChatConfig,
  shapeAiReplyText,
} from './utils/aiClient';
import {
  analyzeAiError,
  createErrorDiagnosticReport,
  maskSecretValue,
  sanitizeTextSecrets,
  sanitizeUrlForDiagnostics,
} from './utils/errorDiagnostics';
import { dispatchAnalyticsHit } from './utils/analyticsCount';
import {
  buildBackupZipBytes,
  isZipMagicBytes,
  parseBackupZipBytes,
  type BackupZipMediaInput,
} from './utils/backupArchive';
import { getUiText } from './utils/i18n';
import {
  base64ToBlob,
  clearLocalCacheData,
  isAiOnboardingCompleted,
  isOnboardingCompleted,
  loadActiveAiConversationId,
  loadActiveCharacterId,
  loadActiveConversationId,
  loadAiCharacterConfigs,
  loadAiGlobalConfig,
  loadAiUsageState,
  loadLocalMediaBlob,
  loadSavedAiConversations,
  loadSavedCharacters,
  loadSavedConversations,
  loadSavedLanguage,
  loadSavedMembers,
  markAiOnboardingCompleted,
  markOnboardingCompleted,
  saveActiveAiConversationId,
  saveActiveCharacterId,
  saveActiveConversationId,
  saveAiCharacterConfigs,
  saveAiConversations,
  saveAiGlobalConfig,
  saveAiUsageState,
  saveCharacters,
  saveConversations,
  saveLanguage,
  saveLocalMediaBlob,
  saveMembers,
  saveMode,
} from './utils/localStorageStore';
import {
  AI_TEMPLATE_CONVERSATION_ID,
  INITIAL_CHARACTERS,
  INITIAL_VOICE_MEMBERS,
  TEMPLATE_CONVERSATION_ID,
  addMemberStatusEvent,
  appendInputToken,
  applyCharacterGlobally,
  buildPlaybackTimeline,
  cloneAiCharacterConfigsMap,
  cloneCharacterProfiles,
  cloneVoiceMembers,
  collectReferencedMediaMeta,
  computeDisplayMessagesForPlayback,
  computePlaybackStepDelayMs,
  computePlaybackStepState,
  computeVisualViewportLayout,
  createFileMessage,
  createInitialAiConversations,
  createInitialConversations,
  createNewConversation,
  createOutgoingMessage,
  deleteMessageAndRebuildDividers,
  formatDateTimeBadge,
  formatNightcordFileMeta,
  getInitialPlaybackCursor,
  getLastMessageDateTime,
  getSuggestedCustomTime,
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
  setMemberPresenceStatus,
  syncMembersWithCharacters,
  syncUpsertMemberFromCharacter,
  toggleMemberMute,
  updateConversationRoster,
  upsertCharacter,
} from './utils/nightcordState';
import {
  isAdminSubpageLocation,
  isAiSubpageLocation,
  isDownloadsSubpageLocation,
  isStageSubpageLocation,
  isTemplateSubpageLocation,
} from './utils/nightcordTemplateCode';

interface AppProps {
  actions?: Partial<NightcordActions>;
}

interface AppToastState {
  id: string;
  text: string;
  kind: 'info' | 'error';
  report?: ErrorDiagnosticReport;
}

const formatActionClock = (date: Date): string =>
  `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(
    2,
    '0'
  )}:${String(date.getSeconds()).padStart(2, '0')}.${String(date.getMilliseconds()).padStart(
    3,
    '0'
  )}`;

export default function App({ actions }: AppProps) {
  const [conversations, setConversations] = useState<Conversation[]>(
    () => loadSavedConversations() ?? createInitialConversations()
  );
  const [activeConversationId, setActiveConversationId] = useState<string>(() => {
    const saved = loadActiveConversationId();
    const list = loadSavedConversations() ?? createInitialConversations();
    if (saved && list.some((c) => c.id === saved)) {
      return saved;
    }
    return list[0].id;
  });
  const [aiConversations, setAiConversations] = useState<Conversation[]>(
    () => loadSavedAiConversations() ?? createInitialAiConversations()
  );
  const [activeAiConversationId, setActiveAiConversationId] = useState<string>(() => {
    const saved = loadActiveAiConversationId();
    const list = loadSavedAiConversations() ?? createInitialAiConversations();
    if (saved && list.some((c) => c.id === saved)) {
      return saved;
    }
    return list[0].id;
  });
  const [aiCharacterConfigs, setAiCharacterConfigs] = useState<Record<string, AiCharacterConfig>>(
    () => loadAiCharacterConfigs()
  );
  const [aiGlobalConfig, setAiGlobalConfig] = useState<AiGlobalConfig>(() => loadAiGlobalConfig());
  const [characters, setCharacters] = useState<CharacterProfile[]>(
    () => loadSavedCharacters() ?? INITIAL_CHARACTERS
  );
  const [activeCharacterId, setActiveCharacterId] = useState<string>(() => {
    const saved = loadActiveCharacterId();
    const list = loadSavedCharacters() ?? INITIAL_CHARACTERS;
    if (saved && list.some((c) => c.id === saved)) {
      return saved;
    }
    return list[0].id;
  });
  const [mode, setMode] = useState<AppMode>(() =>
    typeof window !== 'undefined' && isAiSubpageLocation(window.location) ? 'immersive' : 'studio'
  );
  const [lang, setLang] = useState<UiLanguage>(() => loadSavedLanguage());
  const [activeView, setActiveView] = useState<'app' | 'template' | 'ai' | 'admin' | 'stage' | 'downloads'>(() => {
    if (typeof window !== 'undefined') {
      if (isAdminSubpageLocation(window.location)) {
        return 'admin';
      }
      if (isStageSubpageLocation(window.location)) {
        return 'stage';
      }
      if (isDownloadsSubpageLocation(window.location)) {
        return 'downloads';
      }
      if (isTemplateSubpageLocation(window.location)) {
        return 'template';
      }
      if (isAiSubpageLocation(window.location)) {
        return 'ai';
      }
    }
    return 'app';
  });
  const isAiMode = activeView === 'ai';
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      if (
        isAdminSubpageLocation(window.location) ||
        isStageSubpageLocation(window.location) ||
        isDownloadsSubpageLocation(window.location) ||
        isTemplateSubpageLocation(window.location) ||
        isAiSubpageLocation(window.location)
      ) {
        return false;
      }
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        return false;
      }
    }
    return !isOnboardingCompleted();
  });
  const t = useMemo(() => getUiText(lang), [lang]);

  const [voiceExpanded, setVoiceExpanded] = useState(true);
  const [members, setMembers] = useState<VoiceMember[]>(() =>
    syncMembersWithCharacters(
      loadSavedMembers() ?? INITIAL_VOICE_MEMBERS,
      loadSavedCharacters() ?? INITIAL_CHARACTERS
    )
  );
  const [offlineExpanded, setOfflineExpanded] = useState<boolean>(() => {
    const saved = loadSavedMembers() ?? INITIAL_VOICE_MEMBERS;
    return saved.some((m) => m.status === 'offline');
  });
  const [inputValue, setInputValue] = useState('');
  const [formatActive, setFormatActive] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [serverMenuOpen, setServerMenuOpen] = useState(false);
  const [pendingUpload, setPendingUpload] = useState<{
    file: File;
    forcedKind?: FileMediaKind;
  } | null>(null);
  const [clearCacheOpen, setClearCacheOpen] = useState(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [playbackModalOpen, setPlaybackModalOpen] = useState(false);
  const [videoExportConfig, setVideoExportConfig] = useState<PlaybackConfig | null>(null);
  const [playbackConfig, setPlaybackConfig] = useState<PlaybackConfig | null>(null);
  const [playbackCursor, setPlaybackCursor] = useState<number | null>(null);
  const [playbackBaseNow, setPlaybackBaseNow] = useState<Date | null>(null);
  const [clockNow, setClockNow] = useState<Date>(() => new Date());
  const [toastState, setToastState] = useState<AppToastState | null>(null);
  const [activeErrorReport, setActiveErrorReport] = useState<ErrorDiagnosticReport | null>(null);
  const [recentActions, setRecentActions] = useState<string[]>(() => [
    `[${formatActionClock(new Date())}] App initialized (${activeView}/${mode})`,
  ]);
  const [aiCharModalTargetId, setAiCharModalTargetId] = useState<string | null>(null);
  const [charEditorTarget, setCharEditorTarget] = useState<CharacterEditorMode | null>(null);
  const [aiGlobalModalOpen, setAiGlobalModalOpen] = useState(false);
  const [aiUsageModalOpen, setAiUsageModalOpen] = useState(false);
  const [aiUsageState, setAiUsageState] = useState<AiUsageState>(() => loadAiUsageState());
  const [aiAutoChatOpen, setAiAutoChatOpen] = useState(false);
  const [aiAutoChatRunning, setAiAutoChatRunning] = useState(false);
  const [aiAutoChatConfig, setAiAutoChatConfig] = useState<AiAutoChatConfig>(() => ({
    ...DEFAULT_AI_AUTO_CHAT_CONFIG,
  }));
  const [pendingCopyAiToMain, setPendingCopyAiToMain] = useState<{
    suggestedTitle: string;
    messages: ChatMessage[];
    statusEvents: MemberStatusEvent[];
    characters: CharacterProfile[];
    members: VoiceMember[];
    activeCharacterId: string;
  } | null>(null);
  const [aiGeneratingName, setAiGeneratingName] = useState<string | null>(null);
  const [showAiOnboarding, setShowAiOnboarding] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        return false;
      }
      if (isAiSubpageLocation(window.location)) {
        return !isAiOnboardingCompleted();
      }
    }
    return false;
  });

  const actionsRef = useRef<Partial<NightcordActions>>(actions ?? {});
  const aiBusyRef = useRef(false);
  const aiAbortControllerRef = useRef<AbortController | null>(null);
  const aiAutoChatRunningRef = useRef(false);
  const aiAutoChatTimerRef = useRef<number | null>(null);
  const companionCarrySecRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const toastHoverPausedRef = useRef(false);
  const toastStateRef = useRef<AppToastState | null>(null);
  toastStateRef.current = toastState;
  const activeErrorReportRef = useRef<ErrorDiagnosticReport | null>(null);
  activeErrorReportRef.current = activeErrorReport;
  const privacyModalOpenRef = useRef(privacyModalOpen);
  privacyModalOpenRef.current = privacyModalOpen;
  const aiUsageModalOpenRef = useRef(aiUsageModalOpen);
  aiUsageModalOpenRef.current = aiUsageModalOpen;
  const charEditorTargetRef = useRef(charEditorTarget);
  charEditorTargetRef.current = charEditorTarget;
  const recentActionsRef = useRef<string[]>(recentActions);
  const playbackTimerRef = useRef<number | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const anyFileInputRef = useRef<HTMLInputElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const mainActiveConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? conversations[0],
    [conversations, activeConversationId]
  );

  const aiActiveConversation = useMemo(
    () => aiConversations.find((c) => c.id === activeAiConversationId) ?? aiConversations[0],
    [aiConversations, activeAiConversationId]
  );

  const activeConversation = isAiMode ? aiActiveConversation : mainActiveConversation;
  const displayedConversations = isAiMode ? aiConversations : conversations;

  const activeRoster = useMemo(
    () =>
      resolveConversationRoster(
        activeConversation,
        characters,
        members,
        activeCharacterId
      ),
    [activeConversation, characters, members, activeCharacterId]
  );

  const effectiveCharacters = activeRoster.characters;
  const effectiveMembers = activeRoster.members;
  const effectiveActiveCharacter = useMemo(
    () =>
      effectiveCharacters.find((c) => c.id === activeRoster.activeCharacterId) ??
      effectiveCharacters[0],
    [effectiveCharacters, activeRoster.activeCharacterId]
  );

  const activeAiConfigs = useMemo(
    () =>
      resolveConversationAiConfigs(
        aiActiveConversation,
        aiCharacterConfigs,
        aiGlobalConfig
      ),
    [aiActiveConversation, aiCharacterConfigs, aiGlobalConfig]
  );

  const effectiveAiCharacterConfigs = activeAiConfigs.aiCharacterConfigs;
  const effectiveAiGlobalConfig = activeAiConfigs.aiGlobalConfig;

  const latestAutoChatContextRef = useRef({
    isAiMode,
    aiActiveConversation,
    characters: effectiveCharacters,
    members: effectiveMembers,
    aiCharacterConfigs: effectiveAiCharacterConfigs,
    aiGlobalConfig: effectiveAiGlobalConfig,
    aiAutoChatConfig,
    t,
  });
  latestAutoChatContextRef.current = {
    isAiMode,
    aiActiveConversation,
    characters: effectiveCharacters,
    members: effectiveMembers,
    aiCharacterConfigs: effectiveAiCharacterConfigs,
    aiGlobalConfig: effectiveAiGlobalConfig,
    aiAutoChatConfig,
    t,
  };

  const aiReadyMemberIds = useMemo(
    () =>
      new Set(
        getEligibleAiCharacters(
          effectiveCharacters,
          effectiveAiCharacterConfigs,
          effectiveAiGlobalConfig,
          effectiveMembers
        ).map((c) => c.id)
      ),
    [effectiveCharacters, effectiveAiCharacterConfigs, effectiveAiGlobalConfig, effectiveMembers]
  );

  const aiCharModalTarget = useMemo(() => {
    if (!aiCharModalTargetId) {
      return null;
    }
    const found = effectiveCharacters.find((c) => c.id === aiCharModalTargetId);
    if (found) {
      return found;
    }
    const member = effectiveMembers.find((m) => m.id === aiCharModalTargetId);
    if (!member) {
      return null;
    }
    return {
      id: member.id,
      name: member.name,
      avatarType: member.avatar === 'k-pink' ? 'k' : member.avatar,
      customAvatarMediaId: member.customAvatarMediaId,
    } satisfies CharacterProfile;
  }, [aiCharModalTargetId, effectiveCharacters, effectiveMembers]);

  const lastMessageDateTime = useMemo(
    () => getLastMessageDateTime(activeConversation.messages),
    [activeConversation.messages]
  );

  const suggestedStatusTime = useMemo(
    () =>
      getSuggestedStatusEventTime(
        activeConversation.messages,
        activeConversation.statusEvents ?? [],
        clockNow
      ),
    [activeConversation.messages, activeConversation.statusEvents, clockNow]
  );

  const [customTime, setCustomTime] = useState<CustomMessageTime>(() => ({
    enabled: false,
    ...getSuggestedCustomTime(activeConversation.messages),
  }));

  const latestAppSnapshotRef = useRef({
    activeView,
    mode,
    lang,
    activeConversation,
    mainChatsCount: conversations.length,
    aiChatsCount: aiConversations.length,
    activeCharacter: effectiveActiveCharacter,
    members: effectiveMembers,
    playbackRunning: playbackConfig !== null,
    aiAutoChatRunning,
    aiAutoChatMode: aiAutoChatConfig.mode,
    aiGeneratingName,
    formatActive,
    customTime,
    draftLen: inputValue.length,
    aiGlobalConfig: effectiveAiGlobalConfig,
  });
  latestAppSnapshotRef.current = {
    activeView,
    mode,
    lang,
    activeConversation,
    mainChatsCount: conversations.length,
    aiChatsCount: aiConversations.length,
    activeCharacter: effectiveActiveCharacter,
    members: effectiveMembers,
    playbackRunning: playbackConfig !== null,
    aiAutoChatRunning,
    aiAutoChatMode: aiAutoChatConfig.mode,
    aiGeneratingName,
    formatActive,
    customTime,
    draftLen: inputValue.length,
    aiGlobalConfig: effectiveAiGlobalConfig,
  };

  const buildAppSnapshotContext = useCallback((): ErrorContextItem[] => {
    const snap = latestAppSnapshotRef.current;
    const msgs = snap.activeConversation.messages;
    const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1] : null;
    const lastTs = lastMsg ? (lastMsg.sentAt ? formatDateTimeBadge(lastMsg.sentAt) : lastMsg.timestamp) : '(none)';
    const onlineCount = snap.members.filter((m) => m.status === 'online').length;
    const voiceCount = snap.members.filter((m) => m.status === 'voice').length;
    const mutedCount = snap.members.filter((m) => m.status === 'voice' && m.muted).length;
    const offlineCount = snap.members.filter((m) => m.status === 'offline').length;
    const statusEvCount = snap.activeConversation.statusEvents?.length ?? 0;

    return [
      {
        label: 'View / Mode',
        value: `${snap.activeView} / ${snap.mode} (lang=${snap.lang})`,
        group: 'state',
      },
      {
        label: 'Active Chat',
        value: `${snap.activeConversation.title} [${snap.activeConversation.id}] · msgs=${msgs.length} · last=${lastTs} · statusEv=${statusEvCount}`,
        group: 'state',
      },
      {
        label: 'Chats Count',
        value: `main=${snap.mainChatsCount}, ai=${snap.aiChatsCount}`,
        group: 'state',
      },
      {
        label: 'Active Role',
        value: `${snap.activeCharacter.name} [${snap.activeCharacter.id}]`,
        group: 'state',
      },
      {
        label: 'Members Presence',
        value: `online=${onlineCount}, voice=${voiceCount} (muted=${mutedCount}), offline=${offlineCount}`,
        group: 'state',
      },
      {
        label: 'Runtime Flags',
        value: `playback=${snap.playbackRunning ? 'on' : 'off'}, autoChat=${snap.aiAutoChatRunning ? `on(${snap.aiAutoChatMode})` : 'off'}, gen=${snap.aiGeneratingName || 'idle'}, bold=${snap.formatActive ? 'on' : 'off'}, customTime=${snap.customTime.enabled ? snap.customTime.time || 'on' : 'off'}, draft=${snap.draftLen}ch`,
        group: 'state',
      },
      {
        label: 'AI Config Flags',
        value: `sharedKey=${snap.aiGlobalConfig.useGlobalApi ? 'on' : 'off'}, followUp=${snap.aiGlobalConfig.aiFollowUpEnabled ? `${snap.aiGlobalConfig.aiFollowUpProbability}%` : 'off'}, time=${snap.aiGlobalConfig.timeMode}, len=${snap.aiGlobalConfig.replyLength}, search=${snap.aiGlobalConfig.webSearchEnabled ? 'on' : 'off'}, think=${snap.aiGlobalConfig.thinkingEnabled ? 'on' : 'off'}`,
        group: 'state',
      },
    ];
  }, []);

  const stopPlayback = useCallback(() => {
    if (playbackTimerRef.current !== null) {
      window.clearTimeout(playbackTimerRef.current);
      playbackTimerRef.current = null;
    }
    setPlaybackConfig(null);
    setPlaybackCursor(null);
    setPlaybackBaseNow(null);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setClockNow(new Date()), 60000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    stopPlayback();
    setCustomTime({
      enabled: false,
      ...getSuggestedCustomTime(activeConversation.messages),
    });
  }, [activeConversation.id, stopPlayback]);

  useEffect(() => {
    setCustomTime((prev) => {
      if (prev.enabled) {
        return prev;
      }
      return {
        enabled: false,
        ...getSuggestedCustomTime(activeConversation.messages),
      };
    });
  }, [activeConversation.messages]);

  useEffect(() => {
    const syncViewFromLocation = () => {
      setPlaybackModalOpen(false);
      setPendingUpload(null);
      setClearCacheOpen(false);
      setPrivacyModalOpen(false);
      setServerMenuOpen(false);
      setMobileSidebarOpen(false);
      if (isAdminSubpageLocation(window.location)) {
        setActiveView('admin');
      } else if (isStageSubpageLocation(window.location)) {
        setActiveView('stage');
      } else if (isDownloadsSubpageLocation(window.location)) {
        setActiveView('downloads');
      } else if (isTemplateSubpageLocation(window.location)) {
        setActiveView('template');
      } else if (isAiSubpageLocation(window.location)) {
        setMode('immersive');
        setActiveView('ai');
      } else {
        setActiveView((prev) => {
          if (prev === 'ai') {
            setMode('studio');
          }
          return 'app';
        });
      }
    };
    window.addEventListener('popstate', syncViewFromLocation);
    window.addEventListener('hashchange', syncViewFromLocation);
    return () => {
      window.removeEventListener('popstate', syncViewFromLocation);
      window.removeEventListener('hashchange', syncViewFromLocation);
    };
  }, []);

  // 主页面加载时静默触发访问打点请求（仅在非管理页面且在线 HTTP(S) 环境执行）
  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    dispatchAnalyticsHit({
      isAdmin: isAdminSubpageLocation(window.location),
    });
  }, []);

  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  useEffect(() => {
    saveActiveConversationId(activeConversationId);
  }, [activeConversationId]);

  useEffect(() => {
    saveAiConversations(aiConversations);
  }, [aiConversations]);

  useEffect(() => {
    saveActiveAiConversationId(activeAiConversationId);
  }, [activeAiConversationId]);

  useEffect(() => {
    saveAiCharacterConfigs(aiCharacterConfigs);
  }, [aiCharacterConfigs]);

  useEffect(() => {
    saveAiGlobalConfig(aiGlobalConfig);
  }, [aiGlobalConfig]);

  useEffect(() => {
    saveAiUsageState(aiUsageState);
  }, [aiUsageState]);

  useEffect(() => {
    saveCharacters(characters);
  }, [characters]);

  useEffect(() => {
    saveActiveCharacterId(activeCharacterId);
  }, [activeCharacterId]);

  useEffect(() => {
    saveMembers(members);
  }, [members]);

  useEffect(() => {
    saveMode(mode);
  }, [mode]);

  useEffect(() => {
    saveLanguage(lang);
  }, [lang]);

  useEffect(() => {
    if (actions) {
      actionsRef.current = { ...actionsRef.current, ...actions };
    }
  }, [actions]);

  const recordAction = useCallback((action: string) => {
    const cleaned = sanitizeTextSecrets(action.trim());
    if (!cleaned) {
      return;
    }
    const entry = `[${formatActionClock(new Date())}] ${cleaned}`;
    const next = [...recentActionsRef.current, entry].slice(-12);
    recentActionsRef.current = next;
    setRecentActions(next);
  }, []);

  const scheduleToastDismiss = useCallback((durationMs: number) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (toastHoverPausedRef.current || activeErrorReportRef.current !== null) {
      return;
    }
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToastState(null);
    }, durationMs);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    toastHoverPausedRef.current = false;
    setToastState(null);
  }, []);

  const showToast = useCallback(
    (text: string) => {
      const next: AppToastState = {
        id: `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text,
        kind: 'info',
      };
      toastHoverPausedRef.current = false;
      setToastState(next);
      scheduleToastDismiss(2600);
    },
    [scheduleToastDismiss]
  );

  const showErrorToast = useCallback(
    (text: string, report: ErrorDiagnosticReport) => {
      const safeText = sanitizeTextSecrets(text);
      const next: AppToastState = {
        id: report.id,
        text: safeText,
        kind: 'error',
        report,
      };
      toastHoverPausedRef.current = false;
      setToastState(next);
      scheduleToastDismiss(9000);
    },
    [scheduleToastDismiss]
  );

  useEffect(() => {
    if (!activeErrorReport && toastStateRef.current) {
      scheduleToastDismiss(toastStateRef.current.kind === 'error' ? 7500 : 2400);
    } else if (activeErrorReport && toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, [activeErrorReport, scheduleToastDismiss]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const handleWindowError = (event: ErrorEvent) => {
      const rawMessage =
        event.error instanceof Error
          ? `${event.error.name}: ${event.error.message}\n${event.error.stack ?? ''}`
          : event.message || 'Unhandled runtime error';
      if (rawMessage.includes('ResizeObserver loop')) {
        return;
      }
      const locationTag = event.filename ? `${event.filename}:${event.lineno}:${event.colno}` : 'unknown';
      const summary =
        lang === 'zh'
          ? `未捕获脚本异常：${sanitizeTextSecrets(event.message || 'Runtime Error')}`
          : lang === 'ja'
            ? `未処理スクリプトエラー：${sanitizeTextSecrets(event.message || 'Runtime Error')}`
            : `Uncaught runtime error: ${sanitizeTextSecrets(event.message || 'Runtime Error')}`;
      showErrorToast(
        summary,
        createErrorDiagnosticReport({
          category: 'runtime',
          title:
            lang === 'zh'
              ? '运行时异常'
              : lang === 'ja'
                ? 'ランタイムエラー'
                : 'Runtime Error',
          summary,
          detail:
            lang === 'zh'
              ? '页面脚本抛出了未捕获的 JavaScript 异常。'
              : lang === 'ja'
                ? 'スクリプト実行中に未処理の JavaScript 例外が発生しました。'
                : 'An uncaught JavaScript exception occurred during execution.',
          technicalMessage: `${rawMessage}\nSource: ${locationTag}`,
          whatHappened:
            lang === 'zh'
              ? `在 ${activeView}（${mode}）执行过程中抛出未捕获 JS 异常。`
              : lang === 'ja'
                ? `${activeView}（${mode}）で未処理例外が発生しました。`
                : `Uncaught exception while running ${activeView} (${mode}).`,
          uiLanguage: lang,
          code: 'UNCAUGHT_ERROR',
          contextItems: [
            { label: 'Source', value: locationTag, group: 'runtime' },
            { label: 'Error Type', value: event.error instanceof Error ? event.error.name : 'ErrorEvent', group: 'runtime' },
            ...buildAppSnapshotContext(),
          ],
          recentActions: recentActionsRef.current,
          suggestions:
            lang === 'zh'
              ? [
                  '截取本面板或复制诊断文本发给开发者排查。',
                  '若界面无响应，先导出备份再刷新页面。',
                ]
              : lang === 'ja'
                ? [
                    'スクリーンショットまたは「診断テキストをコピー」で共有してください。',
                    '操作できない場合はバックアップ書出し後に再読み込みしてください。',
                  ]
                : [
                    'Screenshot this panel or copy diagnostics when sharing.',
                    'Export a backup before reloading if controls stop responding.',
                  ],
        })
      );
    };

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      if (
        (reason instanceof DOMException && reason.name === 'AbortError') ||
        (reason instanceof Error && reason.name === 'AbortError')
      ) {
        return;
      }
      const rawMessage =
        reason instanceof Error
          ? `${reason.name}: ${reason.message}\n${reason.stack ?? ''}`
          : typeof reason === 'string'
            ? reason
            : JSON.stringify(reason ?? 'Unhandled promise rejection');
      const summary =
        lang === 'zh'
          ? `未处理异步异常：${sanitizeTextSecrets(rawMessage.split('\n')[0] || 'Promise rejected')}`
          : lang === 'ja'
            ? `未処理の非同期エラー：${sanitizeTextSecrets(rawMessage.split('\n')[0] || 'Promise rejected')}`
            : `Unhandled async error: ${sanitizeTextSecrets(rawMessage.split('\n')[0] || 'Promise rejected')}`;
      showErrorToast(
        summary,
        createErrorDiagnosticReport({
          category: 'runtime',
          title:
            lang === 'zh'
              ? '异步执行异常'
              : lang === 'ja'
                ? '非同期エラー'
                : 'Unhandled Rejection',
          summary,
          detail:
            lang === 'zh'
              ? '异步 Promise 返回未捕获的拒绝状态。'
              : lang === 'ja'
                ? '非同期 Promise が未捕捉のまま reject されました。'
                : 'An asynchronous Promise rejected without a handler.',
          technicalMessage: rawMessage,
          whatHappened:
            lang === 'zh'
              ? `在 ${activeView}（${mode}）执行异步任务时被拒绝。`
              : lang === 'ja'
                ? `${activeView}（${mode}）の非同期処理中に reject が発生しました。`
                : `Unhandled promise rejection in ${activeView} (${mode}).`,
          uiLanguage: lang,
          code: 'UNHANDLED_REJECTION',
          contextItems: [
            { label: 'Reason Type', value: reason instanceof Error ? reason.name : typeof reason, group: 'runtime' },
            ...buildAppSnapshotContext(),
          ],
          recentActions: recentActionsRef.current,
          suggestions:
            lang === 'zh'
              ? ['截取本面板并携带技术详情排查。']
              : lang === 'ja'
                ? ['この画面と技術詳細を確認・共有してください。']
                : ['Screenshot this panel with the raw details below when reporting.'],
        })
      );
    };

    window.addEventListener('error', handleWindowError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    return () => {
      window.removeEventListener('error', handleWindowError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, [activeView, buildAppSnapshotContext, lang, mode, showErrorToast]);

  const handleRecordAiUsage = useCallback((record: AiUsageRecord) => {
    setAiUsageState((prev) => appendUsageRecordToState(prev, record));
  }, []);

  const handleResetAiSessionUsage = useCallback(() => {
    setAiUsageState((prev) => resetSessionUsageState(prev));
    showToast(t.aiUsageToastSessionReset);
  }, [showToast, t.aiUsageToastSessionReset]);

  const appendMessageToActive = useCallback(
    (msg: ChatMessage) => {
      const now = new Date();
      const updater = (prev: Conversation[]) =>
        prev.map((conv) =>
          conv.id === activeConversation.id
            ? {
                ...conv,
                messages: [...hydrateLegacyMessagesSentAt(conv.messages, now), msg],
              }
            : conv
        );
      if (isAiMode) {
        setAiConversations(updater);
      } else {
        setConversations(updater);
      }
    },
    [activeConversation.id, isAiMode]
  );

  const pushMessage = useCallback(
    (rawText: string): boolean => {
      const resolved = resolveOutgoingTimestamp(activeConversation.messages, customTime);
      if (!resolved.ok) {
        const msgText = t.timeEarlierError(resolved.minTimestamp);
        showErrorToast(
          msgText,
          createErrorDiagnosticReport({
            category: 'validation',
            title: t.timeCustomToggle,
            summary: msgText,
            detail:
              lang === 'zh'
                ? `自定义发送时间不能早于当前会话上一条消息（${resolved.minTimestamp}）。`
                : lang === 'ja'
                  ? `送信時刻は直前のメッセージ（${resolved.minTimestamp}）以降である必要があります。`
                  : `Custom send time cannot be earlier than ${resolved.minTimestamp}.`,
            technicalMessage: `CUSTOM_TIME_EARLIER_THAN_PREV (min=${resolved.minTimestamp}, selected=${customTime.year}-${customTime.month}-${customTime.day} ${customTime.time})`,
            whatHappened:
              lang === 'zh'
                ? `以「${effectiveActiveCharacter.name}」发送消息时，设定时间早于上一条消息。`
                : lang === 'ja'
                  ? `${effectiveActiveCharacter.name} として送信した時刻が直前のメッセージより前でした。`
                  : `Blocked sending as "${effectiveActiveCharacter.name}": custom time precedes previous message.`,
            uiLanguage: lang,
            code: 'TIME_ORDER_INVALID',
            contextItems: [
              { label: 'Minimum Allowed', value: resolved.minTimestamp, group: 'state' },
              {
                label: 'Selected Time',
                value: `${customTime.year}-${customTime.month}-${customTime.day} ${customTime.time}`,
                group: 'state',
              },
              ...buildAppSnapshotContext(),
            ],
            recentActions: recentActionsRef.current,
            suggestions: [
              lang === 'zh'
                ? '点时间栏「同步当前时间」或调晚至上一条消息之后。'
                : lang === 'ja'
                  ? '「現在時刻に合わせる」か、直前のメッセージ以降に調整してください。'
                  : 'Click "Sync Now" or pick a time at/after the previous message.',
            ],
          })
        );
        return false;
      }
      const nextMsg = createOutgoingMessage(rawText, effectiveActiveCharacter, new Date(), {
        timestamp: resolved.timestamp,
        sentAt: resolved.sentAt,
        dividerBefore: resolved.dividerBefore,
        isBold: formatActive || undefined,
      });
      if (!nextMsg) {
        return false;
      }
      appendMessageToActive(nextMsg);
      invokeAction(actionsRef.current, 'onSendMessage', nextMsg.text ?? '', nextMsg);
      return true;
    },
    [
      effectiveActiveCharacter,
      activeConversation.messages,
      appendMessageToActive,
      buildAppSnapshotContext,
      customTime,
      formatActive,
      lang,
      showErrorToast,
      t,
    ]
  );

  useEffect(() => {
    window.NightcordBridge = {
      registerActions: (nextActions) => {
        actionsRef.current = { ...actionsRef.current, ...nextActions };
      },
      getActions: () => ({ ...actionsRef.current }),
      sendMessage: pushMessage,
      notify: showToast,
    };
  }, [pushMessage, showToast]);

  const playbackTimeline = useMemo(() => {
    if (!playbackConfig) {
      return [];
    }
    return buildPlaybackTimeline(
      activeConversation.messages,
      activeConversation.statusEvents ?? [],
      playbackConfig.includeStatusEvents,
      playbackBaseNow ?? clockNow
    );
  }, [
    playbackConfig,
    activeConversation.messages,
    activeConversation.statusEvents,
    playbackBaseNow,
    clockNow,
  ]);

  useEffect(() => {
    if (!playbackConfig || playbackCursor === null) {
      return;
    }
    if (playbackCursor >= playbackTimeline.length) {
      playbackTimerRef.current = window.setTimeout(() => {
        setPlaybackConfig(null);
        setPlaybackCursor(null);
        setPlaybackBaseNow(null);
        showToast(t.toastPlaybackDone);
      }, 450);
      return () => {
        if (playbackTimerRef.current !== null) {
          window.clearTimeout(playbackTimerRef.current);
          playbackTimerRef.current = null;
        }
      };
    }

    const delayMs = computePlaybackStepDelayMs(
      playbackTimeline,
      playbackCursor,
      playbackConfig.pacingMode,
      playbackConfig.evenIntervalSec,
      playbackConfig.timelineSubMode,
      playbackConfig.timelineScale
    );

    playbackTimerRef.current = window.setTimeout(() => {
      setPlaybackCursor((prev) => (prev === null ? null : prev + 1));
    }, delayMs);

    return () => {
      if (playbackTimerRef.current !== null) {
        window.clearTimeout(playbackTimerRef.current);
        playbackTimerRef.current = null;
      }
    };
  }, [playbackConfig, playbackCursor, playbackTimeline, showToast, t.toastPlaybackDone]);

  useEffect(() => {
    return () => {
      aiAutoChatRunningRef.current = false;
      if (aiAutoChatTimerRef.current !== null) {
        window.clearTimeout(aiAutoChatTimerRef.current);
      }
      aiAbortControllerRef.current?.abort();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (playbackTimerRef.current !== null) {
        window.clearTimeout(playbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (activeErrorReportRef.current) {
          setActiveErrorReport(null);
          return;
        }
        if (charEditorTargetRef.current) {
          setCharEditorTarget(null);
          return;
        }
        if (privacyModalOpenRef.current) {
          return;
        }
        if (aiUsageModalOpenRef.current) {
          setAiUsageModalOpen(false);
          return;
        }
        setServerMenuOpen(false);
        setMobileSidebarOpen(false);
        setPlaybackModalOpen(false);
        setPendingUpload(null);
        setClearCacheOpen(false);
        setAiCharModalTargetId(null);
        setAiGlobalModalOpen(false);
        setAiAutoChatOpen(false);
        setPendingCopyAiToMain(null);
        setShowOnboarding(false);
        setShowAiOnboarding(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }
    const rootStyle = document.documentElement.style;
    const resetTimers: number[] = [];

    const clearResetTimers = () => {
      while (resetTimers.length > 0) {
        const id = resetTimers.pop();
        if (id !== undefined) {
          window.clearTimeout(id);
        }
      }
    };

    const syncViewportLayout = () => {
      const activeEl = document.activeElement;
      const hasFocusedInput = isEditableFieldElement(activeEl?.tagName);
      const vv = window.visualViewport;
      const layout = computeVisualViewportLayout({
        layoutHeight: window.innerHeight || document.documentElement.clientHeight || 0,
        visualHeight: vv ? vv.height : window.innerHeight,
        visualOffsetTop: vv ? vv.offsetTop : 0,
        hasFocusedInput,
      });

      if (layout.heightPx !== null) {
        rootStyle.setProperty('--nc-app-height', `${layout.heightPx}px`);
        rootStyle.setProperty('--nc-app-offset-top', `${layout.offsetTopPx}px`);
      } else {
        rootStyle.setProperty('--nc-app-height', '100dvh');
        rootStyle.setProperty('--nc-app-offset-top', '0px');
        if (!hasFocusedInput) {
          if (window.scrollX !== 0 || window.scrollY !== 0) {
            window.scrollTo(0, 0);
          }
          if (document.documentElement.scrollTop !== 0) {
            document.documentElement.scrollTop = 0;
          }
          if (document.body.scrollTop !== 0) {
            document.body.scrollTop = 0;
          }
        }
      }
    };

    const handleSelectionChange = () => {
      if (isEditableFieldElement(document.activeElement?.tagName)) {
        return;
      }
      const sel = window.getSelection?.();
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
        return;
      }
      const anchorNode = sel.anchorNode;
      const anchorEl =
        anchorNode instanceof Element ? anchorNode : anchorNode?.parentElement ?? null;
      if (
        anchorEl &&
        anchorEl.closest('input, textarea, select, [contenteditable="true"], .nc-selectable-text')
      ) {
        return;
      }
      try {
        sel.removeAllRanges();
      } catch {
        // Ignore selection clearing errors on legacy engines
      }
    };

    const handleFocusOut = () => {
      clearResetTimers();
      syncViewportLayout();
      window.requestAnimationFrame(syncViewportLayout);
      for (const delay of [80, 220, 420]) {
        resetTimers.push(
          window.setTimeout(() => {
            if (!isEditableFieldElement(document.activeElement?.tagName)) {
              rootStyle.setProperty('--nc-app-height', '100dvh');
              rootStyle.setProperty('--nc-app-offset-top', '0px');
              if (window.scrollX !== 0 || window.scrollY !== 0) {
                window.scrollTo(0, 0);
              }
              if (document.documentElement.scrollTop !== 0) {
                document.documentElement.scrollTop = 0;
              }
              if (document.body.scrollTop !== 0) {
                document.body.scrollTop = 0;
              }
            }
            syncViewportLayout();
          }, delay)
        );
      }
    };

    const vv = window.visualViewport;
    syncViewportLayout();
    vv?.addEventListener('resize', syncViewportLayout);
    vv?.addEventListener('scroll', syncViewportLayout);
    window.addEventListener('resize', syncViewportLayout);
    window.addEventListener('orientationchange', handleFocusOut);
    document.addEventListener('focusin', syncViewportLayout);
    document.addEventListener('focusout', handleFocusOut);
    document.addEventListener('selectionchange', handleSelectionChange);

    return () => {
      clearResetTimers();
      vv?.removeEventListener('resize', syncViewportLayout);
      vv?.removeEventListener('scroll', syncViewportLayout);
      window.removeEventListener('resize', syncViewportLayout);
      window.removeEventListener('orientationchange', handleFocusOut);
      document.removeEventListener('focusin', syncViewportLayout);
      document.removeEventListener('focusout', handleFocusOut);
      document.removeEventListener('selectionchange', handleSelectionChange);
      rootStyle.setProperty('--nc-app-height', '100dvh');
      rootStyle.setProperty('--nc-app-offset-top', '0px');
    };
  }, []);

  const playbackStepState = useMemo(() => {
    if (playbackCursor !== null && playbackConfig) {
      return computePlaybackStepState(
        playbackTimeline,
        playbackCursor,
        activeConversation.messages,
        effectiveMembers,
        playbackConfig.anchorToToday,
        playbackBaseNow ?? clockNow
      );
    }
    return {
      messages: computeDisplayMessagesForPlayback(activeConversation.messages, true, clockNow),
      members: effectiveMembers,
      hasVoiceTransition: false,
      hasOfflineTransition: false,
    };
  }, [
    playbackCursor,
    playbackConfig,
    playbackTimeline,
    activeConversation.messages,
    effectiveMembers,
    playbackBaseNow,
    clockNow,
  ]);

  const displayedMessages = playbackStepState.messages;
  const displayedMembers = playbackStepState.members;
  const effectiveVoiceExpanded =
    playbackConfig !== null && playbackConfig.includeStatusEvents
      ? voiceExpanded || playbackStepState.hasVoiceTransition
      : voiceExpanded;
  const effectiveOfflineExpanded =
    playbackConfig !== null && playbackConfig.includeStatusEvents
      ? offlineExpanded || playbackStepState.hasOfflineTransition
      : offlineExpanded;

  const handleCompleteOnboarding = () => {
    markOnboardingCompleted();
    setShowOnboarding(false);
  };

  const handleCloseTemplatePage = useCallback(() => {
    setActiveView('app');
    try {
      const url = new URL(window.location.href);
      const viewParam = url.searchParams.get('view');
      if (
        viewParam === 'template' ||
        viewParam === 'ai' ||
        viewParam === 'stage' ||
        viewParam === 'downloads' ||
        viewParam === 'download'
      ) {
        url.searchParams.delete('view');
      }
      const normPath = url.pathname.replace(/\/+$/, '').toLowerCase();
      if (
        normPath === '/template' ||
        normPath === '/ai' ||
        normPath === '/stage' ||
        normPath === '/downloads' ||
        normPath === '/download'
      ) {
        url.pathname = '/';
      }
      url.hash = '';
      window.history.pushState(null, '', url.toString());
    } catch {
    }
  }, []);

  const handleCloseStagePage = useCallback(() => {
    setActiveView('app');
    recordAction('Return from Stage Mode');
    try {
      const url = new URL(window.location.href);
      const viewParam = url.searchParams.get('view');
      if (
        viewParam === 'stage' ||
        viewParam === 'ai' ||
        viewParam === 'template' ||
        viewParam === 'downloads' ||
        viewParam === 'download'
      ) {
        url.searchParams.delete('view');
      }
      const normPath = url.pathname.replace(/\/+$/, '').toLowerCase();
      if (
        normPath === '/stage' ||
        normPath === '/ai' ||
        normPath === '/template' ||
        normPath === '/downloads' ||
        normPath === '/download'
      ) {
        url.pathname = '/';
      }
      url.hash = '';
      window.history.pushState(null, '', url.toString());
    } catch {
    }
  }, [recordAction]);

  const handleCloseDownloadsPage = useCallback(() => {
    setActiveView('app');
    recordAction('Return from Software Downloads');
    try {
      const url = new URL(window.location.href);
      if (
        url.searchParams.get('view') === 'downloads' ||
        url.searchParams.get('view') === 'download'
      ) {
        url.searchParams.delete('view');
      }
      const normPath = url.pathname.replace(/\/+$/, '').toLowerCase();
      if (normPath === '/downloads' || normPath === '/download') {
        url.pathname = '/';
      }
      url.hash = '';
      window.history.pushState(null, '', url.toString());
    } catch {
    }
  }, [recordAction]);

  const handleCompleteAiOnboarding = () => {
    markAiOnboardingCompleted();
    setShowAiOnboarding(false);
  };

  const handleOpenAiMode = useCallback(() => {
    stopPlayback();
    setPendingUpload(null);
    setPlaybackModalOpen(false);
    setServerMenuOpen(false);
    setMobileSidebarOpen(false);
    setMode('immersive');
    setActiveView('ai');
    recordAction('Enter AI Chat Mode');
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('view');
      url.pathname = '/';
      url.hash = '#ai';
      window.history.pushState(null, '', url.toString());
      if (url.searchParams.get('autostart') !== '1' && !isAiOnboardingCompleted()) {
        setShowAiOnboarding(true);
      }
    } catch {
      if (!isAiOnboardingCompleted()) {
        setShowAiOnboarding(true);
      }
    }
  }, [recordAction, stopPlayback]);

  const stopAiAutoChat = useCallback(
    (showStoppedToast: boolean = false) => {
      if (aiAutoChatTimerRef.current !== null) {
        window.clearTimeout(aiAutoChatTimerRef.current);
        aiAutoChatTimerRef.current = null;
      }
      companionCarrySecRef.current = 0;
      aiAutoChatRunningRef.current = false;
      setAiAutoChatRunning(false);
      if (aiAbortControllerRef.current) {
        aiAbortControllerRef.current.abort();
        aiAbortControllerRef.current = null;
      }
      aiBusyRef.current = false;
      setAiGeneratingName(null);
      if (showStoppedToast) {
        showToast(t.aiAutoChatToastStopped);
      }
    },
    [showToast, t.aiAutoChatToastStopped]
  );

  const handleExitAiMode = useCallback(() => {
    stopAiAutoChat(false);
    stopPlayback();
    setAiCharModalTargetId(null);
    setAiGlobalModalOpen(false);
    setAiUsageModalOpen(false);
    setAiAutoChatOpen(false);
    setServerMenuOpen(false);
    setMobileSidebarOpen(false);
    setMode('studio');
    setActiveView('app');
    recordAction('Return to Main Page');
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get('view') === 'ai') {
        url.searchParams.delete('view');
      }
      if (url.pathname.replace(/\/+$/, '').toLowerCase() === '/ai') {
        url.pathname = '/';
      }
      url.hash = '';
      window.history.pushState(null, '', url.toString());
    } catch {
    }
  }, [recordAction, stopAiAutoChat, stopPlayback]);

  useEffect(() => {
    if (activeView !== 'ai') {
      stopAiAutoChat(false);
      setAiCharModalTargetId(null);
      setAiGlobalModalOpen(false);
      setAiUsageModalOpen(false);
      setAiAutoChatOpen(false);
    }
  }, [activeView, stopAiAutoChat]);

  const handleSwitchStudioMode = useCallback(() => {
    setServerMenuOpen(false);
    setMobileSidebarOpen(false);
    if (isAiMode) {
      stopPlayback();
      setPlaybackModalOpen(false);
      setAiUsageModalOpen(false);
      setAiAutoChatOpen(false);
      recordAction('Toggle AI Settings');
      setAiGlobalModalOpen((prev) => !prev);
      return;
    }
    if (activeView === 'template') {
      handleCloseTemplatePage();
    } else if (activeView === 'stage') {
      handleCloseStagePage();
    } else if (activeView === 'downloads') {
      handleCloseDownloadsPage();
    }
    stopPlayback();
    setPlaybackModalOpen(false);
    setMode('studio');
    recordAction('Switch to Studio Mode');
    invokeAction(actionsRef.current, 'onWindowMinimize');
    invokeAction(actionsRef.current, 'onModeChange', 'studio');
    showToast(t.toastStudioMode);
  }, [
    activeView,
    handleCloseDownloadsPage,
    handleCloseStagePage,
    handleCloseTemplatePage,
    isAiMode,
    recordAction,
    showToast,
    stopPlayback,
    t.toastStudioMode,
  ]);

  const handleSwitchImmersiveMode = useCallback(() => {
    setServerMenuOpen(false);
    setMobileSidebarOpen(false);
    if (isAiMode) {
      stopPlayback();
      setPlaybackModalOpen(false);
      setAiGlobalModalOpen(false);
      setAiUsageModalOpen(false);
      setAiCharModalTargetId(null);
      if (aiAutoChatRunningRef.current) {
        recordAction('Stop AI Auto Chat');
        stopAiAutoChat(true);
      } else {
        recordAction('Open AI Auto Chat setup');
        setAiAutoChatOpen((prev) => !prev);
      }
      return;
    }
    if (activeView === 'template') {
      handleCloseTemplatePage();
    } else if (activeView === 'stage') {
      handleCloseStagePage();
    } else if (activeView === 'downloads') {
      handleCloseDownloadsPage();
    }
    stopPlayback();
    setPlaybackModalOpen(false);
    setPendingUpload(null);
    setMode('immersive');
    recordAction('Switch to Immersive Mode');
    invokeAction(actionsRef.current, 'onWindowMaximize');
    invokeAction(actionsRef.current, 'onModeChange', 'immersive');
  }, [
    activeView,
    handleCloseDownloadsPage,
    handleCloseStagePage,
    handleCloseTemplatePage,
    isAiMode,
    recordAction,
    stopAiAutoChat,
    stopPlayback,
  ]);

  const handlePlaybackTrigger = useCallback(() => {
    if (activeView === 'template') {
      handleCloseTemplatePage();
    } else if (activeView === 'stage') {
      handleCloseStagePage();
    } else if (activeView === 'downloads') {
      handleCloseDownloadsPage();
    }
    stopPlayback();
    setPendingUpload(null);
    setServerMenuOpen(false);
    setMobileSidebarOpen(false);
    setPlaybackModalOpen(true);
    recordAction('Open Auto-Playback setup');
    invokeAction(actionsRef.current, 'onWindowClose');
  }, [
    activeView,
    handleCloseDownloadsPage,
    handleCloseStagePage,
    handleCloseTemplatePage,
    recordAction,
    stopPlayback,
  ]);

  const handleStartPlayback = (config: PlaybackConfig) => {
    const now = new Date();
    const timeline = buildPlaybackTimeline(
      activeConversation.messages,
      activeConversation.statusEvents ?? [],
      config.includeStatusEvents,
      now
    );
    const initialCursor = getInitialPlaybackCursor(timeline, config.startIndex);
    setMode('immersive');
    setPlaybackModalOpen(false);
    setPlaybackBaseNow(now);
    setPlaybackConfig(config);
    setPlaybackCursor(initialCursor);
    recordAction(`Start Auto-Playback (${config.pacingMode})`);
  };

  const handleToggleServerMenu = useCallback(() => {
    setServerMenuOpen((prev) => !prev);
    invokeAction(actionsRef.current, 'onServerMenuClick');
  }, []);

  const handleSelectConversation = useCallback(
    (conversationId: string) => {
      if (isAiMode) {
        stopAiAutoChat(false);
        setAiCharModalTargetId(null);
        setActiveAiConversationId(conversationId);
      } else {
        setActiveConversationId(conversationId);
      }
      recordAction(`Switch conversation: ${conversationId}`);
      setServerMenuOpen(false);
      setMobileSidebarOpen(false);
      invokeAction(actionsRef.current, 'onConversationSelect', conversationId);
    },
    [isAiMode, recordAction, stopAiAutoChat]
  );

  const handleCreateConversation = useCallback(
    (title: string, fromTemplate: boolean) => {
      if (isAiMode) {
        stopAiAutoChat(false);
        const created = createNewConversation(title, false, new Date(), {
          characters: fromTemplate ? effectiveCharacters : characters,
          members: fromTemplate ? effectiveMembers : members,
          activeCharacterId: fromTemplate
            ? effectiveActiveCharacter.id
            : activeCharacterId,
          aiCharacterConfigs: effectiveAiCharacterConfigs,
          aiGlobalConfig: effectiveAiGlobalConfig,
        });
        if (!created) {
          return;
        }
        if (fromTemplate) {
          created.messages = activeConversation.messages.map((m) => ({ ...m }));
        }
        setAiConversations((prev) => [...prev, created]);
        setActiveAiConversationId(created.id);
        recordAction(`Create conversation: ${created.title}`);
        setServerMenuOpen(false);
        setMobileSidebarOpen(false);
        invokeAction(actionsRef.current, 'onConversationCreate', created);
        showToast(t.toastConvCreated(created.title));
        return;
      }

      const created = createNewConversation(title, fromTemplate, new Date(), {
        characters: fromTemplate ? effectiveCharacters : characters,
        members: fromTemplate ? effectiveMembers : members,
        activeCharacterId: fromTemplate
          ? effectiveActiveCharacter.id
          : activeCharacterId,
      });
      if (!created) {
        return;
      }
      setConversations((prev) => [...prev, created]);
      setActiveConversationId(created.id);
      recordAction(`Create conversation: ${created.title}`);
      setServerMenuOpen(false);
      setMobileSidebarOpen(false);
      invokeAction(actionsRef.current, 'onConversationCreate', created);
      showToast(t.toastConvCreated(created.title));
    },
    [
      activeCharacterId,
      activeConversation.messages,
      characters,
      effectiveActiveCharacter.id,
      effectiveAiCharacterConfigs,
      effectiveAiGlobalConfig,
      effectiveCharacters,
      effectiveMembers,
      isAiMode,
      members,
      recordAction,
      showToast,
      stopAiAutoChat,
      t,
    ]
  );

  const handleDeleteConversation = useCallback(
    (conversationId: string) => {
      if (isAiMode) {
        if (conversationId === AI_TEMPLATE_CONVERSATION_ID) {
          return;
        }
        stopAiAutoChat(false);
        setAiCharModalTargetId(null);
        setAiConversations((prev) => {
          const next = prev.filter((c) => c.id !== conversationId);
          if (activeAiConversationId === conversationId) {
            setActiveAiConversationId(next[0]?.id ?? AI_TEMPLATE_CONVERSATION_ID);
          }
          return next;
        });
        showToast(t.toastConvDeleted);
        return;
      }
      if (conversationId === TEMPLATE_CONVERSATION_ID) {
        return;
      }
      setConversations((prev) => {
        const next = prev.filter((c) => c.id !== conversationId);
        if (activeConversationId === conversationId) {
          setActiveConversationId(next[0]?.id ?? TEMPLATE_CONVERSATION_ID);
        }
        return next;
      });
      showToast(t.toastConvDeleted);
    },
    [activeAiConversationId, activeConversationId, isAiMode, showToast, stopAiAutoChat, t.toastConvDeleted]
  );

  const handleCopyAiToMain = useCallback(() => {
    const roster = resolveConversationRoster(
      aiActiveConversation,
      characters,
      members,
      activeCharacterId
    );
    const snapshotMessages = aiActiveConversation.messages.map((m) => ({
      ...m,
      attachments: m.attachments ? m.attachments.map((a) => ({ ...a })) : undefined,
      imageMedia: m.imageMedia ? { ...m.imageMedia } : undefined,
      fileMedia: m.fileMedia ? { ...m.fileMedia } : undefined,
      voiceMedia: m.voiceMedia ? { ...m.voiceMedia } : undefined,
      sentAt: m.sentAt ? { ...m.sentAt } : undefined,
    }));
    const snapshotEvents = (aiActiveConversation.statusEvents ?? []).map((ev) => ({
      ...ev,
      sentAt: { ...ev.sentAt },
    }));
    const baseTitle = aiActiveConversation.title.trim() || 'Nightcord';
    handleExitAiMode();
    setPendingCopyAiToMain({
      suggestedTitle: `${baseTitle} (AI)`,
      messages: snapshotMessages,
      statusEvents: snapshotEvents,
      characters: cloneCharacterProfiles(roster.characters),
      members: cloneVoiceMembers(roster.members),
      activeCharacterId: roster.activeCharacterId,
    });
  }, [activeCharacterId, aiActiveConversation, characters, handleExitAiMode, members]);

  const handleConfirmCopyAiToMain = (rawTitle: string) => {
    if (!pendingCopyAiToMain) {
      return;
    }
    const created = createNewConversation(rawTitle, false, new Date(), {
      characters: pendingCopyAiToMain.characters,
      members: pendingCopyAiToMain.members,
      activeCharacterId: pendingCopyAiToMain.activeCharacterId,
    });
    if (!created) {
      return;
    }
    const baseStamp = Date.now();
    const clonedMessages = pendingCopyAiToMain.messages.map((msg, idx) => ({
      ...msg,
      id: `msg-copy-${baseStamp}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    }));
    const clonedEvents = pendingCopyAiToMain.statusEvents.map((ev, idx) => ({
      ...ev,
      id: `st-copy-${baseStamp}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    }));
    const filledConversation: Conversation = {
      ...created,
      messages: clonedMessages,
      statusEvents: clonedEvents,
    };
    setConversations((prev) => [...prev, filledConversation]);
    setActiveConversationId(filledConversation.id);
    setPendingCopyAiToMain(null);
    setServerMenuOpen(false);
    setMobileSidebarOpen(false);
    invokeAction(actionsRef.current, 'onConversationCreate', filledConversation);
    showToast(t.toastCopiedAiToMain(filledConversation.title));
  };

  const handleDeleteMessage = (messageId: string) => {
    if (mode !== 'studio' && !isAiMode) {
      return;
    }
    if (isAiMode) {
      setAiConversations((prev) =>
        prev.map((conv) =>
          conv.id === activeConversation.id
            ? { ...conv, messages: deleteMessageAndRebuildDividers(conv.messages, messageId) }
            : conv
        )
      );
    } else {
      setConversations((prev) =>
        prev.map((conv) =>
          conv.id === activeConversation.id
            ? { ...conv, messages: deleteMessageAndRebuildDividers(conv.messages, messageId) }
            : conv
        )
      );
    }
    showToast(t.toastMessageDeleted);
  };

  const handleEditMessage = (messageId: string, nextText: string) => {
    if (!isAiMode && mode !== 'studio') {
      return;
    }
    const updateConv = (conv: Conversation) =>
      conv.id === activeConversation.id
        ? { ...conv, messages: editMessageText(conv.messages, messageId, nextText) }
        : conv;
    if (isAiMode) {
      setAiConversations((prev) => prev.map(updateConv));
    } else {
      setConversations((prev) => prev.map(updateConv));
    }
    showToast(t.toastMessageUpdated);
  };

  const handleCopyMessage = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean) {
        return;
      }
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(clean);
        } else {
          const el = document.createElement('textarea');
          el.value = clean;
          el.setAttribute('readonly', 'true');
          el.style.position = 'fixed';
          el.style.opacity = '0';
          document.body.appendChild(el);
          el.select();
          document.execCommand('copy');
          document.body.removeChild(el);
        }
        showToast(t.toastMessageCopied);
      } catch {
        // Ignore clipboard errors
      }
    },
    [showToast, t.toastMessageCopied]
  );

  const appendAiCharacterReply = useCallback(
    (
      convId: string,
      speaker: CharacterProfile,
      rawReply: string,
      historySnapshot: ChatMessage[],
      timeMode: AiGlobalConfig['timeMode'],
      toolSentAt?: MessageDateTime | null,
      structuredFileMedia?: ChatFileMedia,
      replyFormat?: {
        replyLength?: AiGlobalConfig['replyLength'];
        detailedMaxChars?: number;
        replyLengthException?: boolean;
      }
    ): ChatMessage | null => {
      const now = new Date();
      const parsed = parseAiModelOutput(rawReply, speaker.name);
      const boundedText = !parsed.text
        ? ''
        : shapeAiReplyText(
            parsed.text,
            replyFormat?.replyLength ?? 'normal',
            replyFormat?.detailedMaxChars ?? 200,
            Boolean(replyFormat?.replyLengthException)
          );
      const effectiveFileMedia = structuredFileMedia ?? parsed.fileMedia;
      if (!boundedText && !effectiveFileMedia) {
        return null;
      }
      const preferredDt = timeMode === 'ai_inferred' ? (toolSentAt ?? undefined) : undefined;
      const resolved = resolveClampedOutgoingTimestamp(historySnapshot, preferredDt, now);
      const createdMsg = effectiveFileMedia
        ? createFileMessage(effectiveFileMedia, speaker, boundedText, now, {
            timestamp: resolved.timestamp,
            sentAt: resolved.sentAt,
            dividerBefore: resolved.dividerBefore,
          })
        : createOutgoingMessage(boundedText, speaker, now, {
            timestamp: resolved.timestamp,
            sentAt: resolved.sentAt,
            dividerBefore: resolved.dividerBefore,
          });
      if (!createdMsg) {
        return null;
      }
      setAiConversations((prev) =>
        prev.map((conv) =>
          conv.id === convId
            ? {
                ...conv,
                messages: [...conv.messages, createdMsg],
              }
            : conv
        )
      );
      return createdMsg;
    },
    []
  );

  const isAbortErr = (err: unknown): boolean =>
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError');

  const handleStopAiGeneration = useCallback(() => {
    if (aiAutoChatRunningRef.current) {
      stopAiAutoChat(false);
    } else if (aiAbortControllerRef.current) {
      aiAbortControllerRef.current.abort();
      aiAbortControllerRef.current = null;
    }
    showToast(t.aiToastAborted);
  }, [showToast, stopAiAutoChat, t.aiToastAborted]);

  const buildAiConfigErrorReport = useCallback(
    (params: {
      code: string;
      toastText: string;
      whatHappened: string;
      targetSpeaker?: CharacterProfile;
      extraContext?: ErrorContextItem[];
    }): ErrorDiagnosticReport => {
      const onlineReady = getEligibleAiCharacters(
        effectiveCharacters,
        effectiveAiCharacterConfigs,
        effectiveAiGlobalConfig,
        effectiveMembers
      );
      const anyReady = getEligibleAiCharacters(
        effectiveCharacters,
        effectiveAiCharacterConfigs,
        effectiveAiGlobalConfig
      );
      const suggestions: string[] =
        params.code === 'AI_ALL_OFFLINE' || params.code === 'AI_CHAR_OFFLINE'
          ? lang === 'zh'
            ? [
                '长按（或右键）左侧成员，设为「在线」或「语音聊天」。',
                '自由互动时可关闭「随机切换上下线」。',
              ]
            : lang === 'ja'
              ? [
                  '左側のメンバーを長押し（右クリック）して「オンライン」または「ボイスチャット」にしてください。',
                ]
              : ['Long-press or right-click a sidebar member to set Online or Voice Chat.']
          : params.code === 'AI_BUSY'
            ? lang === 'zh'
              ? ['等待当前回复完成，或点输入框旁的「停止」中断请求。']
              : lang === 'ja'
                ? ['現在の返信を待つか、「停止」ボタンで中断してください。']
                : ['Wait for the active reply or click Stop.']
            : analyzeAiError({
                rawMessage: 'NO_API_KEY',
                lang,
              }).suggestions;

      return createErrorDiagnosticReport({
        category: params.code === 'AI_BUSY' ? 'validation' : 'config',
        title: params.targetSpeaker
          ? `${params.targetSpeaker.name} · AI`
          : t.aiModeBtn,
        summary: params.toastText,
        detail:
          params.code === 'AI_ALL_OFFLINE'
            ? lang === 'zh'
              ? `${anyReady.length} 位成员已配 API Key，但全部处于离线状态。`
              : lang === 'ja'
                ? `${anyReady.length} 人に API Key がありますが、全員オフラインです。`
                : `${anyReady.length} member(s) have API Keys, but all are Offline.`
            : params.toastText,
        technicalMessage: `${params.code}: ${params.toastText}`,
        whatHappened: params.whatHappened,
        uiLanguage: lang,
        code: params.code,
        contextItems: [
          ...(params.targetSpeaker
            ? [{ label: 'Target Member', value: params.targetSpeaker.name, group: 'state' as const }]
            : []),
          {
            label: 'Online & Ready',
            value: `${onlineReady.length} / ${effectiveCharacters.length}`,
            group: 'state',
          },
          {
            label: 'Configured Keys',
            value: `${anyReady.length} / ${effectiveCharacters.length}`,
            group: 'state',
          },
          {
            label: 'Global Shared Key',
            value: effectiveAiGlobalConfig.useGlobalApi
              ? effectiveAiGlobalConfig.apiKey.trim()
                ? maskSecretValue(effectiveAiGlobalConfig.apiKey)
                : '(enabled but empty)'
              : 'Disabled',
            group: 'request',
          },
          ...(params.extraContext ?? []),
          ...buildAppSnapshotContext(),
        ],
        recentActions: recentActionsRef.current,
        suggestions,
      });
    },
    [
      buildAppSnapshotContext,
      effectiveAiCharacterConfigs,
      effectiveAiGlobalConfig,
      effectiveCharacters,
      effectiveMembers,
      lang,
      t.aiModeBtn,
    ]
  );

  const buildAiRequestFailureReport = useCallback(
    (params: {
      err: unknown;
      speaker: CharacterProfile;
      stageLabel: string;
      charConfigs: Record<string, AiCharacterConfig>;
      globalCfg: AiGlobalConfig;
      convTitle: string;
    }): { toastMessage: string; report: ErrorDiagnosticReport } => {
      const { err, speaker, stageLabel, charConfigs, globalCfg, convTitle } = params;
      const charCfg = getAiCharacterConfig(charConfigs, speaker.id);
      const cred = resolveEffectiveAiCredentials(charCfg, globalCfg);
      const aiErr = err instanceof AiRequestError ? err : null;
      const headerBlock = aiErr?.responseHeaders
        ? `[Response Headers]\n${Object.entries(aiErr.responseHeaders)
            .map(([k, v]) => `${k}: ${v}`)
            .join('\n')}`
        : '';
      const rawMessage =
        err instanceof Error
          ? [
              err.message,
              headerBlock,
              aiErr?.rawBody ? `[Response Body]\n${aiErr.rawBody}` : '',
              err.stack ? `[Stack]\n${err.stack}` : '',
            ]
              .filter(Boolean)
              .join('\n\n')
          : String(err);
      const shortMessage = err instanceof Error ? err.message : String(err || 'Unknown Error');
      const analysis = analyzeAiError({
        rawMessage: shortMessage,
        httpStatus: aiErr?.httpStatus,
        providerCode: aiErr?.providerCode,
        providerType: aiErr?.providerType,
        protocol: aiErr?.protocol ?? cred.protocol,
        model: aiErr?.model ?? cred.model,
        lang,
      });

      const toastMessage = t.aiToastRequestFailed(speaker.name, analysis.summary);
      const report = createErrorDiagnosticReport({
        category: analysis.category,
        title: `${speaker.name} · ${stageLabel}`,
        summary: analysis.summary,
        detail: analysis.detail,
        technicalMessage: rawMessage,
        whatHappened:
          lang === 'zh'
            ? `会话「${convTitle}」执行「${stageLabel}」时，向 ${speaker.name} 的模型接口请求失败。`
            : lang === 'ja'
              ? `会話「${convTitle}」で「${stageLabel}」を実行中、${speaker.name} の API リクエストが失敗しました。`
              : `"${stageLabel}" failed for ${speaker.name} in "${convTitle}".`,
        uiLanguage: lang,
        code: analysis.code,
        httpStatus: analysis.httpStatus,
        contextItems: [
          { label: 'Member', value: speaker.name, group: 'request' },
          { label: 'Stage', value: aiErr?.stage ?? stageLabel, group: 'request' },
          { label: 'Protocol', value: aiErr?.protocol ?? cred.protocol, group: 'request' },
          ...(aiErr?.method ? [{ label: 'Method', value: aiErr.method, group: 'request' as const }] : []),
          { label: 'Model', value: (aiErr?.model ?? cred.model) || '(empty)', group: 'request' },
          { label: 'Endpoint', value: aiErr?.endpointUrl || sanitizeUrlForDiagnostics(cred.baseUrl), group: 'request' },
          ...(aiErr?.statusText ? [{ label: 'StatusText', value: aiErr.statusText, group: 'request' as const }] : []),
          ...(aiErr?.contentType ? [{ label: 'Content-Type', value: aiErr.contentType, group: 'request' as const }] : []),
          ...(typeof aiErr?.latencyMs === 'number' && aiErr.latencyMs > 0
            ? [{ label: 'Latency', value: `${aiErr.latencyMs}ms`, group: 'request' as const }]
            : []),
          ...(aiErr?.requestSummary
            ? [{ label: 'Payload', value: aiErr.requestSummary, group: 'request' as const }]
            : []),
          ...(aiErr?.providerCode
            ? [{ label: 'Provider Code', value: aiErr.providerCode, group: 'request' as const }]
            : []),
          ...(aiErr?.providerType
            ? [{ label: 'Provider Type', value: aiErr.providerType, group: 'request' as const }]
            : []),
          ...(aiErr?.responseHeaders?.['cf-ray']
            ? [{ label: 'CF-Ray', value: aiErr.responseHeaders['cf-ray'], group: 'request' as const }]
            : []),
          ...(aiErr?.responseHeaders?.['x-request-id'] || aiErr?.responseHeaders?.['request-id']
            ? [
                {
                  label: 'Request ID',
                  value: aiErr.responseHeaders['x-request-id'] || aiErr.responseHeaders['request-id'],
                  group: 'request' as const,
                },
              ]
            : []),
          {
            label: 'Key Source',
            value: cred.ready
              ? cred.usingGlobalKey
                ? 'Shared Global Key'
                : 'Member Key'
              : 'None',
            group: 'request',
          },
          {
            label: 'API Key',
            value: cred.apiKey ? maskSecretValue(cred.apiKey) : '(empty)',
            group: 'request',
          },
          ...buildAppSnapshotContext(),
        ],
        recentActions: recentActionsRef.current,
        suggestions: analysis.suggestions,
      });

      return { toastMessage, report };
    },
    [buildAppSnapshotContext, lang, t]
  );

  const materializeGeneratedFileMedia = useCallback(
    async (params: {
      fileMedia?: ChatFileMedia;
      replyText: string;
      speaker: CharacterProfile;
      history: ChatMessage[];
      allCharacters: CharacterProfile[];
      charConfig: AiCharacterConfig;
      charConfigsMap: Record<string, AiCharacterConfig>;
      globalConfig: AiGlobalConfig;
      signal?: AbortSignal;
      convTitle: string;
    }): Promise<ChatFileMedia | undefined> => {
      const { fileMedia } = params;
      if (!fileMedia) {
        return undefined;
      }
      try {
        const generated = await generateAiMediaAttachment({
          fileMedia,
          replyText: params.replyText,
          speaker: params.speaker,
          history: params.history,
          allCharacters: params.allCharacters,
          charConfig: params.charConfig,
          globalConfig: params.globalConfig,
          signal: params.signal,
          onUsageRecord: handleRecordAiUsage,
        });
        if (!generated || params.signal?.aborted) {
          return fileMedia;
        }
        const mediaId = `ai-${generated.updatedFileMedia.kind}-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 6)}`;
        await saveLocalMediaBlob(mediaId, generated.blob);
        return {
          ...generated.updatedFileMedia,
          mediaId,
        };
      } catch (err) {
        if (isAbortErr(err) || params.signal?.aborted) {
          return fileMedia;
        }
        const { toastMessage, report } = buildAiRequestFailureReport({
          err,
          speaker: params.speaker,
          stageLabel:
            fileMedia.kind === 'text' ? t.aiUsagePurposeTextFile : t.aiUsagePurposeMediaGen,
          charConfigs: params.charConfigsMap,
          globalCfg: params.globalConfig,
          convTitle: params.convTitle,
        });
        showErrorToast(toastMessage, report);
        return fileMedia;
      }
    },
    [buildAiRequestFailureReport, handleRecordAiUsage, showErrorToast, t]
  );

  const runAiReplyTurn = useCallback(
    async (convId: string, historyBeforeReply: ChatMessage[], triggerText: string) => {
      const turnCharacters = effectiveCharacters;
      const turnMembers = effectiveMembers;
      const turnCharConfigs = effectiveAiCharacterConfigs;
      const turnGlobalConfig = effectiveAiGlobalConfig;
      const resolution = resolveAiResponders(
        triggerText,
        turnCharacters,
        turnCharConfigs,
        turnGlobalConfig,
        Math.random,
        turnMembers
      );

      if (resolution.responders.length === 0) {
        if (resolution.offlineMentioned.length > 0) {
          const target = resolution.offlineMentioned[0];
          const msgText = t.aiToastCharOffline(target.name);
          showErrorToast(
            msgText,
            buildAiConfigErrorReport({
              code: 'AI_CHAR_OFFLINE',
              toastText: msgText,
              targetSpeaker: target,
              whatHappened:
                lang === 'zh'
                  ? `发送消息时 @ 了成员 ${target.name}，但该成员当前状态为离线，因此未触发回复。`
                  : lang === 'ja'
                    ? `${target.name} をメンションして送信しましたが、オフラインのため返信できませんでした。`
                    : `Mentioned ${target.name}, but that member is currently set to Offline.`,
            })
          );
        } else if (resolution.missingKeyMentioned.length > 0) {
          const target = resolution.missingKeyMentioned[0];
          const msgText = t.aiToastTargetMissingKey(target.name);
          showErrorToast(
            msgText,
            buildAiConfigErrorReport({
              code: 'NO_API_KEY',
              toastText: msgText,
              targetSpeaker: target,
              whatHappened:
                lang === 'zh'
                  ? `发送消息时 @ 了成员 ${target.name}，但该成员未配置独立 Key 且未启用可用的全局共享 Key。`
                  : lang === 'ja'
                    ? `${target.name} をメンションして送信しましたが、有効な API Key が未設定です。`
                    : `Mentioned ${target.name}, but no character or shared API Key is configured.`,
            })
          );
        } else if (resolution.fallbackReason === 'none_online') {
          showErrorToast(
            t.aiToastAllOffline,
            buildAiConfigErrorReport({
              code: 'AI_ALL_OFFLINE',
              toastText: t.aiToastAllOffline,
              whatHappened:
                lang === 'zh'
                  ? '发送消息尝试触发 AI 回复，但所有已填写 API Key 的成员当前都被设为离线状态。'
                  : lang === 'ja'
                    ? '返信先を探しましたが、API Key 設定済みのメンバーが全員オフラインでした。'
                    : 'No reply was generated because every member with an API Key is currently Offline.',
            })
          );
        } else {
          showErrorToast(
            t.aiToastNoConfiguredChar,
            buildAiConfigErrorReport({
              code: 'NO_API_KEY',
              toastText: t.aiToastNoConfiguredChar,
              whatHappened:
                lang === 'zh'
                  ? '发送消息后尝试分配在线 AI 成员回复，但没有任何成员具备可用的 API Key。'
                  : lang === 'ja'
                    ? 'メッセージ送信後に返信可能なメンバーを探しましたが、API Key が未設定でした。'
                    : 'Attempted to pick an online AI responder, but no member has an API Key configured.',
            })
          );
        }
        return;
      }

      if (resolution.offlineMentioned.length > 0) {
        showToast(
          t.aiToastPartialOffline(resolution.offlineMentioned.map((c) => c.name).join(', '))
        );
      } else if (resolution.missingKeyMentioned.length > 0) {
        showToast(
          t.aiToastPartialMissingKey(resolution.missingKeyMentioned.map((c) => c.name).join(', '))
        );
      }

      const controller = new AbortController();
      aiAbortControllerRef.current = controller;
      aiBusyRef.current = true;
      let rollingHistory = historyBeforeReply;
      let lastSpeaker = resolution.responders[0];
      let lastReplyText = '';

      try {
        for (const speaker of resolution.responders) {
          if (controller.signal.aborted) {
            break;
          }
          lastSpeaker = speaker;
          setAiGeneratingName(speaker.name);
          const charCfg = getAiCharacterConfig(turnCharConfigs, speaker.id);
          const cadence = resolveEffectiveReplyCadence({
            replyLength: turnGlobalConfig.replyLength,
            history: rollingHistory,
          });
          try {
            const completion = await requestAiCompletion({
              targetCharacter: speaker,
              charConfig: charCfg,
              globalConfig: turnGlobalConfig,
              history: rollingHistory,
              allCharacters: turnCharacters,
              members: turnMembers,
              signal: controller.signal,
              purpose: 'chat',
              replyLengthException: cadence.isLengthException,
              onUsageRecord: handleRecordAiUsage,
            });
            if (controller.signal.aborted) {
              break;
            }
            const parsedPreview = parseAiModelOutput(completion.rawText, speaker.name);
            const candidateFileMedia =
              completion.structuredFileMedia ?? parsedPreview.fileMedia;
            const materializedFileMedia = await materializeGeneratedFileMedia({
              fileMedia: candidateFileMedia,
              replyText: parsedPreview.text,
              speaker,
              history: rollingHistory,
              allCharacters: turnCharacters,
              charConfig: charCfg,
              charConfigsMap: turnCharConfigs,
              globalConfig: turnGlobalConfig,
              signal: controller.signal,
              convTitle: activeConversation.title,
            });
            if (controller.signal.aborted) {
              break;
            }
            const nextMsg = appendAiCharacterReply(
              convId,
              speaker,
              completion.rawText,
              rollingHistory,
              turnGlobalConfig.timeMode,
              completion.toolSentAt,
              materializedFileMedia,
              {
                replyLength: turnGlobalConfig.replyLength,
                detailedMaxChars: turnGlobalConfig.detailedMaxChars,
                replyLengthException: cadence.isLengthException,
              }
            );
            lastReplyText = nextMsg?.text ?? completion.rawText;
            if (nextMsg) {
              rollingHistory = [...rollingHistory, nextMsg];
            }
          } catch (err) {
            if (isAbortErr(err) || controller.signal.aborted) {
              break;
            }
            const { toastMessage, report } = buildAiRequestFailureReport({
              err,
              speaker,
              stageLabel: t.aiUsagePurposeChat,
              charConfigs: turnCharConfigs,
              globalCfg: turnGlobalConfig,
              convTitle: activeConversation.title,
            });
            showErrorToast(toastMessage, report);
          }
        }

        if (!controller.signal.aborted && resolution.responders.length === 1) {
          const secondSpeaker = pickAiFollowUpResponder(
            lastSpeaker.id,
            turnCharacters,
            turnCharConfigs,
            turnGlobalConfig,
            Math.random,
            turnMembers,
            lastReplyText
          );
          if (secondSpeaker) {
            setAiGeneratingName(secondSpeaker.name);
            const followCharCfg = getAiCharacterConfig(turnCharConfigs, secondSpeaker.id);
            const followCadence = resolveEffectiveReplyCadence({
              replyLength: turnGlobalConfig.replyLength,
              history: rollingHistory,
            });
            try {
              const followUp = await requestAiCompletion({
                targetCharacter: secondSpeaker,
                charConfig: followCharCfg,
                globalConfig: turnGlobalConfig,
                history: rollingHistory,
                allCharacters: turnCharacters,
                members: turnMembers,
                signal: controller.signal,
                purpose: 'follow_up',
                replyLengthException: followCadence.isLengthException,
                onUsageRecord: handleRecordAiUsage,
              });
              if (!controller.signal.aborted) {
                const followParsed = parseAiModelOutput(followUp.rawText, secondSpeaker.name);
                const followCandidateMedia =
                  followUp.structuredFileMedia ?? followParsed.fileMedia;
                const materializedFollowMedia = await materializeGeneratedFileMedia({
                  fileMedia: followCandidateMedia,
                  replyText: followParsed.text,
                  speaker: secondSpeaker,
                  history: rollingHistory,
                  allCharacters: turnCharacters,
                  charConfig: followCharCfg,
                  charConfigsMap: turnCharConfigs,
                  globalConfig: turnGlobalConfig,
                  signal: controller.signal,
                  convTitle: activeConversation.title,
                });
                if (!controller.signal.aborted) {
                  appendAiCharacterReply(
                    convId,
                    secondSpeaker,
                    followUp.rawText,
                    rollingHistory,
                    turnGlobalConfig.timeMode,
                    followUp.toolSentAt,
                    materializedFollowMedia,
                    {
                      replyLength: turnGlobalConfig.replyLength,
                      detailedMaxChars: turnGlobalConfig.detailedMaxChars,
                      replyLengthException: followCadence.isLengthException,
                    }
                  );
                }
              }
            } catch (err) {
              if (!isAbortErr(err) && !controller.signal.aborted) {
                const { toastMessage, report } = buildAiRequestFailureReport({
                  err,
                  speaker: secondSpeaker,
                  stageLabel: t.aiUsagePurposeFollowUp,
                  charConfigs: turnCharConfigs,
                  globalCfg: turnGlobalConfig,
                  convTitle: activeConversation.title,
                });
                showErrorToast(toastMessage, report);
              }
            }
          }
        }
      } finally {
        if (aiAbortControllerRef.current === controller) {
          aiAbortControllerRef.current = null;
        }
        setAiGeneratingName(null);
        aiBusyRef.current = false;
      }
    },
    [
      activeConversation.title,
      appendAiCharacterReply,
      buildAiConfigErrorReport,
      buildAiRequestFailureReport,
      effectiveAiCharacterConfigs,
      effectiveAiGlobalConfig,
      effectiveCharacters,
      effectiveMembers,
      handleRecordAiUsage,
      lang,
      materializeGeneratedFileMedia,
      showErrorToast,
      showToast,
      t,
    ]
  );

  const runAutonomousCycle = useCallback(
    async (lastSpeakerId?: string, overrideCfg?: AiAutoChatConfig, waitedMs: number = 0) => {
      if (!aiAutoChatRunningRef.current) {
        return;
      }
      if (aiBusyRef.current) {
        aiAutoChatTimerRef.current = window.setTimeout(() => {
          aiAutoChatTimerRef.current = null;
          void runAutonomousCycle(lastSpeakerId, overrideCfg, waitedMs);
        }, 3000);
        return;
      }
      const ctx = latestAutoChatContextRef.current;
      if (!ctx.isAiMode) {
        stopAiAutoChat(false);
        return;
      }
      const cfg = sanitizeAiAutoChatConfig(overrideCfg ?? ctx.aiAutoChatConfig);
      const convId = ctx.aiActiveConversation.id;
      let activeMembers = ctx.members;

      if (cfg.randomPresence && lastSpeakerId !== undefined) {
        const transition = pickRandomMemberPresenceTransition(
          activeMembers,
          ctx.characters,
          ctx.aiCharacterConfigs,
          ctx.aiGlobalConfig,
          Math.random
        );
        if (transition.changedMember) {
          activeMembers = transition.members;
          const nextMembersSnapshot = transition.members;
          setAiConversations((prev) =>
            updateConversationRoster(
              prev,
              convId,
              ctx.characters,
              nextMembersSnapshot,
              ctx.characters[0]?.id ?? 'k',
              (base) => ({
                ...base,
                members: nextMembersSnapshot,
              })
            )
          );
          if (transition.kind === 'status' && transition.changedMember.status === 'offline') {
            setOfflineExpanded(true);
          } else if (transition.kind === 'status' && transition.changedMember.status === 'voice') {
            setVoiceExpanded(true);
          }
        }
      }

      const picked = pickAiAutonomousSpeaker(
        ctx.aiActiveConversation.messages,
        lastSpeakerId,
        ctx.characters,
        ctx.aiCharacterConfigs,
        ctx.aiGlobalConfig,
        Math.random,
        activeMembers
      );
      if (!picked.character) {
        const msgText =
          picked.reason === 'none_online' ? ctx.t.aiToastAllOffline : ctx.t.aiToastNoConfiguredChar;
        showErrorToast(
          msgText,
          buildAiConfigErrorReport({
            code: picked.reason === 'none_online' ? 'AI_ALL_OFFLINE' : 'NO_API_KEY',
            toastText: msgText,
            whatHappened:
              lang === 'zh'
                ? '在自由互动模式下轮询下一位发言成员时，未找到同时满足在线且有可用 API Key 的成员，互动已自动暂停。'
                : lang === 'ja'
                  ? '自動会話の次の発言者を選出できませんでした（オンラインかつ API Key 設定済みのメンバー不在）。'
                  : 'Auto Chat stopped because no online member with an API Key was available.',
          })
        );
        stopAiAutoChat(false);
        return;
      }

      const speaker = picked.character;
      const companionResolution =
        cfg.mode === 'companion'
          ? resolveCompanionMessageSentAt({
              history: ctx.aiActiveConversation.messages,
              waitedMs,
              carrySec: companionCarrySecRef.current,
              timeMode: ctx.aiGlobalConfig.timeMode,
            })
          : null;
      const controller = new AbortController();
      aiAbortControllerRef.current = controller;
      aiBusyRef.current = true;
      setAiGeneratingName(speaker.name);
      const nextSpeakerAnchor = speaker.id;

      const autoCharCfg = getAiCharacterConfig(ctx.aiCharacterConfigs, speaker.id);
      const autoCadence = resolveEffectiveReplyCadence({
        replyLength: ctx.aiGlobalConfig.replyLength,
        history: ctx.aiActiveConversation.messages,
      });

      try {
        const completion = await requestAiCompletion({
          targetCharacter: speaker,
          charConfig: autoCharCfg,
          globalConfig: ctx.aiGlobalConfig,
          history: ctx.aiActiveConversation.messages,
          allCharacters: ctx.characters,
          members: activeMembers,
          signal: controller.signal,
          purpose: 'auto_chat',
          companionTargetDt: companionResolution?.sentAt ?? null,
          replyLengthException: autoCadence.isLengthException,
          onUsageRecord: handleRecordAiUsage,
        });
        if (controller.signal.aborted || !aiAutoChatRunningRef.current) {
          return;
        }
        const autoParsed = parseAiModelOutput(completion.rawText, speaker.name);
        const autoCandidateMedia = completion.structuredFileMedia ?? autoParsed.fileMedia;
        const materializedAutoMedia = await materializeGeneratedFileMedia({
          fileMedia: autoCandidateMedia,
          replyText: autoParsed.text,
          speaker,
          history: ctx.aiActiveConversation.messages,
          allCharacters: ctx.characters,
          charConfig: autoCharCfg,
          charConfigsMap: ctx.aiCharacterConfigs,
          globalConfig: ctx.aiGlobalConfig,
          signal: controller.signal,
          convTitle: ctx.aiActiveConversation.title,
        });
        if (controller.signal.aborted || !aiAutoChatRunningRef.current) {
          return;
        }
        if (companionResolution) {
          companionCarrySecRef.current = companionResolution.nextCarrySec;
        }
        appendAiCharacterReply(
          convId,
          speaker,
          completion.rawText,
          ctx.aiActiveConversation.messages,
          ctx.aiGlobalConfig.timeMode,
          companionResolution?.sentAt ?? completion.toolSentAt,
          materializedAutoMedia,
          {
            replyLength: ctx.aiGlobalConfig.replyLength,
            detailedMaxChars: ctx.aiGlobalConfig.detailedMaxChars,
            replyLengthException: autoCadence.isLengthException,
          }
        );
      } catch (err) {
        if (isAbortErr(err) || controller.signal.aborted || !aiAutoChatRunningRef.current) {
          return;
        }
        const { toastMessage, report } = buildAiRequestFailureReport({
          err,
          speaker,
          stageLabel: ctx.t.aiUsagePurposeAutoChat,
          charConfigs: ctx.aiCharacterConfigs,
          globalCfg: ctx.aiGlobalConfig,
          convTitle: ctx.aiActiveConversation.title,
        });
        showErrorToast(toastMessage, report);
      } finally {
        if (aiAbortControllerRef.current === controller) {
          aiAbortControllerRef.current = null;
        }
        aiBusyRef.current = false;
        setAiGeneratingName(null);
      }

      if (!aiAutoChatRunningRef.current) {
        return;
      }
      const latestCfg = latestAutoChatContextRef.current.aiAutoChatConfig;
      const delayMs = computeAiAutoChatDelayMs(latestCfg);
      aiAutoChatTimerRef.current = window.setTimeout(() => {
        aiAutoChatTimerRef.current = null;
        void runAutonomousCycle(nextSpeakerAnchor, undefined, delayMs);
      }, delayMs);
    },
    [
      appendAiCharacterReply,
      buildAiConfigErrorReport,
      buildAiRequestFailureReport,
      handleRecordAiUsage,
      lang,
      materializeGeneratedFileMedia,
      showErrorToast,
      stopAiAutoChat,
    ]
  );

  const handleStartAiAutoChat = useCallback(
    (nextCfg: AiAutoChatConfig) => {
      const safeCfg = sanitizeAiAutoChatConfig(nextCfg);
      setAiAutoChatConfig(safeCfg);
      const onlineEligible = getEligibleAiCharacters(
        effectiveCharacters,
        effectiveAiCharacterConfigs,
        effectiveAiGlobalConfig,
        effectiveMembers
      );
      if (onlineEligible.length === 0) {
        const configuredAny = getEligibleAiCharacters(
          effectiveCharacters,
          effectiveAiCharacterConfigs,
          effectiveAiGlobalConfig
        );
        const msgText = configuredAny.length > 0 ? t.aiToastAllOffline : t.aiToastNoConfiguredChar;
        showErrorToast(
          msgText,
          buildAiConfigErrorReport({
            code: configuredAny.length > 0 ? 'AI_ALL_OFFLINE' : 'NO_API_KEY',
            toastText: msgText,
            whatHappened:
              lang === 'zh'
                ? '点击开始成员自由互动，但当前没有既在线又配好 API Key 的成员。'
                : lang === 'ja'
                  ? '自動会話を開始しようとしましたが、オンラインかつ API Key 設定済みのメンバーがいません。'
                  : 'Tried to start Auto Chat, but no online member has an API Key configured.',
          })
        );
        return;
      }
      if (aiBusyRef.current) {
        showErrorToast(
          t.aiToastBusy,
          buildAiConfigErrorReport({
            code: 'AI_BUSY',
            toastText: t.aiToastBusy,
            whatHappened:
              lang === 'zh'
                ? '尝试启动自由互动时，上一轮 AI 生成请求尚未结束。'
                : lang === 'ja'
                  ? '自動会話の開始時に別の AI 生成が進行中でした。'
                  : 'Tried to start Auto Chat while another AI generation was still running.',
          })
        );
        return;
      }
      setAiAutoChatOpen(false);
      if (aiAutoChatTimerRef.current !== null) {
        window.clearTimeout(aiAutoChatTimerRef.current);
        aiAutoChatTimerRef.current = null;
      }
      companionCarrySecRef.current = 0;
      aiAutoChatRunningRef.current = true;
      setAiAutoChatRunning(true);
      recordAction(`Start AI Auto Chat (${safeCfg.mode})`);
      showToast(t.aiAutoChatToastStarted);
      void runAutonomousCycle(undefined, safeCfg, 0);
    },
    [
      buildAiConfigErrorReport,
      effectiveAiCharacterConfigs,
      effectiveAiGlobalConfig,
      effectiveCharacters,
      effectiveMembers,
      lang,
      recordAction,
      runAutonomousCycle,
      showErrorToast,
      showToast,
      t.aiAutoChatToastStarted,
      t.aiToastAllOffline,
      t.aiToastBusy,
      t.aiToastNoConfiguredChar,
    ]
  );

  const handleRegenerateMessage = useCallback(
    async (messageId: string) => {
      if (!isAiMode) {
        return;
      }
      if (aiBusyRef.current || aiAutoChatRunningRef.current) {
        showErrorToast(
          t.aiToastBusy,
          buildAiConfigErrorReport({
            code: 'AI_BUSY',
            toastText: t.aiToastBusy,
            whatHappened:
              lang === 'zh'
                ? '尝试重新生成消息时，已有 AI 请求正在运行中。'
                : lang === 'ja'
                  ? 'メッセージの再生成を試みましたが、別の AI リクエストが実行中でした。'
                  : 'Tried to regenerate a message while another AI request was running.',
          })
        );
        return;
      }
      const conv = activeConversation;
      const regenCharacters = effectiveCharacters;
      const regenMembers = effectiveMembers;
      const regenCharConfigs = effectiveAiCharacterConfigs;
      const regenGlobalConfig = effectiveAiGlobalConfig;
      const target = prepareRegenerateTarget(conv.messages, messageId, regenCharacters, '__user__');
      if (!target) {
        return;
      }
      if (target.mode === 'replace_ai' && target.targetCharacter) {
        const speaker = target.targetCharacter;
        if (!isMemberOnlineForAi(speaker.id, regenMembers)) {
          const msgText = t.aiToastCharOffline(speaker.name);
          showErrorToast(
            msgText,
            buildAiConfigErrorReport({
              code: 'AI_CHAR_OFFLINE',
              toastText: msgText,
              targetSpeaker: speaker,
              whatHappened:
                lang === 'zh'
                  ? `尝试重新生成成员 ${speaker.name} 的消息，但该成员当前状态为离线。`
                  : lang === 'ja'
                    ? `${speaker.name} のメッセージを再生成しようとしましたが、現在オフラインです。`
                    : `Tried to regenerate ${speaker.name}'s message while they are Offline.`,
            })
          );
          return;
        }
        const cred = resolveEffectiveAiCredentials(
          getAiCharacterConfig(regenCharConfigs, speaker.id),
          regenGlobalConfig
        );
        if (!cred.ready) {
          const msgText = t.aiToastTargetMissingKey(speaker.name);
          showErrorToast(
            msgText,
            buildAiConfigErrorReport({
              code: 'NO_API_KEY',
              toastText: msgText,
              targetSpeaker: speaker,
              whatHappened:
                lang === 'zh'
                  ? `尝试重新生成成员 ${speaker.name} 的消息，但缺少可用 API Key。`
                  : lang === 'ja'
                    ? `${speaker.name} のメッセージを再生成しようとしましたが、API Key が未設定です。`
                    : `Tried to regenerate ${speaker.name}'s message without an API Key.`,
            })
          );
          return;
        }
        recordAction(`Regenerate message (${speaker.name})`);
        const controller = new AbortController();
        aiAbortControllerRef.current = controller;
        aiBusyRef.current = true;
        setAiGeneratingName(speaker.name);
        const regenCharCfg = getAiCharacterConfig(regenCharConfigs, speaker.id);
        const regenCadence = resolveEffectiveReplyCadence({
          replyLength: regenGlobalConfig.replyLength,
          history: target.historyBeforeTarget,
        });
        try {
          const completion = await requestAiCompletion({
            targetCharacter: speaker,
            charConfig: regenCharCfg,
            globalConfig: regenGlobalConfig,
            history: target.historyBeforeTarget,
            allCharacters: regenCharacters,
            members: regenMembers,
            signal: controller.signal,
            purpose: 'regenerate',
            replyLengthException: regenCadence.isLengthException,
            onUsageRecord: handleRecordAiUsage,
          });
          if (controller.signal.aborted) {
            return;
          }
          const now = new Date();
          const parsed = parseAiModelOutput(completion.rawText, speaker.name);
          const boundedText = !parsed.text
            ? ''
            : shapeAiReplyText(
                parsed.text,
                regenGlobalConfig.replyLength,
                regenGlobalConfig.detailedMaxChars,
                regenCadence.isLengthException
              );
          const candidateMedia = completion.structuredFileMedia ?? parsed.fileMedia;
          const effectiveFileMedia = await materializeGeneratedFileMedia({
            fileMedia: candidateMedia,
            replyText: parsed.text,
            speaker,
            history: target.historyBeforeTarget,
            allCharacters: regenCharacters,
            charConfig: regenCharCfg,
            charConfigsMap: regenCharConfigs,
            globalConfig: regenGlobalConfig,
            signal: controller.signal,
            convTitle: conv.title,
          });
          if (controller.signal.aborted) {
            return;
          }
          if (!boundedText && !effectiveFileMedia) {
            throw new AiRequestError('EMPTY_RESPONSE', {
              code: 'EMPTY_RESPONSE',
              protocol: cred.protocol,
              model: cred.model,
              endpointUrl: cred.baseUrl,
              stage: 'regenerate',
            });
          }
          const preferredDt =
            regenGlobalConfig.timeMode === 'ai_inferred' ? completion.toolSentAt : null;
          const resolvedTime = preferredDt
            ? resolveClampedOutgoingTimestamp(target.historyBeforeTarget, preferredDt, now)
            : null;
          setAiConversations((prev) =>
            prev.map((item) =>
              item.id === conv.id
                ? {
                    ...item,
                    messages: item.messages.map((m) =>
                      m.id === messageId
                        ? {
                            ...m,
                            text: boundedText || undefined,
                            attachments: undefined,
                            fileMedia: effectiveFileMedia,
                            ...(resolvedTime
                              ? {
                                  timestamp: resolvedTime.timestamp,
                                  sentAt: resolvedTime.sentAt,
                                  dividerBefore: resolvedTime.dividerBefore,
                                }
                              : {}),
                          }
                        : m
                    ),
                  }
                : item
            )
          );
          showToast(t.toastMessageUpdated);
        } catch (err) {
          if (!isAbortErr(err) && !controller.signal.aborted) {
            const { toastMessage, report } = buildAiRequestFailureReport({
              err,
              speaker,
              stageLabel: t.aiUsagePurposeRegenerate,
              charConfigs: regenCharConfigs,
              globalCfg: regenGlobalConfig,
              convTitle: conv.title,
            });
            showErrorToast(toastMessage, report);
          }
        } finally {
          if (aiAbortControllerRef.current === controller) {
            aiAbortControllerRef.current = null;
          }
          setAiGeneratingName(null);
          aiBusyRef.current = false;
        }
        return;
      }

      setAiConversations((prev) =>
        prev.map((item) =>
          item.id === conv.id ? { ...item, messages: target.historyBeforeTarget } : item
        )
      );
      recordAction('Regenerate from user prompt');
      await runAiReplyTurn(conv.id, target.historyBeforeTarget, target.triggerText);
    },
    [
      activeConversation,
      buildAiConfigErrorReport,
      buildAiRequestFailureReport,
      effectiveAiCharacterConfigs,
      effectiveAiGlobalConfig,
      effectiveCharacters,
      effectiveMembers,
      handleRecordAiUsage,
      isAiMode,
      lang,
      materializeGeneratedFileMedia,
      recordAction,
      runAiReplyTurn,
      showErrorToast,
      showToast,
      t,
    ]
  );

  const handleExportData = async () => {
    recordAction('Export ZIP backup');
    try {
      const mediaMetaList = collectReferencedMediaMeta(
        [...conversations, ...aiConversations],
        characters,
        members,
        [aiGlobalConfig.userAvatarMediaId, effectiveAiGlobalConfig.userAvatarMediaId]
      );
      const mediaEntries: BackupZipMediaInput[] = [];
      for (const meta of mediaMetaList) {
        const blob = await loadLocalMediaBlob(meta.mediaId);
        if (!blob) {
          continue;
        }
        const buf = await blob.arrayBuffer();
        mediaEntries.push({
          mediaId: meta.mediaId,
          mimeType: blob.type || 'application/octet-stream',
          filename: meta.filename,
          bytes: new Uint8Array(buf),
        });
      }
      const zipBytes = buildBackupZipBytes(
        {
          version: 1,
          exportedAt: new Date().toISOString(),
          conversations,
          aiConversations,
          characters,
          members,
          activeConversationId: mainActiveConversation.id,
          activeAiConversationId: aiActiveConversation.id,
          activeCharacterId: effectiveActiveCharacter.id,
          aiCharacterConfigs,
          aiGlobalConfig,
          lang,
        },
        mediaEntries
      );
      const zipBlob = new Blob([zipBytes.slice()], { type: 'application/zip' });
      const url = URL.createObjectURL(zipBlob);
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
        now.getDate()
      ).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      const a = document.createElement('a');
      a.href = url;
      a.download = `nightcord-backup-${stamp}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setServerMenuOpen(false);
      showToast(t.toastExportSuccess);
    } catch (err) {
      const rawMessage = err instanceof Error ? `${err.name}: ${err.message}\n${err.stack ?? ''}` : String(err);
      const summary =
        lang === 'zh'
          ? `导出备份失败：${err instanceof Error ? err.message : '未知错误'}`
          : lang === 'ja'
            ? `バックアップ書き出しに失敗しました：${err instanceof Error ? err.message : '不明なエラー'}`
            : `Backup export failed: ${err instanceof Error ? err.message : 'Unknown error'}`;
      showErrorToast(
        summary,
        createErrorDiagnosticReport({
          category: 'storage',
          title: t.exportDataBtn,
          summary,
          detail:
            lang === 'zh'
              ? '打包对话数据或从 IndexedDB 读取本地文件时出错。'
              : lang === 'ja'
                ? '会話データまたは添付ファイルの ZIP 書き出し中にエラーが発生しました。'
                : 'Failed packing chat records or reading media blobs from IndexedDB into ZIP.',
          technicalMessage: rawMessage,
          whatHappened:
            lang === 'zh'
              ? `导出 ZIP 备份失败（普通对话 ${conversations.length} / AI 对话 ${aiConversations.length}）。`
              : lang === 'ja'
                ? `ZIP バックアップ書出し中に失敗（通常 ${conversations.length} / AI ${aiConversations.length}）。`
                : `Exporting ZIP backup failed (${conversations.length} main, ${aiConversations.length} AI chats).`,
          uiLanguage: lang,
          code: 'EXPORT_FAILED',
          contextItems: [
            { label: 'Main Chats', value: String(conversations.length), group: 'storage' },
            { label: 'AI Chats', value: String(aiConversations.length), group: 'storage' },
            { label: 'Characters', value: String(characters.length), group: 'storage' },
            ...buildAppSnapshotContext(),
          ],
          recentActions: recentActionsRef.current,
          suggestions:
            lang === 'zh'
              ? ['若音视频文件过大导致内存不足，可删减超大附件后再试。']
              : lang === 'ja'
                ? ['大容量メディアが含まれる場合は減らしてからお試しください。']
                : ['Remove oversized media attachments and retry if memory limit was hit.'],
        })
      );
    }
  };

  const handleExportAiTranscript = () => {
    const content = formatAiConversationTranscript(aiActiveConversation);
    const txtBlob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(txtBlob);
    const a = document.createElement('a');
    const safeTitle = (aiActiveConversation.title || 'nightcord-ai').replace(/[/\\:*?"<>|]/g, '_');
    a.href = url;
    a.download = `${safeTitle}-ai-chat.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(t.aiToastTranscriptExported);
  };

  const handleImportFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    recordAction(`Import backup file (${file.name})`);
    try {
      const rawBuf = await file.arrayBuffer();
      const rawBytes = new Uint8Array(rawBuf);
      const isZip =
        isZipMagicBytes(rawBytes) ||
        /\.zip$/i.test(file.name) ||
        file.type === 'application/zip' ||
        file.type === 'application/x-zip-compressed';

      let jsonText = '';
      const zipMediaToSave: { mediaId: string; blob: Blob }[] = [];

      if (isZip) {
        let zipResult: ReturnType<typeof parseBackupZipBytes>;
        try {
          zipResult = parseBackupZipBytes(rawBytes);
        } catch (zipErr) {
          const reason = zipErr instanceof Error ? zipErr.message : 'Invalid ZIP archive';
          const msgText =
            lang === 'zh'
              ? `导入失败：压缩包无法解析（${reason}）`
              : lang === 'ja'
                ? `読み込み失敗：ZIP ファイルを解析できませんでした（${reason}）`
                : `Import failed: invalid ZIP archive (${reason})`;
          showErrorToast(
            msgText,
            createErrorDiagnosticReport({
              category: 'validation',
              title: t.importDataBtn,
              summary: msgText,
              detail:
                lang === 'zh'
                  ? '所选 ZIP 文件损坏、缺少 backup.json 或包含不安全路径。'
                  : lang === 'ja'
                    ? '選択した ZIP ファイルが破損しているか backup.json が見つかりません。'
                    : 'The selected ZIP archive is corrupted, missing backup.json, or contains unsafe paths.',
              technicalMessage: `ZIP_PARSE_ERROR: ${reason}`,
              whatHappened:
                lang === 'zh'
                  ? `解压备份文件「${file.name}」失败。`
                  : lang === 'ja'
                    ? `バックアップ ZIP「${file.name}」の展開に失敗しました。`
                    : `Failed extracting ZIP backup "${file.name}".`,
              uiLanguage: lang,
              code: 'IMPORT_ZIP_INVALID',
              contextItems: [
                { label: 'File Name', value: file.name, group: 'storage' },
                { label: 'File Size', value: `${file.size} bytes`, group: 'storage' },
                { label: 'MIME Type', value: file.type || '(unknown)', group: 'storage' },
                ...buildAppSnapshotContext(),
              ],
              recentActions: recentActionsRef.current,
              suggestions:
                lang === 'zh'
                  ? ['确认选择的是本应用导出的 nightcord-backup-*.zip 或旧版 .json 备份文件。']
                  : lang === 'ja'
                    ? ['「書出し」で作成した nightcord-backup-*.zip または旧 .json を選択してください。']
                    : ['Select a nightcord-backup-*.zip or legacy .json backup exported from this app.'],
            })
          );
          return;
        }
        jsonText = zipResult.backupJsonText;
        for (const [mediaId, entry] of Object.entries(zipResult.mediaFiles)) {
          zipMediaToSave.push({
            mediaId,
            blob: new Blob([entry.bytes.slice()], { type: entry.mimeType }),
          });
        }
      } else {
        jsonText = new TextDecoder('utf-8').decode(rawBytes);
      }

      let syntaxErr: string | null = null;
      try {
        JSON.parse(jsonText);
      } catch (jsonErr) {
        syntaxErr = jsonErr instanceof Error ? jsonErr.message : 'Invalid JSON syntax';
      }
      if (syntaxErr) {
        const msgText =
          lang === 'zh'
            ? `导入失败：不是合法的备份文件（${syntaxErr}）`
            : lang === 'ja'
              ? `読み込み失敗：バックアップ内の JSON 形式が不正です（${syntaxErr}）`
              : `Import failed: invalid backup JSON (${syntaxErr})`;
        showErrorToast(
          msgText,
          createErrorDiagnosticReport({
            category: 'validation',
            title: t.importDataBtn,
            summary: msgText,
            detail:
              lang === 'zh'
                ? '所选文件不是合法的 ZIP 或 JSON 备份（可能选错文件或下载不完整）。'
                : lang === 'ja'
                  ? '選択ファイルをバックアップとして解析できませんでした。'
                  : 'The selected file is not a valid ZIP or JSON backup or is truncated.',
            technicalMessage: `JSON_PARSE_ERROR: ${syntaxErr}`,
            whatHappened:
              lang === 'zh'
                ? `读取备份文件「${file.name}」时 JSON 解析失败。`
                : lang === 'ja'
                  ? `ファイル「${file.name}」の JSON 解析に失敗しました。`
                  : `Failed parsing JSON in "${file.name}".`,
            uiLanguage: lang,
            code: 'IMPORT_JSON_SYNTAX',
            contextItems: [
              { label: 'File Name', value: file.name, group: 'storage' },
              { label: 'File Size', value: `${file.size} bytes`, group: 'storage' },
              { label: 'MIME Type', value: file.type || '(unknown)', group: 'storage' },
              ...buildAppSnapshotContext(),
            ],
            recentActions: recentActionsRef.current,
            suggestions:
              lang === 'zh'
                ? ['确认选择的是「导出」生成的 nightcord-backup-*.zip（或旧版 .json）文件。']
                : lang === 'ja'
                  ? ['「書出し」で生成した nightcord-backup-*.zip（または旧 .json）を選択してください。']
                  : ['Select a nightcord-backup-*.zip (or legacy .json) exported from this app.'],
          })
        );
        return;
      }

      const parsed = parseNightcordBackup(jsonText);
      if (!parsed) {
        showErrorToast(
          t.toastImportInvalid,
          createErrorDiagnosticReport({
            category: 'validation',
            title: t.importDataBtn,
            summary: t.toastImportInvalid,
            detail:
              lang === 'zh'
                ? '文件缺少 Nightcord 备份必需字段（version: 1、conversations、characters）。'
                : lang === 'ja'
                  ? 'Nightcord バックアップの必須フィールド（version: 1 / conversations / characters）が不足しています。'
                  : 'Required Nightcord backup fields (version: 1, conversations, characters) are missing or malformed.',
            technicalMessage: 'BACKUP_SCHEMA_INVALID: Missing required NightcordBackupPayload fields',
            whatHappened:
              lang === 'zh'
                ? `校验备份「${file.name}」结构失败，原有数据未改动。`
                : lang === 'ja'
                  ? `「${file.name}」の形式チェックに失敗し、読み込みを中止しました。`
                  : `Schema validation failed for "${file.name}".`,
            uiLanguage: lang,
            code: 'IMPORT_SCHEMA_INVALID',
            contextItems: [
              { label: 'File Name', value: file.name, group: 'storage' },
              { label: 'File Size', value: `${file.size} bytes`, group: 'storage' },
              ...buildAppSnapshotContext(),
            ],
            recentActions: recentActionsRef.current,
            suggestions:
              lang === 'zh'
                ? ['确认这是 Nightcord 导出备份，而非其他工具的文件。']
                : lang === 'ja'
                  ? ['Nightcord のバックアップファイルかご確認ください。']
                  : ['Verify the file was exported from Nightcord rather than another app.'],
          })
        );
        return;
      }
      for (const item of zipMediaToSave) {
        await saveLocalMediaBlob(item.mediaId, item.blob);
      }
      for (const [mediaId, entry] of Object.entries(parsed.media)) {
        const blob = base64ToBlob(entry.dataBase64, entry.mimeType);
        await saveLocalMediaBlob(mediaId, blob);
      }
      stopAiAutoChat(false);
      stopPlayback();
      setAiCharModalTargetId(null);
      setAiGlobalModalOpen(false);
      setAiAutoChatOpen(false);
      setPendingCopyAiToMain(null);
      setConversations(parsed.conversations);
      let importedAiCount = 0;
      if (parsed.aiConversations && parsed.aiConversations.length > 0) {
        importedAiCount = parsed.aiConversations.length;
        setAiConversations(parsed.aiConversations);
        const importedAiActive =
          parsed.activeAiConversationId &&
          parsed.aiConversations.some((c) => c.id === parsed.activeAiConversationId)
            ? parsed.activeAiConversationId
            : parsed.aiConversations[0].id;
        setActiveAiConversationId(importedAiActive);
      }
      if (parsed.aiCharacterConfigs) {
        setAiCharacterConfigs(parsed.aiCharacterConfigs);
      }
      if (parsed.aiGlobalConfig) {
        setAiGlobalConfig(parsed.aiGlobalConfig);
      }
      if (parsed.lang) {
        setLang(parsed.lang);
      }
      setCharacters(parsed.characters);
      setMembers(parsed.members);
      setActiveConversationId(parsed.activeConversationId);
      setActiveCharacterId(parsed.activeCharacterId);
      setServerMenuOpen(false);
      setMobileSidebarOpen(false);
      const nextActive = isAiMode && parsed.aiConversations?.length
        ? (parsed.aiConversations.find((c) => c.id === parsed.activeAiConversationId) ??
          parsed.aiConversations[0])
        : (parsed.conversations.find((c) => c.id === parsed.activeConversationId) ??
          parsed.conversations[0]);
      setCustomTime({
        enabled: false,
        ...getSuggestedCustomTime(nextActive.messages),
      });
      const nextUiText = getUiText(parsed.lang ?? lang);
      showToast(nextUiText.toastImportSuccess(parsed.conversations.length, importedAiCount));
    } catch (err) {
      const rawMessage = err instanceof Error ? `${err.name}: ${err.message}\n${err.stack ?? ''}` : String(err);
      const summary =
        lang === 'zh'
          ? `导入过程中存储写入失败：${err instanceof Error ? err.message : '未知错误'}`
          : lang === 'ja'
            ? `読み込み中のデータ保存に失敗しました：${err instanceof Error ? err.message : '不明なエラー'}`
            : `Failed writing imported backup to storage: ${err instanceof Error ? err.message : 'Unknown error'}`;
      showErrorToast(
        summary,
        createErrorDiagnosticReport({
          category: 'storage',
          title: t.importDataBtn,
          summary,
          detail:
            lang === 'zh'
              ? '解码内嵌媒体或写入 IndexedDB 失败（配额不足或受限浏览模式）。'
              : lang === 'ja'
                ? '添付メディアの復元または IndexedDB への保存に失敗しました。'
                : 'Failed decoding media or writing blobs to IndexedDB.',
          technicalMessage: rawMessage,
          whatHappened:
            lang === 'zh'
              ? `导入「${file.name}」写入 IndexedDB 媒体库失败。`
              : lang === 'ja'
                ? `「${file.name}」のメディア復元中にエラーが発生しました。`
                : `Failed restoring local media from "${file.name}".`,
          uiLanguage: lang,
          code: 'IMPORT_STORAGE_ERROR',
          contextItems: [
            { label: 'File Name', value: file.name, group: 'storage' },
            { label: 'File Size', value: `${file.size} bytes`, group: 'storage' },
            ...buildAppSnapshotContext(),
          ],
          recentActions: recentActionsRef.current,
          suggestions:
            lang === 'zh'
              ? ['检查剩余磁盘空间，并在非无痕模式下重试。']
              : lang === 'ja'
                ? ['空き容量を確認し、通常ブラウザでお試しください。']
                : ['Check available storage and retry outside Private/Incognito mode.'],
        })
      );
    }
  };

  const handleConfirmClearCache = async () => {
    recordAction('Clear local cache');
    try {
      stopAiAutoChat(false);
      stopPlayback();
      await clearLocalCacheData();
      const initialConvs = createInitialConversations();
      const initialAiConvs = createInitialAiConversations();
      setConversations(initialConvs);
      setActiveConversationId(TEMPLATE_CONVERSATION_ID);
      setAiConversations(initialAiConvs);
      setActiveAiConversationId(AI_TEMPLATE_CONVERSATION_ID);
      setAiCharacterConfigs({});
      setAiGlobalConfig({ ...DEFAULT_AI_GLOBAL_CONFIG });
      setAiUsageState(createEmptyUsageState());
      setAiUsageModalOpen(false);
      setAiAutoChatConfig({ ...DEFAULT_AI_AUTO_CHAT_CONFIG });
      setAiAutoChatOpen(false);
      setPendingCopyAiToMain(null);
      setCharacters(INITIAL_CHARACTERS);
      setActiveCharacterId(INITIAL_CHARACTERS[0].id);
      setMembers(INITIAL_VOICE_MEMBERS);
      setVoiceExpanded(true);
      setOfflineExpanded(false);
      setFormatActive(false);
      setInputValue('');
      setMode('studio');
      setClearCacheOpen(false);
      setServerMenuOpen(false);
      setMobileSidebarOpen(false);
      setCustomTime({
        enabled: false,
        ...getSuggestedCustomTime(initialConvs[0].messages),
      });
      showToast(t.toastCacheCleared);
    } catch (err) {
      const rawMessage = err instanceof Error ? `${err.name}: ${err.message}\n${err.stack ?? ''}` : String(err);
      const summary =
        lang === 'zh'
          ? `清空本地缓存时出错：${err instanceof Error ? err.message : '存储清理失败'}`
          : lang === 'ja'
            ? `キャッシュ消去中にエラーが発生しました：${err instanceof Error ? err.message : '消去失敗'}`
            : `Failed clearing local cache: ${err instanceof Error ? err.message : 'Storage error'}`;
      showErrorToast(
        summary,
        createErrorDiagnosticReport({
          category: 'storage',
          title: t.clearModalTitle,
          summary,
          detail:
            lang === 'zh'
              ? '清空 localStorage 或 IndexedDB 时被浏览器拒绝。'
              : lang === 'ja'
                ? 'localStorage または IndexedDB の初期化中にエラーが返されました。'
                : 'Clearing localStorage or IndexedDB failed.',
          technicalMessage: rawMessage,
          whatHappened:
            lang === 'zh'
              ? '执行清空本地缓存时发生存储异常。'
              : lang === 'ja'
                ? 'キャッシュ消去の実行中に失敗しました。'
                : 'Error occurred during local cache reset.',
          uiLanguage: lang,
          code: 'CLEAR_CACHE_FAILED',
          contextItems: [...buildAppSnapshotContext()],
          recentActions: recentActionsRef.current,
          suggestions:
            lang === 'zh'
              ? ['通过浏览器地址栏站点设置手动清除站点数据。']
              : lang === 'ja'
                ? ['ブラウザのサイト設定からサイトデータを手動削除してください。']
                : ['Clear site data manually from browser site settings.'],
        })
      );
    }
  };

  const handleSyncCustomTimeNow = useCallback(() => {
    setCustomTime({
      enabled: true,
      ...getSuggestedCustomTime(activeConversation.messages),
    });
  }, [activeConversation.messages]);

  const handleChannelSelect = useCallback((channelId: string) => {
    setMobileSidebarOpen(false);
    setServerMenuOpen(false);
    invokeAction(actionsRef.current, 'onChannelSelect', channelId);
  }, []);

  const handleSetMobileSidebar = useCallback((open: boolean) => {
    setMobileSidebarOpen(open);
    setServerMenuOpen(false);
    invokeAction(actionsRef.current, 'onSidebarToggle', open);
  }, []);

  const handleCloseMobileSidebar = useCallback(() => {
    handleSetMobileSidebar(false);
  }, [handleSetMobileSidebar]);

  const handleOpenMobileSidebar = useCallback(() => {
    handleSetMobileSidebar(true);
  }, [handleSetMobileSidebar]);

  const handleCloseServerMenu = useCallback(() => {
    setServerMenuOpen(false);
  }, []);

  const handleTriggerImportData = useCallback(() => {
    importInputRef.current?.click();
  }, []);

  const handleRequestClearCache = useCallback(() => {
    setServerMenuOpen(false);
    setClearCacheOpen(true);
  }, []);

  const handleOpenMemberAiSettings = useCallback(
    (member: VoiceMember) => {
      recordAction(`Open AI settings (${member.name})`);
      setAiCharModalTargetId(member.id);
    },
    [recordAction]
  );

  const handleOpenAiGlobalSettings = useCallback(() => {
    recordAction('Open AI settings');
    setServerMenuOpen(false);
    setMobileSidebarOpen(false);
    setAiGlobalModalOpen(true);
  }, [recordAction]);

  const handleOpenAddMemberModal = useCallback(() => {
    recordAction('Open Add Member dialog');
    setServerMenuOpen(false);
    setCharEditorTarget({ kind: 'create' });
  }, [recordAction]);

  const handleOpenEditMemberModal = useCallback(
    (member: VoiceMember) => {
      const matched = effectiveCharacters.find((c) => c.id === member.id) ?? {
        id: member.id,
        name: member.name,
        avatarType: member.avatar,
        customAvatarMediaId: member.customAvatarMediaId,
      };
      recordAction(`Open Edit Member dialog (${matched.name})`);
      setCharEditorTarget({ kind: 'edit', character: matched });
    },
    [effectiveCharacters, recordAction]
  );

  const handleOpenAiUsage = useCallback(() => {
    recordAction('Open API usage monitor');
    setServerMenuOpen(false);
    setMobileSidebarOpen(false);
    setAiUsageModalOpen(true);
  }, [recordAction]);

  const handleTriggerImageUpload = useCallback(() => {
    imageInputRef.current?.click();
  }, []);

  const handleTriggerVideoUpload = useCallback(() => {
    videoInputRef.current?.click();
  }, []);

  const handleTriggerAudioUpload = useCallback(() => {
    audioInputRef.current?.click();
  }, []);

  const handleVoiceToggle = useCallback(() => {
    setVoiceExpanded((prev) => {
      const next = !prev;
      invokeAction(actionsRef.current, 'onVoiceCategoryToggle', next);
      return next;
    });
  }, []);

  const handleOfflineToggle = useCallback(() => {
    setOfflineExpanded((prev) => {
      const next = !prev;
      invokeAction(actionsRef.current, 'onOfflineCategoryToggle', next);
      return next;
    });
  }, []);

  const handleMicToggle = useCallback(
    (member: VoiceMember) => {
      const result = toggleMemberMute(effectiveMembers, member.id);
      const setter = isAiMode ? setAiConversations : setConversations;
      setter((prev) =>
        updateConversationRoster(
          prev,
          activeConversation.id,
          characters,
          members,
          activeCharacterId,
          (base) => ({
            ...base,
            members: toggleMemberMute(base.members, member.id).members,
          })
        )
      );
      if (result.updated) {
        invokeAction(actionsRef.current, 'onMicToggle', result.updated, result.updated.muted);
        if (mode === 'studio') {
          showToast(
            result.updated.muted
              ? t.toastMuted(result.updated.name)
              : t.toastUnmuted(result.updated.name)
          );
        }
      }
    },
    [
      activeCharacterId,
      activeConversation.id,
      characters,
      effectiveMembers,
      isAiMode,
      members,
      mode,
      showToast,
      t,
    ]
  );

  const handleSetMemberStatus = useCallback(
    (member: VoiceMember, status: MemberPresenceStatus) => {
      const result = setMemberPresenceStatus(effectiveMembers, member.id, status);
      const setter = isAiMode ? setAiConversations : setConversations;
      setter((prev) =>
        updateConversationRoster(
          prev,
          activeConversation.id,
          characters,
          members,
          activeCharacterId,
          (base) => ({
            ...base,
            members: setMemberPresenceStatus(base.members, member.id, status).members,
          })
        )
      );
      if (status === 'offline') {
        setOfflineExpanded(true);
      } else if (status === 'voice') {
        setVoiceExpanded(true);
      }
      if (result.updated) {
        if (status === 'online') {
          showToast(t.toastMemberOnline(result.updated.name));
        } else if (status === 'voice') {
          showToast(t.toastMemberVoice(result.updated.name));
        } else {
          showToast(t.toastMemberOffline(result.updated.name));
        }
      }
    },
    [
      activeCharacterId,
      activeConversation.id,
      characters,
      effectiveMembers,
      isAiMode,
      members,
      showToast,
      t,
    ]
  );

  const handleScheduleMemberStatus = useCallback(
    (member: VoiceMember, status: MemberPresenceStatus, sentAt: MessageDateTime) => {
      const now = new Date();
      const updater = (prev: Conversation[]) =>
        prev.map((conv) => {
          if (conv.id !== activeConversation.id) {
            return conv;
          }
          const hydratedMessages = hydrateLegacyMessagesSentAt(conv.messages, now);
          const { events } = addMemberStatusEvent(
            conv.statusEvents ?? [],
            member.id,
            status,
            sentAt,
            now
          );
          return {
            ...conv,
            messages: hydratedMessages,
            statusEvents: events,
          };
        });
      if (isAiMode) {
        setAiConversations(updater);
      } else {
        setConversations(updater);
      }
      const statusLabel =
        status === 'online'
          ? t.statusOnlineBtn
          : status === 'voice'
            ? t.statusVoiceBtn
            : t.statusOfflineBtn;
      showToast(t.toastStatusEventAdded(member.name, statusLabel, formatDateTimeBadge(sentAt)));
    },
    [activeConversation.id, isAiMode, showToast, t]
  );

  const handleDeleteStatusEvent = useCallback(
    (eventId: string) => {
      const updater = (prev: Conversation[]) =>
        prev.map((conv) =>
          conv.id === activeConversation.id
            ? {
                ...conv,
                statusEvents: removeMemberStatusEvent(conv.statusEvents ?? [], eventId),
              }
            : conv
        );
      if (isAiMode) {
        setAiConversations(updater);
      } else {
        setConversations(updater);
      }
      showToast(t.toastStatusEventRemoved);
    },
    [activeConversation.id, isAiMode, showToast, t.toastStatusEventRemoved]
  );

  const handleClearStatusEvents = useCallback(() => {
    const updater = (prev: Conversation[]) =>
      prev.map((conv) =>
        conv.id === activeConversation.id ? { ...conv, statusEvents: [] } : conv
      );
    if (isAiMode) {
      setAiConversations(updater);
    } else {
      setConversations(updater);
    }
    showToast(t.toastStatusEventsCleared);
  }, [activeConversation.id, isAiMode, showToast, t.toastStatusEventsCleared]);

  const handleRemoveCharacter = useCallback(
    (member: VoiceMember) => {
      if (effectiveCharacters.length <= 1 || effectiveMembers.length <= 1) {
        showErrorToast(
          t.toastCannotRemoveLastChar,
          createErrorDiagnosticReport({
            category: 'validation',
            title: t.removeCharBtn,
            summary: t.toastCannotRemoveLastChar,
            detail:
              lang === 'zh'
                ? '至少需要保留 1 名角色，不能全部删除。'
                : lang === 'ja'
                  ? '最低 1 人のメンバーが必要なため、最後の 1 人は削除できません。'
                  : 'At least one member must remain.',
            technicalMessage: `CANNOT_REMOVE_LAST_CHARACTER (memberId=${member.id}, count=${effectiveCharacters.length})`,
            whatHappened:
              lang === 'zh'
                ? `尝试移除最后一位角色「${member.name}」时失败。`
                : lang === 'ja'
                  ? `最後のメンバー「${member.name}」の削除に失敗しました。`
                  : `Prevented removing the last member "${member.name}".`,
            uiLanguage: lang,
            code: 'MIN_CHARACTER_REQUIRED',
            contextItems: [
              { label: 'Target Member', value: member.name, group: 'state' },
              { label: 'Current Count', value: String(effectiveCharacters.length), group: 'state' },
              ...buildAppSnapshotContext(),
            ],
            recentActions: recentActionsRef.current,
          })
        );
        return;
      }

      const setter = isAiMode ? setAiConversations : setConversations;
      setter((prev) =>
        prev.map((conv) => {
          if (conv.id !== activeConversation.id) {
            return conv;
          }
          const base = resolveConversationRoster(conv, characters, members, activeCharacterId);
          const res = removeCharacterAndMember(
            base.characters,
            base.members,
            base.activeCharacterId,
            member.id
          );
          if (!res.removed) {
            return conv;
          }
          let nextCharConfigs = conv.aiCharacterConfigs;
          if (nextCharConfigs && member.id in nextCharConfigs) {
            const copy = { ...nextCharConfigs };
            delete copy[member.id];
            nextCharConfigs = copy;
          }
          return {
            ...conv,
            characters: res.characters,
            members: res.members,
            activeCharacterId: res.activeCharacterId,
            ...(nextCharConfigs ? { aiCharacterConfigs: nextCharConfigs } : {}),
            ...(conv.statusEvents
              ? { statusEvents: conv.statusEvents.filter((ev) => ev.memberId !== member.id) }
              : {}),
          };
        })
      );
      if (aiCharModalTargetId === member.id) {
        setAiCharModalTargetId(null);
      }
      recordAction(`Remove character locally: ${member.name}`);
      showToast(t.toastCharRemoved(member.name));
    },
    [
      activeCharacterId,
      activeConversation.id,
      aiCharModalTargetId,
      buildAppSnapshotContext,
      characters,
      effectiveCharacters.length,
      effectiveMembers.length,
      isAiMode,
      lang,
      members,
      recordAction,
      showErrorToast,
      showToast,
      t,
    ]
  );

  const handleRemoveCharacterGlobally = useCallback(
    (member: VoiceMember) => {
      let totalRemoved = 0;
      const mainRes = removeCharacterGlobally(
        conversations,
        member.id,
        characters,
        members,
        activeCharacterId
      );
      const aiRes = removeCharacterGlobally(
        aiConversations,
        member.id,
        characters,
        members,
        activeCharacterId
      );
      totalRemoved = mainRes.removedCount + aiRes.removedCount;
      if (totalRemoved === 0) {
        showErrorToast(
          t.toastCannotRemoveLastChar,
          createErrorDiagnosticReport({
            category: 'validation',
            title: t.removeCharGlobalBtn,
            summary: t.toastCannotRemoveLastChar,
            detail:
              lang === 'zh'
                ? '每个会话至少需要保留 1 名角色。'
                : lang === 'ja'
                  ? '各会話に最低 1 人のメンバーを残す必要があります。'
                  : 'At least one member must remain in each conversation.',
            technicalMessage: `CANNOT_REMOVE_LAST_CHARACTER_GLOBAL (memberId=${member.id})`,
            whatHappened:
              lang === 'zh'
                ? `尝试全局移除角色「${member.name}」时被保护拦截。`
                : lang === 'ja'
                  ? `メンバー「${member.name}」の全会話からの削除を中断しました。`
                  : `Blocked global removal of "${member.name}" to keep >= 1 member.`,
            uiLanguage: lang,
            code: 'MIN_CHARACTER_REQUIRED',
            contextItems: [
              { label: 'Target Member', value: member.name, group: 'state' },
              ...buildAppSnapshotContext(),
            ],
            recentActions: recentActionsRef.current,
          })
        );
        return;
      }

      const stripFromConvs = (list: Conversation[]) =>
        list.map((conv) => {
          let nextCharConfigs = conv.aiCharacterConfigs;
          if (nextCharConfigs && member.id in nextCharConfigs) {
            const copy = { ...nextCharConfigs };
            delete copy[member.id];
            nextCharConfigs = copy;
          }
          const nextEvents = conv.statusEvents?.some((ev) => ev.memberId === member.id)
            ? conv.statusEvents.filter((ev) => ev.memberId !== member.id)
            : conv.statusEvents;
          if (nextCharConfigs === conv.aiCharacterConfigs && nextEvents === conv.statusEvents) {
            return conv;
          }
          return {
            ...conv,
            ...(nextCharConfigs ? { aiCharacterConfigs: nextCharConfigs } : {}),
            ...(nextEvents ? { statusEvents: nextEvents } : {}),
          };
        });

      setConversations(stripFromConvs(mainRes.conversations));
      setAiConversations(stripFromConvs(aiRes.conversations));

      const topRes = removeCharacterAndMember(characters, members, activeCharacterId, member.id);
      if (topRes.removed) {
        setCharacters(topRes.characters);
        setMembers(topRes.members);
        setActiveCharacterId(topRes.activeCharacterId);
      }
      setAiCharacterConfigs((prev) => {
        if (!(member.id in prev)) {
          return prev;
        }
        const next = { ...prev };
        delete next[member.id];
        return next;
      });
      if (aiCharModalTargetId === member.id) {
        setAiCharModalTargetId(null);
      }
      recordAction(`Remove character globally: ${member.name}`);
      showToast(t.toastCharRemovedGlobal(member.name, totalRemoved));
    },
    [
      activeCharacterId,
      aiCharModalTargetId,
      aiConversations,
      buildAppSnapshotContext,
      characters,
      conversations,
      lang,
      members,
      recordAction,
      showErrorToast,
      showToast,
      t,
    ]
  );

  const handleOpenTutorial = useCallback(() => {
    setServerMenuOpen(false);
    setMobileSidebarOpen(false);
    if (isAiMode) {
      setShowAiOnboarding(true);
    } else {
      setShowOnboarding(true);
    }
  }, [isAiMode]);

  const handleOpenTemplatePage = useCallback(() => {
    stopAiAutoChat(false);
    stopPlayback();
    setServerMenuOpen(false);
    setMobileSidebarOpen(false);
    if (isAiMode) {
      setMode('studio');
    }
    setActiveView('template');
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('view');
      url.pathname = '/';
      url.hash = '#template';
      window.history.pushState(null, '', url.toString());
    } catch {
    }
  }, [isAiMode, stopAiAutoChat, stopPlayback]);

  const handleOpenStageMode = useCallback(() => {
    stopAiAutoChat(false);
    stopPlayback();
    setPendingUpload(null);
    setPlaybackModalOpen(false);
    setServerMenuOpen(false);
    setMobileSidebarOpen(false);
    if (isAiMode) {
      setMode('studio');
    }
    setActiveView('stage');
    recordAction('Open Nightcord Stage View');
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('view');
      url.pathname = '/';
      url.hash = '#stage';
      window.history.pushState(null, '', url.toString());
    } catch {
    }
  }, [isAiMode, recordAction, stopAiAutoChat, stopPlayback]);

  const handleOpenDownloadsPage = useCallback(() => {
    stopAiAutoChat(false);
    stopPlayback();
    setPendingUpload(null);
    setPlaybackModalOpen(false);
    setServerMenuOpen(false);
    setMobileSidebarOpen(false);
    if (isAiMode) {
      setMode('studio');
    }
    setActiveView('downloads');
    recordAction('Open Software Downloads Page');
    try {
      const url = new URL(window.location.href);
      url.pathname = '/downloads';
      url.searchParams.delete('view');
      url.hash = '';
      window.history.pushState(null, '', url.toString());
    } catch {
    }
  }, [isAiMode, recordAction, stopAiAutoChat, stopPlayback]);

  const handleOpenPrivacy = useCallback(() => {
    setServerMenuOpen(false);
    setMobileSidebarOpen(false);
    setPrivacyModalOpen(true);
    recordAction('Open Privacy Policy');
  }, [recordAction]);

  const handleChatHeaderClick = useCallback(() => {
    invokeAction(actionsRef.current, 'onChatHeaderClick', activeConversation.id);
  }, [activeConversation.id]);

  const handleMessageClick = useCallback((message: ChatMessage) => {
    invokeAction(actionsRef.current, 'onMessageClick', message);
  }, []);

  const handleAvatarClick = useCallback(
    (memberId: string, username: string) => {
      invokeAction(actionsRef.current, 'onAvatarClick', memberId, username);
      if (mode === 'studio') {
        showToast(t.toastProfile(username));
      }
    },
    [mode, showToast, t]
  );

  const handleFileDownload = useCallback(
    (file: ChatAttachment) => {
      invokeAction(actionsRef.current, 'onFileDownload', file);
      showToast(
        mode === 'studio'
          ? t.toastDownloading(file.filename, file.sizeLabel)
          : `${file.filename} (${file.sizeLabel}) をダウンロード中...`
      );
    },
    [mode, showToast, t]
  );

  const handleSubmitMessage = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!inputValue.trim()) {
        return;
      }
      if (isAiMode) {
        if (aiBusyRef.current) {
          showErrorToast(
            t.aiToastBusy,
            buildAiConfigErrorReport({
              code: 'AI_BUSY',
              toastText: t.aiToastBusy,
              whatHappened:
                lang === 'zh'
                  ? '在 AI 对话模式提交新消息时，上一条消息仍在等待或生成模型回复。'
                  : lang === 'ja'
                    ? 'AI チャットモードで送信しようとしましたが、前の応答をまだ待機中でした。'
                    : 'Submitted a message in AI Chat Mode while waiting on an active reply.',
            })
          );
          return;
        }
        const rawText = inputValue;
        recordAction('Send message in AI Chat Mode');
        const now = new Date();
        const convId = activeConversation.id;
        const resolved = resolveClampedOutgoingTimestamp(activeConversation.messages, undefined, now);
        const userSender: CharacterProfile = {
          id: '__user__',
          name: effectiveAiGlobalConfig.userDisplayName.trim() || 'あなた',
          avatarType: effectiveAiGlobalConfig.userAvatar || 'k',
          customAvatarMediaId: effectiveAiGlobalConfig.userAvatarMediaId,
        };
        const userMsg = createOutgoingMessage(rawText, userSender, now, {
          timestamp: resolved.timestamp,
          sentAt: resolved.sentAt,
          dividerBefore: resolved.dividerBefore,
          isBold: formatActive || undefined,
        });
        if (!userMsg) {
          return;
        }
        companionCarrySecRef.current = 0;
        const hydratedHistory = hydrateLegacyMessagesSentAt(activeConversation.messages, now);
        const updatedHistory = [...hydratedHistory, userMsg];
        setAiConversations((prev) =>
          prev.map((conv) => (conv.id === convId ? { ...conv, messages: updatedHistory } : conv))
        );
        setInputValue('');
        void runAiReplyTurn(convId, updatedHistory, rawText);
        return;
      }
      if (mode !== 'studio') {
        return;
      }
      recordAction(`Send message (${effectiveActiveCharacter.name})`);
      if (pushMessage(inputValue)) {
        setInputValue('');
      }
    },
    [
      activeConversation.id,
      activeConversation.messages,
      buildAiConfigErrorReport,
      effectiveActiveCharacter.name,
      effectiveAiGlobalConfig.userAvatar,
      effectiveAiGlobalConfig.userAvatarMediaId,
      effectiveAiGlobalConfig.userDisplayName,
      formatActive,
      inputValue,
      isAiMode,
      lang,
      mode,
      pushMessage,
      recordAction,
      runAiReplyTurn,
      showErrorToast,
      t.aiToastBusy,
    ]
  );

  const handleSelectCharacter = useCallback(
    (character: CharacterProfile) => {
      const setter = isAiMode ? setAiConversations : setConversations;
      setter((prev) =>
        updateConversationRoster(
          prev,
          activeConversation.id,
          characters,
          members,
          activeCharacterId,
          (base) => ({
            ...base,
            activeCharacterId: character.id,
          })
        )
      );
      invokeAction(actionsRef.current, 'onCharacterSelect', character);
    },
    [activeCharacterId, activeConversation.id, characters, isAiMode, members]
  );

  const handleSaveCharacter = useCallback(
    (draft: {
      id?: string;
      name: string;
      avatarType: AvatarType;
      customAvatarMediaId?: string;
      applyGlobally?: boolean;
    }) => {
      const now = new Date();
      if (draft.applyGlobally) {
        const mainRes = applyCharacterGlobally(
          conversations,
          draft,
          characters,
          members,
          activeCharacterId,
          now
        );
        if (!mainRes.saved) {
          return;
        }
        const sharedSaved = mainRes.saved;
        const syncedDraft = { ...draft, id: sharedSaved.id };
        const aiRes = applyCharacterGlobally(
          aiConversations,
          syncedDraft,
          characters,
          members,
          activeCharacterId,
          now
        );
        const updateActiveId = (list: Conversation[]) =>
          list.map((conv) =>
            conv.id === activeConversation.id
              ? { ...conv, activeCharacterId: sharedSaved.id }
              : conv
          );
        setConversations(isAiMode ? mainRes.conversations : updateActiveId(mainRes.conversations));
        setAiConversations(isAiMode ? updateActiveId(aiRes.conversations) : aiRes.conversations);
        const topUpsert = upsertCharacter(characters, syncedDraft, now);
        if (topUpsert.saved) {
          setCharacters(topUpsert.characters);
          setMembers((prev) => syncUpsertMemberFromCharacter(prev, topUpsert.saved!));
        }
        invokeAction(actionsRef.current, 'onCharacterSave', sharedSaved);
        showToast(t.toastCharSavedGlobal(sharedSaved.name));
        return;
      }

      const trimmedName = draft.name.trim();
      if (!trimmedName) {
        return;
      }
      const targetId =
        draft.id?.trim() || `char-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`;
      const resolvedDraft = {
        ...draft,
        id: targetId,
        name: trimmedName,
      };
      const savedChar: CharacterProfile = {
        id: targetId,
        name: trimmedName,
        avatarType: draft.avatarType,
        customAvatarMediaId: draft.customAvatarMediaId,
      };
      const setter = isAiMode ? setAiConversations : setConversations;
      setter((prev) =>
        updateConversationRoster(
          prev,
          activeConversation.id,
          characters,
          members,
          activeCharacterId,
          (base) => {
            const res = upsertCharacter(base.characters, resolvedDraft, now);
            if (!res.saved) {
              return base;
            }
            return {
              characters: res.characters,
              members: syncUpsertMemberFromCharacter(base.members, res.saved),
              activeCharacterId: res.saved.id,
            };
          }
        )
      );
      recordAction(`Save member locally: ${savedChar.name}`);
      invokeAction(actionsRef.current, 'onCharacterSave', savedChar);
      showToast(t.toastCharSaved(savedChar.name));
    },
    [
      activeCharacterId,
      activeConversation.id,
      aiConversations,
      characters,
      conversations,
      isAiMode,
      members,
      recordAction,
      showToast,
      t,
    ]
  );

  const openPendingUpload = (file: File | undefined, forcedKind?: FileMediaKind) => {
    if (!file || (mode !== 'studio' && !isAiMode)) {
      return;
    }
    setPendingUpload({ file, forcedKind });
  };

  const handleImageFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    openPendingUpload(file, 'image');
  };

  const handleVideoFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    openPendingUpload(file, 'video');
  };

  const handleAudioFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    openPendingUpload(file, 'audio');
  };

  const handleAnyFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    openPendingUpload(file);
  };

  const handleConfirmFileSend = async (options: {
    file: File;
    filename: string;
    kind: FileMediaKind;
    displayMode: 'card' | 'image';
  }) => {
    if (isAiMode && aiBusyRef.current) {
      showErrorToast(
        t.aiToastBusy,
        buildAiConfigErrorReport({
          code: 'AI_BUSY',
          toastText: t.aiToastBusy,
          whatHappened:
            lang === 'zh'
              ? `尝试发送文件「${options.filename}」时，上一条 AI 请求仍在执行中。`
              : lang === 'ja'
                ? `ファイル「${options.filename}」送信時に別の AI 応答が進行中でした。`
                : `Tried sending "${options.filename}" while an AI response was still in flight.`,
        })
      );
      return;
    }
    const now = new Date();
    let resolvedStamp: { timestamp: string; sentAt: MessageDateTime; dividerBefore?: string };
    if (isAiMode) {
      resolvedStamp = resolveClampedOutgoingTimestamp(activeConversation.messages, undefined, now);
    } else {
      const checked = resolveOutgoingTimestamp(activeConversation.messages, customTime, now);
      if (!checked.ok) {
        const msgText = t.timeEarlierError(checked.minTimestamp);
        showErrorToast(
          msgText,
          createErrorDiagnosticReport({
            category: 'validation',
            title: t.fileModalTitle,
            summary: msgText,
            detail:
              lang === 'zh'
                ? `发送文件的时间不能早于上一条消息（${checked.minTimestamp}）。`
                : lang === 'ja'
                  ? `ファイル送信時刻は直前のメッセージ（${checked.minTimestamp}）より前にできません。`
                  : `File send timestamp cannot precede the previous message (${checked.minTimestamp}).`,
            technicalMessage: `CUSTOM_TIME_EARLIER_THAN_PREV (file=${options.filename}, min=${checked.minTimestamp})`,
            whatHappened:
              lang === 'zh'
                ? `确认发送文件「${options.filename}」时因自定义时间早于上一条消息而被阻止。`
                : lang === 'ja'
                  ? `ファイル「${options.filename}」の送信時刻が直前のメッセージより前だったため中断しました。`
                  : `Blocked sending "${options.filename}" due to chronological timestamp validation.`,
            uiLanguage: lang,
            code: 'TIME_ORDER_INVALID',
            contextItems: [
              { label: 'File', value: options.filename, group: 'state' },
              { label: 'Minimum Allowed', value: checked.minTimestamp, group: 'state' },
              ...buildAppSnapshotContext(),
            ],
            recentActions: recentActionsRef.current,
          })
        );
        return;
      }
      resolvedStamp = checked;
    }
    recordAction(`Send local ${options.kind}: ${options.filename}`);
    const mediaId = `${options.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      await saveLocalMediaBlob(mediaId, options.file);
    } catch (err) {
      const rawMessage = err instanceof Error ? `${err.name}: ${err.message}\n${err.stack ?? ''}` : String(err);
      const summary =
        lang === 'zh'
          ? `本地文件保存失败（${options.filename}）：${err instanceof Error ? err.message : '存储异常'}`
          : lang === 'ja'
            ? `ファイルの保存に失敗（${options.filename}）：${err instanceof Error ? err.message : '保存エラー'}`
            : `Failed saving file "${options.filename}": ${err instanceof Error ? err.message : 'Storage error'}`;
      showErrorToast(
        summary,
        createErrorDiagnosticReport({
          category: 'storage',
          title: t.fileModalTitle,
          summary,
          detail:
            lang === 'zh'
              ? '写入浏览器 IndexedDB 失败（配额已满、无痕模式或文件过大）。'
              : lang === 'ja'
                ? 'IndexedDB への書き込みに失敗しました（容量不足やシークレットモード制限）。'
                : 'Unable to store the file in browser IndexedDB.',
          technicalMessage: rawMessage,
          whatHappened:
            lang === 'zh'
              ? `发送本地媒体「${options.filename}」（${options.file.size} bytes）写入 IndexedDB 失败。`
              : lang === 'ja'
                ? `「${options.filename}」(${options.file.size} bytes) の IndexedDB 保存に失敗しました。`
                : `Failed writing "${options.filename}" (${options.file.size} bytes) to IndexedDB.`,
          uiLanguage: lang,
          code: 'MEDIA_SAVE_FAILED',
          contextItems: [
            { label: 'File Name', value: options.filename, group: 'storage' },
            { label: 'Media Kind', value: options.kind, group: 'storage' },
            { label: 'File Size', value: `${options.file.size} bytes`, group: 'storage' },
            { label: 'MIME Type', value: options.file.type || '(unknown)', group: 'storage' },
            ...buildAppSnapshotContext(),
          ],
          recentActions: recentActionsRef.current,
          suggestions:
            lang === 'zh'
              ? [
                  '检查剩余存储空间或更换较小体积的媒体文件。',
                  '无痕/隐私模式下可能禁止 IndexedDB 持久化。',
                ]
              : lang === 'ja'
                ? [
                    '空き容量を確認するか、小さいファイルでお試しください。',
                    'シークレットモードの保存制限を確認してください。',
                  ]
                : [
                    'Check free storage space or use a smaller file.',
                    'Private/Incognito tabs may block IndexedDB writes.',
                  ],
        })
      );
      return;
    }
    let textPreview: string | undefined;
    if (options.kind === 'text') {
      const rawText = await options.file.text().catch(() => '');
      const sliced = rawText.slice(0, 4000).trim();
      if (sliced) {
        textPreview = sliced;
      }
    }
    const meta = formatNightcordFileMeta(options.file.size, options.filename, options.kind);
    const sender: CharacterProfile = isAiMode
      ? {
          id: '__user__',
          name: effectiveAiGlobalConfig.userDisplayName.trim() || 'あなた',
          avatarType: effectiveAiGlobalConfig.userAvatar || 'k',
          customAvatarMediaId: effectiveAiGlobalConfig.userAvatarMediaId,
        }
      : effectiveActiveCharacter;
    const caption = inputValue;
    const msg = createFileMessage(
      {
        mediaId,
        kind: options.kind,
        filename: options.filename,
        sizeLabel: meta.sizeLabel,
        fileType: meta.fileType,
        displayMode: options.kind === 'image' ? options.displayMode : 'card',
        ...(textPreview ? { textPreview } : {}),
      },
      sender,
      caption,
      now,
      {
        timestamp: resolvedStamp.timestamp,
        sentAt: resolvedStamp.sentAt,
        dividerBefore: resolvedStamp.dividerBefore,
        isBold: formatActive || undefined,
      }
    );
    const baseHistory = isAiMode
      ? hydrateLegacyMessagesSentAt(activeConversation.messages, now)
      : activeConversation.messages;
    const updatedHistory = [...baseHistory, msg];
    appendMessageToActive(msg);
    setInputValue('');
    setPendingUpload(null);
    invokeAction(actionsRef.current, 'onSendMessage', msg.text ?? '', msg);
    showToast(t.toastFileSaved);
    if (isAiMode) {
      companionCarrySecRef.current = 0;
      void runAiReplyTurn(
        activeConversation.id,
        updatedHistory,
        `${caption} ${options.filename}`.trim()
      );
    }
  };

  const handleMentionCharacter = useCallback(
    (name: string) => {
      if (mode !== 'studio' && !isAiMode) {
        return;
      }
      setInputValue((prev) => appendInputToken(prev, `@${name} `));
      invokeAction(actionsRef.current, 'onMentionClick');
    },
    [isAiMode, mode]
  );

  const handleFormatClick = useCallback(() => {
    if (mode !== 'studio' && !isAiMode) {
      return;
    }
    setFormatActive((prev) => {
      const next = !prev;
      invokeAction(actionsRef.current, 'onFormatClick', next);
      showToast(next ? t.toastBoldOn : t.toastBoldOff);
      return next;
    });
  }, [isAiMode, mode, showToast, t.toastBoldOff, t.toastBoldOn]);

  const handleEmojiClick = useCallback(() => {
    if (mode !== 'studio' && !isAiMode) {
      return;
    }
    setInputValue((prev) => appendInputToken(prev, '♪'));
    invokeAction(actionsRef.current, 'onEmojiClick');
  }, [isAiMode, mode]);

  const handleAttachClick = useCallback(() => {
    if (mode !== 'studio' && !isAiMode) {
      return;
    }
    invokeAction(actionsRef.current, 'onAttachClick');
    anyFileInputRef.current?.click();
  }, [isAiMode, mode]);

  if (activeView === 'admin') {
    return <AdminSubpage lang={lang} onSelectLanguage={setLang} />;
  }

  if (activeView === 'stage') {
    return <NightcordStageSubpage lang={lang} onBack={handleCloseStagePage} />;
  }

  return (
    <div
      className="fixed inset-x-0 top-0 flex w-full flex-col overflow-hidden bg-[#51476A] shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
      style={{
        height: 'var(--nc-app-height, 100dvh)',
        top: 'var(--nc-app-offset-top, 0px)',
      }}
    >
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        onChange={handleImageFileChange}
        className="hidden"
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/mp4,video/*"
        onChange={handleVideoFileChange}
        className="hidden"
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/mpeg,.mp3,audio/*"
        onChange={handleAudioFileChange}
        className="hidden"
      />
      <input
        ref={anyFileInputRef}
        type="file"
        accept="image/*,video/mp4,video/*,audio/mpeg,.mp3,audio/*,.txt,.md,text/plain"
        onChange={handleAnyFileChange}
        className="hidden"
      />
      <input
        ref={importInputRef}
        type="file"
        accept=".zip,.json,application/zip,application/x-zip-compressed,application/json"
        onChange={handleImportFileChange}
        className="hidden"
      />

      <div className="flex h-[28px] min-h-[28px] w-full shrink-0 select-none items-center justify-end border-b border-[#29203B] bg-[#3E365B] px-3.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-action="mode-studio"
            aria-label={isAiMode ? t.aiGlobalModalTitle : 'ロール切替モード'}
            aria-pressed={isAiMode ? aiGlobalModalOpen : mode === 'studio'}
            title={isAiMode ? t.aiGlobalModalTitle : 'ロール切替モード'}
            onClick={handleSwitchStudioMode}
            className="h-[11px] w-[11px] cursor-pointer rounded-full bg-[#45DDFD] transition-transform hover:scale-110 hover:brightness-110"
          />
          <button
            type="button"
            data-action="mode-immersive"
            aria-label={
              isAiMode
                ? aiAutoChatRunning
                  ? t.aiAutoChatHeaderStopBtn
                  : t.aiAutoChatModalTitle
                : '没入モード'
            }
            aria-pressed={isAiMode ? aiAutoChatRunning : mode === 'immersive'}
            title={
              isAiMode
                ? aiAutoChatRunning
                  ? t.aiAutoChatHeaderStopBtn
                  : t.aiAutoChatModalTitle
                : '没入モード'
            }
            onClick={handleSwitchImmersiveMode}
            className={`h-[11px] w-[11px] cursor-pointer rounded-full bg-[#FFDD57] transition-transform hover:scale-110 hover:brightness-110 ${
              isAiMode && aiAutoChatRunning ? 'animate-pulse ring-2 ring-[#FFDD57]/55' : ''
            }`}
          />
          <button
            type="button"
            data-action="window-close"
            aria-label={t.playbackModalTitle}
            aria-pressed={playbackConfig !== null}
            title={t.playbackModalTitle}
            onClick={handlePlaybackTrigger}
            className={`h-[11px] w-[11px] cursor-pointer rounded-full bg-[#FE55A8] transition-transform hover:scale-110 hover:brightness-110 ${
              playbackConfig !== null ? 'animate-pulse ring-2 ring-[#FE55A8]/55' : ''
            }`}
          />
        </div>
      </div>

      {activeView === 'template' ? (
        <UiTemplateSubpage
          lang={lang}
          recentActions={recentActions}
          onSelectLanguage={setLang}
          onBack={handleCloseTemplatePage}
          onNotify={showToast}
          onError={showErrorToast}
        />
      ) : activeView === 'downloads' ? (
        <SoftwareDownloadPage
          lang={lang}
          recentActions={recentActions}
          onSelectLanguage={setLang}
          onBack={handleCloseDownloadsPage}
          onNotify={showToast}
          onError={showErrorToast}
          onInspectErrorReport={setActiveErrorReport}
        />
      ) : (
        <div className="relative flex min-h-0 flex-1">
        <Sidebar
          lang={lang}
          mode={mode}
          aiMode={isAiMode}
          aiReadyMemberIds={aiReadyMemberIds}
          conversations={displayedConversations}
          activeConversationId={activeConversation.id}
          activeChannelTitle={activeConversation.title}
          voiceExpanded={effectiveVoiceExpanded}
          offlineExpanded={effectiveOfflineExpanded}
          members={displayedMembers}
          mobileOpen={mobileSidebarOpen}
          serverMenuOpen={serverMenuOpen}
          suggestedStatusTime={suggestedStatusTime}
          activeStatusEvents={activeConversation.statusEvents ?? []}
          recentActions={recentActions}
          onSelectLanguage={setLang}
          onCloseMobile={handleCloseMobileSidebar}
          onToggleServerMenu={handleToggleServerMenu}
          onCloseServerMenu={handleCloseServerMenu}
          onSelectConversation={handleSelectConversation}
          onCreateConversation={handleCreateConversation}
          onDeleteConversation={handleDeleteConversation}
          onChannelSelect={handleChannelSelect}
          onVoiceToggle={handleVoiceToggle}
          onOfflineToggle={handleOfflineToggle}
          onMicToggle={handleMicToggle}
          onSetMemberStatus={handleSetMemberStatus}
          onScheduleMemberStatus={handleScheduleMemberStatus}
          onDeleteStatusEvent={handleDeleteStatusEvent}
          canRemoveCharacter={effectiveCharacters.length > 1 && effectiveMembers.length > 1}
          onRemoveCharacter={handleRemoveCharacter}
          onRemoveCharacterGlobally={handleRemoveCharacterGlobally}
          onOpenEditMember={handleOpenEditMemberModal}
          onExportData={handleExportData}
          onTriggerImportData={handleTriggerImportData}
          onRequestClearCache={handleRequestClearCache}
          onOpenTutorial={handleOpenTutorial}
          onOpenTemplatePage={handleOpenTemplatePage}
          onOpenDownloadsPage={handleOpenDownloadsPage}
          onOpenStageMode={handleOpenStageMode}
          onOpenPrivacy={handleOpenPrivacy}
          onOpenAiMode={handleOpenAiMode}
          onExitAiMode={handleExitAiMode}
          onCopyAiToMain={handleCopyAiToMain}
          onOpenMemberAiSettings={handleOpenMemberAiSettings}
          onOpenAiGlobalSettings={handleOpenAiGlobalSettings}
          onOpenAiUsage={handleOpenAiUsage}
          aiSessionRequestCount={aiUsageState.session.requestCount}
          onInspectErrorReport={setActiveErrorReport}
        />
        <ChatArea
          lang={lang}
          channelTitle={activeConversation.title}
          mode={mode}
          aiMode={isAiMode}
          aiGeneratingName={aiGeneratingName}
          messages={displayedMessages}
          isPlaying={playbackConfig !== null}
          animatedFromIndex={playbackConfig ? playbackConfig.startIndex : null}
          characters={effectiveCharacters}
          activeCharacter={effectiveActiveCharacter}
          inputValue={inputValue}
          formatActive={formatActive}
          recentActions={recentActions}
          onOpenSidebar={handleOpenMobileSidebar}
          onInputChange={setInputValue}
          onSubmitMessage={handleSubmitMessage}
          onChatHeaderClick={handleChatHeaderClick}
          onMessageClick={handleMessageClick}
          onDeleteMessage={handleDeleteMessage}
          onEditMessage={handleEditMessage}
          onCopyMessage={handleCopyMessage}
          onRegenerateMessage={handleRegenerateMessage}
          onStopAi={handleStopAiGeneration}
          onAvatarClick={handleAvatarClick}
          onFileDownload={handleFileDownload}
          onMentionCharacter={handleMentionCharacter}
          onFormatClick={handleFormatClick}
          onEmojiClick={handleEmojiClick}
          onAttachClick={handleAttachClick}
          onSelectCharacter={handleSelectCharacter}
          onSaveCharacter={handleSaveCharacter}
          onTriggerImageUpload={handleTriggerImageUpload}
          onTriggerVideoUpload={handleTriggerVideoUpload}
          onTriggerAudioUpload={handleTriggerAudioUpload}
          customTime={customTime}
          lastMessageDateTime={lastMessageDateTime}
          onChangeCustomTime={setCustomTime}
          onSyncCustomTimeNow={handleSyncCustomTimeNow}
          onSwitchImmersiveMode={handleSwitchImmersiveMode}
          onInspectErrorReport={setActiveErrorReport}
        />
        </div>
      )}

      <PlaybackSetupModal
        open={playbackModalOpen}
        lang={lang}
        messages={activeConversation.messages}
        statusEvents={activeConversation.statusEvents ?? []}
        members={effectiveMembers}
        onDeleteStatusEvent={handleDeleteStatusEvent}
        onClearStatusEvents={handleClearStatusEvents}
        onCancel={() => setPlaybackModalOpen(false)}
        onStart={handleStartPlayback}
        onOpenVideoExport={(cfg) => {
          setPlaybackModalOpen(false);
          setVideoExportConfig(cfg);
        }}
      />

      <VideoExportModal
        lang={lang}
        playbackConfig={videoExportConfig}
        conversation={activeConversation}
        messages={activeConversation.messages}
        statusEvents={activeConversation.statusEvents ?? []}
        members={effectiveMembers}
        characters={effectiveCharacters}
        activeCharacter={effectiveActiveCharacter}
        suggestedStatusTime={suggestedStatusTime}
        initialVoiceExpanded={effectiveVoiceExpanded}
        initialOfflineExpanded={effectiveOfflineExpanded}
        onClose={() => setVideoExportConfig(null)}
        onNotify={showToast}
      />

      <ImageSendModal
        file={pendingUpload?.file ?? null}
        forcedKind={pendingUpload?.forcedKind}
        lang={lang}
        onCancel={() => setPendingUpload(null)}
        onConfirm={handleConfirmFileSend}
      />

      <ClearCacheModal
        open={clearCacheOpen}
        lang={lang}
        onCancel={() => setClearCacheOpen(false)}
        onConfirmClear={handleConfirmClearCache}
      />

      <OnboardingModal
        open={showOnboarding}
        lang={lang}
        onSelectLanguage={setLang}
        onComplete={handleCompleteOnboarding}
        onOpenPrivacy={handleOpenPrivacy}
      />

      <AiOnboardingModal
        open={showAiOnboarding}
        lang={lang}
        onComplete={handleCompleteAiOnboarding}
        onOpenGlobalSettings={() => setAiGlobalModalOpen(true)}
        onOpenPrivacy={handleOpenPrivacy}
      />

      <CharacterAiModal
        lang={lang}
        open={aiCharModalTarget !== null}
        conversationTitle={aiActiveConversation.title}
        character={aiCharModalTarget}
        isOnline={
          aiCharModalTarget ? isMemberOnlineForAi(aiCharModalTarget.id, effectiveMembers) : true
        }
        initialConfig={
          aiCharModalTarget
            ? getAiCharacterConfig(effectiveAiCharacterConfigs, aiCharModalTarget.id)
            : getAiCharacterConfig(effectiveAiCharacterConfigs, '')
        }
        globalConfig={effectiveAiGlobalConfig}
        recentActions={recentActions}
        onClose={() => setAiCharModalTargetId(null)}
        onUsageRecord={handleRecordAiUsage}
        onInspectErrorReport={setActiveErrorReport}
        onSave={(charId, nextCfg) => {
          const targetConvId = aiActiveConversation.id;
          setAiConversations((prev) =>
            prev.map((conv) =>
              conv.id === targetConvId
                ? {
                    ...conv,
                    aiCharacterConfigs: {
                      ...resolveConversationAiConfigs(conv, aiCharacterConfigs, aiGlobalConfig)
                        .aiCharacterConfigs,
                      [charId]: { ...nextCfg },
                    },
                  }
                : conv
            )
          );
          const charName = effectiveCharacters.find((c) => c.id === charId)?.name ?? charId;
          showToast(t.toastAiCharSaved(charName));
        }}
      />

      <AiGlobalSettingsModal
        lang={lang}
        open={aiGlobalModalOpen}
        conversationTitle={aiActiveConversation.title}
        aiConversationsCount={aiConversations.length}
        globalConfig={effectiveAiGlobalConfig}
        characters={effectiveCharacters}
        members={effectiveMembers}
        characterConfigs={effectiveAiCharacterConfigs}
        recentActions={recentActions}
        onClose={() => setAiGlobalModalOpen(false)}
        onExportAiTranscript={handleExportAiTranscript}
        onUsageRecord={handleRecordAiUsage}
        onOpenUsageModal={() => setAiUsageModalOpen(true)}
        onInspectErrorReport={setActiveErrorReport}
        onOpenAddMember={handleOpenAddMemberModal}
        onOpenEditMember={(char) => setCharEditorTarget({ kind: 'edit', character: char })}
        onRemoveMember={(char) => {
          const matchedMember = effectiveMembers.find((m) => m.id === char.id) ?? {
            id: char.id,
            name: char.name,
            avatar: char.avatarType,
            customAvatarMediaId: char.customAvatarMediaId,
            muted: false,
            online: true,
            status: 'online',
          };
          handleRemoveCharacter(matchedMember);
        }}
        onSave={(nextGlobal, nextCharConfigs) => {
          const targetConvId = aiActiveConversation.id;
          setAiConversations((prev) =>
            prev.map((conv) =>
              conv.id === targetConvId
                ? {
                    ...conv,
                    aiGlobalConfig: { ...nextGlobal },
                    aiCharacterConfigs: cloneAiCharacterConfigsMap(nextCharConfigs),
                    messages: conv.messages.map((m) =>
                      m.memberId === '__user__'
                        ? {
                            ...m,
                            username: nextGlobal.userDisplayName || 'あなた',
                            avatar: nextGlobal.userAvatar || 'k',
                            customAvatarMediaId: nextGlobal.userAvatarMediaId,
                          }
                        : m
                    ),
                  }
                : conv
            )
          );
          showToast(t.toastAiGlobalSaved);
        }}
        onApplyConfigToAllAiChats={(nextGlobal, nextCharConfigs) => {
          setAiGlobalConfig({ ...nextGlobal });
          setAiCharacterConfigs(cloneAiCharacterConfigsMap(nextCharConfigs));
          setAiConversations((prev) =>
            prev.map((conv) => ({
              ...conv,
              aiGlobalConfig: { ...nextGlobal },
              aiCharacterConfigs: cloneAiCharacterConfigsMap(nextCharConfigs),
              messages: conv.messages.map((m) =>
                m.memberId === '__user__'
                  ? {
                      ...m,
                      username: nextGlobal.userDisplayName || 'あなた',
                      avatar: nextGlobal.userAvatar || 'k',
                      customAvatarMediaId: nextGlobal.userAvatarMediaId,
                    }
                  : m
              ),
            }))
          );
          showToast(t.toastAiGlobalCopiedAll(aiConversations.length));
        }}
      />

      <AiUsageModal
        open={aiUsageModalOpen}
        lang={lang}
        usageState={aiUsageState}
        onClose={() => setAiUsageModalOpen(false)}
        onResetSession={handleResetAiSessionUsage}
      />

      <AiAutoChatModal
        open={aiAutoChatOpen}
        lang={lang}
        initialConfig={aiAutoChatConfig}
        readyCount={aiReadyMemberIds.size}
        totalCount={effectiveCharacters.length}
        onClose={() => setAiAutoChatOpen(false)}
        onStart={handleStartAiAutoChat}
      />

      <CopyAiToMainModal
        open={pendingCopyAiToMain !== null}
        lang={lang}
        suggestedTitle={pendingCopyAiToMain?.suggestedTitle ?? ''}
        messageCount={pendingCopyAiToMain?.messages.length ?? 0}
        onCancel={() => setPendingCopyAiToMain(null)}
        onConfirm={handleConfirmCopyAiToMain}
      />

      <CharacterEditorModal
        lang={lang}
        target={charEditorTarget}
        conversationTitle={activeConversation.title}
        recentActions={recentActions}
        onClose={() => setCharEditorTarget(null)}
        onInspectErrorReport={setActiveErrorReport}
        onSave={handleSaveCharacter}
      />

      <PrivacyModal
        open={privacyModalOpen}
        lang={lang}
        onClose={() => setPrivacyModalOpen(false)}
      />

      <div
        data-testid="app-toast"
        role={toastState?.kind === 'error' ? 'alert' : 'status'}
        aria-live={toastState?.kind === 'error' ? 'assertive' : 'polite'}
        onMouseEnter={() => {
          toastHoverPausedRef.current = true;
          if (toastTimerRef.current !== null) {
            window.clearTimeout(toastTimerRef.current);
            toastTimerRef.current = null;
          }
        }}
        onMouseLeave={() => {
          toastHoverPausedRef.current = false;
          if (toastStateRef.current) {
            scheduleToastDismiss(toastStateRef.current.kind === 'error' ? 7000 : 2200);
          }
        }}
        className={`fixed right-3 ${
          mode === 'studio' && !isAiMode && playbackConfig === null ? 'top-[86px]' : 'top-[38px]'
        } z-[65] flex max-w-[calc(100vw-24px)] flex-wrap items-center gap-2 rounded-lg border px-3.5 py-2 text-[12.5px] text-[#EFEBF5] shadow-[0_8px_24px_rgba(0,0,0,0.48)] transition-all duration-200 sm:right-6 sm:max-w-[540px] ${
          toastState?.kind === 'error'
            ? 'border-[#FE55A8] bg-[#29203B]'
            : 'border-[#6B6483] bg-[#29203B]'
        } ${
          toastState
            ? 'pointer-events-auto translate-y-0 opacity-100'
            : 'pointer-events-none -translate-y-2 opacity-0'
        }`}
      >
        {toastState?.kind === 'error' ? (
          <span className="h-2 w-2 shrink-0 rounded-full bg-[#FE55A8]" aria-hidden="true" />
        ) : (
          <WorkChannelIcon size={15} />
        )}
        <span className="min-w-0 flex-1 leading-[1.45] [overflow-wrap:anywhere] text-[#EFEBF5]">
          {toastState?.text ?? ''}
        </span>
        {toastState?.kind === 'error' && toastState.report && (
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              data-action="toast-error-details"
              onClick={() => setActiveErrorReport(toastState.report ?? null)}
              className="cursor-pointer rounded-[5px] border border-[#FE55A8]/70 bg-[#51476A] px-2.5 py-1 text-[11px] font-semibold text-[#FF9BC9] transition-colors hover:bg-[#6B6483] hover:text-white"
            >
              {t.errorDetailsBtn}
            </button>
            <button
              type="button"
              data-action="toast-close"
              onClick={dismissToast}
              className="cursor-pointer rounded-[5px] border border-[#6B6483] bg-[#3E365B] px-2 py-1 text-[11px] font-medium text-[#C5BED4] transition-colors hover:bg-[#51476A] hover:text-white"
            >
              {t.closeModal}
            </button>
          </div>
        )}
      </div>

      <ErrorDiagnosticsModal
        report={activeErrorReport}
        lang={lang}
        onClose={() => setActiveErrorReport(null)}
      />
    </div>
  );
}
