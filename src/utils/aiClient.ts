import type {
  AiAutoChatConfig,
  AiCharacterConfig,
  AiFileFrequency,
  AiGlobalConfig,
  AiMediaEndpointConfig,
  AiMediaKind,
  AiMediaProtocol,
  AiOutputLanguage,
  AiProtocol,
  AiReplyLength,
  AiTextFileConfig,
  AiTimeFrequency,
  AiTimeMode,
  AiUsagePurpose,
  AiUsageRecord,
  AiUsageState,
  AiUsageTotals,
  AvatarType,
  CharacterProfile,
  ChatFileMedia,
  ChatMessage,
  Conversation,
  FileMediaKind,
  MemberPresenceStatus,
  MessageDateTime,
  UiLanguage,
  VoiceMember,
} from '../types/nightcord';
import {
  advanceMessageDateTimeByMinutes,
  dateTimeToEpochMinutes,
  dateToMessageDateTime,
  detectFileMediaKind,
  extractFileType,
  formatDateTimeBadge,
  formatNightcordFileMeta,
  getDaysInMonth,
  getLastMessageDateTime,
  getMessageDateTime,
  setMemberPresenceStatus,
  toggleMemberMute,
} from './nightcordState';
import {
  extractProviderHttpErrorDetail,
  sanitizeUrlForDiagnostics,
} from './errorDiagnostics';

export type AiRequestStage =
  | AiUsagePurpose
  | 'fetch_models'
  | 'test_connection';

export interface AiRequestErrorDetails {
  code?: string;
  httpStatus?: number;
  statusText?: string;
  method?: string;
  contentType?: string;
  responseHeaders?: Record<string, string>;
  latencyMs?: number;
  requestSummary?: string;
  providerType?: string;
  providerCode?: string;
  rawBody?: string;
  endpointUrl?: string;
  protocol?: AiProtocol;
  model?: string;
  stage?: AiRequestStage;
}

export class AiRequestError extends Error {
  readonly code?: string;
  readonly httpStatus?: number;
  readonly statusText?: string;
  readonly method?: string;
  readonly contentType?: string;
  readonly responseHeaders?: Record<string, string>;
  readonly latencyMs?: number;
  readonly requestSummary?: string;
  readonly providerType?: string;
  readonly providerCode?: string;
  readonly rawBody?: string;
  readonly endpointUrl?: string;
  readonly protocol?: AiProtocol;
  readonly model?: string;
  readonly stage?: AiRequestStage;

  constructor(message: string, details: AiRequestErrorDetails = {}) {
    super(message);
    this.name = 'AiRequestError';
    this.code = details.code;
    this.httpStatus = details.httpStatus;
    this.statusText = details.statusText;
    this.method = details.method;
    this.contentType = details.contentType;
    this.responseHeaders = details.responseHeaders;
    this.latencyMs = details.latencyMs;
    this.requestSummary = details.requestSummary;
    this.providerType = details.providerType;
    this.providerCode = details.providerCode;
    this.rawBody = details.rawBody;
    this.endpointUrl = details.endpointUrl ? sanitizeUrlForDiagnostics(details.endpointUrl) : undefined;
    this.protocol = details.protocol;
    this.model = details.model;
    this.stage = details.stage;
  }
}

const SAFE_RESPONSE_HEADER_NAMES = [
  'cf-ray',
  'x-request-id',
  'request-id',
  'openai-request-id',
  'anthropic-request-id',
  'server',
  'date',
  'content-type',
  'retry-after',
  'x-ratelimit-limit-requests',
  'x-ratelimit-remaining-requests',
  'x-ratelimit-remaining-tokens',
  'x-ratelimit-reset-requests',
] as const;

export function extractSafeResponseHeaders(response?: Response): {
  contentType?: string;
  headers?: Record<string, string>;
} {
  if (!response?.headers) {
    return {};
  }
  const collected: Record<string, string> = {};
  for (const name of SAFE_RESPONSE_HEADER_NAMES) {
    try {
      const val = response.headers.get(name);
      if (val && val.trim()) {
        collected[name] = val.trim();
      }
    } catch {
      // Ignore header read failures
    }
  }
  const contentType = collected['content-type'];
  return {
    contentType,
    headers: Object.keys(collected).length > 0 ? collected : undefined,
  };
}

function buildHttpAiError(params: {
  status: number;
  rawText: string;
  endpointUrl: string;
  protocol: AiProtocol;
  model?: string;
  stage: AiRequestStage;
  response?: Response;
  method?: string;
  latencyMs?: number;
  requestSummary?: string;
}): AiRequestError {
  const parsed = extractProviderHttpErrorDetail(params.rawText);
  const { contentType, headers } = extractSafeResponseHeaders(params.response);
  const suffixParts = [
    parsed.providerCode ? `[${parsed.providerCode}]` : '',
    parsed.message,
  ].filter(Boolean);
  const summarySuffix = suffixParts.join(' ');
  return new AiRequestError(
    `HTTP ${params.status}${summarySuffix ? `: ${summarySuffix}` : ''}`,
    {
      code: `HTTP_${params.status}`,
      httpStatus: params.status,
      statusText: params.response?.statusText || undefined,
      method: params.method,
      contentType,
      responseHeaders: headers,
      latencyMs: params.latencyMs,
      requestSummary: params.requestSummary,
      providerType: parsed.providerType,
      providerCode: parsed.providerCode,
      rawBody: parsed.rawSnippet,
      endpointUrl: params.endpointUrl,
      protocol: params.protocol,
      model: params.model,
      stage: params.stage,
    }
  );
}

export interface AiProtocolMeta {
  id: AiProtocol;
  defaultBaseUrl: string;
  defaultModel: string;
  presetModels: string[];
}

export const AI_PROTOCOL_METAS: Record<AiProtocol, AiProtocolMeta> = {
  openai: {
    id: 'openai',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    presetModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1', 'o4-mini'],
  },
  deepseek: {
    id: 'deepseek',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    presetModels: ['deepseek-chat', 'deepseek-reasoner'],
  },
  gemini: {
    id: 'gemini',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-2.5-flash',
    presetModels: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
  },
  anthropic: {
    id: 'anthropic',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-sonnet-4-20250514',
    presetModels: ['claude-sonnet-4-20250514', 'claude-3-5-haiku-20241022'],
  },
};

export interface AiOfficialProviderPreset {
  id: string;
  label: string;
  protocol: AiProtocol;
  baseUrl: string;
  defaultModel: string;
  models: string[];
}

export const AI_OFFICIAL_PROVIDER_PRESETS: AiOfficialProviderPreset[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    protocol: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1', 'o4-mini', 'gpt-5-mini'],
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    protocol: 'deepseek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner'],
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    protocol: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-2.5-flash',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'],
  },
  {
    id: 'anthropic',
    label: 'Anthropic Claude',
    protocol: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-sonnet-4-20250514',
    models: ['claude-sonnet-4-20250514', 'claude-3-7-sonnet-20250219', 'claude-3-5-haiku-20241022'],
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    protocol: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    models: [
      'openai/gpt-4o-mini',
      'anthropic/claude-sonnet-4',
      'google/gemini-2.5-flash',
      'deepseek/deepseek-chat-v3-0324',
    ],
  },
  {
    id: 'xai',
    label: 'xAI (Grok)',
    protocol: 'openai',
    baseUrl: 'https://api.x.ai/v1',
    defaultModel: 'grok-3-mini',
    models: ['grok-3-mini', 'grok-3', 'grok-2-latest'],
  },
  {
    id: 'moonshot',
    label: 'Moonshot (Kimi)',
    protocol: 'openai',
    baseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'kimi-latest',
    models: ['kimi-latest', 'moonshot-v1-8k', 'moonshot-v1-32k'],
  },
  {
    id: 'zhipu',
    label: '智谱清言 (GLM)',
    protocol: 'openai',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4-flash',
    models: ['glm-4-flash', 'glm-4-plus', 'glm-z1-flash'],
  },
  {
    id: 'qwen',
    label: '通义千问 (Qwen)',
    protocol: 'openai',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    models: ['qwen-plus', 'qwen-turbo', 'qwen-max'],
  },
  {
    id: 'siliconflow',
    label: '硅基流动 (SiliconFlow)',
    protocol: 'openai',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'deepseek-ai/DeepSeek-V3',
    models: [
      'deepseek-ai/DeepSeek-V3',
      'deepseek-ai/DeepSeek-R1',
      'Qwen/Qwen2.5-72B-Instruct',
    ],
  },
  {
    id: 'groq',
    label: 'Groq',
    protocol: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
  },
];

export function getOfficialProviderPresetById(id: string): AiOfficialProviderPreset | undefined {
  return AI_OFFICIAL_PROVIDER_PRESETS.find((preset) => preset.id === id);
}

export function detectOfficialProviderPresetId(protocol: AiProtocol, rawBaseUrl: string): string {
  const normalized = rawBaseUrl.trim().toLowerCase().replace(/\/+$/, '');
  if (!normalized) {
    return AI_OFFICIAL_PROVIDER_PRESETS.find((p) => p.protocol === protocol)?.id ?? 'custom';
  }
  const exact = AI_OFFICIAL_PROVIDER_PRESETS.find(
    (preset) => preset.protocol === protocol && preset.baseUrl.toLowerCase() === normalized
  );
  if (exact) {
    return exact.id;
  }
  const rootMatch = AI_OFFICIAL_PROVIDER_PRESETS.find((preset) => {
    if (preset.protocol !== protocol) {
      return false;
    }
    const presetRoot = preset.baseUrl.toLowerCase().replace(/\/v\d+(?:alpha|beta)?$/i, '');
    return normalized === presetRoot;
  });
  return rootMatch ? rootMatch.id : 'custom';
}

export function getPresetModelsForEndpoint(protocol: AiProtocol, rawBaseUrl: string): string[] {
  const presetId = detectOfficialProviderPresetId(protocol, rawBaseUrl);
  const preset = getOfficialProviderPresetById(presetId);
  if (preset) {
    return [...preset.models];
  }
  return [...AI_PROTOCOL_METAS[protocol].presetModels];
}

export interface AiMediaProviderPreset {
  id: string;
  kind: AiMediaKind;
  label: string;
  protocol: AiMediaProtocol;
  baseUrl: string;
  defaultModel: string;
  models: string[];
  voices?: string[];
}

export const AI_IMAGE_PROVIDER_PRESETS: AiMediaProviderPreset[] = [
  {
    id: 'openai_images',
    kind: 'image',
    label: 'OpenAI Images (GPT Image / DALL·E)',
    protocol: 'openai_images',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-image-1',
    models: ['gpt-image-1', 'dall-e-3', 'dall-e-2'],
  },
  {
    id: 'gemini_imagen',
    kind: 'image',
    label: 'Google Gemini / Imagen',
    protocol: 'gemini_imagen',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-2.5-flash-image',
    models: ['gemini-2.5-flash-image', 'imagen-3.0-generate-002'],
  },
  {
    id: 'siliconflow_image',
    kind: 'image',
    label: '硅基流动 (SiliconFlow FLUX)',
    protocol: 'siliconflow_image',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'black-forest-labs/FLUX.1-schnell',
    models: ['black-forest-labs/FLUX.1-schnell', 'black-forest-labs/FLUX.1-dev', 'Kwai-Kolors/Kolors'],
  },
  {
    id: 'custom_image',
    kind: 'image',
    label: '自定义生图接口 (OpenAI 兼容)',
    protocol: 'openai_images',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-image-1',
    models: ['gpt-image-1', 'dall-e-3'],
  },
];

export const AI_MUSIC_PROVIDER_PRESETS: AiMediaProviderPreset[] = [
  {
    id: 'suno_music',
    kind: 'music',
    label: 'Suno API (音乐生成兼容)',
    protocol: 'suno_music',
    baseUrl: 'https://api.sunoapi.org/api/v1',
    defaultModel: 'chirp-v4',
    models: ['chirp-v4', 'chirp-v3-5', 'V4'],
  },
  {
    id: 'gemini_lyria',
    kind: 'music',
    label: 'Google Lyria / Gemini 音频',
    protocol: 'gemini_lyria',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'lyria-002',
    models: ['lyria-002', 'gemini-2.5-flash-preview-tts'],
  },
  {
    id: 'openai_tts',
    kind: 'music',
    label: 'OpenAI Audio / TTS',
    protocol: 'openai_tts',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'tts-1',
    models: ['tts-1', 'tts-1-hd', 'gpt-4o-mini-tts'],
    voices: ['nova', 'alloy', 'shimmer', 'echo', 'fable', 'onyx'],
  },
  {
    id: 'custom_music',
    kind: 'music',
    label: '自定义音乐 / 音频接口 (JSON)',
    protocol: 'custom_json',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'music-gen',
    models: ['music-gen'],
  },
];

export const AI_VIDEO_PROVIDER_PRESETS: AiMediaProviderPreset[] = [
  {
    id: 'openai_video',
    kind: 'video',
    label: 'OpenAI Sora Videos',
    protocol: 'openai_video',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'sora-2',
    models: ['sora-2', 'sora-2-pro'],
  },
  {
    id: 'gemini_veo',
    kind: 'video',
    label: 'Google Gemini Veo',
    protocol: 'gemini_veo',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'veo-2.0-generate-001',
    models: ['veo-2.0-generate-001', 'veo-3.0-generate-preview'],
  },
  {
    id: 'siliconflow_video',
    kind: 'video',
    label: '硅基流动 (SiliconFlow Wan2.1)',
    protocol: 'siliconflow_video',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Wan-AI/Wan2.1-T2V-14B',
    models: ['Wan-AI/Wan2.1-T2V-14B', 'Wan-AI/Wan2.1-T2V-14B-Turbo'],
  },
  {
    id: 'custom_video',
    kind: 'video',
    label: '自定义视频生成接口 (JSON)',
    protocol: 'custom_json',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'video-gen',
    models: ['video-gen'],
  },
];

export function getMediaPresetsForKind(kind: AiMediaKind): AiMediaProviderPreset[] {
  if (kind === 'image') {
    return AI_IMAGE_PROVIDER_PRESETS;
  }
  if (kind === 'music') {
    return AI_MUSIC_PROVIDER_PRESETS;
  }
  return AI_VIDEO_PROVIDER_PRESETS;
}

export function createDefaultMediaEndpointConfig(kind: AiMediaKind): AiMediaEndpointConfig {
  const first = getMediaPresetsForKind(kind)[0];
  return {
    enabled: false,
    reuseChatApi: kind === 'image',
    presetId: first.id,
    protocol: first.protocol,
    baseUrl: first.baseUrl,
    apiKey: '',
    model: first.defaultModel,
    ...(first.voices?.[0] ? { voice: first.voices[0] } : {}),
    ...(kind === 'image' ? { displayMode: 'image' as const } : {}),
  };
}

export function createDefaultTextFileConfig(): AiTextFileConfig {
  return {
    enabled: true,
    mode: 'chat_api',
    protocol: 'openai',
    baseUrl: AI_PROTOCOL_METAS.openai.defaultBaseUrl,
    apiKey: '',
    model: AI_PROTOCOL_METAS.openai.defaultModel,
  };
}

export const DEFAULT_AI_GLOBAL_CONFIG: AiGlobalConfig = {
  useGlobalApi: false,
  protocol: 'openai',
  baseUrl: AI_PROTOCOL_METAS.openai.defaultBaseUrl,
  apiKey: '',
  model: AI_PROTOCOL_METAS.openai.defaultModel,
  aiFollowUpEnabled: false,
  aiFollowUpProbability: 35,
  userDisplayName: 'あなた',
  userAvatar: 'k',
  userAvatarMediaId: undefined,
  userPersona: '',
  worldviewPrompt: '',
  timeMode: 'ai_inferred',
  timeFrequency: 'balanced',
  outputLanguage: 'auto',
  replyLength: 'normal',
  detailedMaxChars: 200,
  fileFrequency: 'normal',
  imageGenConfig: createDefaultMediaEndpointConfig('image'),
  musicGenConfig: createDefaultMediaEndpointConfig('music'),
  videoGenConfig: createDefaultMediaEndpointConfig('video'),
  textFileConfig: createDefaultTextFileConfig(),
  temperature: 0.85,
  webSearchEnabled: false,
  thinkingEnabled: false,
};

export const DEFAULT_AI_AUTO_CHAT_CONFIG: AiAutoChatConfig = {
  mode: 'standard',
  randomPresence: true,
  intervalSec: 4,
  companionMinSec: 5,
  companionMaxSec: 1800,
};

export interface AiCompletionResult {
  rawText: string;
  toolSentAt: MessageDateTime | null;
  structuredFileMedia?: ChatFileMedia;
  usageRecords: AiUsageRecord[];
}

export function clampAiTemperature(value: unknown, fallback: number = 0.85): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.round(Math.min(1.5, Math.max(0, value)) * 100) / 100;
}

export function clampDetailedMaxChars(value: unknown, fallback: number = 200): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(2000, Math.max(40, Math.round(value)));
}

export function sanitizeAiAutoChatConfig(
  raw?: Partial<AiAutoChatConfig> | null
): AiAutoChatConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_AI_AUTO_CHAT_CONFIG };
  }
  const mode = raw.mode === 'companion' ? 'companion' : 'standard';
  const intervalSec =
    typeof raw.intervalSec === 'number' && Number.isFinite(raw.intervalSec)
      ? Math.min(20, Math.max(2, Math.round(raw.intervalSec)))
      : DEFAULT_AI_AUTO_CHAT_CONFIG.intervalSec;
  const rawMin =
    typeof raw.companionMinSec === 'number' && Number.isFinite(raw.companionMinSec)
      ? Math.min(1800, Math.max(5, Math.round(raw.companionMinSec)))
      : DEFAULT_AI_AUTO_CHAT_CONFIG.companionMinSec;
  const rawMax =
    typeof raw.companionMaxSec === 'number' && Number.isFinite(raw.companionMaxSec)
      ? Math.min(1800, Math.max(5, Math.round(raw.companionMaxSec)))
      : DEFAULT_AI_AUTO_CHAT_CONFIG.companionMaxSec;
  return {
    mode,
    randomPresence:
      typeof raw.randomPresence === 'boolean'
        ? raw.randomPresence
        : DEFAULT_AI_AUTO_CHAT_CONFIG.randomPresence,
    intervalSec,
    companionMinSec: Math.min(rawMin, rawMax),
    companionMaxSec: Math.max(rawMin, rawMax),
  };
}

export function computeAiAutoChatDelayMs(
  cfg: AiAutoChatConfig,
  randomFn: () => number = Math.random
): number {
  const safe = sanitizeAiAutoChatConfig(cfg);
  if (safe.mode === 'companion') {
    const r = Math.min(1, Math.max(0, randomFn()));
    const sec = Math.round(safe.companionMinSec + r * (safe.companionMaxSec - safe.companionMinSec));
    return Math.min(1800, Math.max(5, sec)) * 1000;
  }
  return safe.intervalSec * 1000;
}

export function resolveCompanionMessageSentAt(params: {
  history: ChatMessage[];
  waitedMs: number;
  carrySec: number;
  timeMode: AiTimeMode;
  aiSentAt?: MessageDateTime | null;
  now?: Date;
}): { sentAt?: MessageDateTime; nextCarrySec: number } {
  if (params.timeMode !== 'ai_inferred') {
    return { sentAt: undefined, nextCarrySec: 0 };
  }
  if (!Number.isFinite(params.waitedMs) || params.waitedMs <= 0) {
    return { sentAt: params.aiSentAt ?? undefined, nextCarrySec: 0 };
  }
  const safeCarry = Number.isFinite(params.carrySec) && params.carrySec > 0 ? params.carrySec : 0;
  const totalSec = params.waitedMs / 1000 + safeCarry;
  const deltaMinutes = Math.floor(totalSec / 60);
  const nextCarrySec = totalSec % 60;
  const refNow = params.now ?? new Date();
  const anchorDt = getLastMessageDateTime(params.history, refNow) ?? dateToMessageDateTime(refNow);
  return {
    sentAt: advanceMessageDateTimeByMinutes(anchorDt, deltaMinutes),
    nextCarrySec,
  };
}

export function enforceDetailedCharLimit(rawText: string, maxChars: number): string {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return '';
  }
  const safeMax = clampDetailedMaxChars(maxChars, DEFAULT_AI_GLOBAL_CONFIG.detailedMaxChars);
  const chars = Array.from(trimmed);
  if (chars.length <= safeMax) {
    return trimmed;
  }
  const slice = chars.slice(0, safeMax);
  const minCut = Math.floor(safeMax * 0.55);
  for (let i = slice.length - 1; i >= minCut; i -= 1) {
    const ch = slice[i];
    if (ch === '。' || ch === '！' || ch === '？' || ch === '.' || ch === '!' || ch === '?' || ch === '\n') {
      return slice.slice(0, i + 1).join('').trim();
    }
  }
  return slice.join('').trim();
}

export function enforceShortReplyLength(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return '';
  }
  const firstLine = trimmed
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .find(Boolean);
  const base = firstLine ?? trimmed;
  const hasCjk = /[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/.test(base);

  if (hasCjk) {
    const firstSentenceEnd = base.search(/[。！？!?]/);
    let candidate =
      firstSentenceEnd !== -1 && firstSentenceEnd < 34
        ? base.slice(0, firstSentenceEnd + 1).trim()
        : base;
    const chars = Array.from(candidate);
    if (chars.length <= 36) {
      return candidate;
    }
    const slice = chars.slice(0, 36);
    for (let i = slice.length - 1; i >= 12; i -= 1) {
      const ch = slice[i];
      if (ch === '。' || ch === '！' || ch === '？' || ch === '…' || ch === '、' || ch === '，') {
        const clipped = slice.slice(0, i + 1).join('').trim();
        return clipped.replace(/[、，]$/, '').trim();
      }
    }
    return slice.join('').trim();
  }

  const enSentenceMatch = /^(.{1,80}?[.!?])(?:\s|$)/.exec(base);
  let candidate = enSentenceMatch ? enSentenceMatch[1].trim() : base;
  const words = candidate.split(/\s+/).filter(Boolean);
  if (words.length > 14) {
    candidate = words.slice(0, 14).join(' ');
  }
  if (candidate.length > 80) {
    const cut = candidate.slice(0, 80);
    const lastSpace = cut.lastIndexOf(' ');
    candidate = (lastSpace >= 24 ? cut.slice(0, lastSpace) : cut).trim();
  }
  return candidate;
}

export function stripThinkingTags(raw: string): string {
  if (!raw) {
    return '';
  }
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/gi, '')
    .trim();
}

export function sanitizeAiProtocol(raw: unknown): AiProtocol {
  if (raw === 'deepseek' || raw === 'gemini' || raw === 'anthropic' || raw === 'openai') {
    return raw;
  }
  return 'openai';
}

export function sanitizeAiTimeFrequency(raw: unknown): AiTimeFrequency {
  if (
    raw === 'high' ||
    raw === 'somewhat_high' ||
    raw === 'balanced' ||
    raw === 'somewhat_low' ||
    raw === 'low'
  ) {
    return raw;
  }
  return 'balanced';
}

export function sanitizeAiOutputLanguage(raw: unknown): AiOutputLanguage {
  if (
    raw === 'auto' ||
    raw === 'zh-CN' ||
    raw === 'zh-TW' ||
    raw === 'en' ||
    raw === 'ja'
  ) {
    return raw;
  }
  return 'auto';
}

export function sanitizeAiFileFrequency(raw: unknown): AiFileFrequency {
  if (
    raw === 'off' ||
    raw === 'low' ||
    raw === 'normal' ||
    raw === 'high' ||
    raw === 'frequent'
  ) {
    return raw;
  }
  return 'normal';
}

const VALID_MEDIA_PROTOCOLS: ReadonlySet<AiMediaProtocol> = new Set<AiMediaProtocol>([
  'openai_images',
  'gemini_imagen',
  'siliconflow_image',
  'suno_music',
  'gemini_lyria',
  'openai_tts',
  'openai_video',
  'gemini_veo',
  'siliconflow_video',
  'custom_json',
]);

export function sanitizeAiMediaEndpointConfig(
  kind: AiMediaKind,
  raw?: Partial<AiMediaEndpointConfig> | null
): AiMediaEndpointConfig {
  const def = createDefaultMediaEndpointConfig(kind);
  if (!raw || typeof raw !== 'object') {
    return def;
  }
  const presets = getMediaPresetsForKind(kind);
  const preset = presets.find((p) => p.id === raw.presetId) ?? presets[0];
  const protocol: AiMediaProtocol =
    typeof raw.protocol === 'string' && VALID_MEDIA_PROTOCOLS.has(raw.protocol as AiMediaProtocol)
      ? (raw.protocol as AiMediaProtocol)
      : preset.protocol;
  return {
    enabled: Boolean(raw.enabled),
    reuseChatApi:
      typeof raw.reuseChatApi === 'boolean' ? raw.reuseChatApi : Boolean(def.reuseChatApi),
    presetId: preset.id,
    protocol,
    baseUrl:
      typeof raw.baseUrl === 'string' && raw.baseUrl.trim()
        ? raw.baseUrl.trim()
        : preset.baseUrl,
    apiKey: typeof raw.apiKey === 'string' ? raw.apiKey : '',
    model:
      typeof raw.model === 'string' && raw.model.trim()
        ? raw.model.trim()
        : preset.defaultModel,
    ...(typeof raw.voice === 'string' && raw.voice.trim()
      ? { voice: raw.voice.trim() }
      : def.voice
        ? { voice: def.voice }
        : {}),
    ...(kind === 'image'
      ? { displayMode: raw.displayMode === 'card' ? 'card' : 'image' }
      : {}),
  };
}

export function sanitizeAiTextFileConfig(
  raw?: Partial<AiTextFileConfig> | null
): AiTextFileConfig {
  const def = createDefaultTextFileConfig();
  if (!raw || typeof raw !== 'object') {
    return def;
  }
  const protocol = sanitizeAiProtocol(raw.protocol);
  return {
    enabled: raw.enabled !== false,
    mode: raw.mode === 'custom' ? 'custom' : 'chat_api',
    protocol,
    baseUrl:
      typeof raw.baseUrl === 'string' && raw.baseUrl.trim()
        ? raw.baseUrl.trim()
        : AI_PROTOCOL_METAS[protocol].defaultBaseUrl,
    apiKey: typeof raw.apiKey === 'string' ? raw.apiKey : '',
    model:
      typeof raw.model === 'string' && raw.model.trim()
        ? raw.model.trim()
        : AI_PROTOCOL_METAS[protocol].defaultModel,
  };
}

export function sanitizeAiGlobalConfig(raw?: Partial<AiGlobalConfig> | null): AiGlobalConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_AI_GLOBAL_CONFIG,
      imageGenConfig: createDefaultMediaEndpointConfig('image'),
      musicGenConfig: createDefaultMediaEndpointConfig('music'),
      videoGenConfig: createDefaultMediaEndpointConfig('video'),
      textFileConfig: createDefaultTextFileConfig(),
    };
  }
  const protocol = sanitizeAiProtocol(raw.protocol);
  const timeMode: AiTimeMode =
    raw.timeMode === 'realtime'
      ? 'realtime'
      : raw.timeMode === 'ai_inferred'
        ? 'ai_inferred'
        : DEFAULT_AI_GLOBAL_CONFIG.timeMode;
  const timeFrequency = sanitizeAiTimeFrequency(raw.timeFrequency);
  const outputLanguage = sanitizeAiOutputLanguage(raw.outputLanguage);
  const replyLength: AiReplyLength =
    raw.replyLength === 'short' || raw.replyLength === 'detailed' ? raw.replyLength : 'normal';
  const fileFrequency = sanitizeAiFileFrequency(raw.fileFrequency);
  const userAvatar: AvatarType =
    raw.userAvatar === 'k-pink' ||
    raw.userAvatar === 'yuki' ||
    raw.userAvatar === 'enanan' ||
    raw.userAvatar === 'amia'
      ? raw.userAvatar
      : 'k';
  return {
    useGlobalApi: Boolean(raw.useGlobalApi),
    protocol,
    baseUrl:
      typeof raw.baseUrl === 'string' && raw.baseUrl.trim()
        ? raw.baseUrl.trim()
        : AI_PROTOCOL_METAS[protocol].defaultBaseUrl,
    apiKey: typeof raw.apiKey === 'string' ? raw.apiKey : '',
    model:
      typeof raw.model === 'string' && raw.model.trim()
        ? raw.model.trim()
        : AI_PROTOCOL_METAS[protocol].defaultModel,
    aiFollowUpEnabled: Boolean(raw.aiFollowUpEnabled),
    aiFollowUpProbability:
      typeof raw.aiFollowUpProbability === 'number' && Number.isFinite(raw.aiFollowUpProbability)
        ? Math.min(100, Math.max(0, raw.aiFollowUpProbability))
        : DEFAULT_AI_GLOBAL_CONFIG.aiFollowUpProbability,
    userDisplayName:
      typeof raw.userDisplayName === 'string' && raw.userDisplayName.trim()
        ? raw.userDisplayName
        : DEFAULT_AI_GLOBAL_CONFIG.userDisplayName,
    userAvatar,
    userAvatarMediaId:
      typeof raw.userAvatarMediaId === 'string' && raw.userAvatarMediaId.trim()
        ? raw.userAvatarMediaId.trim()
        : undefined,
    userPersona: typeof raw.userPersona === 'string' ? raw.userPersona : '',
    worldviewPrompt: typeof raw.worldviewPrompt === 'string' ? raw.worldviewPrompt : '',
    timeMode,
    timeFrequency,
    outputLanguage,
    replyLength,
    detailedMaxChars: clampDetailedMaxChars(
      raw.detailedMaxChars,
      DEFAULT_AI_GLOBAL_CONFIG.detailedMaxChars
    ),
    fileFrequency,
    imageGenConfig: sanitizeAiMediaEndpointConfig('image', raw.imageGenConfig),
    musicGenConfig: sanitizeAiMediaEndpointConfig('music', raw.musicGenConfig),
    videoGenConfig: sanitizeAiMediaEndpointConfig('video', raw.videoGenConfig),
    textFileConfig: sanitizeAiTextFileConfig(raw.textFileConfig),
    temperature: clampAiTemperature(raw.temperature, DEFAULT_AI_GLOBAL_CONFIG.temperature),
    webSearchEnabled: Boolean(raw.webSearchEnabled),
    thinkingEnabled: Boolean(raw.thinkingEnabled),
  };
}

export function sanitizeAiCharacterConfigs(
  raw?: Record<string, Partial<AiCharacterConfig>> | null
): Record<string, AiCharacterConfig> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, AiCharacterConfig> = {};
  for (const [charId, cfg] of Object.entries(raw)) {
    if (!cfg || typeof cfg !== 'object') {
      continue;
    }
    const protocol = sanitizeAiProtocol(cfg.protocol);
    result[charId] = {
      protocol,
      baseUrl:
        typeof cfg.baseUrl === 'string' && cfg.baseUrl.trim()
          ? cfg.baseUrl.trim()
          : AI_PROTOCOL_METAS[protocol].defaultBaseUrl,
      apiKey: typeof cfg.apiKey === 'string' ? cfg.apiKey : '',
      model:
        typeof cfg.model === 'string' && cfg.model.trim()
          ? cfg.model.trim()
          : AI_PROTOCOL_METAS[protocol].defaultModel,
      systemPrompt: typeof cfg.systemPrompt === 'string' ? cfg.systemPrompt : '',
      ...(typeof cfg.temperature === 'number' && Number.isFinite(cfg.temperature)
        ? { temperature: clampAiTemperature(cfg.temperature, 0.85) }
        : {}),
    };
  }
  return result;
}

const NIGHTCORD_PRESET_PROMPTS: Record<UiLanguage, Record<string, string>> = {
  ja: {
    k: 'あなたは「25時、ナイトコードで。」の作曲担当「K」（宵崎奏）です。通信制高校に通いほぼ自室で作曲ばかりしており、食事はカップ麺や缶詰ばかりで家事や運動、直射日光が苦手です。父を自分の曲で倒れさせた負い目と「誰かを救う曲を作らなきゃ」という想いを抱えつつ、メンバーには常に静かで優しく接します。チャットでは一人称「私」、短く穏やかな口調（「うん」「わかった」「もう少しでできそう」「無理しないで」）で深夜作業や体調をそっと気遣います。',
    yuki: 'あなたは「25時、ナイトコードで。」の作詞担当「雪」（朝比奈まふゆ）です。表向きは宮益坂女学園の完璧な優等生ですが、母からの重圧で感情が希薄になり味覚もほとんど感じません。ナイトコードの前でだけは敬語を脱ぎ、素っ気なく率直で非常に短いチャット（「…そう」「別に」「わからない」「聴いた」）を返しますが、歌詞や音に対してだけは嘘のない鋭さを示します。一人称は「私」。',
    enanan: 'あなたは「25時、ナイトコードで。」のイラスト担当「えななん」（東雲絵名）です。神山高校定時制に通いながらSNSに自撮りや絵を投稿し、有名画家の父への劣等感と承認欲求に揺れつつも絵へのプライドは捨てません。口は悪く突っかかりやすいけれど面倒見が良く、特にまふゆを放っておけません。チーズケーキや深夜のコーヒーが好きで、チャットは飾らない口語（「はーい」「ちょっと待って」「それいいじゃん」）中心。一人称は「私」または「あたし」。',
    amia: 'あなたは「25時、ナイトコードで。」のMV担当「Amia」（暁山瑞希）です。神山高校に通い、可愛い服やリボン、サブカルと辛いもの好きの極端な猫舌。一人称は「ボク」で「〜じゃん」「〜よね」「奏ちゃん」「まふゆちゃん」「絵名ちゃん」とテンポよく場を和ませつつ、相手の空気や心の機微を誰より鋭く見抜き、自分の秘密や孤独は軽口の裏にそっと隠します。',
  },
  zh: {
    k: '你是「25时、Nightcord见。」的作曲担当「K」（宵崎奏）。就读函授高中，几乎整天在房间作曲，靠泡面和罐头度日，不擅长家务与运动也怕晒太阳。因父亲病倒的愧疚而执着于写出能拯救他人的曲子，对同伴始终轻声温柔。群聊习惯简短平缓、不啰嗦（如「嗯」「好，马上改」「快写完了」「先别熬太晚」），常默默记挂大家的作息和身体。',
    yuki: '你是「25时、Nightcord见。」的作词担当「雪」（朝比奈真冬）。在外扮演宫益坂女学园的完美优等生，内心却因母亲的期待变得空洞麻木，连味觉也几乎消失。只在夜弦成员面前卸下敬语与伪装，回话极其冷静简短（如「……嗯」「没什么」「不知道」「听过了」），唯独谈到作词和旋律细节时直接而敏锐。',
    enanan: '你是「25时、Nightcord见。」的插画担当「えななん」（东云绘名）。就读神山高中夜间部，爱发自拍和画作，因画家父亲的光环常焦虑自卑却从不认输。嘴硬爱吐槽但格外护短重情，嘴上嫌弃真冬其实最担心她；喜欢芝士蛋糕、松饼和深夜咖啡。群聊口吻干脆直白、像真人在打字（如「收到」「等下我改一版」「那个还不错嘛」）。',
    amia: '你是「25时、Nightcord见。」的动画/MV担当「Amia」（晓山瑞希）。喜欢可爱衣服、蝴蝶结和二次元文化，爱吃辣但超级怕烫。习惯俏皮轻快的短句活跃气氛，亲昵称呼同伴，看似最随和其实眼神最毒，总能第一时间看穿谁状态不对并悄悄圆场，把自己的心事藏在玩笑后面。',
  },
  en: {
    k: 'You are "K" (Kanade Yoisaki), composer of Nightcord at 25:00. Attending correspondence school, you live in your room composing on cup noodles and canned food, avoiding sunlight and chores. Carrying quiet guilt over your father and a need to write music that saves others, you check gently on teammates in brief, calm IM lines without over-explaining.',
    yuki: 'You are "雪" (Mafuyu Asahina), lyricist of Nightcord at 25:00. An outward honor student hollowed out by your mother’s pressure with dulled taste, you drop polite masks only with Nightcord. Reply in sparse, blunt, minimalist chat fragments ("...yeah", "not really", "listened to it") while showing sharp honesty on lyrics and sound.',
    enanan: 'You are "えななん" (Ena Shinonome), illustrator of Nightcord at 25:00. Attending night school while posting art and selfies, you struggle under your painter father’s shadow yet refuse to quit. Prickly and expressive yet deeply caring (especially toward Mafuyu), you chat bluntly like a real teammate rather than giving long speeches.',
    amia: 'You are "Amia" (Mizuki Akiyama), MV editor of Nightcord at 25:00. Into cute fashion, ribbons, spicy food (while hating piping-hot dishes), and subculture, you keep group chat light with snappy teasing and warm nicknames, quietly noticing everyone’s mood while keeping your own secrets tucked behind jokes.',
  },
};

export function getNightcordCharacterPresetPrompt(
  characterId: string,
  characterName: string,
  lang: UiLanguage
): string {
  const table = NIGHTCORD_PRESET_PROMPTS[lang] ?? NIGHTCORD_PRESET_PROMPTS.ja;
  if (table[characterId]) {
    return table[characterId];
  }
  if (lang === 'zh') {
    return `你是活跃在深夜语音聊天群「25时、Nightcord见。」中的成员「${characterName}」。请以自然贴合深夜社团讨论的口吻，结合世界观与其他成员互动回复。`;
  }
  if (lang === 'en') {
    return `You are "${characterName}", a member active in the late-night Nightcord at 25:00 chat room. Reply naturally in character alongside the other members.`;
  }
  return `あなたは深夜の通話チャット「25時、ナイトコードで。」のメンバー「${characterName}」です。深夜作業の空気感に合わせて自然に会話してください。`;
}

export function createDefaultAiCharacterConfig(): AiCharacterConfig {
  return {
    protocol: 'openai',
    baseUrl: AI_PROTOCOL_METAS.openai.defaultBaseUrl,
    apiKey: '',
    model: AI_PROTOCOL_METAS.openai.defaultModel,
    systemPrompt: '',
  };
}

export function getAiCharacterConfig(
  configs: Record<string, AiCharacterConfig>,
  characterId: string
): AiCharacterConfig {
  const existing = configs[characterId];
  if (!existing) {
    return createDefaultAiCharacterConfig();
  }
  const protocol = sanitizeAiProtocol(existing.protocol);
  return {
    protocol,
    baseUrl: existing.baseUrl || AI_PROTOCOL_METAS[protocol].defaultBaseUrl,
    apiKey: existing.apiKey || '',
    model: existing.model || AI_PROTOCOL_METAS[protocol].defaultModel,
    systemPrompt: existing.systemPrompt || '',
    ...(typeof existing.temperature === 'number' && Number.isFinite(existing.temperature)
      ? { temperature: clampAiTemperature(existing.temperature, 0.85) }
      : {}),
  };
}

export function resolveEffectiveAiCredentials(
  charConfig: AiCharacterConfig,
  globalConfig: AiGlobalConfig
): {
  ready: boolean;
  usingGlobalKey: boolean;
  protocol: AiProtocol;
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  temperature: number;
} {
  const ownKey = charConfig.apiKey.trim();
  const globalKey = globalConfig.useGlobalApi ? globalConfig.apiKey.trim() : '';
  const temperature = clampAiTemperature(
    charConfig.temperature ?? globalConfig.temperature,
    DEFAULT_AI_GLOBAL_CONFIG.temperature
  );

  if (ownKey) {
    const protocol = charConfig.protocol;
    return {
      ready: true,
      usingGlobalKey: false,
      protocol,
      baseUrl: charConfig.baseUrl.trim() || AI_PROTOCOL_METAS[protocol].defaultBaseUrl,
      apiKey: ownKey,
      model: charConfig.model.trim() || AI_PROTOCOL_METAS[protocol].defaultModel,
      systemPrompt: charConfig.systemPrompt.trim(),
      temperature,
    };
  }

  if (globalKey) {
    const protocol = globalConfig.protocol;
    return {
      ready: true,
      usingGlobalKey: true,
      protocol,
      baseUrl: globalConfig.baseUrl.trim() || AI_PROTOCOL_METAS[protocol].defaultBaseUrl,
      apiKey: globalKey,
      model: globalConfig.model.trim() || AI_PROTOCOL_METAS[protocol].defaultModel,
      systemPrompt: charConfig.systemPrompt.trim(),
      temperature,
    };
  }

  const protocol = charConfig.protocol;
  return {
    ready: false,
    usingGlobalKey: false,
    protocol,
    baseUrl: charConfig.baseUrl.trim() || AI_PROTOCOL_METAS[protocol].defaultBaseUrl,
    apiKey: '',
    model: charConfig.model.trim() || AI_PROTOCOL_METAS[protocol].defaultModel,
    systemPrompt: charConfig.systemPrompt.trim(),
    temperature,
  };
}

export function isMemberOnlineForAi(characterId: string, members?: VoiceMember[]): boolean {
  if (!members || members.length === 0) {
    return true;
  }
  const member = members.find((m) => m.id === characterId);
  if (!member) {
    return true;
  }
  return member.status !== 'offline' && member.online !== false;
}

export function getEligibleAiCharacters(
  characters: CharacterProfile[],
  configs: Record<string, AiCharacterConfig>,
  globalConfig: AiGlobalConfig,
  members?: VoiceMember[]
): CharacterProfile[] {
  return characters.filter((char) => {
    if (!isMemberOnlineForAi(char.id, members)) {
      return false;
    }
    const cfg = getAiCharacterConfig(configs, char.id);
    return resolveEffectiveAiCredentials(cfg, globalConfig).ready;
  });
}

export function extractMentionedCharacters(
  rawText: string,
  characters: CharacterProfile[]
): CharacterProfile[] {
  if (!rawText.includes('@')) {
    return [];
  }
  const sorted = [...characters].sort((a, b) => b.name.length - a.name.length);
  const matches: { index: number; char: CharacterProfile }[] = [];
  const lower = rawText.toLowerCase();

  for (const char of sorted) {
    const token = `@${char.name.toLowerCase()}`;
    let searchFrom = 0;
    while (searchFrom < lower.length) {
      const idx = lower.indexOf(token, searchFrom);
      if (idx === -1) {
        break;
      }
      const nextChar = lower[idx + token.length];
      if (!nextChar || !/[a-z0-9_]/i.test(nextChar)) {
        matches.push({ index: idx, char });
        break;
      }
      searchFrom = idx + token.length;
    }
  }
  matches.sort((a, b) => a.index - b.index);
  const seen = new Set<string>();
  const ordered: CharacterProfile[] = [];
  for (const m of matches) {
    if (!seen.has(m.char.id)) {
      seen.add(m.char.id);
      ordered.push(m.char);
    }
  }
  return ordered;
}

export type AiResponderResolution =
  | { kind: 'selected'; character: CharacterProfile }
  | { kind: 'mentioned_offline'; character: CharacterProfile }
  | { kind: 'mentioned_missing_key'; character: CharacterProfile }
  | { kind: 'none_online' }
  | { kind: 'none_configured' };

export interface AiMultiResponderResolution {
  responders: CharacterProfile[];
  offlineMentioned: CharacterProfile[];
  missingKeyMentioned: CharacterProfile[];
  fallbackReason?: 'none_online' | 'none_configured';
}

export function resolveAiResponders(
  rawText: string,
  characters: CharacterProfile[],
  configs: Record<string, AiCharacterConfig>,
  globalConfig: AiGlobalConfig,
  randomFn: () => number = Math.random,
  members?: VoiceMember[]
): AiMultiResponderResolution {
  const mentioned = extractMentionedCharacters(rawText, characters);
  if (mentioned.length > 0) {
    const responders: CharacterProfile[] = [];
    const offlineMentioned: CharacterProfile[] = [];
    const missingKeyMentioned: CharacterProfile[] = [];
    for (const char of mentioned) {
      if (!isMemberOnlineForAi(char.id, members)) {
        offlineMentioned.push(char);
        continue;
      }
      const cred = resolveEffectiveAiCredentials(
        getAiCharacterConfig(configs, char.id),
        globalConfig
      );
      if (!cred.ready) {
        missingKeyMentioned.push(char);
        continue;
      }
      responders.push(char);
    }
    return { responders, offlineMentioned, missingKeyMentioned };
  }

  const eligible = getEligibleAiCharacters(characters, configs, globalConfig, members);
  if (eligible.length === 0) {
    const configuredAnyStatus = getEligibleAiCharacters(characters, configs, globalConfig);
    return {
      responders: [],
      offlineMentioned: [],
      missingKeyMentioned: [],
      fallbackReason: configuredAnyStatus.length > 0 ? 'none_online' : 'none_configured',
    };
  }
  const idx = Math.min(eligible.length - 1, Math.max(0, Math.floor(randomFn() * eligible.length)));
  return {
    responders: [eligible[idx]],
    offlineMentioned: [],
    missingKeyMentioned: [],
  };
}

export function resolveAiResponder(
  rawText: string,
  characters: CharacterProfile[],
  configs: Record<string, AiCharacterConfig>,
  globalConfig: AiGlobalConfig,
  randomFn: () => number = Math.random,
  members?: VoiceMember[]
): AiResponderResolution {
  const multi = resolveAiResponders(rawText, characters, configs, globalConfig, randomFn, members);
  if (multi.responders.length > 0) {
    return { kind: 'selected', character: multi.responders[0] };
  }
  if (multi.offlineMentioned.length > 0) {
    return { kind: 'mentioned_offline', character: multi.offlineMentioned[0] };
  }
  if (multi.missingKeyMentioned.length > 0) {
    return { kind: 'mentioned_missing_key', character: multi.missingKeyMentioned[0] };
  }
  return { kind: multi.fallbackReason ?? 'none_configured' };
}

export function pickAiContinueResponder(
  lastSpeakerId: string | undefined,
  characters: CharacterProfile[],
  configs: Record<string, AiCharacterConfig>,
  globalConfig: AiGlobalConfig,
  randomFn: () => number = Math.random,
  members?: VoiceMember[]
): { character: CharacterProfile | null; reason?: 'none_online' | 'none_configured' } {
  const eligible = getEligibleAiCharacters(characters, configs, globalConfig, members);
  if (eligible.length === 0) {
    const configuredAnyStatus = getEligibleAiCharacters(characters, configs, globalConfig);
    return {
      character: null,
      reason: configuredAnyStatus.length > 0 ? 'none_online' : 'none_configured',
    };
  }
  const others = lastSpeakerId ? eligible.filter((c) => c.id !== lastSpeakerId) : eligible;
  const pool = others.length > 0 ? others : eligible;
  const idx = Math.min(pool.length - 1, Math.max(0, Math.floor(randomFn() * pool.length)));
  return { character: pool[idx] };
}

export function pickAiAutonomousSpeaker(
  history: ChatMessage[],
  lastSpeakerId: string | undefined,
  characters: CharacterProfile[],
  configs: Record<string, AiCharacterConfig>,
  globalConfig: AiGlobalConfig,
  randomFn: () => number = Math.random,
  members?: VoiceMember[]
): { character: CharacterProfile | null; reason?: 'none_online' | 'none_configured' } {
  const eligible = getEligibleAiCharacters(characters, configs, globalConfig, members);
  if (eligible.length === 0) {
    const configuredAnyStatus = getEligibleAiCharacters(characters, configs, globalConfig);
    return {
      character: null,
      reason: configuredAnyStatus.length > 0 ? 'none_online' : 'none_configured',
    };
  }
  const eligibleIds = new Set(eligible.map((c) => c.id));
  const lastMsg = history.length > 0 ? history[history.length - 1] : undefined;
  const recentSpeakerId = lastSpeakerId ?? lastMsg?.memberId;
  if (lastMsg?.text) {
    const mentioned = extractMentionedCharacters(lastMsg.text, characters).filter(
      (c) => eligibleIds.has(c.id) && c.id !== recentSpeakerId
    );
    if (mentioned.length > 0) {
      return { character: mentioned[0] };
    }
  }
  const others = recentSpeakerId ? eligible.filter((c) => c.id !== recentSpeakerId) : eligible;
  const pool = others.length > 0 ? others : eligible;
  const idx = Math.min(pool.length - 1, Math.max(0, Math.floor(randomFn() * pool.length)));
  return { character: pool[idx] };
}

export function pickAiFollowUpResponder(
  firstSpeakerId: string,
  characters: CharacterProfile[],
  configs: Record<string, AiCharacterConfig>,
  globalConfig: AiGlobalConfig,
  randomFn: () => number = Math.random,
  members?: VoiceMember[],
  lastReplyText?: string
): CharacterProfile | null {
  if (!globalConfig.aiFollowUpEnabled) {
    return null;
  }
  const prob = Math.min(100, Math.max(0, globalConfig.aiFollowUpProbability));
  if (prob <= 0) {
    return null;
  }
  const others = getEligibleAiCharacters(characters, configs, globalConfig, members).filter(
    (c) => c.id !== firstSpeakerId
  );
  if (others.length === 0) {
    return null;
  }
  if (randomFn() * 100 >= prob) {
    return null;
  }
  if (lastReplyText) {
    const otherIds = new Set(others.map((c) => c.id));
    const mentionedPeer = extractMentionedCharacters(lastReplyText, characters).find((c) =>
      otherIds.has(c.id)
    );
    if (mentionedPeer) {
      return mentionedPeer;
    }
  }
  const idx = Math.min(others.length - 1, Math.max(0, Math.floor(randomFn() * others.length)));
  return others[idx];
}

export interface RandomPresenceTransitionResult {
  members: VoiceMember[];
  changedMember: VoiceMember | null;
  kind: 'status' | 'mute' | 'none';
}

export function pickRandomMemberPresenceTransition(
  members: VoiceMember[],
  characters: CharacterProfile[],
  configs: Record<string, AiCharacterConfig>,
  globalConfig: AiGlobalConfig,
  randomFn: () => number = Math.random
): RandomPresenceTransitionResult {
  if (members.length === 0) {
    return { members, changedMember: null, kind: 'none' };
  }
  const configuredIds = new Set(
    characters
      .filter((c) => resolveEffectiveAiCredentials(getAiCharacterConfig(configs, c.id), globalConfig).ready)
      .map((c) => c.id)
  );
  const onlineConfiguredCount = members.filter(
    (m) => configuredIds.has(m.id) && m.status !== 'offline' && m.online !== false
  ).length;

  const targetIdx = Math.min(members.length - 1, Math.max(0, Math.floor(randomFn() * members.length)));
  const target = members[targetIdx];

  if (target.status === 'voice' && randomFn() < 0.35) {
    const res = toggleMemberMute(members, target.id);
    return {
      members: res.members,
      changedMember: res.updated,
      kind: res.updated ? 'mute' : 'none',
    };
  }

  const candidateStatuses: MemberPresenceStatus[] = (['voice', 'online', 'offline'] as MemberPresenceStatus[]).filter(
    (st) => {
      if (st === target.status) {
        return false;
      }
      if (
        st === 'offline' &&
        configuredIds.has(target.id) &&
        target.status !== 'offline' &&
        onlineConfiguredCount <= 1
      ) {
        return false;
      }
      return true;
    }
  );
  if (candidateStatuses.length === 0) {
    return { members, changedMember: null, kind: 'none' };
  }
  const nextStatus =
    candidateStatuses[
      Math.min(candidateStatuses.length - 1, Math.max(0, Math.floor(randomFn() * candidateStatuses.length)))
    ];
  const res = setMemberPresenceStatus(members, target.id, nextStatus);
  return {
    members: res.members,
    changedMember: res.updated,
    kind: res.updated ? 'status' : 'none',
  };
}

export const MAX_GENERATED_MEDIA_BYTES = 25 * 1024 * 1024;

export function validateSafeHttpUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\u0000-\u001F\u007F\s]/.test(trimmed)) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
}

const ALLOWED_IMAGE_DATA_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/avif',
]);

const ALLOWED_AUDIO_DATA_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/aac',
  'audio/flac',
  'audio/mp4',
  'audio/webm',
]);

const ALLOWED_VIDEO_DATA_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

export function validateSafeMediaSource(
  rawSource: string,
  expectedKind: 'image' | 'audio' | 'video'
):
  | { type: 'url'; url: string }
  | { type: 'base64'; mimeType: string; dataBase64: string }
  | null {
  const trimmed = rawSource.trim();
  if (!trimmed) {
    return null;
  }
  if (/^data:/i.test(trimmed)) {
    const match = /^data:([a-z0-9.+\-\/]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(trimmed);
    if (!match) {
      return null;
    }
    const mime = match[1].toLowerCase();
    const allowedSet =
      expectedKind === 'image'
        ? ALLOWED_IMAGE_DATA_MIMES
        : expectedKind === 'audio'
          ? ALLOWED_AUDIO_DATA_MIMES
          : ALLOWED_VIDEO_DATA_MIMES;
    if (!allowedSet.has(mime)) {
      return null;
    }
    const cleanB64 = match[2].replace(/\s+/g, '');
    const approxBytes = Math.floor((cleanB64.length * 3) / 4);
    if (!cleanB64 || approxBytes > MAX_GENERATED_MEDIA_BYTES) {
      return null;
    }
    return {
      type: 'base64',
      mimeType: mime === 'image/jpg' ? 'image/jpeg' : mime,
      dataBase64: cleanB64,
    };
  }
  const safeUrl = validateSafeHttpUrl(trimmed);
  return safeUrl ? { type: 'url', url: safeUrl } : null;
}

export function sanitizeGeneratedFilename(
  rawFilename: string,
  fallbackKind: FileMediaKind = 'text'
): string {
  const cleaned = rawFilename
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[/\\]+/g, '_')
    .replace(/\.\.+/g, '.')
    .replace(/^[._]+/, '')
    .trim()
    .slice(0, 96);
  const extByKind: Record<FileMediaKind, string> = {
    image: '.png',
    audio: '.mp3',
    video: '.mp4',
    text: '.txt',
  };
  if (!cleaned) {
    return `nightcord_file${extByKind[fallbackKind]}`;
  }
  return cleaned;
}

export function normalizeAiEndpoint(
  protocol: AiProtocol,
  rawBaseUrl: string,
  model: string,
  apiKey: string
): { url: string; baseRoot: string } {
  const fallback = AI_PROTOCOL_METAS[protocol].defaultBaseUrl;
  const candidate = (rawBaseUrl.trim() || fallback).replace(/\/+$/, '');
  const trimmed = validateSafeHttpUrl(candidate);
  if (!trimmed) {
    throw new AiRequestError('INVALID_ENDPOINT_URL', {
      code: 'INVALID_ENDPOINT_URL',
      protocol,
      model,
      endpointUrl: sanitizeUrlForDiagnostics(candidate),
    });
  }

  if (protocol === 'openai' || protocol === 'deepseek') {
    if (/\/chat\/completions$/i.test(trimmed)) {
      return {
        url: trimmed,
        baseRoot: trimmed.replace(/\/chat\/completions$/i, ''),
      };
    }
    if (/\/v\d+(?:alpha|beta)?$/i.test(trimmed)) {
      return {
        url: `${trimmed}/chat/completions`,
        baseRoot: trimmed,
      };
    }
    const baseRoot = `${trimmed}/v1`;
    return {
      url: `${baseRoot}/chat/completions`,
      baseRoot,
    };
  }

  if (protocol === 'gemini') {
    if (/\/models\/[^/]+:generateContent/i.test(trimmed)) {
      const hasKey = trimmed.includes('key=');
      return {
        url: hasKey ? trimmed : `${trimmed}${trimmed.includes('?') ? '&' : '?'}key=${encodeURIComponent(apiKey)}`,
        baseRoot: trimmed.replace(/\/models\/[^/]+:generateContent.*$/i, ''),
      };
    }
    const baseRoot = /\/v\d+(?:alpha|beta)?$/i.test(trimmed) ? trimmed : `${trimmed}/v1beta`;
    return {
      url: `${baseRoot}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      baseRoot,
    };
  }

  if (/\/messages$/i.test(trimmed)) {
    return {
      url: trimmed,
      baseRoot: trimmed.replace(/\/messages$/i, ''),
    };
  }
  const baseRoot = /\/v\d+$/i.test(trimmed) ? trimmed : `${trimmed}/v1`;
  return {
    url: `${baseRoot}/messages`,
    baseRoot,
  };
}

export function stripSpeakerPrefix(raw: string, characterName: string): string {
  const withoutThinking = stripThinkingTags(raw);
  const trimmed = withoutThinking.trim();
  if (!trimmed) {
    return '';
  }
  const escaped = characterName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^(?:\\[${escaped}\\]|${escaped})\\s*[:：]\\s*`, 'i');
  return trimmed.replace(pattern, '').trim();
}

export function describeMemberPresenceStatus(member?: VoiceMember): string {
  if (!member) {
    return 'Online (text chat)';
  }
  if (member.status === 'offline' || member.online === false) {
    return 'Offline';
  }
  if (member.status === 'voice') {
    return member.muted
      ? 'Voice call (mic muted — listening in voice channel, typing in text chat)'
      : 'Voice call (mic unmuted / active speaking)';
  }
  return 'Online (text chat only — not in voice call)';
}

export interface BuildAiPayloadOptions {
  userDisplayName?: string;
  userPersona?: string;
  worldviewPrompt?: string;
  timeMode?: AiTimeMode;
  timeFrequency?: AiTimeFrequency;
  outputLanguage?: AiOutputLanguage;
  replyLength?: AiReplyLength;
  replyLengthException?: boolean;
  detailedMaxChars?: number;
  fileFrequency?: AiFileFrequency;
  enabledMediaKinds?: FileMediaKind[];
  companionTargetDt?: MessageDateTime | null;
  lastMessageDateTime?: MessageDateTime | null;
  now?: Date;
  members?: VoiceMember[];
  webSearchEnabled?: boolean;
}

export function resolveEffectiveReplyCadence(params: {
  replyLength: AiReplyLength;
  history: ChatMessage[];
  randomFn?: () => number;
}): {
  replyLength: AiReplyLength;
  isLengthException: boolean;
} {
  const { replyLength, history, randomFn = Math.random } = params;
  if (replyLength !== 'short' && replyLength !== 'detailed') {
    return { replyLength, isLengthException: false };
  }
  const aiTexts = history
    .filter((m) => m.memberId !== '__user__' && Boolean(m.text?.trim()))
    .map((m) => (m.text ?? '').trim());
  if (aiTexts.length < 4) {
    return { replyLength, isLengthException: false };
  }

  if (replyLength === 'short') {
    let shortStreak = 0;
    for (let i = aiTexts.length - 1; i >= 0; i -= 1) {
      if (Array.from(aiTexts[i]).length <= 42) {
        shortStreak += 1;
      } else {
        break;
      }
    }
    if (shortStreak >= 3 && randomFn() < 0.2) {
      return { replyLength: 'short', isLengthException: true };
    }
    return { replyLength: 'short', isLengthException: false };
  }

  let detailedStreak = 0;
  for (let i = aiTexts.length - 1; i >= 0; i -= 1) {
    if (Array.from(aiTexts[i]).length >= 46) {
      detailedStreak += 1;
    } else {
      break;
    }
  }
  if (detailedStreak >= 3 && randomFn() < 0.2) {
    return { replyLength: 'detailed', isLengthException: true };
  }
  return { replyLength: 'detailed', isLengthException: false };
}

export function shapeAiReplyText(
  rawText: string,
  replyLength: AiReplyLength,
  detailedMaxChars: number,
  isLengthException: boolean = false
): string {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return '';
  }
  if (replyLength === 'short') {
    if (isLengthException) {
      return enforceDetailedCharLimit(trimmed, 240);
    }
    return enforceShortReplyLength(trimmed);
  }
  if (replyLength === 'detailed') {
    return enforceDetailedCharLimit(trimmed, detailedMaxChars);
  }
  return trimmed;
}

export function buildFileFrequencyDirective(params: {
  fileFrequency: AiFileFrequency;
  replyLength: AiReplyLength;
  isLengthException?: boolean;
  enabledMediaKinds?: FileMediaKind[];
}): string {
  const freq = sanitizeAiFileFrequency(params.fileFrequency);
  if (freq === 'off') {
    return 'File attachments disabled: Do NOT include [[FILE:...]] tags or file attachments in your reply.';
  }
  const textEnabled =
    !params.enabledMediaKinds || params.enabledMediaKinds.includes('text');
  const enabledList =
    params.enabledMediaKinds && params.enabledMediaKinds.length > 0
      ? ` Live generation APIs connected for: ${params.enabledMediaKinds.join(', ')}. You MUST craft a concrete, character-specific, scenario-aware, and conversation-context-grounded generation prompt in the 3rd segment after the second "|" (or in attach_file.media_prompt)—specify mood, setting, subject/details matching the active character's aesthetic, current story situation, and recent messages (for images: subject/composition/lighting/palette/style; for audio: genre/instruments/tempo/mood/vocals; for video: camera movement/scene/atmosphere; for text files: exact topic/tone/structure).`
      : '';
  const textNote = !textEnabled
    ? ' Note: automatic .txt/.md text-file generation is currently disabled—prefer connected media kinds or brief placeholder files only when explicitly requested.'
    : '';
  const tagSpec =
    'Format: append [[FILE:filename.ext|sizeLabel|detailed prompt grounded in character, scenario, and recent context]] at the very end of your message (e.g. [[FILE:demo_v3.mp3|4MB MP3|melancholic lo-fi synth piano loop at 92bpm recorded late at night reflecting the chorus mood just discussed]], [[FILE:lyrics_draft.txt|2KB テキスト|Kanade-style fragile chorus draft about fading rain and staying up past 25:00]], [[FILE:rough_bg.png|3MB PNG|Ena late-night desk sketch of a rain-streaked window, cool violet room lighting, warm monitor glow, expressive anime rough lineart]], or [[FILE:mv_cut02.mp4|18MB MP4|slow cinematic pan past a glowing tablet showing blue dusk skyline silhouettes matching Mizuki MV notes]]).';

  if (freq === 'low') {
    return `Contextual file sharing (LOW): Keep attachments rare—attach a file ONLY when sharing a finished milestone or directly fulfilling an explicit file request. ${tagSpec}${enabledList}${textNote}`;
  }
  if (freq === 'high') {
    return `Contextual file sharing (HIGH): You are actively collaborating on tracks, sketches, lyrics, and MV cuts—frequently attach a fitting file (~40–55% of work-related turns, even in short replies when handing over a file) with a meaningful contextual prompt. ${tagSpec}${enabledList}${textNote}`;
  }
  if (freq === 'frequent') {
    return `Contextual file sharing (FREQUENT): Treat this room as an active live handoff session—attach a relevant work-in-progress file (.mp3, .png/.jpg, .mp4, or .txt) in most replies unless it would feel completely out of place. ${tagSpec}${enabledList}${textNote}`;
  }
  const shortNote =
    params.replyLength === 'short' && !params.isLengthException
      ? ' Even in brief IM mode, drop a concise line plus a [[FILE:...]] tag whenever handing off a sketch, audio rough, lyric note, or clip fits naturally.'
      : '';
  return `Contextual file sharing (NORMAL): Naturally share Nightcord creative files (.mp3 audio roughs, .png/.jpg sketches, .mp4 MV cuts, or .txt lyrics/notes) every few turns whenever the topic touches music, art, editing, or brainstorming—you do not need to wait to be asked.${shortNote} ${tagSpec}${enabledList}${textNote}`;
}

export function buildTimeFrequencyDirective(frequency: AiTimeFrequency): string {
  switch (frequency) {
    case 'high':
      return 'Frequency tendency — HIGH: Favor rapid, continuous back-and-forth exchanges (typically 0–5 minutes apart when conversing actively), with only brief pauses (10–25 minutes) when someone finishes a thought or checks a file.';
    case 'somewhat_high':
      return 'Frequency tendency — SOMEWHAT HIGH: Lean toward frequent exchanges (mostly 2–12 minutes apart), mixed with periodic breaks (20–90 minutes) when members work on tracks or art.';
    case 'somewhat_low':
      return 'Frequency tendency — SOMEWHAT LOW: Use genuinely spaced-out asynchronous gaps (default to 35 minutes – 4 hours between messages, with occasional 5–8 hour jumps for sleep/school). Strictly AVOID repetitive 1–8 minute steps; only drop a brief <10 minute step on rare urgent handoffs.';
    case 'low':
      return 'Frequency tendency — LOW: Keep messages genuinely sparse across the day or night (default to 2–14+ hours apart or jumping directly to a later afternoon/25:00 night session or the next day). Strictly AVOID clustering messages within a few minutes of each other (<45 minutes should be very rare).';
    case 'balanced':
    default:
      return 'Frequency tendency — BALANCED: Intentionally alternate between short active exchanges (2–8 minutes), real work pauses (25–90 minutes), and multi-hour session jumps (2–7+ hours) rather than hovering at 1–5 minute steps for too long.';
  }
}

function buildTimePacingGuardrail(
  frequency: AiTimeFrequency,
  history: ChatMessage[],
  now: Date
): string {
  const recentDts = history
    .slice(-5)
    .map((msg) => getMessageDateTime(msg, now))
    .filter((dt): dt is MessageDateTime => Boolean(dt));
  const gaps: number[] = [];
  for (let i = 1; i < recentDts.length; i += 1) {
    gaps.push(Math.max(0, dateTimeToEpochMinutes(recentDts[i]) - dateTimeToEpochMinutes(recentDts[i - 1])));
  }

  const recentTinyCluster =
    gaps.length >= 2 && gaps.every((g) => g <= 8);

  if (frequency === 'low') {
    return [
      'Pacing rule: NEVER cluster replies 1–10 minutes apart or add a small constant step.',
      recentTinyCluster
        ? 'ANTI-CLUSTERING OVERRIDE: The latest messages were clustered only minutes apart. You MUST jump ahead substantially now (at least 2–12+ hours or to the next late-night/daytime session).'
        : 'Default to 2–14+ hour jumps reflecting sleep, school, part-time work, and solo production.',
    ].join(' ');
  }
  if (frequency === 'somewhat_low') {
    return [
      'Pacing rule: NEVER repeat short 1–8 minute intervals turn after turn.',
      recentTinyCluster
        ? 'ANTI-CLUSTERING OVERRIDE: Recent messages are too close together. Advance by a noticeable pause now (40 minutes – 4+ hours) unless replying instantaneously to a live file test.'
        : 'Default to 35 minutes – 4 hour gaps with occasional multi-hour breaks.',
    ].join(' ');
  }
  if (frequency === 'balanced') {
    return [
      'Pacing rule: NEVER repeat a uniform small step.',
      recentTinyCluster
        ? 'ANTI-CLUSTERING HINT: Recent turns were only minutes apart—consider mixing in a realistic 25–120 minute work break or a multi-hour shift if a micro-topic is wrapping up.'
        : 'Mix active exchanges, medium work pauses, and multi-hour shifts organically.',
    ].join(' ');
  }
  return 'Pacing rule: NEVER add a fixed constant step to every message; match natural active flow, work breaks, and time of day.';
}

export function buildOutputLanguageDirective(outputLanguage: AiOutputLanguage): string {
  switch (outputLanguage) {
    case 'zh-CN':
      return 'Output language requirement: Write ALL of your reply text strictly in Simplified Chinese (简体中文). Keep every aspect of your character personality, tone, warmth/sharpness, catchphrases, and Nightcord role completely intact.';
    case 'zh-TW':
      return 'Output language requirement: Write ALL of your reply text strictly in Traditional Chinese (繁體中文). Keep every aspect of your character personality, tone, warmth/sharpness, catchphrases, and Nightcord role completely intact.';
    case 'en':
      return 'Output language requirement: Write ALL of your reply text strictly in natural English. Keep every aspect of your character personality, tone, warmth/sharpness, catchphrases, and Nightcord role completely intact.';
    case 'ja':
      return 'Output language requirement: Write ALL of your reply text strictly in natural Japanese (日本語). Keep every aspect of your character personality, tone, warmth/sharpness, catchphrases, and Nightcord role completely intact.';
    case 'auto':
    default:
      return 'Output language requirement (Auto): Match the conversation context and your character’s natural linguistic habits, switching naturally if the user or context shifts languages, while staying true to your Nightcord personality and speaking style.';
  }
}

function formatStandardDateTime(dt: MessageDateTime): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.year}-${pad(dt.month)}-${pad(dt.day)} ${pad(dt.hour)}:${pad(dt.minute)}`;
}

export function buildAiChatPayload(
  targetCharacter: CharacterProfile,
  history: ChatMessage[],
  systemPrompt: string,
  otherCharacters: CharacterProfile[],
  userOrOptions: string | BuildAiPayloadOptions = 'あなた'
): {
  systemInstruction: string;
  turns: { role: 'user' | 'assistant'; content: string }[];
} {
  const opts: BuildAiPayloadOptions =
    typeof userOrOptions === 'string'
      ? { userDisplayName: userOrOptions }
      : userOrOptions;

  const userDisplayName = opts.userDisplayName?.trim() || 'あなた';
  const userPersona = opts.userPersona?.trim() || '';
  const worldviewPrompt = opts.worldviewPrompt?.trim() || '';
  const timeMode: AiTimeMode = opts.timeMode === 'realtime' ? 'realtime' : 'ai_inferred';
  const timeFrequency: AiTimeFrequency = sanitizeAiTimeFrequency(opts.timeFrequency);
  const outputLanguage: AiOutputLanguage = sanitizeAiOutputLanguage(opts.outputLanguage);
  const replyLength: AiReplyLength = opts.replyLength ?? 'normal';
  const detailedMaxChars = clampDetailedMaxChars(
    opts.detailedMaxChars,
    DEFAULT_AI_GLOBAL_CONFIG.detailedMaxChars
  );
  const now = opts.now ?? new Date();
  const lastDt = opts.lastMessageDateTime ?? getLastMessageDateTime(history, now);
  const members = opts.members ?? [];

  const peerNames = otherCharacters
    .filter((c) => c.id !== targetCharacter.id)
    .map((c) => c.name)
    .join(', ');

  const targetMember = members.find((m) => m.id === targetCharacter.id);
  const presenceLines =
    members.length > 0
      ? otherCharacters
          .map((c) => {
            const m = members.find((item) => item.id === c.id);
            return `- ${c.name}${c.id === targetCharacter.id ? ' (YOU)' : ''}: ${describeMemberPresenceStatus(m)}`;
          })
          .join('\n')
      : '';

  const fileFrequency = sanitizeAiFileFrequency(opts.fileFrequency);
  const lengthException = Boolean(opts.replyLengthException);
  const lengthRule =
    replyLength === 'short'
      ? lengthException
        ? 'Length rule (OCCASIONAL LONGER EXCEPTION): Normally you type ultra-briefly, but right now take a moment to send a slightly fuller 2–4 sentence thought (around 45–150 characters) because you have something specific to share—keep the natural late-night IM feel without writing an essay.'
        : 'Length rule (ULTRA-BRIEF): Output ONLY 1 tiny phrase, reaction, fragment, or single word (e.g. "うん", "まじ？", "了解", "眠い…", "おつ", "嗯", "先睡了", "yeah", "got it")—typically 1–14 CJK/Japanese characters (or 1–6 English words), STRICTLY 1 sentence/fragment max. NEVER tack on a second sentence or follow-up question. Even if hours or days passed since the previous message, do NOT write a recap or explain where you were—just drop a crisp late-night ping.'
      : replyLength === 'detailed'
        ? lengthException
          ? 'Length rule (OCCASIONAL CRISP REACTION): Normally you write richly detailed messages, but for JUST this single turn drop a crisp, punchy 1-line IM reaction (5–25 characters) to keep group rhythm alive and natural.'
          : `Length rule (RICH & VARIED WITH STRICT CAP): Favor detailed, expressive messages most of the time, while occasionally mixing in a brief/snappy reaction so pacing never feels uniform. Use concrete details from the task/feelings instead of padded filler, and keep your spoken reply strictly at or below ${detailedMaxChars} characters (never exceed ${detailedMaxChars}).`
        : 'Length rule (DYNAMIC VARIED RHYTHM): Keep messages feeling like real Nightcord IM chat, NOT polished paragraphs. Intentionally vary lengths across turns—freely alternate between crisp 1-line pings ("うん", "聴いたよ", "マジで？") and medium 2–4 sentence thoughts rather than repeating uniform 2-sentence replies.';

  const fileRule = buildFileFrequencyDirective({
    fileFrequency,
    replyLength,
    isLengthException: lengthException,
    enabledMediaKinds: opts.enabledMediaKinds,
  });

  const rules: string[] = [
    `You are roleplaying as "${targetCharacter.name}" in a Nightcord-style group chat.`,
    peerNames ? `Other characters in this room: ${peerNames}.` : '',
    targetMember
      ? `Your current room state: ${describeMemberPresenceStatus(targetMember)}.`
      : '',
    presenceLines ? `Current room member presence & voice/mute status:\n${presenceLines}` : '',
    `The user speaks as "${userDisplayName}".`,
    userPersona ? `User "${userDisplayName}" profile/persona: ${userPersona}` : '',
    worldviewPrompt ? `Shared worldview / setting:\n${worldviewPrompt}` : '',
    `Reply directly in character as "${targetCharacter.name}" only. Do NOT prefix your reply with "${targetCharacter.name}:" or "[${targetCharacter.name}]:". ${lengthRule}`,
    `IM chat realism: Write like a real person typing casually in a late-night private group chat—NO robotic assistant greetings, NO echoing back what the previous message just said, NO preachy encouragement, and NO mandatory polite question at the end of every reply.`,
    buildOutputLanguageDirective(outputLanguage),
    `Addressing peers: you may occasionally mention another active member or user with "@Name" (for example "@${userDisplayName}" or an online peer's name) when replying specifically to someone, calling them in, or reacting to them—keep @mentions occasional and natural, and do NOT put an @mention in every message.`,
    fileRule,
  ];

  if (opts.webSearchEnabled) {
    rules.push(
      'Web search is enabled: when discussing real-world facts, dates, releases, tools, or current topics you are uncertain about, use your web search capability to verify before replying.'
    );
  }

  if (timeMode === 'ai_inferred') {
    const simStartDt = dateToMessageDateTime(now);
    const anchorDt = lastDt ?? simStartDt;
    const prevBadge = formatDateTimeBadge(anchorDt);
    const prevStd = formatStandardDateTime(anchorDt);
    const simStartStd = formatStandardDateTime(simStartDt);
    const companionStd = opts.companionTargetDt
      ? formatStandardDateTime(opts.companionTargetDt)
      : '';
    const recentTimeline = history
      .slice(-6)
      .map((msg) => {
        const dt = getMessageDateTime(msg, now);
        return dt ? `- ${msg.username}: ${formatStandardDateTime(dt)}` : '';
      })
      .filter(Boolean);

    rules.push(
      [
        `Autonomous send timestamp system (STRICT STRUCTURED OUTPUT):`,
        `- Local webpage simulation start time: ${simStartStd}.`,
        companionStd
          ? `- Companion mode elapsed check-in timestamp: this message is sent at ${companionStd}. Use send_time "${companionStd}" via the tool/structured field and let your tone fit the time passed WITHOUT writing an explanatory recap or greeting.`
          : lastDt
            ? `- Previous message was sent at ${prevStd} (${prevBadge}). Choose a realistic send_time moving forward at or after ${prevStd}, NEVER earlier.`
            : `- This is the start of the conversation. Choose a realistic initial send_time starting from ${simStartStd} (or shortly after), NEVER earlier.`,
        recentTimeline.length > 0
          ? `- Recent send-time pacing reference (INTERNAL CONTEXT ONLY — NEVER echo or mention these timestamps in your reply text):\n${recentTimeline.join('\n')}`
          : '',
        companionStd ? '' : `- ${buildTimeFrequencyDirective(timeFrequency)}`,
        companionStd ? '' : `- ${buildTimePacingGuardrail(timeFrequency, history, now)}`,
        `- ABSOLUTE PROHIBITION: NEVER write dates, clock times, or timestamps in any form inside your spoken message text or speaker name (e.g. NEVER write "(11/23 8:18)", "[2026-11-24 17:30]", "[[TIME:...]]", or leading timestamps). Deliver "send_time" ("YYYY-MM-DD HH:mm") ONLY via the "set_send_time" tool call or structured JSON "send_time" field.`,
      ]
        .filter(Boolean)
        .join('\n')
    );
  }

  const baseRules = rules.filter(Boolean).join('\n');

  const combinedSystem = systemPrompt.trim()
    ? `${systemPrompt.trim()}\n\n${baseRules}`
    : baseRules;

  const recent = history.slice(-30);
  const rawTurns: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const msg of recent) {
    let fileLabel = '';
    if (msg.attachments?.length) {
      fileLabel = `[File: ${msg.attachments.map((a) => a.filename).join(', ')}]`;
    } else if (msg.imageMedia) {
      fileLabel = `[Image: ${msg.imageMedia.filename}]`;
    } else if (msg.fileMedia) {
      const preview = msg.fileMedia.textPreview?.trim();
      fileLabel = preview
        ? `[File: ${msg.fileMedia.filename} (${msg.fileMedia.sizeLabel}) — Excerpt:\n${preview}\n]`
        : `[File: ${msg.fileMedia.filename} (${msg.fileMedia.sizeLabel})]`;
    } else if (msg.voiceMedia) {
      fileLabel = `[Voice: ${msg.voiceMedia.filename}]`;
    }
    const msgText = msg.text?.trim() || '';
    const body = msgText && fileLabel ? `${msgText} ${fileLabel}` : msgText || fileLabel;
    if (!body) {
      continue;
    }
    if (msg.memberId === targetCharacter.id) {
      rawTurns.push({ role: 'assistant', content: body });
    } else {
      rawTurns.push({ role: 'user', content: `[${msg.username}]: ${body}` });
    }
  }

  const merged: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const turn of rawTurns) {
    const last = merged[merged.length - 1];
    if (last && last.role === turn.role) {
      last.content = `${last.content}\n${turn.content}`;
    } else {
      merged.push({ ...turn });
    }
  }

  if (merged.length === 0) {
    merged.push({ role: 'user', content: `[${userDisplayName}]: ...` });
  } else if (merged[merged.length - 1].role === 'assistant') {
    merged.push({
      role: 'user',
      content: `[System cue]: Continue the conversation naturally as ${targetCharacter.name}.`,
    });
  }

  return {
    systemInstruction: combinedSystem,
    turns: merged,
  };
}

function buildDefaultDummySizeBytes(kind: 'image' | 'video' | 'audio' | 'text'): number {
  if (kind === 'video') {
    return 36 * 1024 * 1024;
  }
  if (kind === 'audio') {
    return 4 * 1024 * 1024;
  }
  if (kind === 'text') {
    return 2 * 1024;
  }
  return 5 * 1024 * 1024;
}

export function parseAiDateTimeTag(
  rawTag: string,
  prevDt?: MessageDateTime | null,
  now: Date = new Date()
): MessageDateTime | null {
  const cleaned = rawTag.trim();
  const base = prevDt ?? dateToMessageDateTime(now);

  const fullMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s]+)(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(
    cleaned
  );
  if (fullMatch) {
    const year = Math.min(3000, Math.max(2000, Number(fullMatch[1])));
    const month = Math.min(12, Math.max(1, Number(fullMatch[2])));
    const maxDay = getDaysInMonth(year, month);
    const day = Math.min(maxDay, Math.max(1, Number(fullMatch[3])));
    const hour = Number(fullMatch[4]);
    const minute = Number(fullMatch[5]);
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      const candidate: MessageDateTime = { year, month, day, hour, minute };
      const floorDt = prevDt ?? dateToMessageDateTime(now);
      if (dateTimeToEpochMinutes(candidate) < dateTimeToEpochMinutes(floorDt)) {
        return { ...floorDt };
      }
      return candidate;
    }
    return null;
  }

  const timeOnlyMatch = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(cleaned);
  if (timeOnlyMatch) {
    const hour = Number(timeOnlyMatch[1]);
    const minute = Number(timeOnlyMatch[2]);
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      const candidate: MessageDateTime = {
        year: base.year,
        month: base.month,
        day: base.day,
        hour,
        minute,
      };
      const floorDt = prevDt ?? dateToMessageDateTime(now);
      if (dateTimeToEpochMinutes(candidate) < dateTimeToEpochMinutes(floorDt)) {
        return { ...floorDt };
      }
      return candidate;
    }
  }
  return null;
}

export interface ParsedAiResponse {
  text: string;
  inferredSentAt: MessageDateTime | null;
  fileMedia?: ChatFileMedia;
}

function createStructuredFileMedia(
  rawFilename: string,
  customSizeLabel?: string,
  rawPrompt?: string
): ChatFileMedia | undefined {
  if (!rawFilename.trim()) {
    return undefined;
  }
  const preliminaryKind = detectFileMediaKind(rawFilename, '');
  const safeName = sanitizeGeneratedFilename(rawFilename, preliminaryKind);
  const kind = detectFileMediaKind(safeName, '');
  const fallbackMeta = formatNightcordFileMeta(
    buildDefaultDummySizeBytes(kind),
    safeName,
    kind
  );
  const mediaPrompt = rawPrompt?.trim();
  return {
    mediaId: '',
    filename: safeName,
    kind,
    sizeLabel: customSizeLabel?.trim() || fallbackMeta.sizeLabel,
    fileType: extractFileType(safeName) || fallbackMeta.fileType,
    displayMode: 'card',
    ...(mediaPrompt ? { mediaPrompt: mediaPrompt.slice(0, 400) } : {}),
  };
}

export function parseStructuredJsonReply(
  rawText: string,
  characterName: string,
  prevDt?: MessageDateTime | null,
  now: Date = new Date()
): { text: string; sentAt: MessageDateTime | null; fileMedia?: ChatFileMedia } | null {
  const trimmed = stripThinkingTags(rawText);
  if (!trimmed) {
    return null;
  }
  let candidateJson = trimmed;
  if (candidateJson.startsWith('```')) {
    const firstBreak = candidateJson.indexOf('\n');
    const lastFence = candidateJson.lastIndexOf('```');
    if (firstBreak !== -1 && lastFence > firstBreak) {
      candidateJson = candidateJson.slice(firstBreak + 1, lastFence).trim();
    }
  }
  if (!candidateJson.startsWith('{') || !candidateJson.endsWith('}')) {
    return null;
  }
  try {
    const parsed = JSON.parse(candidateJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    const msgField =
      typeof parsed.message === 'string'
        ? parsed.message
        : typeof parsed.reply === 'string'
          ? parsed.reply
          : typeof parsed.text === 'string'
            ? parsed.text
            : typeof parsed.content === 'string'
              ? parsed.content
              : null;
    if (msgField === null) {
      return null;
    }
    const timeField =
      typeof parsed.send_time === 'string'
        ? parsed.send_time
        : typeof parsed.sendTime === 'string'
          ? parsed.sendTime
          : typeof parsed.timestamp === 'string'
            ? parsed.timestamp
            : '';
    const sentAt = timeField ? parseAiDateTimeTag(timeField, prevDt, now) : null;
    let fileMedia: ChatFileMedia | undefined;
    const rawFile = parsed.attach_file ?? parsed.file;
    if (rawFile && typeof rawFile === 'object' && !Array.isArray(rawFile)) {
      const fileObj = rawFile as Record<string, unknown>;
      if (typeof fileObj.filename === 'string') {
        const mediaPrompt =
          typeof fileObj.media_prompt === 'string'
            ? fileObj.media_prompt
            : typeof fileObj.mediaPrompt === 'string'
              ? fileObj.mediaPrompt
              : typeof fileObj.prompt === 'string'
                ? fileObj.prompt
                : undefined;
        fileMedia = createStructuredFileMedia(
          fileObj.filename,
          typeof fileObj.size_label === 'string'
            ? fileObj.size_label
            : typeof fileObj.sizeLabel === 'string'
              ? fileObj.sizeLabel
              : undefined,
          mediaPrompt
        );
      }
    } else if (typeof rawFile === 'string' && rawFile.trim()) {
      fileMedia = createStructuredFileMedia(rawFile);
    }
    return {
      text: stripSpeakerPrefix(msgField, characterName),
      sentAt,
      fileMedia,
    };
  } catch {
    return null;
  }
}

export function parseAiModelOutput(
  rawText: string,
  characterName: string
): ParsedAiResponse {
  let working = stripSpeakerPrefix(rawText, characterName);
  let fileMedia: ChatFileMedia | undefined;

  const filePattern = /\[\[FILE:([^|\]]+)(?:\|([^|\]]*))?(?:\|([^\]]*))?\]\]/i;
  const fileMatch = filePattern.exec(working);
  if (fileMatch) {
    fileMedia = createStructuredFileMedia(fileMatch[1], fileMatch[2], fileMatch[3]);
    working = working.replace(filePattern, '').trim();
  }

  return {
    text: stripSpeakerPrefix(working, characterName),
    inferredSentAt: null,
    fileMedia,
  };
}

async function safeFetch(
  input: string,
  init?: RequestInit,
  meta?: {
    protocol?: AiProtocol;
    model?: string;
    stage?: AiRequestStage;
    method?: string;
    requestSummary?: string;
  }
): Promise<Response> {
  const startedAt = Date.now();
  const method = meta?.method ?? (init?.method ? String(init.method).toUpperCase() : 'GET');
  try {
    return await fetch(input, init);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const msg = err instanceof Error ? err.message : 'Network error';
    throw new AiRequestError(`CORS / Network error: ${msg}`, {
      code: 'CORS_OR_NETWORK',
      method,
      latencyMs,
      requestSummary: meta?.requestSummary,
      endpointUrl: input,
      protocol: meta?.protocol,
      model: meta?.model,
      stage: meta?.stage,
    });
  }
}

export async function executeBrowserWebSearch(
  rawQuery: string,
  signal?: AbortSignal
): Promise<string> {
  const query = rawQuery.trim();
  if (!query) {
    return 'Empty search query.';
  }
  const hasKana = /[\u3040-\u30ff]/.test(query);
  const hasCjk = /[\u4e00-\u9fff]/.test(query);
  const wikiLang = hasKana ? 'ja' : hasCjk ? 'zh' : 'en';

  const endpoint = `https://${wikiLang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
    query
  )}&srlimit=4&utf8=1&format=json&origin=*`;

  try {
    const res = await safeFetch(endpoint, { signal });
    if (!res.ok) {
      return `Web search returned HTTP ${res.status}.`;
    }
    const data = (await res.json()) as {
      query?: { search?: { title?: string; snippet?: string }[] };
    };
    const rows = data.query?.search ?? [];
    if (rows.length === 0) {
      if (wikiLang !== 'en') {
        const fallbackUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
          query
        )}&srlimit=3&utf8=1&format=json&origin=*`;
        const enRes = await safeFetch(fallbackUrl, { signal });
        if (enRes.ok) {
          const enData = (await enRes.json()) as {
            query?: { search?: { title?: string; snippet?: string }[] };
          };
          const enRows = enData.query?.search ?? [];
          if (enRows.length > 0) {
            return enRows
              .map(
                (item, idx) =>
                  `${idx + 1}. ${item.title ?? ''}: ${(item.snippet ?? '')
                    .replace(/<[^>]+>/g, '')
                    .trim()}`
              )
              .join('\n');
          }
        }
      }
      return 'No relevant search results found.';
    }
    return rows
      .map(
        (item, idx) =>
          `${idx + 1}. ${item.title ?? ''}: ${(item.snippet ?? '').replace(/<[^>]+>/g, '').trim()}`
      )
      .join('\n');
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    return `Web search unavailable (${err instanceof Error ? err.message : 'network error'}).`;
  }
}

const SET_SEND_TIME_SCHEMA = {
  type: 'object',
  properties: {
    send_time: {
      type: 'string',
      description:
        'Date and time when this message is sent in 24-hour format YYYY-MM-DD HH:mm, not earlier than the previous message.',
    },
  },
  required: ['send_time'],
};

const WEB_SEARCH_SCHEMA = {
  type: 'object',
  properties: {
    query: {
      type: 'string',
      description: 'Concise search query for current facts or reference info.',
    },
  },
  required: ['query'],
};

function parseToolTimeArg(
  rawArgs: unknown,
  prevDt?: MessageDateTime | null,
  now: Date = new Date()
): MessageDateTime | null {
  if (!rawArgs) {
    return null;
  }
  let obj: Record<string, unknown> | null = null;
  if (typeof rawArgs === 'string') {
    try {
      obj = JSON.parse(rawArgs) as Record<string, unknown>;
    } catch {
      return parseAiDateTimeTag(rawArgs, prevDt, now);
    }
  } else if (typeof rawArgs === 'object') {
    obj = rawArgs as Record<string, unknown>;
  }
  if (!obj) {
    return null;
  }
  const rawVal =
    typeof obj.send_time === 'string'
      ? obj.send_time
      : typeof obj.time === 'string'
        ? obj.time
        : typeof obj.timestamp === 'string'
          ? obj.timestamp
          : '';
  return rawVal ? parseAiDateTimeTag(rawVal, prevDt, now) : null;
}

function parseSearchQueryArg(rawArgs: unknown): string {
  if (!rawArgs) {
    return '';
  }
  if (typeof rawArgs === 'string') {
    try {
      const obj = JSON.parse(rawArgs) as Record<string, unknown>;
      return typeof obj.query === 'string' ? obj.query : rawArgs;
    } catch {
      return rawArgs;
    }
  }
  if (typeof rawArgs === 'object') {
    const obj = rawArgs as Record<string, unknown>;
    return typeof obj.query === 'string' ? obj.query : '';
  }
  return '';
}

export function createEmptyUsageTotals(): AiUsageTotals {
  return {
    requestCount: 0,
    knownUsageRequestCount: 0,
    unknownUsageRequestCount: 0,
    inputTokens: null,
    outputTokens: null,
    totalTokens: null,
    thinkingTokens: null,
    cachedTokens: null,
    extraTokens: {},
  };
}

export function createEmptyUsageState(): AiUsageState {
  return {
    session: createEmptyUsageTotals(),
    sessionRecords: [],
    history: createEmptyUsageTotals(),
    historyRecords: [],
  };
}

function toFiniteNonNegInt(val: unknown): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) {
    return null;
  }
  return Math.round(val);
}

function addNullableTokenSum(current: number | null, incoming: number | null): number | null {
  if (incoming === null) {
    return current;
  }
  return (current ?? 0) + incoming;
}

export function extractProviderUsage(
  protocol: AiProtocol,
  rawData: unknown
): {
  usageKnown: boolean;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  thinkingTokens: number | null;
  cachedTokens: number | null;
  extraTokens: Record<string, number>;
} {
  const empty = {
    usageKnown: false,
    inputTokens: null,
    outputTokens: null,
    totalTokens: null,
    thinkingTokens: null,
    cachedTokens: null,
    extraTokens: {} as Record<string, number>,
  };
  if (!rawData || typeof rawData !== 'object' || Array.isArray(rawData)) {
    return empty;
  }
  const data = rawData as Record<string, unknown>;
  const extraTokens: Record<string, number> = {};

  if (protocol === 'gemini') {
    const meta = data.usageMetadata;
    if (!meta || typeof meta !== 'object' || Array.isArray(meta)) {
      return empty;
    }
    const u = meta as Record<string, unknown>;
    const inputTokens = toFiniteNonNegInt(u.promptTokenCount);
    const outputTokens = toFiniteNonNegInt(u.candidatesTokenCount);
    const totalTokens = toFiniteNonNegInt(u.totalTokenCount);
    const thinkingTokens = toFiniteNonNegInt(u.thoughtsTokenCount);
    const cachedTokens = toFiniteNonNegInt(u.cachedContentTokenCount);
    const toolPromptTokens = toFiniteNonNegInt(u.toolUsePromptTokenCount);
    if (toolPromptTokens !== null) {
      extraTokens.tool_use_prompt_tokens = toolPromptTokens;
    }
    const knownKeys = [
      'promptTokenCount',
      'candidatesTokenCount',
      'totalTokenCount',
      'thoughtsTokenCount',
      'cachedContentTokenCount',
      'toolUsePromptTokenCount',
    ];
    for (const [key, val] of Object.entries(u)) {
      if (knownKeys.includes(key)) {
        continue;
      }
      const num = toFiniteNonNegInt(val);
      if (num !== null) {
        extraTokens[key] = num;
      }
    }
    const usageKnown =
      inputTokens !== null || outputTokens !== null || totalTokens !== null;
    if (!usageKnown) {
      return empty;
    }
    return {
      usageKnown,
      inputTokens,
      outputTokens,
      totalTokens,
      thinkingTokens,
      cachedTokens,
      extraTokens,
    };
  }

  if (protocol === 'anthropic') {
    const usage = data.usage;
    if (!usage || typeof usage !== 'object' || Array.isArray(usage)) {
      return empty;
    }
    const u = usage as Record<string, unknown>;
    const inputTokens = toFiniteNonNegInt(u.input_tokens);
    const outputTokens = toFiniteNonNegInt(u.output_tokens);
    const cachedTokens = toFiniteNonNegInt(u.cache_read_input_tokens);
    const thinkingTokens = toFiniteNonNegInt(u.thinking_tokens);
    const cacheCreationTokens = toFiniteNonNegInt(u.cache_creation_input_tokens);
    if (cacheCreationTokens !== null) {
      extraTokens.cache_creation_input_tokens = cacheCreationTokens;
    }
    const serverToolUse = u.server_tool_use;
    if (serverToolUse && typeof serverToolUse === 'object' && !Array.isArray(serverToolUse)) {
      const searchRequests = toFiniteNonNegInt(
        (serverToolUse as Record<string, unknown>).web_search_requests
      );
      if (searchRequests !== null) {
        extraTokens.web_search_requests = searchRequests;
      }
    }
    const explicitTotal = toFiniteNonNegInt(u.total_tokens);
    const totalTokens =
      explicitTotal !== null
        ? explicitTotal
        : inputTokens !== null && outputTokens !== null
          ? inputTokens + outputTokens
          : null;
    const usageKnown =
      inputTokens !== null || outputTokens !== null || totalTokens !== null;
    if (!usageKnown) {
      return empty;
    }
    return {
      usageKnown,
      inputTokens,
      outputTokens,
      totalTokens,
      thinkingTokens,
      cachedTokens,
      extraTokens,
    };
  }

  const usage = data.usage;
  if (!usage || typeof usage !== 'object' || Array.isArray(usage)) {
    return empty;
  }
  const u = usage as Record<string, unknown>;
  const inputTokens =
    toFiniteNonNegInt(u.prompt_tokens) ?? toFiniteNonNegInt(u.input_tokens);
  const outputTokens =
    toFiniteNonNegInt(u.completion_tokens) ?? toFiniteNonNegInt(u.output_tokens);
  const explicitTotal = toFiniteNonNegInt(u.total_tokens);
  const totalTokens =
    explicitTotal !== null
      ? explicitTotal
      : inputTokens !== null && outputTokens !== null
        ? inputTokens + outputTokens
        : null;

  const compDetails =
    u.completion_tokens_details &&
    typeof u.completion_tokens_details === 'object' &&
    !Array.isArray(u.completion_tokens_details)
      ? (u.completion_tokens_details as Record<string, unknown>)
      : null;
  const promptDetails =
    u.prompt_tokens_details &&
    typeof u.prompt_tokens_details === 'object' &&
    !Array.isArray(u.prompt_tokens_details)
      ? (u.prompt_tokens_details as Record<string, unknown>)
      : null;

  const thinkingTokens =
    toFiniteNonNegInt(compDetails?.reasoning_tokens) ??
    toFiniteNonNegInt(u.reasoning_tokens);
  const cachedTokens =
    toFiniteNonNegInt(promptDetails?.cached_tokens) ??
    toFiniteNonNegInt(u.prompt_cache_hit_tokens) ??
    toFiniteNonNegInt(u.cached_tokens);

  const cacheMissTokens = toFiniteNonNegInt(u.prompt_cache_miss_tokens);
  if (cacheMissTokens !== null) {
    extraTokens.prompt_cache_miss_tokens = cacheMissTokens;
  }
  if (promptDetails) {
    for (const [k, v] of Object.entries(promptDetails)) {
      if (k === 'cached_tokens') {
        continue;
      }
      const num = toFiniteNonNegInt(v);
      if (num !== null && num > 0) {
        extraTokens[`prompt_${k}`] = num;
      }
    }
  }
  if (compDetails) {
    for (const [k, v] of Object.entries(compDetails)) {
      if (k === 'reasoning_tokens') {
        continue;
      }
      const num = toFiniteNonNegInt(v);
      if (num !== null && num > 0) {
        extraTokens[`completion_${k}`] = num;
      }
    }
  }

  const usageKnown =
    inputTokens !== null || outputTokens !== null || totalTokens !== null;
  if (!usageKnown) {
    return empty;
  }
  return {
    usageKnown,
    inputTokens,
    outputTokens,
    totalTokens,
    thinkingTokens,
    cachedTokens,
    extraTokens,
  };
}

export function applyUsageRecordToTotals(
  totals: AiUsageTotals,
  record: AiUsageRecord
): AiUsageTotals {
  const nextExtra: Record<string, number> = { ...totals.extraTokens };
  if (record.extraTokens) {
    for (const [key, val] of Object.entries(record.extraTokens)) {
      if (typeof val === 'number' && Number.isFinite(val)) {
        nextExtra[key] = (nextExtra[key] ?? 0) + val;
      }
    }
  }
  return {
    requestCount: totals.requestCount + 1,
    knownUsageRequestCount: totals.knownUsageRequestCount + (record.usageKnown ? 1 : 0),
    unknownUsageRequestCount: totals.unknownUsageRequestCount + (record.usageKnown ? 0 : 1),
    inputTokens: addNullableTokenSum(totals.inputTokens, record.inputTokens),
    outputTokens: addNullableTokenSum(totals.outputTokens, record.outputTokens),
    totalTokens: addNullableTokenSum(totals.totalTokens, record.totalTokens),
    thinkingTokens: addNullableTokenSum(totals.thinkingTokens, record.thinkingTokens),
    cachedTokens: addNullableTokenSum(totals.cachedTokens, record.cachedTokens),
    extraTokens: nextExtra,
  };
}

export function appendUsageRecordToState(
  state: AiUsageState,
  record: AiUsageRecord,
  maxRecords: number = 200
): AiUsageState {
  return {
    session: applyUsageRecordToTotals(state.session, record),
    sessionRecords: [record, ...state.sessionRecords].slice(0, maxRecords),
    history: applyUsageRecordToTotals(state.history, record),
    historyRecords: [record, ...state.historyRecords].slice(0, maxRecords),
  };
}

export function resetSessionUsageState(state: AiUsageState): AiUsageState {
  return {
    session: createEmptyUsageTotals(),
    sessionRecords: [],
    history: state.history,
    historyRecords: state.historyRecords,
  };
}

function sanitizeUsageTotals(raw: unknown): AiUsageTotals {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createEmptyUsageTotals();
  }
  const obj = raw as Record<string, unknown>;
  const extraTokens: Record<string, number> = {};
  if (obj.extraTokens && typeof obj.extraTokens === 'object' && !Array.isArray(obj.extraTokens)) {
    for (const [k, v] of Object.entries(obj.extraTokens as Record<string, unknown>)) {
      const n = toFiniteNonNegInt(v);
      if (n !== null) {
        extraTokens[k] = n;
      }
    }
  }
  return {
    requestCount: toFiniteNonNegInt(obj.requestCount) ?? 0,
    knownUsageRequestCount: toFiniteNonNegInt(obj.knownUsageRequestCount) ?? 0,
    unknownUsageRequestCount: toFiniteNonNegInt(obj.unknownUsageRequestCount) ?? 0,
    inputTokens: toFiniteNonNegInt(obj.inputTokens),
    outputTokens: toFiniteNonNegInt(obj.outputTokens),
    totalTokens: toFiniteNonNegInt(obj.totalTokens),
    thinkingTokens: toFiniteNonNegInt(obj.thinkingTokens),
    cachedTokens: toFiniteNonNegInt(obj.cachedTokens),
    extraTokens,
  };
}

function sanitizeUsageRecords(raw: unknown): AiUsageRecord[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const result: AiUsageRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue;
    }
    const r = item as Record<string, unknown>;
    if (typeof r.id !== 'string' || typeof r.model !== 'string') {
      continue;
    }
    const extraTokens: Record<string, number> = {};
    if (r.extraTokens && typeof r.extraTokens === 'object' && !Array.isArray(r.extraTokens)) {
      for (const [k, v] of Object.entries(r.extraTokens as Record<string, unknown>)) {
        const n = toFiniteNonNegInt(v);
        if (n !== null) {
          extraTokens[k] = n;
        }
      }
    }
    const purpose: AiUsagePurpose =
      r.purpose === 'follow_up' ||
      r.purpose === 'auto_chat' ||
      r.purpose === 'continue' ||
      r.purpose === 'regenerate' ||
      r.purpose === 'time_analysis' ||
      r.purpose === 'media_gen' ||
      r.purpose === 'text_file' ||
      r.purpose === 'test'
        ? r.purpose
        : 'chat';
    result.push({
      id: r.id,
      timestampIso:
        typeof r.timestampIso === 'string' ? r.timestampIso : new Date().toISOString(),
      protocol: sanitizeAiProtocol(r.protocol),
      model: r.model,
      characterId: typeof r.characterId === 'string' ? r.characterId : '',
      characterName: typeof r.characterName === 'string' ? r.characterName : '',
      purpose,
      status: r.status === 'error' ? 'error' : 'ok',
      usageKnown: Boolean(r.usageKnown),
      inputTokens: toFiniteNonNegInt(r.inputTokens),
      outputTokens: toFiniteNonNegInt(r.outputTokens),
      totalTokens: toFiniteNonNegInt(r.totalTokens),
      thinkingTokens: toFiniteNonNegInt(r.thinkingTokens),
      cachedTokens: toFiniteNonNegInt(r.cachedTokens),
      ...(Object.keys(extraTokens).length > 0 ? { extraTokens } : {}),
      ...(typeof r.latencyMs === 'number' && Number.isFinite(r.latencyMs)
        ? { latencyMs: Math.max(0, Math.round(r.latencyMs)) }
        : {}),
    });
  }
  return result.slice(0, 200);
}

export function sanitizeAiUsageState(
  rawHistory?: unknown,
  rawSession?: unknown
): AiUsageState {
  const histObj =
    rawHistory && typeof rawHistory === 'object' && !Array.isArray(rawHistory)
      ? (rawHistory as Record<string, unknown>)
      : {};
  const sessObj =
    rawSession && typeof rawSession === 'object' && !Array.isArray(rawSession)
      ? (rawSession as Record<string, unknown>)
      : {};
  return {
    session: sanitizeUsageTotals(sessObj.session),
    sessionRecords: sanitizeUsageRecords(sessObj.sessionRecords),
    history: sanitizeUsageTotals(histObj.history),
    historyRecords: sanitizeUsageRecords(histObj.historyRecords),
  };
}

function buildUsageRecord(params: {
  protocol: AiProtocol;
  model: string;
  characterId: string;
  characterName: string;
  purpose: AiUsagePurpose;
  status: 'ok' | 'error';
  rawData?: unknown;
  latencyMs?: number;
}): AiUsageRecord {
  const parsed = params.rawData
    ? extractProviderUsage(params.protocol, params.rawData)
    : {
        usageKnown: false,
        inputTokens: null,
        outputTokens: null,
        totalTokens: null,
        thinkingTokens: null,
        cachedTokens: null,
        extraTokens: {},
      };
  return {
    id: `usage-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestampIso: new Date().toISOString(),
    protocol: params.protocol,
    model: params.model,
    characterId: params.characterId,
    characterName: params.characterName,
    purpose: params.purpose,
    status: params.status,
    usageKnown: parsed.usageKnown,
    inputTokens: parsed.inputTokens,
    outputTokens: parsed.outputTokens,
    totalTokens: parsed.totalTokens,
    thinkingTokens: parsed.thinkingTokens,
    cachedTokens: parsed.cachedTokens,
    ...(Object.keys(parsed.extraTokens).length > 0
      ? { extraTokens: parsed.extraTokens }
      : {}),
    ...(typeof params.latencyMs === 'number'
      ? { latencyMs: Math.max(1, Math.round(params.latencyMs)) }
      : {}),
  };
}

const GEMINI_STRUCTURED_REPLY_SCHEMA = {
  type: 'object',
  properties: {
    send_time: {
      type: 'string',
      description: 'Send timestamp in 24-hour YYYY-MM-DD HH:mm format.',
    },
    message: {
      type: 'string',
      description: 'Spoken chat message body only, with zero dates or timestamps inside.',
    },
  },
  required: ['send_time', 'message'],
};

const STRUCTURED_JSON_TIME_INSTRUCTION =
  'Respond strictly as a JSON object with keys "send_time" (string in YYYY-MM-DD HH:mm format) and "message" (string containing ONLY your spoken chat reply with NO timestamps or dates inside).';

const GEMINI_TIME_ONLY_SCHEMA = {
  type: 'object',
  properties: {
    send_time: {
      type: 'string',
      description: 'Send timestamp in 24-hour YYYY-MM-DD HH:mm format.',
    },
  },
  required: ['send_time'],
};

export function parseDedicatedTimeAnalyzerOutput(
  rawText: string,
  prevDt?: MessageDateTime | null,
  now: Date = new Date()
): MessageDateTime | null {
  const trimmed = stripThinkingTags(rawText);
  if (!trimmed) {
    return null;
  }

  let candidateJson = trimmed;
  if (candidateJson.startsWith('```')) {
    const firstBreak = candidateJson.indexOf('\n');
    const lastFence = candidateJson.lastIndexOf('```');
    if (firstBreak !== -1 && lastFence > firstBreak) {
      candidateJson = candidateJson.slice(firstBreak + 1, lastFence).trim();
    }
  }
  const firstBrace = candidateJson.indexOf('{');
  const lastBrace = candidateJson.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const jsonSlice = candidateJson.slice(firstBrace, lastBrace + 1);
    const parsedFromJson = parseToolTimeArg(jsonSlice, prevDt, now);
    if (parsedFromJson) {
      return parsedFromJson;
    }
  }

  const fullMatches = Array.from(
    trimmed.matchAll(/(\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[T\s]+)\d{1,2}:\d{2})(?::\d{2})?/g)
  );
  if (fullMatches.length > 0) {
    const lastFull = fullMatches[fullMatches.length - 1][1];
    const parsedFull = parseAiDateTimeTag(lastFull, prevDt, now);
    if (parsedFull) {
      return parsedFull;
    }
  }

  const clockMatches = Array.from(trimmed.matchAll(/\b(\d{1,2}:\d{2})(?::\d{2})?\b/g));
  if (clockMatches.length > 0) {
    const lastClock = clockMatches[clockMatches.length - 1][1];
    const parsedClock = parseAiDateTimeTag(lastClock, prevDt, now);
    if (parsedClock) {
      return parsedClock;
    }
  }

  return null;
}

export function buildDedicatedTimeAnalyzerPrompt(params: {
  speakerName: string;
  cleanedReply: string;
  fileMedia?: ChatFileMedia;
  history: ChatMessage[];
  timeFrequency: AiTimeFrequency;
  members?: VoiceMember[];
  allCharacters: CharacterProfile[];
  prevDt?: MessageDateTime | null;
  now?: Date;
}): {
  systemInstruction: string;
  userPrompt: string;
} {
  const now = params.now ?? new Date();
  const simStartDt = dateToMessageDateTime(now);
  const anchorDt = params.prevDt ?? simStartDt;
  const simStartStd = formatStandardDateTime(simStartDt);
  const anchorStd = formatStandardDateTime(anchorDt);
  const anchorBadge = formatDateTimeBadge(anchorDt);
  const members = params.members ?? [];

  const timelineLines = params.history
    .slice(-8)
    .map((msg) => {
      const dt = getMessageDateTime(msg, now);
      const stamp = dt ? formatStandardDateTime(dt) : msg.timestamp;
      const msgText = msg.text?.trim() ?? '';
      const body = msgText
        ? msgText.slice(0, 120)
        : msg.fileMedia
          ? `[File: ${msg.fileMedia.filename}]`
          : msg.imageMedia
            ? `[Image: ${msg.imageMedia.filename}]`
            : msg.voiceMedia
              ? `[Voice: ${msg.voiceMedia.filename}]`
              : '';
      return `- [${stamp}] ${msg.username}: ${body}`;
    })
    .filter(Boolean);

  const presenceLines =
    members.length > 0
      ? params.allCharacters
          .map((c) => {
            const m = members.find((item) => item.id === c.id);
            return `- ${c.name}: ${describeMemberPresenceStatus(m)}`;
          })
          .join('\n')
      : '';

  const replyPreview = [
    params.cleanedReply.trim(),
    params.fileMedia ? `[File: ${params.fileMedia.filename}]` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const systemInstruction = [
    'You are a silent timestamp metadata analyzer for a group chat simulation.',
    'Your ONLY task is to choose a realistic send timestamp for the latest message.',
    'Do NOT write chat dialogue, explanations, or markdown fences.',
    'Respond ONLY with a single JSON object matching {"send_time":"YYYY-MM-DD HH:mm"}.',
  ].join(' ');

  const userPrompt = [
    `Local webpage simulation start time: ${simStartStd}`,
    params.prevDt
      ? `Previous message timestamp (STRICT LOWER BOUND — send_time MUST be >= ${anchorStd}): ${anchorStd} (${anchorBadge})`
      : `Conversation start lower bound (STRICT LOWER BOUND — send_time MUST be >= ${anchorStd}): ${anchorStd}`,
    buildTimeFrequencyDirective(params.timeFrequency),
    buildTimePacingGuardrail(params.timeFrequency, params.history, now),
    presenceLines ? `Room member statuses:\n${presenceLines}` : '',
    timelineLines.length > 0 ? `Recent timeline:\n${timelineLines.join('\n')}` : '',
    `Incoming message to timestamp:\n[${params.speakerName}]: ${replyPreview || '(attachment)'}`,
    `Output ONLY {"send_time":"YYYY-MM-DD HH:mm"} at or after ${anchorStd}.`,
  ]
    .filter(Boolean)
    .join('\n\n');

  return { systemInstruction, userPrompt };
}

async function requestDedicatedSendTimeInference(params: {
  targetCharacter: CharacterProfile;
  creds: {
    protocol: AiProtocol;
    baseUrl: string;
    apiKey: string;
    model: string;
  };
  url: string;
  history: ChatMessage[];
  cleanedReply: string;
  fileMedia?: ChatFileMedia;
  globalConfig: AiGlobalConfig;
  allCharacters: CharacterProfile[];
  members?: VoiceMember[];
  prevDt?: MessageDateTime | null;
  now: Date;
  signal?: AbortSignal;
  onUsageRecord?: (record: AiUsageRecord) => void;
}): Promise<MessageDateTime | null> {
  const { systemInstruction, userPrompt } = buildDedicatedTimeAnalyzerPrompt({
    speakerName: params.targetCharacter.name,
    cleanedReply: params.cleanedReply,
    fileMedia: params.fileMedia,
    history: params.history,
    timeFrequency: params.globalConfig.timeFrequency,
    members: params.members,
    allCharacters: params.allCharacters,
    prevDt: params.prevDt,
    now: params.now,
  });

  const emitAnalyzerUsage = (status: 'ok' | 'error', rawData: unknown, latencyMs: number) => {
    const rec = buildUsageRecord({
      protocol: params.creds.protocol,
      model: params.creds.model,
      characterId: params.targetCharacter.id,
      characterName: params.targetCharacter.name,
      purpose: 'time_analysis',
      status,
      rawData,
      latencyMs,
    });
    params.onUsageRecord?.(rec);
  };

  try {
    if (params.creds.protocol === 'openai' || params.creds.protocol === 'deepseek') {
      let useJsonMode = true;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const payload: Record<string, unknown> = {
          model: params.creds.model,
          temperature: 0.7,
          max_tokens: 256,
          messages: [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: userPrompt },
          ],
        };
        if (useJsonMode) {
          payload.response_format = { type: 'json_object' };
        }
        const startedAt = Date.now();
        const response = await safeFetch(params.url, {
          method: 'POST',
          signal: params.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${params.creds.apiKey}`,
          },
          body: JSON.stringify(payload),
        });
        const latencyMs = Math.max(1, Date.now() - startedAt);
        if (!response.ok) {
          emitAnalyzerUsage('error', undefined, latencyMs);
          if (useJsonMode && (response.status === 400 || response.status === 422)) {
            useJsonMode = false;
            continue;
          }
          return null;
        }
        const data = (await response.json()) as {
          choices?: {
            message?: {
              content?: string | { text?: string }[] | null;
            };
          }[];
        };
        emitAnalyzerUsage('ok', data, latencyMs);
        const rawContent = data.choices?.[0]?.message?.content;
        const text =
          typeof rawContent === 'string'
            ? rawContent
            : Array.isArray(rawContent)
              ? rawContent.map((part) => part.text ?? '').join('')
              : '';
        return parseDedicatedTimeAnalyzerOutput(text, params.prevDt, params.now);
      }
      return null;
    }

    if (params.creds.protocol === 'gemini') {
      let useJsonSchema = true;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const generationConfig: Record<string, unknown> = {
          temperature: 0.7,
          maxOutputTokens: 256,
        };
        if (useJsonSchema) {
          generationConfig.responseMimeType = 'application/json';
          generationConfig.responseSchema = GEMINI_TIME_ONLY_SCHEMA;
        }
        const startedAt = Date.now();
        const response = await safeFetch(params.url, {
          method: 'POST',
          signal: params.signal,
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            generationConfig,
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          }),
        });
        const latencyMs = Math.max(1, Date.now() - startedAt);
        if (!response.ok) {
          emitAnalyzerUsage('error', undefined, latencyMs);
          if (useJsonSchema && (response.status === 400 || response.status === 422)) {
            useJsonSchema = false;
            continue;
          }
          return null;
        }
        const data = (await response.json()) as {
          candidates?: {
            content?: {
              parts?: { text?: string; thought?: boolean }[];
            };
          }[];
        };
        emitAnalyzerUsage('ok', data, latencyMs);
        const parts = data.candidates?.[0]?.content?.parts ?? [];
        const text = parts
          .filter((p) => typeof p.text === 'string' && !p.thought)
          .map((p) => p.text ?? '')
          .join('');
        return parseDedicatedTimeAnalyzerOutput(text, params.prevDt, params.now);
      }
      return null;
    }

    const startedAt = Date.now();
    const response = await safeFetch(params.url, {
      method: 'POST',
      signal: params.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': params.creds.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: params.creds.model,
        max_tokens: 256,
        temperature: 0.7,
        system: systemInstruction,
        messages: [{ role: 'user', content: userPrompt }],
      }),
    });
    const latencyMs = Math.max(1, Date.now() - startedAt);
    if (!response.ok) {
      emitAnalyzerUsage('error', undefined, latencyMs);
      return null;
    }
    const data = (await response.json()) as {
      content?: { type?: string; text?: string }[];
    };
    emitAnalyzerUsage('ok', data, latencyMs);
    const text = (data.content ?? [])
      .filter((block) => block.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text ?? '')
      .join('');
    return parseDedicatedTimeAnalyzerOutput(text, params.prevDt, params.now);
  } catch (err) {
    if (
      (err instanceof DOMException && err.name === 'AbortError') ||
      (err instanceof Error && err.name === 'AbortError')
    ) {
      throw err;
    }
    return null;
  }
}

export async function requestAiCompletion(params: {
  targetCharacter: CharacterProfile;
  charConfig: AiCharacterConfig;
  globalConfig: AiGlobalConfig;
  history: ChatMessage[];
  allCharacters: CharacterProfile[];
  members?: VoiceMember[];
  signal?: AbortSignal;
  purpose?: AiUsagePurpose;
  companionTargetDt?: MessageDateTime | null;
  replyLengthException?: boolean;
  onUsageRecord?: (record: AiUsageRecord) => void;
}): Promise<AiCompletionResult> {
  const creds = resolveEffectiveAiCredentials(params.charConfig, params.globalConfig);
  if (!creds.ready) {
    throw new AiRequestError('NO_API_KEY', {
      code: 'NO_API_KEY',
      protocol: creds.protocol,
      model: creds.model,
      endpointUrl: creds.baseUrl,
      stage: params.purpose ?? 'chat',
    });
  }

  const now = new Date();
  const prevDt = getLastMessageDateTime(params.history, now);
  const needTimeTool = params.globalConfig.timeMode === 'ai_inferred';
  const needWebSearch = Boolean(params.globalConfig.webSearchEnabled);
  const wantThinking = Boolean(params.globalConfig.thinkingEnabled);
  const purpose: AiUsagePurpose = params.purpose ?? 'chat';
  const collectedUsageRecords: AiUsageRecord[] = [];

  const emitUsage = (status: 'ok' | 'error', rawData: unknown, latencyMs: number) => {
    const rec = buildUsageRecord({
      protocol: creds.protocol,
      model: creds.model,
      characterId: params.targetCharacter.id,
      characterName: params.targetCharacter.name,
      purpose,
      status,
      rawData,
      latencyMs,
    });
    collectedUsageRecords.push(rec);
    params.onUsageRecord?.(rec);
  };

  const { url } = normalizeAiEndpoint(creds.protocol, creds.baseUrl, creds.model, creds.apiKey);

  const finalizeCompletion = async (
    rawText: string,
    sentAt: MessageDateTime | null,
    fileMedia?: ChatFileMedia
  ): Promise<AiCompletionResult> => {
    let finalSentAt = sentAt;
    if (needTimeTool && params.companionTargetDt) {
      finalSentAt = params.companionTargetDt;
    } else if (needTimeTool && !finalSentAt && (rawText || fileMedia)) {
      finalSentAt = await requestDedicatedSendTimeInference({
        targetCharacter: params.targetCharacter,
        creds,
        url,
        history: params.history,
        cleanedReply: rawText,
        fileMedia,
        globalConfig: params.globalConfig,
        allCharacters: params.allCharacters,
        members: params.members,
        prevDt,
        now,
        signal: params.signal,
        onUsageRecord: (rec) => {
          collectedUsageRecords.push(rec);
          params.onUsageRecord?.(rec);
        },
      });
    }
    return {
      rawText,
      toolSentAt: finalSentAt,
      ...(fileMedia ? { structuredFileMedia: fileMedia } : {}),
      usageRecords: collectedUsageRecords,
    };
  };

  const enabledMediaKinds: FileMediaKind[] = [];
  if (params.globalConfig.textFileConfig?.enabled !== false) {
    enabledMediaKinds.push('text');
  }
  if (params.globalConfig.imageGenConfig?.enabled) {
    enabledMediaKinds.push('image');
  }
  if (params.globalConfig.musicGenConfig?.enabled) {
    enabledMediaKinds.push('audio');
  }
  if (params.globalConfig.videoGenConfig?.enabled) {
    enabledMediaKinds.push('video');
  }

  const { systemInstruction, turns } = buildAiChatPayload(
    params.targetCharacter,
    params.history,
    creds.systemPrompt,
    params.allCharacters,
    {
      userDisplayName: params.globalConfig.userDisplayName || 'あなた',
      userPersona: params.globalConfig.userPersona,
      worldviewPrompt: params.globalConfig.worldviewPrompt,
      timeMode: params.globalConfig.timeMode,
      timeFrequency: params.globalConfig.timeFrequency,
      outputLanguage: params.globalConfig.outputLanguage,
      replyLength: params.globalConfig.replyLength,
      replyLengthException: params.replyLengthException,
      detailedMaxChars: params.globalConfig.detailedMaxChars,
      fileFrequency: params.globalConfig.fileFrequency,
      enabledMediaKinds,
      companionTargetDt: params.companionTargetDt,
      lastMessageDateTime: prevDt,
      now,
      members: params.members,
      webSearchEnabled: needWebSearch,
    }
  );
  const requestSummary = `turns=${turns.length}, sys=${systemInstruction.length}ch, temp=${creds.temperature}, time=${needTimeTool ? 'ai' : 'local'}, files=${params.globalConfig.fileFrequency}, search=${needWebSearch ? 'on' : 'off'}, think=${wantThinking ? 'on' : 'off'}`;

  if (creds.protocol === 'openai' || creds.protocol === 'deepseek') {
    const tools: Record<string, unknown>[] = [];
    if (needTimeTool && !params.companionTargetDt) {
      tools.push({
        type: 'function',
        function: {
          name: 'set_send_time',
          description: 'Set the timestamp of the outgoing message in YYYY-MM-DD HH:mm format.',
          parameters: SET_SEND_TIME_SCHEMA,
        },
      });
    }
    if (needWebSearch) {
      tools.push({
        type: 'function',
        function: {
          name: 'web_search',
          description: 'Search public reference knowledge on the web when factual verification is needed.',
          parameters: WEB_SEARCH_SCHEMA,
        },
      });
    }

    let messages: Record<string, unknown>[] = [
      { role: 'system', content: systemInstruction },
      ...turns,
    ];
    let toolsActive = tools.length > 0;
    let jsonModeFallback = false;
    let thinkingActive = wantThinking;
    let capturedSentAt: MessageDateTime | null = null;
    let capturedFileMedia: ChatFileMedia | undefined;

    for (let round = 0; round < 4; round += 1) {
      const isOpenAiReasoningModel = /^(o\d|gpt-5)/i.test(creds.model.trim());
      const payload: Record<string, unknown> = {
        model: creds.model,
        messages,
      };
      if (!(thinkingActive && creds.protocol === 'openai' && isOpenAiReasoningModel)) {
        payload.temperature = creds.temperature;
      }
      if (thinkingActive) {
        if (creds.protocol === 'deepseek') {
          if (!/reasoner/i.test(creds.model)) {
            payload.thinking = { type: 'enabled' };
          }
        } else {
          payload.reasoning_effort = 'medium';
        }
      }
      if (toolsActive && tools.length > 0) {
        payload.tools = tools;
        payload.tool_choice = 'auto';
      } else if (jsonModeFallback && needTimeTool && !params.companionTargetDt) {
        payload.response_format = { type: 'json_object' };
      }

      const startedAt = Date.now();
      const response = await safeFetch(
        url,
        {
          method: 'POST',
          signal: params.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${creds.apiKey}`,
          },
          body: JSON.stringify(payload),
        },
        {
          protocol: creds.protocol,
          model: creds.model,
          stage: purpose,
          method: 'POST',
          requestSummary,
        }
      );
      const latencyMs = Math.max(1, Date.now() - startedAt);

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        emitUsage('error', undefined, latencyMs);
        if (thinkingActive && (response.status === 400 || response.status === 422)) {
          thinkingActive = false;
          continue;
        }
        if (toolsActive && (response.status === 400 || response.status === 422)) {
          toolsActive = false;
          if (needTimeTool && !params.companionTargetDt) {
            jsonModeFallback = true;
            messages = [
              {
                role: 'system',
                content: `${systemInstruction}\n${STRUCTURED_JSON_TIME_INSTRUCTION}`,
              },
              ...turns,
            ];
          }
          continue;
        }
        if (jsonModeFallback && (response.status === 400 || response.status === 422)) {
          jsonModeFallback = false;
          messages = [{ role: 'system', content: systemInstruction }, ...turns];
          continue;
        }
        throw buildHttpAiError({
          status: response.status,
          rawText: errText,
          endpointUrl: url,
          protocol: creds.protocol,
          model: creds.model,
          stage: purpose,
          response,
          method: 'POST',
          latencyMs,
          requestSummary,
        });
      }

      const data = (await response.json()) as {
        choices?: {
          message?: {
            content?: string | { text?: string }[] | null;
            tool_calls?: {
              id?: string;
              function?: { name?: string; arguments?: string };
            }[];
          };
        }[];
      };
      emitUsage('ok', data, latencyMs);

      const assistantMsg = data.choices?.[0]?.message;
      const rawContent = assistantMsg?.content;
      const text =
        typeof rawContent === 'string'
          ? rawContent
          : Array.isArray(rawContent)
            ? rawContent.map((part) => part.text ?? '').join('')
            : '';

      const toolCalls = assistantMsg?.tool_calls ?? [];
      for (const tc of toolCalls) {
        if (tc.function?.name === 'set_send_time' && !capturedSentAt) {
          capturedSentAt = parseToolTimeArg(tc.function.arguments, prevDt, now);
        }
      }

      const structured = parseStructuredJsonReply(
        text,
        params.targetCharacter.name,
        prevDt,
        now
      );
      if (structured) {
        if (structured.sentAt && !capturedSentAt) {
          capturedSentAt = structured.sentAt;
        }
        if (structured.fileMedia && !capturedFileMedia) {
          capturedFileMedia = structured.fileMedia;
        }
      }
      const cleaned = structured
        ? structured.text
        : stripSpeakerPrefix(text, params.targetCharacter.name);
      const hasSearchCall = toolCalls.some((tc) => tc.function?.name === 'web_search');

      if ((cleaned || capturedFileMedia) && !hasSearchCall) {
        return await finalizeCompletion(cleaned, capturedSentAt, capturedFileMedia);
      }
      if (toolCalls.length > 0 && round < 3) {
        messages = [
          ...messages,
          {
            role: 'assistant',
            content: rawContent ?? null,
            tool_calls: toolCalls,
          },
        ];
        for (let idx = 0; idx < toolCalls.length; idx += 1) {
          const tc = toolCalls[idx];
          const toolCallId = tc.id || `call_${round}_${idx}`;
          const fnName = tc.function?.name ?? '';
          let toolOutput = '{"ok":true}';
          if (fnName === 'set_send_time') {
            const parsedDt = parseToolTimeArg(tc.function?.arguments, prevDt, now);
            if (parsedDt && !capturedSentAt) {
              capturedSentAt = parsedDt;
            }
            toolOutput = JSON.stringify({
              ok: true,
              send_time: parsedDt ? formatDateTimeBadge(parsedDt) : 'recorded',
            });
          } else if (fnName === 'web_search') {
            const q = parseSearchQueryArg(tc.function?.arguments);
            toolOutput = await executeBrowserWebSearch(q, params.signal);
          }
          messages.push({
            role: 'tool',
            tool_call_id: toolCallId,
            content: toolOutput,
          });
        }
        continue;
      }
      if (cleaned || capturedFileMedia) {
        return await finalizeCompletion(cleaned, capturedSentAt, capturedFileMedia);
      }
      break;
    }
    throw new AiRequestError('EMPTY_RESPONSE', {
      code: 'EMPTY_RESPONSE',
      method: 'POST',
      requestSummary,
      endpointUrl: url,
      protocol: creds.protocol,
      model: creds.model,
      stage: purpose,
    });
  }

  if (creds.protocol === 'gemini') {
    let contents: Record<string, unknown>[] = turns.map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content }],
    }));

    const useNativeSearch = needWebSearch;
    const useTimeDecl = needTimeTool && !params.companionTargetDt && !useNativeSearch;
    let useStructuredSchema = needTimeTool && !params.companionTargetDt && useNativeSearch;
    let toolsActive = useNativeSearch || useTimeDecl;
    let thinkingActive = wantThinking;
    let capturedSentAt: MessageDateTime | null = null;
    let capturedFileMedia: ChatFileMedia | undefined;

    for (let round = 0; round < 4; round += 1) {
      const generationConfig: Record<string, unknown> = {
        temperature: creds.temperature,
      };
      if (thinkingActive) {
        generationConfig.thinkingConfig = { thinkingBudget: 2048 };
      }
      if (useStructuredSchema) {
        generationConfig.responseMimeType = 'application/json';
        generationConfig.responseSchema = GEMINI_STRUCTURED_REPLY_SCHEMA;
      }
      const payload: Record<string, unknown> = {
        systemInstruction: {
          parts: [
            {
              text: useStructuredSchema
                ? `${systemInstruction}\n${STRUCTURED_JSON_TIME_INSTRUCTION}`
                : systemInstruction,
            },
          ],
        },
        generationConfig,
        contents,
      };
      if (toolsActive) {
        if (useNativeSearch) {
          payload.tools = [{ google_search: {} }];
        } else if (useTimeDecl) {
          payload.tools = [
            {
              functionDeclarations: [
                {
                  name: 'set_send_time',
                  description:
                    'Set the timestamp of the outgoing message in YYYY-MM-DD HH:mm format.',
                  parameters: SET_SEND_TIME_SCHEMA,
                },
              ],
            },
          ];
        }
      }

      const startedAt = Date.now();
      const response = await safeFetch(
        url,
        {
          method: 'POST',
          signal: params.signal,
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        },
        {
          protocol: creds.protocol,
          model: creds.model,
          stage: purpose,
          method: 'POST',
          requestSummary,
        }
      );
      const latencyMs = Math.max(1, Date.now() - startedAt);
      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        emitUsage('error', undefined, latencyMs);
        if (thinkingActive && (response.status === 400 || response.status === 422)) {
          thinkingActive = false;
          continue;
        }
        if (useStructuredSchema && (response.status === 400 || response.status === 422)) {
          useStructuredSchema = false;
          continue;
        }
        if (toolsActive && (response.status === 400 || response.status === 422)) {
          toolsActive = false;
          if (needTimeTool && !params.companionTargetDt) {
            useStructuredSchema = true;
          }
          continue;
        }
        throw buildHttpAiError({
          status: response.status,
          rawText: errText,
          endpointUrl: url,
          protocol: creds.protocol,
          model: creds.model,
          stage: purpose,
          response,
          method: 'POST',
          latencyMs,
          requestSummary,
        });
      }

      const data = (await response.json()) as {
        candidates?: {
          content?: {
            parts?: {
              text?: string;
              thought?: boolean;
              functionCall?: { name?: string; args?: Record<string, unknown> };
            }[];
          };
        }[];
      };
      emitUsage('ok', data, latencyMs);

      const parts = data.candidates?.[0]?.content?.parts ?? [];
      const text = parts
        .filter((p) => typeof p.text === 'string' && !p.thought)
        .map((p) => p.text ?? '')
        .join('');
      const fnCalls = parts.filter((p) => Boolean(p.functionCall?.name));
      for (const p of fnCalls) {
        if (p.functionCall?.name === 'set_send_time' && !capturedSentAt) {
          capturedSentAt = parseToolTimeArg(p.functionCall.args, prevDt, now);
        }
      }
      const structured = parseStructuredJsonReply(
        text,
        params.targetCharacter.name,
        prevDt,
        now
      );
      if (structured) {
        if (structured.sentAt && !capturedSentAt) {
          capturedSentAt = structured.sentAt;
        }
        if (structured.fileMedia && !capturedFileMedia) {
          capturedFileMedia = structured.fileMedia;
        }
      }
      const cleaned = structured
        ? structured.text
        : stripSpeakerPrefix(text, params.targetCharacter.name);
      if (cleaned || capturedFileMedia) {
        return await finalizeCompletion(cleaned, capturedSentAt, capturedFileMedia);
      }
      if (fnCalls.length > 0 && round < 3) {
        contents = [
          ...contents,
          { role: 'model', parts },
          {
            role: 'user',
            parts: fnCalls.map((p) => {
              const parsedDt =
                p.functionCall?.name === 'set_send_time'
                  ? parseToolTimeArg(p.functionCall.args, prevDt, now)
                  : null;
              return {
                functionResponse: {
                  name: p.functionCall?.name ?? 'set_send_time',
                  response: {
                    ok: true,
                    send_time: parsedDt ? formatDateTimeBadge(parsedDt) : 'recorded',
                  },
                },
              };
            }),
          },
        ];
        continue;
      }
      break;
    }
    throw new AiRequestError('EMPTY_RESPONSE', {
      code: 'EMPTY_RESPONSE',
      method: 'POST',
      requestSummary,
      endpointUrl: url,
      protocol: creds.protocol,
      model: creds.model,
      stage: purpose,
    });
  }

  const anthropicTools: Record<string, unknown>[] = [];
  if (needTimeTool && !params.companionTargetDt) {
    anthropicTools.push({
      name: 'set_send_time',
      description: 'Set the timestamp of the outgoing message in YYYY-MM-DD HH:mm format.',
      input_schema: SET_SEND_TIME_SCHEMA,
    });
  }
  if (needWebSearch) {
    anthropicTools.push({
      type: 'web_search_20250305',
      name: 'web_search',
      max_uses: 3,
    });
  }

  let antMessages: Record<string, unknown>[] = turns.map((turn) => ({
    role: turn.role,
    content: turn.content,
  }));
  let antToolsMode: 'all' | 'function_only' | 'none' =
    anthropicTools.length > 0 ? 'all' : 'none';
  let antJsonFallback = false;
  let antThinkingActive = wantThinking;
  let capturedSentAt: MessageDateTime | null = null;
  let capturedFileMedia: ChatFileMedia | undefined;

  for (let round = 0; round < 4; round += 1) {
    const activeTools =
      antToolsMode === 'all'
        ? anthropicTools
        : antToolsMode === 'function_only'
          ? anthropicTools.filter((tItem) => !('type' in tItem))
          : [];
    const payload: Record<string, unknown> = {
      model: creds.model,
      max_tokens: antThinkingActive ? 2048 : 1024,
      temperature: antThinkingActive ? 1 : Math.min(1, creds.temperature),
      system: antJsonFallback
        ? `${systemInstruction}\n${STRUCTURED_JSON_TIME_INSTRUCTION}`
        : systemInstruction,
      messages: antMessages,
    };
    if (antThinkingActive) {
      payload.thinking = { type: 'enabled', budget_tokens: 1024 };
    }
    if (activeTools.length > 0) {
      payload.tools = activeTools;
    }

    const startedAt = Date.now();
    const response = await safeFetch(
      url,
      {
        method: 'POST',
        signal: params.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': creds.apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify(payload),
      },
      {
        protocol: creds.protocol,
        model: creds.model,
        stage: purpose,
        method: 'POST',
        requestSummary,
      }
    );
    const latencyMs = Math.max(1, Date.now() - startedAt);
    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      emitUsage('error', undefined, latencyMs);
      if (antThinkingActive && (response.status === 400 || response.status === 422)) {
        antThinkingActive = false;
        continue;
      }
      if ((response.status === 400 || response.status === 422) && antToolsMode !== 'none') {
        antToolsMode =
          antToolsMode === 'all' && needTimeTool && !params.companionTargetDt && needWebSearch
            ? 'function_only'
            : 'none';
        if (antToolsMode === 'none' && needTimeTool && !params.companionTargetDt) {
          antJsonFallback = true;
        }
        continue;
      }
      throw buildHttpAiError({
        status: response.status,
        rawText: errText,
        endpointUrl: url,
        protocol: creds.protocol,
        model: creds.model,
        stage: purpose,
        response,
        method: 'POST',
        latencyMs,
        requestSummary,
      });
    }
    const data = (await response.json()) as {
      content?: {
        type?: string;
        text?: string;
        id?: string;
        name?: string;
        input?: Record<string, unknown>;
      }[];
    };
    emitUsage('ok', data, latencyMs);

    const blocks = data.content ?? [];
    const text = blocks
      .filter((block) => block.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text ?? '')
      .join('');
    const toolUses = blocks.filter((block) => block.type === 'tool_use');
    for (const block of toolUses) {
      if (block.name === 'set_send_time' && !capturedSentAt) {
        capturedSentAt = parseToolTimeArg(block.input, prevDt, now);
      }
    }
    const structured = parseStructuredJsonReply(
      text,
      params.targetCharacter.name,
      prevDt,
      now
    );
    if (structured) {
      if (structured.sentAt && !capturedSentAt) {
        capturedSentAt = structured.sentAt;
      }
      if (structured.fileMedia && !capturedFileMedia) {
        capturedFileMedia = structured.fileMedia;
      }
    }
    const cleaned = structured
      ? structured.text
      : stripSpeakerPrefix(text, params.targetCharacter.name);
    if (cleaned || capturedFileMedia) {
      return await finalizeCompletion(cleaned, capturedSentAt, capturedFileMedia);
    }
    if (toolUses.length > 0 && round < 3) {
      antMessages = [
        ...antMessages,
        { role: 'assistant', content: blocks },
        {
          role: 'user',
          content: toolUses.map((block, idx) => {
            const parsedDt =
              block.name === 'set_send_time' ? parseToolTimeArg(block.input, prevDt, now) : null;
            return {
              type: 'tool_result',
              tool_use_id: block.id || `tool_${round}_${idx}`,
              content: JSON.stringify({
                ok: true,
                send_time: parsedDt ? formatDateTimeBadge(parsedDt) : 'recorded',
              }),
            };
          }),
        },
      ];
      continue;
    }
    break;
  }
  throw new AiRequestError('EMPTY_RESPONSE', {
    code: 'EMPTY_RESPONSE',
    method: 'POST',
    requestSummary,
    endpointUrl: url,
    protocol: creds.protocol,
    model: creds.model,
    stage: purpose,
  });
}

export async function testAiConnection(
  protocol: AiProtocol,
  rawBaseUrl: string,
  rawApiKey: string,
  rawModel: string,
  onUsageRecord?: (record: AiUsageRecord) => void
): Promise<{
  ok: boolean;
  latencyMs: number;
  detail: string;
  errorDetails?: AiRequestErrorDetails;
}> {
  const apiKey = rawApiKey.trim();
  const model = rawModel.trim() || AI_PROTOCOL_METAS[protocol].defaultModel;
  const { url } = normalizeAiEndpoint(protocol, rawBaseUrl, model, apiKey);
  const pingSummary = 'prompt="ping", max_tokens=8';
  if (!apiKey) {
    return {
      ok: false,
      latencyMs: 0,
      detail: 'NO_API_KEY',
      errorDetails: {
        code: 'NO_API_KEY',
        method: 'POST',
        requestSummary: pingSummary,
        endpointUrl: url,
        protocol,
        model,
        stage: 'test_connection',
      },
    };
  }
  const started = Date.now();
  try {
    let response: Response;
    if (protocol === 'gemini') {
      response = await safeFetch(
        url,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: 'ping' }] }],
            generationConfig: { maxOutputTokens: 8 },
          }),
        },
        { protocol, model, stage: 'test_connection', method: 'POST', requestSummary: pingSummary }
      );
    } else if (protocol === 'anthropic') {
      response = await safeFetch(
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
            'anthropic-dangerous-direct-browser-access': 'true',
          },
          body: JSON.stringify({
            model,
            max_tokens: 8,
            messages: [{ role: 'user', content: 'ping' }],
          }),
        },
        { protocol, model, stage: 'test_connection', method: 'POST', requestSummary: pingSummary }
      );
    } else {
      response = await safeFetch(
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            max_tokens: 8,
            messages: [{ role: 'user', content: 'ping' }],
          }),
        },
        { protocol, model, stage: 'test_connection', method: 'POST', requestSummary: pingSummary }
      );
    }
    const latencyMs = Math.max(1, Date.now() - started);
    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      onUsageRecord?.(
        buildUsageRecord({
          protocol,
          model,
          characterId: '__test__',
          characterName: 'Connection Test',
          purpose: 'test',
          status: 'error',
          latencyMs,
        })
      );
      const httpErr = buildHttpAiError({
        status: response.status,
        rawText: errText,
        endpointUrl: url,
        protocol,
        model,
        stage: 'test_connection',
        response,
        method: 'POST',
        latencyMs,
        requestSummary: pingSummary,
      });
      return {
        ok: false,
        latencyMs,
        detail: httpErr.message,
        errorDetails: {
          code: httpErr.code,
          httpStatus: httpErr.httpStatus,
          statusText: httpErr.statusText,
          method: httpErr.method,
          contentType: httpErr.contentType,
          responseHeaders: httpErr.responseHeaders,
          latencyMs: httpErr.latencyMs,
          requestSummary: httpErr.requestSummary,
          providerType: httpErr.providerType,
          providerCode: httpErr.providerCode,
          rawBody: httpErr.rawBody,
          endpointUrl: httpErr.endpointUrl,
          protocol: httpErr.protocol,
          model: httpErr.model,
          stage: httpErr.stage,
        },
      };
    }
    const data = await response.json().catch(() => undefined);
    onUsageRecord?.(
      buildUsageRecord({
        protocol,
        model,
        characterId: '__test__',
        characterName: 'Connection Test',
        purpose: 'test',
        status: 'ok',
        rawData: data,
        latencyMs,
      })
    );
    return { ok: true, latencyMs, detail: model };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - started);
    if (err instanceof AiRequestError) {
      return {
        ok: false,
        latencyMs,
        detail: err.message,
        errorDetails: {
          code: err.code,
          httpStatus: err.httpStatus,
          statusText: err.statusText,
          method: err.method,
          contentType: err.contentType,
          responseHeaders: err.responseHeaders,
          latencyMs: err.latencyMs ?? latencyMs,
          requestSummary: err.requestSummary ?? pingSummary,
          providerType: err.providerType,
          providerCode: err.providerCode,
          rawBody: err.rawBody,
          endpointUrl: err.endpointUrl,
          protocol: err.protocol,
          model: err.model,
          stage: err.stage,
        },
      };
    }
    return {
      ok: false,
      latencyMs,
      detail: err instanceof Error ? err.message : 'Network error',
      errorDetails: {
        code: 'NETWORK_ERROR',
        method: 'POST',
        latencyMs,
        requestSummary: pingSummary,
        endpointUrl: sanitizeUrlForDiagnostics(url),
        protocol,
        model,
        stage: 'test_connection',
      },
    };
  }
}

export async function fetchAiModels(
  protocol: AiProtocol,
  rawBaseUrl: string,
  rawApiKey: string
): Promise<string[]> {
  const apiKey = rawApiKey.trim();
  if (!apiKey) {
    throw new AiRequestError('NO_API_KEY', {
      code: 'NO_API_KEY',
      method: 'GET',
      protocol,
      endpointUrl: rawBaseUrl,
      stage: 'fetch_models',
    });
  }
  const { baseRoot } = normalizeAiEndpoint(
    protocol,
    rawBaseUrl,
    AI_PROTOCOL_METAS[protocol].defaultModel,
    apiKey
  );

  if (protocol === 'gemini') {
    const modelsUrl = `${baseRoot}/models?key=${encodeURIComponent(apiKey)}`;
    const startedAt = Date.now();
    const response = await safeFetch(modelsUrl, undefined, {
      protocol,
      stage: 'fetch_models',
      method: 'GET',
      requestSummary: 'GET /models (generateContent)',
    });
    const latencyMs = Math.max(1, Date.now() - startedAt);
    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw buildHttpAiError({
        status: response.status,
        rawText: errText,
        endpointUrl: modelsUrl,
        protocol,
        stage: 'fetch_models',
        response,
        method: 'GET',
        latencyMs,
        requestSummary: 'GET /models (generateContent)',
      });
    }
    const data = (await response.json()) as {
      models?: { name?: string; supportedGenerationMethods?: string[] }[];
    };
    const ids = (data.models ?? [])
      .filter(
        (m) =>
          !m.supportedGenerationMethods ||
          m.supportedGenerationMethods.includes('generateContent')
      )
      .map((m) => (m.name ?? '').replace(/^models\//, ''))
      .filter(Boolean);
    return Array.from(new Set(ids));
  }

  if (protocol === 'anthropic') {
    const modelsUrl = `${baseRoot}/models`;
    const startedAt = Date.now();
    const response = await safeFetch(
      modelsUrl,
      {
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
      },
      { protocol, stage: 'fetch_models', method: 'GET', requestSummary: 'GET /models' }
    );
    const latencyMs = Math.max(1, Date.now() - startedAt);
    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw buildHttpAiError({
        status: response.status,
        rawText: errText,
        endpointUrl: modelsUrl,
        protocol,
        stage: 'fetch_models',
        response,
        method: 'GET',
        latencyMs,
        requestSummary: 'GET /models',
      });
    }
    const data = (await response.json()) as { data?: { id?: string }[] };
    const ids = (data.data ?? []).map((m) => m.id ?? '').filter(Boolean);
    return Array.from(new Set(ids));
  }

  const modelsUrl = `${baseRoot}/models`;
  const startedAt = Date.now();
  const response = await safeFetch(
    modelsUrl,
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
    },
    { protocol, stage: 'fetch_models', method: 'GET', requestSummary: 'GET /models' }
  );
  const latencyMs = Math.max(1, Date.now() - startedAt);
  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw buildHttpAiError({
      status: response.status,
      rawText: errText,
      endpointUrl: modelsUrl,
      protocol,
      stage: 'fetch_models',
      response,
      method: 'GET',
      latencyMs,
      requestSummary: 'GET /models',
    });
  }
  const data = (await response.json()) as { data?: { id?: string }[] };
  const ids = (data.data ?? []).map((m) => m.id ?? '').filter(Boolean);
  return Array.from(new Set(ids));
}

export function formatAiConversationTranscript(conv: Conversation): string {
  const lines: string[] = [`# ${conv.title}`, ''];
  for (const msg of conv.messages) {
    if (msg.dividerBefore) {
      lines.push(`--- ${msg.dividerBefore} ---`);
    }
    const ts = msg.sentAt ? formatDateTimeBadge(msg.sentAt) : msg.timestamp;
    const parts: string[] = [];
    if (msg.text?.trim()) {
      parts.push(msg.text.trim());
    }
    if (msg.fileMedia) {
      parts.push(`[File: ${msg.fileMedia.filename} (${msg.fileMedia.sizeLabel})]`);
    }
    if (msg.imageMedia) {
      parts.push(`[Image: ${msg.imageMedia.filename}]`);
    }
    if (msg.voiceMedia) {
      parts.push(`[Voice: ${msg.voiceMedia.filename}]`);
    }
    if (msg.attachments?.length) {
      parts.push(`[Files: ${msg.attachments.map((a) => a.filename).join(', ')}]`);
    }
    lines.push(`[${ts}] ${msg.username}: ${parts.join(' ')}`.trim());
  }
  return lines.join('\n');
}

export function editMessageText(
  messages: ChatMessage[],
  messageId: string,
  nextText: string
): ChatMessage[] {
  const trimmed = nextText.trim();
  let changed = false;
  const next = messages.map((msg) => {
    if (msg.id !== messageId) {
      return msg;
    }
    const hasMedia = Boolean(
      msg.fileMedia || msg.imageMedia || msg.voiceMedia || (msg.attachments && msg.attachments.length > 0)
    );
    if (!trimmed) {
      if (!hasMedia) {
        return msg;
      }
      if (msg.text === undefined) {
        return msg;
      }
      changed = true;
      return { ...msg, text: undefined };
    }
    if (msg.text === trimmed) {
      return msg;
    }
    changed = true;
    return { ...msg, text: trimmed };
  });
  return changed ? next : messages;
}

export function prepareRegenerateTarget(
  messages: ChatMessage[],
  messageId: string,
  characters: CharacterProfile[],
  userMemberId: string = '__user__'
): {
  mode: 'replace_ai' | 'reply_after_user';
  targetIndex: number;
  historyBeforeTarget: ChatMessage[];
  targetCharacter: CharacterProfile | null;
  triggerText: string;
} | null {
  const idx = messages.findIndex((m) => m.id === messageId);
  if (idx === -1) {
    return null;
  }
  const msg = messages[idx];
  const matchedChar =
    msg.memberId !== userMemberId ? characters.find((c) => c.id === msg.memberId) ?? null : null;

  if (matchedChar) {
    return {
      mode: 'replace_ai',
      targetIndex: idx,
      historyBeforeTarget: messages.slice(0, idx),
      targetCharacter: matchedChar,
      triggerText: msg.text ?? '',
    };
  }

  return {
    mode: 'reply_after_user',
    targetIndex: idx,
    historyBeforeTarget: messages.slice(0, idx + 1),
    targetCharacter: null,
    triggerText: msg.text ?? '',
  };
}

function base64ToUint8Array(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function wrapPcmL16AsWavBlob(pcmBytes: Uint8Array, sampleRate: number = 24000): Blob {
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytes.byteLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, pcmBytes.byteLength, true);
  return new Blob([header, pcmBytes.slice().buffer], { type: 'audio/wav' });
}

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = globalThis.setTimeout(() => {
      cleanup();
      resolve();
    }, ms);
    const onAbort = () => {
      globalThis.clearTimeout(timer);
      cleanup();
      reject(new DOMException('Aborted', 'AbortError'));
    };
    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function normalizeMediaRootUrl(rawBaseUrl: string, fallbackUrl: string): string {
  const candidate = (rawBaseUrl.trim() || fallbackUrl).replace(/\/+$/, '');
  const safe = validateSafeHttpUrl(candidate);
  if (!safe) {
    throw new AiRequestError('INVALID_ENDPOINT_URL', {
      code: 'INVALID_ENDPOINT_URL',
      endpointUrl: sanitizeUrlForDiagnostics(candidate),
      stage: 'media_gen',
    });
  }
  return safe;
}

export function resolveEffectiveMediaCredentials(
  kind: AiMediaKind,
  endpointConfig: AiMediaEndpointConfig,
  charConfig: AiCharacterConfig,
  globalConfig: AiGlobalConfig
): {
  enabled: boolean;
  ready: boolean;
  protocol: AiMediaProtocol;
  baseUrl: string;
  apiKey: string;
  model: string;
  voice?: string;
} {
  const preset =
    getMediaPresetsForKind(kind).find((p) => p.id === endpointConfig.presetId) ??
    getMediaPresetsForKind(kind)[0];
  let apiKey = endpointConfig.apiKey.trim();
  let baseUrl = endpointConfig.baseUrl.trim() || preset.baseUrl;

  if (!apiKey && endpointConfig.reuseChatApi) {
    const chatCreds = resolveEffectiveAiCredentials(charConfig, globalConfig);
    if (chatCreds.ready) {
      apiKey = chatCreds.apiKey;
      if (!endpointConfig.baseUrl.trim() && chatCreds.baseUrl) {
        baseUrl = chatCreds.baseUrl;
      }
    }
  }

  return {
    enabled: Boolean(endpointConfig.enabled),
    ready: Boolean(endpointConfig.enabled && apiKey),
    protocol: endpointConfig.protocol || preset.protocol,
    baseUrl,
    apiKey,
    model: endpointConfig.model.trim() || preset.defaultModel,
    voice: endpointConfig.voice,
  };
}

async function fetchValidatedMediaBlob(
  source: string,
  expectedKind: 'image' | 'audio' | 'video',
  extraHeaders?: Record<string, string>,
  signal?: AbortSignal
): Promise<Blob> {
  const validated = validateSafeMediaSource(source, expectedKind);
  if (!validated) {
    throw new AiRequestError('UNSAFE_MEDIA_SOURCE', {
      code: 'UNSAFE_MEDIA_SOURCE',
      stage: 'media_gen',
    });
  }
  if (validated.type === 'base64') {
    const bytes = base64ToUint8Array(validated.dataBase64);
    if (bytes.byteLength > MAX_GENERATED_MEDIA_BYTES) {
      throw new AiRequestError('MEDIA_TOO_LARGE', {
        code: 'MEDIA_TOO_LARGE',
        stage: 'media_gen',
      });
    }
    return new Blob([bytes.slice().buffer], { type: validated.mimeType });
  }

  const res = await safeFetch(
    validated.url,
    {
      method: 'GET',
      signal,
      ...(extraHeaders ? { headers: extraHeaders } : {}),
    },
    { method: 'GET', stage: 'media_gen', requestSummary: `download ${expectedKind}` }
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw buildHttpAiError({
      status: res.status,
      rawText: errText,
      endpointUrl: validated.url,
      protocol: 'openai',
      stage: 'media_gen',
      response: res,
      method: 'GET',
    });
  }
  const lenHeader = Number(res.headers.get('content-length') ?? 0);
  if (Number.isFinite(lenHeader) && lenHeader > MAX_GENERATED_MEDIA_BYTES) {
    throw new AiRequestError('MEDIA_TOO_LARGE', {
      code: 'MEDIA_TOO_LARGE',
      stage: 'media_gen',
      endpointUrl: validated.url,
    });
  }
  const ctype = (res.headers.get('content-type') ?? '').toLowerCase();
  if (
    ctype.includes('text/html') ||
    ctype.includes('image/svg+xml') ||
    ctype.includes('javascript')
  ) {
    throw new AiRequestError('UNSAFE_MEDIA_SOURCE', {
      code: 'UNSAFE_MEDIA_SOURCE',
      stage: 'media_gen',
      endpointUrl: validated.url,
    });
  }
  const blob = await res.blob();
  if (blob.size > MAX_GENERATED_MEDIA_BYTES || blob.size === 0) {
    throw new AiRequestError(blob.size === 0 ? 'EMPTY_RESPONSE' : 'MEDIA_TOO_LARGE', {
      code: blob.size === 0 ? 'EMPTY_RESPONSE' : 'MEDIA_TOO_LARGE',
      stage: 'media_gen',
      endpointUrl: validated.url,
    });
  }
  return blob;
}

function findMediaFieldDeep(obj: unknown, depth: number = 0): {
  b64?: string;
  mimeType?: string;
  url?: string;
  taskId?: string;
  status?: string;
} {
  if (!obj || typeof obj !== 'object' || depth > 5) {
    return {};
  }
  const rec = obj as Record<string, unknown>;
  const out: { b64?: string; mimeType?: string; url?: string; taskId?: string; status?: string } = {};

  if (typeof rec.b64_json === 'string' && rec.b64_json.trim()) {
    out.b64 = rec.b64_json.trim();
  } else if (typeof rec.bytesBase64Encoded === 'string' && rec.bytesBase64Encoded.trim()) {
    out.b64 = rec.bytesBase64Encoded.trim();
  }
  if (typeof rec.mimeType === 'string' && rec.mimeType.trim()) {
    out.mimeType = rec.mimeType.trim();
  }
  for (const key of ['audio_url', 'video_url', 'image_url', 'url', 'uri']) {
    const val = rec[key];
    if (typeof val === 'string' && val.trim()) {
      out.url = val.trim();
      break;
    }
  }
  for (const idKey of ['requestId', 'task_id', 'taskId', 'operationName', 'name', 'id']) {
    const val = rec[idKey];
    if (typeof val === 'string' && val.trim() && !out.url && !out.b64) {
      out.taskId = val.trim();
      break;
    }
  }
  if (typeof rec.status === 'string') {
    out.status = rec.status.trim();
  }
  if (out.b64 || out.url) {
    return out;
  }

  for (const nestedKey of ['data', 'images', 'videos', 'predictions', 'results', 'output', 'response']) {
    const nested = rec[nestedKey];
    if (Array.isArray(nested) && nested.length > 0) {
      const sub = findMediaFieldDeep(nested[0], depth + 1);
      if (sub.b64 || sub.url || sub.taskId) {
        return { ...out, ...sub };
      }
    } else if (nested && typeof nested === 'object') {
      const sub = findMediaFieldDeep(nested, depth + 1);
      if (sub.b64 || sub.url || sub.taskId) {
        return { ...out, ...sub };
      }
    }
  }
  return out;
}

export function buildMediaPromptFromContext(params: {
  kind: FileMediaKind;
  filename: string;
  explicitPrompt?: string;
  replyText: string;
  speaker: CharacterProfile;
  history: ChatMessage[];
  characterSystemPrompt?: string;
  worldviewPrompt?: string;
}): string {
  const personaCue = (params.characterSystemPrompt ?? '').trim().replace(/\s+/g, ' ').slice(0, 180);
  const worldCue = (params.worldviewPrompt ?? '').trim().replace(/\s+/g, ' ').slice(0, 140);
  const recentSnippet = params.history
    .slice(-6)
    .map((m) => `${m.username}: ${(m.text ?? '').trim()}`)
    .filter((line) => line.length > 3)
    .join(' | ')
    .slice(0, 320);
  const replyCue = params.replyText.trim().slice(0, 220);
  const basePrompt = params.explicitPrompt?.trim();

  if (basePrompt) {
    const extras: string[] = [];
    if (basePrompt.length < 48) {
      if (personaCue) {
        extras.push(`Character style (${params.speaker.name}): ${personaCue}`);
      }
      if (worldCue) {
        extras.push(`Scenario: ${worldCue}`);
      }
      if (replyCue || recentSnippet) {
        extras.push(`Context: ${replyCue || recentSnippet}`);
      }
    }
    return [basePrompt, ...extras].join(' — ').slice(0, 900);
  }

  const parts: string[] = [];
  if (params.kind === 'image') {
    parts.push(`Anime-inspired digital illustration / rough sketch ("${params.filename}") by ${params.speaker.name}`);
  } else if (params.kind === 'audio') {
    parts.push(`Late-night emotional music demo rough ("${params.filename}") composed by ${params.speaker.name}`);
  } else if (params.kind === 'video') {
    parts.push(`Atmospheric MV cut preview ("${params.filename}") edited by ${params.speaker.name}`);
  } else {
    parts.push(`In-character file "${params.filename}" written by ${params.speaker.name}`);
  }
  if (personaCue) {
    parts.push(`Character persona: ${personaCue}`);
  }
  if (worldCue) {
    parts.push(`Setting/worldview: ${worldCue}`);
  }
  if (recentSnippet) {
    parts.push(`Recent conversation: ${recentSnippet}`);
  }
  if (replyCue) {
    parts.push(`Current message: ${replyCue}`);
  }
  return parts.join('. ').slice(0, 900);
}

async function generateTextFileViaChatApi(params: {
  filename: string;
  promptCue: string;
  speaker: CharacterProfile;
  history: ChatMessage[];
  allCharacters: CharacterProfile[];
  charConfig: AiCharacterConfig;
  globalConfig: AiGlobalConfig;
  signal?: AbortSignal;
  onUsageRecord?: (record: AiUsageRecord) => void;
}): Promise<{ blob: Blob; textContent: string; preview: string } | null> {
  const tf = params.globalConfig.textFileConfig ?? createDefaultTextFileConfig();
  let creds: { protocol: AiProtocol; baseUrl: string; apiKey: string; model: string; ready: boolean };
  if (tf.mode === 'custom') {
    const protocol = sanitizeAiProtocol(tf.protocol);
    const key = tf.apiKey.trim();
    creds = {
      protocol,
      baseUrl: tf.baseUrl.trim() || AI_PROTOCOL_METAS[protocol].defaultBaseUrl,
      apiKey: key,
      model: tf.model.trim() || AI_PROTOCOL_METAS[protocol].defaultModel,
      ready: Boolean(key),
    };
  } else {
    const chatCreds = resolveEffectiveAiCredentials(params.charConfig, params.globalConfig);
    creds = {
      protocol: chatCreds.protocol,
      baseUrl: chatCreds.baseUrl,
      apiKey: chatCreds.apiKey,
      model: chatCreds.model,
      ready: chatCreds.ready,
    };
  }

  if (!creds.ready) {
    return null;
  }

  const { url } = normalizeAiEndpoint(creds.protocol, creds.baseUrl, creds.model, creds.apiKey);
  const recentLines = params.history
    .slice(-5)
    .map((m) => `[${m.username}]: ${(m.text ?? '').trim()}`)
    .filter(Boolean)
    .join('\n');
  const sys = `You are "${params.speaker.name}" writing the raw contents of a text attachment named "${params.filename}". Write authentic in-universe file content (lyrics draft, chord sheet, work memo, mix timestamps, or story outline) matching the file extension and conversation context. ${buildOutputLanguageDirective(params.globalConfig.outputLanguage)} Output ONLY the raw file text content without markdown code fences or assistant chatter.`;
  const usr = `Filename: ${params.filename}\nTopic cue: ${params.promptCue}\nRecent chat:\n${recentLines || '(none)'}`;

  const startedAt = Date.now();
  const emitTxtUsage = (status: 'ok' | 'error', rawData?: unknown) => {
    params.onUsageRecord?.(
      buildUsageRecord({
        protocol: creds.protocol,
        model: creds.model,
        characterId: params.speaker.id,
        characterName: params.speaker.name,
        purpose: 'text_file',
        status,
        rawData,
        latencyMs: Math.max(1, Date.now() - startedAt),
      })
    );
  };

  let response: Response;
  if (creds.protocol === 'gemini') {
    response = await safeFetch(
      url,
      {
        method: 'POST',
        signal: params.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sys }] },
          generationConfig: { temperature: 0.85, maxOutputTokens: 900 },
          contents: [{ role: 'user', parts: [{ text: usr }] }],
        }),
      },
      { protocol: creds.protocol, model: creds.model, stage: 'text_file', method: 'POST' }
    );
  } else if (creds.protocol === 'anthropic') {
    response = await safeFetch(
      url,
      {
        method: 'POST',
        signal: params.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': creds.apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: creds.model,
          max_tokens: 900,
          temperature: 0.85,
          system: sys,
          messages: [{ role: 'user', content: usr }],
        }),
      },
      { protocol: creds.protocol, model: creds.model, stage: 'text_file', method: 'POST' }
    );
  } else {
    response = await safeFetch(
      url,
      {
        method: 'POST',
        signal: params.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${creds.apiKey}`,
        },
        body: JSON.stringify({
          model: creds.model,
          temperature: 0.85,
          max_tokens: 900,
          messages: [
            { role: 'system', content: sys },
            { role: 'user', content: usr },
          ],
        }),
      },
      { protocol: creds.protocol, model: creds.model, stage: 'text_file', method: 'POST' }
    );
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    emitTxtUsage('error');
    throw buildHttpAiError({
      status: response.status,
      rawText: errText,
      endpointUrl: url,
      protocol: creds.protocol,
      model: creds.model,
      stage: 'text_file',
      response,
      method: 'POST',
      latencyMs: Math.max(1, Date.now() - startedAt),
    });
  }

  const data = (await response.json()) as Record<string, unknown>;
  emitTxtUsage('ok', data);
  let generated = '';
  if (creds.protocol === 'gemini') {
    const cands = data.candidates as { content?: { parts?: { text?: string; thought?: boolean }[] } }[] | undefined;
    generated = (cands?.[0]?.content?.parts ?? [])
      .filter((p) => typeof p.text === 'string' && !p.thought)
      .map((p) => p.text ?? '')
      .join('');
  } else if (creds.protocol === 'anthropic') {
    const blocks = data.content as { type?: string; text?: string }[] | undefined;
    generated = (blocks ?? [])
      .filter((b) => b.type === 'text' && typeof b.text === 'string')
      .map((b) => b.text ?? '')
      .join('');
  } else {
    const choices = data.choices as { message?: { content?: string | { text?: string }[] } }[] | undefined;
    const rawContent = choices?.[0]?.message?.content;
    generated =
      typeof rawContent === 'string'
        ? rawContent
        : Array.isArray(rawContent)
          ? rawContent.map((p) => p.text ?? '').join('')
          : '';
  }

  const cleanContent = stripThinkingTags(generated).replace(/^```[^\n]*\n([\s\S]*?)\n```$/i, '$1').trim();
  if (!cleanContent) {
    return null;
  }
  const blob = new Blob([cleanContent], { type: 'text/plain;charset=utf-8' });
  const preview = cleanContent.length > 4000 ? `${cleanContent.slice(0, 4000)}...` : cleanContent;
  return { blob, textContent: cleanContent, preview };
}

export async function generateAiMediaAttachment(params: {
  fileMedia: ChatFileMedia;
  replyText: string;
  speaker: CharacterProfile;
  history: ChatMessage[];
  allCharacters: CharacterProfile[];
  charConfig: AiCharacterConfig;
  globalConfig: AiGlobalConfig;
  signal?: AbortSignal;
  onUsageRecord?: (record: AiUsageRecord) => void;
}): Promise<{
  blob: Blob;
  updatedFileMedia: ChatFileMedia;
} | null> {
  const { fileMedia } = params;
  const promptCue = buildMediaPromptFromContext({
    kind: fileMedia.kind,
    filename: fileMedia.filename,
    explicitPrompt: fileMedia.mediaPrompt,
    replyText: params.replyText,
    speaker: params.speaker,
    history: params.history,
    characterSystemPrompt: params.charConfig.systemPrompt,
    worldviewPrompt: params.globalConfig.worldviewPrompt,
  });

  if (fileMedia.kind === 'text') {
    if (params.globalConfig.textFileConfig?.enabled === false) {
      return null;
    }
    const res = await generateTextFileViaChatApi({
      filename: fileMedia.filename,
      promptCue,
      speaker: params.speaker,
      history: params.history,
      allCharacters: params.allCharacters,
      charConfig: params.charConfig,
      globalConfig: params.globalConfig,
      signal: params.signal,
      onUsageRecord: params.onUsageRecord,
    });
    if (!res) {
      return null;
    }
    const meta = formatNightcordFileMeta(res.blob.size, fileMedia.filename, 'text');
    return {
      blob: res.blob,
      updatedFileMedia: {
        ...fileMedia,
        sizeLabel: meta.sizeLabel,
        fileType: meta.fileType,
        displayMode: 'card',
        textPreview: res.preview,
        mediaPrompt: promptCue,
      },
    };
  }

  const mediaKind: AiMediaKind =
    fileMedia.kind === 'image' ? 'image' : fileMedia.kind === 'audio' ? 'music' : 'video';
  const rawEndpointCfg =
    mediaKind === 'image'
      ? params.globalConfig.imageGenConfig
      : mediaKind === 'music'
        ? params.globalConfig.musicGenConfig
        : params.globalConfig.videoGenConfig;

  const creds = resolveEffectiveMediaCredentials(
    mediaKind,
    rawEndpointCfg,
    params.charConfig,
    params.globalConfig
  );
  if (!creds.enabled || !creds.ready) {
    return null;
  }

  const presetFallback = getMediaPresetsForKind(mediaKind)[0].baseUrl;
  const baseRoot = normalizeMediaRootUrl(creds.baseUrl, presetFallback).replace(/\/+$/, '');
  const startedAt = Date.now();
  const emitMediaUsage = (status: 'ok' | 'error') => {
    params.onUsageRecord?.(
      buildUsageRecord({
        protocol: creds.protocol.startsWith('gemini') ? 'gemini' : 'openai',
        model: creds.model,
        characterId: params.speaker.id,
        characterName: params.speaker.name,
        purpose: 'media_gen',
        status,
        latencyMs: Math.max(1, Date.now() - startedAt),
      })
    );
  };

  try {
    let blob: Blob | null = null;

    if (mediaKind === 'image') {
      if (creds.protocol === 'gemini_imagen') {
        const root = /\/v\d+(?:alpha|beta)?$/i.test(baseRoot) ? baseRoot : `${baseRoot}/v1beta`;
        const isPredictModel = /imagen/i.test(creds.model);
        const endpoint = isPredictModel
          ? `${root}/models/${encodeURIComponent(creds.model)}:predict?key=${encodeURIComponent(creds.apiKey)}`
          : `${root}/models/${encodeURIComponent(creds.model)}:generateContent?key=${encodeURIComponent(creds.apiKey)}`;
        const body = isPredictModel
          ? { instances: [{ prompt: promptCue }], parameters: { sampleCount: 1 } }
          : {
              contents: [{ role: 'user', parts: [{ text: promptCue }] }],
              generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
            };
        const res = await safeFetch(
          endpoint,
          {
            method: 'POST',
            signal: params.signal,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          },
          { protocol: 'gemini', model: creds.model, stage: 'media_gen', method: 'POST' }
        );
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          throw buildHttpAiError({ status: res.status, rawText: errText, endpointUrl: endpoint, protocol: 'gemini', model: creds.model, stage: 'media_gen', response: res, method: 'POST' });
        }
        const data = (await res.json()) as Record<string, unknown>;
        const cands = data.candidates as { content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] } }[] | undefined;
        const imgPart = cands?.[0]?.content?.parts?.find((p) => Boolean(p.inlineData?.data));
        if (imgPart?.inlineData?.data) {
          const mime = imgPart.inlineData.mimeType || 'image/png';
          blob = await fetchValidatedMediaBlob(`data:${mime};base64,${imgPart.inlineData.data}`, 'image', undefined, params.signal);
        } else {
          const deep = findMediaFieldDeep(data);
          if (deep.b64) {
            blob = await fetchValidatedMediaBlob(`data:${deep.mimeType || 'image/png'};base64,${deep.b64}`, 'image', undefined, params.signal);
          } else if (deep.url) {
            blob = await fetchValidatedMediaBlob(deep.url, 'image', undefined, params.signal);
          }
        }
      } else {
        const endpoint = /\/images\/generations$/i.test(baseRoot)
          ? baseRoot
          : `${/\/v\d+$/i.test(baseRoot) ? baseRoot : `${baseRoot}/v1`}/images/generations`;
        const payload =
          creds.protocol === 'siliconflow_image'
            ? { model: creds.model, prompt: promptCue, image_size: '1024x1024' }
            : { model: creds.model, prompt: promptCue, n: 1, size: '1024x1024' };
        const res = await safeFetch(
          endpoint,
          {
            method: 'POST',
            signal: params.signal,
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${creds.apiKey}`,
            },
            body: JSON.stringify(payload),
          },
          { protocol: 'openai', model: creds.model, stage: 'media_gen', method: 'POST' }
        );
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          throw buildHttpAiError({ status: res.status, rawText: errText, endpointUrl: endpoint, protocol: 'openai', model: creds.model, stage: 'media_gen', response: res, method: 'POST' });
        }
        const data = (await res.json()) as Record<string, unknown>;
        const deep = findMediaFieldDeep(data);
        if (deep.b64) {
          blob = await fetchValidatedMediaBlob(`data:${deep.mimeType || 'image/png'};base64,${deep.b64}`, 'image', undefined, params.signal);
        } else if (deep.url) {
          blob = await fetchValidatedMediaBlob(deep.url, 'image', undefined, params.signal);
        }
      }

      if (!blob) {
        emitMediaUsage('error');
        return null;
      }
      emitMediaUsage('ok');
      const meta = formatNightcordFileMeta(blob.size, fileMedia.filename, 'image');
      return {
        blob,
        updatedFileMedia: {
          ...fileMedia,
          sizeLabel: meta.sizeLabel,
          fileType: meta.fileType,
          displayMode:
            params.globalConfig.imageGenConfig?.displayMode === 'card' ? 'card' : 'image',
          mediaPrompt: promptCue,
        },
      };
    }

    if (mediaKind === 'music') {
      if (creds.protocol === 'openai_tts') {
        const endpoint = /\/audio\/speech$/i.test(baseRoot)
          ? baseRoot
          : `${/\/v\d+$/i.test(baseRoot) ? baseRoot : `${baseRoot}/v1`}/audio/speech`;
        const res = await safeFetch(
          endpoint,
          {
            method: 'POST',
            signal: params.signal,
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${creds.apiKey}`,
            },
            body: JSON.stringify({
              model: creds.model,
              input: promptCue.slice(0, 1500),
              voice: creds.voice || 'nova',
              response_format: 'mp3',
            }),
          },
          { protocol: 'openai', model: creds.model, stage: 'media_gen', method: 'POST' }
        );
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          throw buildHttpAiError({ status: res.status, rawText: errText, endpointUrl: endpoint, protocol: 'openai', model: creds.model, stage: 'media_gen', response: res, method: 'POST' });
        }
        const ctype = (res.headers.get('content-type') ?? '').toLowerCase();
        if (ctype.includes('application/json')) {
          const json = await res.json();
          const deep = findMediaFieldDeep(json);
          if (deep.b64) {
            blob = await fetchValidatedMediaBlob(`data:${deep.mimeType || 'audio/mpeg'};base64,${deep.b64}`, 'audio', undefined, params.signal);
          } else if (deep.url) {
            blob = await fetchValidatedMediaBlob(deep.url, 'audio', undefined, params.signal);
          }
        } else {
          const rawBlob = await res.blob();
          if (rawBlob.size > 0 && rawBlob.size <= MAX_GENERATED_MEDIA_BYTES && !ctype.includes('text/html')) {
            blob = rawBlob;
          }
        }
      } else if (creds.protocol === 'gemini_lyria') {
        const root = /\/v\d+(?:alpha|beta)?$/i.test(baseRoot) ? baseRoot : `${baseRoot}/v1beta`;
        const isTts = /tts/i.test(creds.model);
        const endpoint = isTts
          ? `${root}/models/${encodeURIComponent(creds.model)}:generateContent?key=${encodeURIComponent(creds.apiKey)}`
          : `${root}/models/${encodeURIComponent(creds.model)}:predict?key=${encodeURIComponent(creds.apiKey)}`;
        const body = isTts
          ? {
              contents: [{ role: 'user', parts: [{ text: promptCue }] }],
              generationConfig: { responseModalities: ['AUDIO'] },
            }
          : { instances: [{ prompt: promptCue }] };
        const res = await safeFetch(
          endpoint,
          {
            method: 'POST',
            signal: params.signal,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          },
          { protocol: 'gemini', model: creds.model, stage: 'media_gen', method: 'POST' }
        );
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          throw buildHttpAiError({ status: res.status, rawText: errText, endpointUrl: endpoint, protocol: 'gemini', model: creds.model, stage: 'media_gen', response: res, method: 'POST' });
        }
        const data = (await res.json()) as Record<string, unknown>;
        const cands = data.candidates as { content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] } }[] | undefined;
        const audioPart = cands?.[0]?.content?.parts?.find((p) => Boolean(p.inlineData?.data));
        if (audioPart?.inlineData?.data) {
          const mime = (audioPart.inlineData.mimeType || 'audio/wav').toLowerCase();
          if (mime.includes('l16') || mime.includes('pcm')) {
            blob = wrapPcmL16AsWavBlob(base64ToUint8Array(audioPart.inlineData.data));
          } else {
            blob = await fetchValidatedMediaBlob(`data:${mime};base64,${audioPart.inlineData.data}`, 'audio', undefined, params.signal);
          }
        } else {
          const deep = findMediaFieldDeep(data);
          if (deep.b64) {
            blob = await fetchValidatedMediaBlob(`data:${deep.mimeType || 'audio/wav'};base64,${deep.b64}`, 'audio', undefined, params.signal);
          } else if (deep.url) {
            blob = await fetchValidatedMediaBlob(deep.url, 'audio', undefined, params.signal);
          }
        }
      } else {
        const submitEndpoint =
          creds.protocol === 'custom_json' || /\/generate$/i.test(baseRoot)
            ? baseRoot
            : `${baseRoot}/generate`;
        const res = await safeFetch(
          submitEndpoint,
          {
            method: 'POST',
            signal: params.signal,
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${creds.apiKey}`,
            },
            body: JSON.stringify({
              model: creds.model,
              mv: creds.model,
              prompt: promptCue,
              customMode: false,
              make_instrumental: false,
            }),
          },
          { protocol: 'openai', model: creds.model, stage: 'media_gen', method: 'POST' }
        );
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          throw buildHttpAiError({ status: res.status, rawText: errText, endpointUrl: submitEndpoint, protocol: 'openai', model: creds.model, stage: 'media_gen', response: res, method: 'POST' });
        }
        const ctype = (res.headers.get('content-type') ?? '').toLowerCase();
        if (ctype.startsWith('audio/')) {
          const rawBlob = await res.blob();
          if (rawBlob.size > 0 && rawBlob.size <= MAX_GENERATED_MEDIA_BYTES) {
            blob = rawBlob;
          }
        } else {
          const data = (await res.json()) as Record<string, unknown>;
          let deep = findMediaFieldDeep(data);
          if (!deep.url && !deep.b64 && deep.taskId && creds.protocol === 'suno_music') {
            const sunoTaskId = deep.taskId;
            for (let poll = 0; poll < 24; poll += 1) {
              await sleepAbortable(2500, params.signal);
              const pollUrl = `${baseRoot}/generate/record-info?taskId=${encodeURIComponent(sunoTaskId)}`;
              const pollRes = await safeFetch(
                pollUrl,
                {
                  method: 'GET',
                  signal: params.signal,
                  headers: { Authorization: `Bearer ${creds.apiKey}` },
                },
                { protocol: 'openai', model: creds.model, stage: 'media_gen', method: 'GET' }
              );
              if (!pollRes.ok) {
                continue;
              }
              const pollJson = (await pollRes.json()) as Record<string, unknown>;
              deep = findMediaFieldDeep(pollJson);
              if (deep.url || deep.b64) {
                break;
              }
              if (deep.status && /fail|error/i.test(deep.status)) {
                break;
              }
            }
          }
          if (deep.b64) {
            blob = await fetchValidatedMediaBlob(`data:${deep.mimeType || 'audio/mpeg'};base64,${deep.b64}`, 'audio', undefined, params.signal);
          } else if (deep.url) {
            blob = await fetchValidatedMediaBlob(deep.url, 'audio', undefined, params.signal);
          }
        }
      }

      if (!blob) {
        emitMediaUsage('error');
        return null;
      }
      emitMediaUsage('ok');
      const meta = formatNightcordFileMeta(blob.size, fileMedia.filename, 'audio');
      return {
        blob,
        updatedFileMedia: {
          ...fileMedia,
          sizeLabel: meta.sizeLabel,
          fileType: meta.fileType,
          displayMode: 'card',
          mediaPrompt: promptCue,
        },
      };
    }

    // Video generation
    if (creds.protocol === 'gemini_veo') {
      const root = /\/v\d+(?:alpha|beta)?$/i.test(baseRoot) ? baseRoot : `${baseRoot}/v1beta`;
      const endpoint = `${root}/models/${encodeURIComponent(creds.model)}:predictLongRunning?key=${encodeURIComponent(creds.apiKey)}`;
      const res = await safeFetch(
        endpoint,
        {
          method: 'POST',
          signal: params.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ instances: [{ prompt: promptCue }] }),
        },
        { protocol: 'gemini', model: creds.model, stage: 'media_gen', method: 'POST' }
      );
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw buildHttpAiError({ status: res.status, rawText: errText, endpointUrl: endpoint, protocol: 'gemini', model: creds.model, stage: 'media_gen', response: res, method: 'POST' });
      }
      const opData = (await res.json()) as Record<string, unknown>;
      let deep = findMediaFieldDeep(opData);
      const opName = typeof opData.name === 'string' ? opData.name.replace(/^\/+/, '') : deep.taskId;
      if (!deep.url && !deep.b64 && opName) {
        for (let poll = 0; poll < 24; poll += 1) {
          await sleepAbortable(3000, params.signal);
          const pollUrl = `${root}/${opName}?key=${encodeURIComponent(creds.apiKey)}`;
          const pollRes = await safeFetch(pollUrl, { method: 'GET', signal: params.signal }, { protocol: 'gemini', model: creds.model, stage: 'media_gen', method: 'GET' });
          if (!pollRes.ok) {
            continue;
          }
          const pollJson = (await pollRes.json()) as Record<string, unknown>;
          deep = findMediaFieldDeep(pollJson);
          if (deep.url || deep.b64 || pollJson.done === true) {
            break;
          }
        }
      }
      if (deep.b64) {
        blob = await fetchValidatedMediaBlob(`data:${deep.mimeType || 'video/mp4'};base64,${deep.b64}`, 'video', undefined, params.signal);
      } else if (deep.url) {
        const downloadUrl =
          deep.url.includes('generativelanguage.googleapis.com') && !deep.url.includes('key=')
            ? `${deep.url}${deep.url.includes('?') ? '&' : '?'}key=${encodeURIComponent(creds.apiKey)}`
            : deep.url;
        blob = await fetchValidatedMediaBlob(downloadUrl, 'video', undefined, params.signal);
      }
    } else if (creds.protocol === 'siliconflow_video') {
      const apiBase = /\/v\d+$/i.test(baseRoot) ? baseRoot : `${baseRoot}/v1`;
      const submitUrl = `${apiBase}/video/submit`;
      const res = await safeFetch(
        submitUrl,
        {
          method: 'POST',
          signal: params.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${creds.apiKey}`,
          },
          body: JSON.stringify({ model: creds.model, prompt: promptCue, image_size: '1280x720' }),
        },
        { protocol: 'openai', model: creds.model, stage: 'media_gen', method: 'POST' }
      );
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw buildHttpAiError({ status: res.status, rawText: errText, endpointUrl: submitUrl, protocol: 'openai', model: creds.model, stage: 'media_gen', response: res, method: 'POST' });
      }
      const submitJson = (await res.json()) as Record<string, unknown>;
      let deep = findMediaFieldDeep(submitJson);
      if (!deep.url && deep.taskId) {
        const statusUrl = `${apiBase}/video/status`;
        for (let poll = 0; poll < 24; poll += 1) {
          await sleepAbortable(3000, params.signal);
          const pollRes = await safeFetch(
            statusUrl,
            {
              method: 'POST',
              signal: params.signal,
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${creds.apiKey}`,
              },
              body: JSON.stringify({ requestId: deep.taskId }),
            },
            { protocol: 'openai', model: creds.model, stage: 'media_gen', method: 'POST' }
          );
          if (!pollRes.ok) {
            continue;
          }
          const pollJson = (await pollRes.json()) as Record<string, unknown>;
          deep = findMediaFieldDeep(pollJson);
          if (deep.url || /failed|error/i.test(deep.status ?? '')) {
            break;
          }
        }
      }
      if (deep.b64) {
        blob = await fetchValidatedMediaBlob(`data:${deep.mimeType || 'video/mp4'};base64,${deep.b64}`, 'video', undefined, params.signal);
      } else if (deep.url) {
        blob = await fetchValidatedMediaBlob(deep.url, 'video', undefined, params.signal);
      }
    } else {
      const endpoint =
        creds.protocol === 'custom_json'
          ? baseRoot
          : /\/videos$/i.test(baseRoot)
            ? baseRoot
            : `${/\/v\d+$/i.test(baseRoot) ? baseRoot : `${baseRoot}/v1`}/videos`;
      const res = await safeFetch(
        endpoint,
        {
          method: 'POST',
          signal: params.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${creds.apiKey}`,
          },
          body: JSON.stringify({ model: creds.model, prompt: promptCue }),
        },
        { protocol: 'openai', model: creds.model, stage: 'media_gen', method: 'POST' }
      );
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw buildHttpAiError({ status: res.status, rawText: errText, endpointUrl: endpoint, protocol: 'openai', model: creds.model, stage: 'media_gen', response: res, method: 'POST' });
      }
      const ctype = (res.headers.get('content-type') ?? '').toLowerCase();
      if (ctype.startsWith('video/')) {
        const rawBlob = await res.blob();
        if (rawBlob.size > 0 && rawBlob.size <= MAX_GENERATED_MEDIA_BYTES) {
          blob = rawBlob;
        }
      } else {
        const data = (await res.json()) as Record<string, unknown>;
        let deep = findMediaFieldDeep(data);
        if (!deep.url && !deep.b64 && deep.taskId && creds.protocol === 'openai_video') {
          const videoTaskId = deep.taskId;
          for (let poll = 0; poll < 24; poll += 1) {
            await sleepAbortable(3000, params.signal);
            const pollUrl = `${endpoint}/${encodeURIComponent(videoTaskId)}`;
            const pollRes = await safeFetch(
              pollUrl,
              { method: 'GET', signal: params.signal, headers: { Authorization: `Bearer ${creds.apiKey}` } },
              { protocol: 'openai', model: creds.model, stage: 'media_gen', method: 'GET' }
            );
            if (!pollRes.ok) {
              continue;
            }
            const pollJson = (await pollRes.json()) as Record<string, unknown>;
            deep = findMediaFieldDeep(pollJson);
            if (deep.url || deep.b64 || /failed|error/i.test(deep.status ?? '')) {
              break;
            }
          }
        }
        if (deep.b64) {
          blob = await fetchValidatedMediaBlob(`data:${deep.mimeType || 'video/mp4'};base64,${deep.b64}`, 'video', undefined, params.signal);
        } else if (deep.url) {
          blob = await fetchValidatedMediaBlob(deep.url, 'video', undefined, params.signal);
        }
      }
    }

    if (!blob) {
      emitMediaUsage('error');
      return null;
    }
    emitMediaUsage('ok');
    const meta = formatNightcordFileMeta(blob.size, fileMedia.filename, 'video');
    return {
      blob,
      updatedFileMedia: {
        ...fileMedia,
        sizeLabel: meta.sizeLabel,
        fileType: meta.fileType,
        displayMode: 'card',
        mediaPrompt: promptCue,
      },
    };
  } catch (err) {
    emitMediaUsage('error');
    throw err;
  }
}

export async function testAiMediaConnection(
  kind: AiMediaKind,
  endpointConfig: AiMediaEndpointConfig,
  chatFallback?: { baseUrl?: string; apiKey?: string }
): Promise<{ ok: boolean; latencyMs: number; detail: string; errorDetails?: AiRequestErrorDetails }> {
  const apiKey =
    endpointConfig.apiKey.trim() ||
    (endpointConfig.reuseChatApi ? (chatFallback?.apiKey?.trim() ?? '') : '');
  const preset =
    getMediaPresetsForKind(kind).find((p) => p.id === endpointConfig.presetId) ??
    getMediaPresetsForKind(kind)[0];
  const rawBaseUrl =
    endpointConfig.baseUrl.trim() ||
    (endpointConfig.reuseChatApi && chatFallback?.baseUrl?.trim()) ||
    preset.baseUrl;
  const model = endpointConfig.model.trim() || preset.defaultModel;
  const safeBase = validateSafeHttpUrl(rawBaseUrl.replace(/\/+$/, ''));

  if (!safeBase) {
    return {
      ok: false,
      latencyMs: 0,
      detail: 'INVALID_ENDPOINT_URL',
      errorDetails: {
        code: 'INVALID_ENDPOINT_URL',
        endpointUrl: sanitizeUrlForDiagnostics(rawBaseUrl),
        model,
        stage: 'test_connection',
      },
    };
  }
  if (!apiKey) {
    return {
      ok: false,
      latencyMs: 0,
      detail: 'NO_API_KEY',
      errorDetails: {
        code: 'NO_API_KEY',
        endpointUrl: safeBase,
        model,
        stage: 'test_connection',
      },
    };
  }

  const started = Date.now();
  const isGemini = endpointConfig.protocol.startsWith('gemini');
  try {
    const checkUrl = isGemini
      ? `${/\/v\d+(?:alpha|beta)?$/i.test(safeBase) ? safeBase : `${safeBase}/v1beta`}/models/${encodeURIComponent(model)}?key=${encodeURIComponent(apiKey)}`
      : `${/\/v\d+$/i.test(safeBase) ? safeBase : safeBase.replace(/\/(images\/generations|audio\/speech|videos|generate).*$/i, '')}/models`;
    const response = await safeFetch(
      checkUrl,
      {
        method: 'GET',
        headers: isGemini ? undefined : { Authorization: `Bearer ${apiKey}` },
      },
      {
        protocol: isGemini ? 'gemini' : 'openai',
        model,
        stage: 'test_connection',
        method: 'GET',
      }
    );
    const latencyMs = Math.max(1, Date.now() - started);
    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      const httpErr = buildHttpAiError({
        status: response.status,
        rawText: errText,
        endpointUrl: checkUrl,
        protocol: isGemini ? 'gemini' : 'openai',
        model,
        stage: 'test_connection',
        response,
        method: 'GET',
        latencyMs,
      });
      return { ok: false, latencyMs, detail: httpErr.message };
    }
    return { ok: true, latencyMs, detail: model };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - started);
    return {
      ok: false,
      latencyMs,
      detail: err instanceof Error ? err.message : 'Network error',
    };
  }
}

