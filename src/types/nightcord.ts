export type AvatarType = 'k' | 'k-pink' | 'yuki' | 'enanan' | 'amia';

export type AppMode = 'immersive' | 'studio';

export type UiLanguage = 'ja' | 'zh' | 'en';

export interface CharacterProfile {
  id: string;
  name: string;
  avatarType: AvatarType;
  customAvatarMediaId?: string;
}

export type MemberPresenceStatus = 'online' | 'voice' | 'offline';

export interface VoiceMember {
  id: string;
  name: string;
  avatar: AvatarType;
  customAvatarMediaId?: string;
  muted: boolean;
  online: boolean;
  status: MemberPresenceStatus;
}

export interface MemberStatusEvent {
  id: string;
  memberId: string;
  status: MemberPresenceStatus;
  sentAt: MessageDateTime;
}

export interface ChatAttachment {
  id: string;
  filename: string;
  sizeLabel: string;
  fileType: string;
}

export type FileMediaKind = 'image' | 'video' | 'audio' | 'text';

export interface MessageDateTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

export interface ChatFileMedia {
  mediaId: string;
  filename: string;
  sizeLabel: string;
  fileType: string;
  kind: FileMediaKind;
  displayMode?: 'card' | 'image';
  textPreview?: string;
  mediaPrompt?: string;
}

export interface ChatImageMedia {
  mediaId: string;
  filename: string;
  sizeLabel: string;
  fileType: string;
  displayMode: 'card' | 'image';
}

export interface ChatVoiceMedia {
  mediaId: string;
  durationSec: number;
  filename: string;
}

export interface ChatMessage {
  id: string;
  memberId: string;
  username: string;
  avatar: AvatarType;
  customAvatarMediaId?: string;
  timestamp: string;
  sentAt?: MessageDateTime;
  text?: string;
  isBold?: boolean;
  attachments?: ChatAttachment[];
  imageMedia?: ChatImageMedia;
  voiceMedia?: ChatVoiceMedia;
  fileMedia?: ChatFileMedia;
  topClipped?: boolean;
  dividerBefore?: string;
}

export type PlaybackPacingMode = 'timeline' | 'even';

export type PlaybackTimelineSubMode = 'exact' | 'proportional';

export interface PlaybackConfig {
  pacingMode: PlaybackPacingMode;
  timelineSubMode: PlaybackTimelineSubMode;
  timelineScale: number;
  evenIntervalSec: number;
  startIndex: number;
  anchorToToday: boolean;
  includeStatusEvents: boolean;
}

export interface CustomMessageTime {
  enabled: boolean;
  year: number;
  month: number;
  day: number;
  time: string;
}

export type AiProtocol = 'openai' | 'deepseek' | 'gemini' | 'anthropic';

export type AiTimeMode = 'realtime' | 'ai_inferred';

export type AiTimeFrequency = 'high' | 'somewhat_high' | 'balanced' | 'somewhat_low' | 'low';

export type AiOutputLanguage = 'auto' | 'zh-CN' | 'zh-TW' | 'en' | 'ja';

export type AiReplyLength = 'short' | 'normal' | 'detailed';

export type AiFileFrequency = 'off' | 'low' | 'normal' | 'high' | 'frequent';

export type AiMediaKind = 'image' | 'music' | 'video';

export type AiMediaProtocol =
  | 'openai_images'
  | 'gemini_imagen'
  | 'siliconflow_image'
  | 'suno_music'
  | 'gemini_lyria'
  | 'openai_tts'
  | 'openai_video'
  | 'gemini_veo'
  | 'siliconflow_video'
  | 'custom_json';

export interface AiMediaEndpointConfig {
  enabled: boolean;
  reuseChatApi?: boolean;
  presetId: string;
  protocol: AiMediaProtocol;
  baseUrl: string;
  apiKey: string;
  model: string;
  voice?: string;
  displayMode?: 'image' | 'card';
}

export interface AiTextFileConfig {
  enabled?: boolean;
  mode: 'chat_api' | 'custom';
  protocol: AiProtocol;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface AiCharacterConfig {
  protocol: AiProtocol;
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  temperature?: number;
}

export interface AiGlobalConfig {
  useGlobalApi: boolean;
  protocol: AiProtocol;
  baseUrl: string;
  apiKey: string;
  model: string;
  aiFollowUpEnabled: boolean;
  aiFollowUpProbability: number;
  userDisplayName: string;
  userAvatar: AvatarType;
  userAvatarMediaId?: string;
  userPersona: string;
  worldviewPrompt: string;
  timeMode: AiTimeMode;
  timeFrequency: AiTimeFrequency;
  outputLanguage: AiOutputLanguage;
  replyLength: AiReplyLength;
  detailedMaxChars: number;
  fileFrequency: AiFileFrequency;
  imageGenConfig: AiMediaEndpointConfig;
  musicGenConfig: AiMediaEndpointConfig;
  videoGenConfig: AiMediaEndpointConfig;
  textFileConfig: AiTextFileConfig;
  temperature: number;
  webSearchEnabled: boolean;
  thinkingEnabled: boolean;
}

export type AiAutoChatMode = 'standard' | 'companion';

export interface AiAutoChatConfig {
  mode: AiAutoChatMode;
  randomPresence: boolean;
  intervalSec: number;
  companionMinSec: number;
  companionMaxSec: number;
}

export type AiUsagePurpose =
  | 'chat'
  | 'follow_up'
  | 'auto_chat'
  | 'continue'
  | 'regenerate'
  | 'time_analysis'
  | 'media_gen'
  | 'text_file'
  | 'test';

export interface AiUsageRecord {
  id: string;
  timestampIso: string;
  protocol: AiProtocol;
  model: string;
  characterId: string;
  characterName: string;
  purpose: AiUsagePurpose;
  status: 'ok' | 'error';
  usageKnown: boolean;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  thinkingTokens: number | null;
  cachedTokens: number | null;
  extraTokens?: Record<string, number>;
  latencyMs?: number;
}

export interface AiUsageTotals {
  requestCount: number;
  knownUsageRequestCount: number;
  unknownUsageRequestCount: number;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  thinkingTokens: number | null;
  cachedTokens: number | null;
  extraTokens: Record<string, number>;
}

export interface AiUsageState {
  session: AiUsageTotals;
  sessionRecords: AiUsageRecord[];
  history: AiUsageTotals;
  historyRecords: AiUsageRecord[];
}

export interface NightcordBackupMediaEntry {
  mimeType: string;
  dataBase64: string;
}

export interface NightcordBackupManifestEntry {
  path: string;
  mimeType: string;
  filename?: string;
}

export interface NightcordBackupPayload {
  version: 1;
  exportedAt: string;
  lang?: UiLanguage;
  conversations: Conversation[];
  aiConversations?: Conversation[];
  characters: CharacterProfile[];
  members?: VoiceMember[];
  activeConversationId?: string;
  activeAiConversationId?: string;
  activeCharacterId?: string;
  aiCharacterConfigs?: Record<string, AiCharacterConfig>;
  aiGlobalConfig?: AiGlobalConfig;
  media: Record<string, NightcordBackupMediaEntry>;
  mediaManifest?: Record<string, NightcordBackupManifestEntry>;
}

export interface Conversation {
  id: string;
  title: string;
  isTemplate?: boolean;
  messages: ChatMessage[];
  statusEvents?: MemberStatusEvent[];
  characters?: CharacterProfile[];
  members?: VoiceMember[];
  activeCharacterId?: string;
  aiCharacterConfigs?: Record<string, AiCharacterConfig>;
  aiGlobalConfig?: AiGlobalConfig;
}

export interface NightcordActions {
  onWindowMinimize?: () => void;
  onWindowMaximize?: () => void;
  onWindowClose?: () => void;
  onModeChange?: (mode: AppMode) => void;
  onServerMenuClick?: () => void;
  onConversationSelect?: (conversationId: string) => void;
  onConversationCreate?: (conversation: Conversation) => void;
  onCharacterSelect?: (character: CharacterProfile) => void;
  onCharacterSave?: (character: CharacterProfile) => void;
  onChannelSelect?: (channelId: string) => void;
  onVoiceCategoryToggle?: (expanded: boolean) => void;
  onOfflineCategoryToggle?: (expanded: boolean) => void;
  onMemberClick?: (member: VoiceMember) => void;
  onMicToggle?: (member: VoiceMember, nextMuted: boolean) => void;
  onChatHeaderClick?: (channelId: string) => void;
  onMessageClick?: (message: ChatMessage) => void;
  onAvatarClick?: (memberId: string, username: string) => void;
  onFileDownload?: (file: ChatAttachment) => void;
  onSendMessage?: (text: string, message: ChatMessage) => void;
  onMentionClick?: () => void;
  onFormatClick?: (nextFormatted: boolean) => void;
  onEmojiClick?: () => void;
  onAttachClick?: () => void;
  onSidebarToggle?: (open: boolean) => void;
}

export interface NightcordBridgeApi {
  registerActions: (actions: Partial<NightcordActions>) => void;
  getActions: () => Partial<NightcordActions>;
  sendMessage?: (text: string) => void;
  notify?: (text: string) => void;
}

export type ErrorCategory =
  | 'ai_api'
  | 'network'
  | 'config'
  | 'import_export'
  | 'media'
  | 'storage'
  | 'validation'
  | 'admin'
  | 'runtime';

export interface ErrorContextItem {
  label: string;
  value: string;
  group?: 'request' | 'state' | 'storage' | 'runtime';
}

export interface DeviceEnvironmentInfo {
  os: string;
  browser: string;
  viewport: string;
  visualViewport: string;
  outerViewport: string;
  screen: string;
  availScreen: string;
  pixelRatio: string;
  orientation: string;
  touchSupport: string;
  pointerEnv: string;
  displayMode: string;
  hardware: string;
  online: string;
  connection: string;
  securityAndVisibility: string;
  uiLanguage: string;
  browserLanguage: string;
  timezone: string;
  utcOffset: string;
  origin: string;
  currentRoute: string;
  referrer: string;
  capabilities: string;
  jsHeap: string;
  uptime: string;
  storageSync: string;
  userAgent: string;
}

export interface ErrorDiagnosticReport {
  id: string;
  category: ErrorCategory;
  title: string;
  summary: string;
  detail: string;
  technicalMessage: string;
  code?: string;
  httpStatus?: number;
  occurredAt: string;
  whatHappened: string;
  contextItems: ErrorContextItem[];
  recentActions: string[];
  suggestions: string[];
  deviceInfo: DeviceEnvironmentInfo;
}

declare global {
  interface Window {
    NightcordBridge?: NightcordBridgeApi;
  }
}
