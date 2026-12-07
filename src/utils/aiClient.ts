import type {
  AiAutoChatConfig,
  AiCharacterConfig,
  AiGlobalConfig,
  AiOutputLanguage,
  AiProtocol,
  AiReplyLength,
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
import { extractProviderHttpErrorDetail, sanitizeUrlForDiagnostics } from './errorDiagnostics';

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

export function sanitizeAiGlobalConfig(raw?: Partial<AiGlobalConfig> | null): AiGlobalConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_AI_GLOBAL_CONFIG };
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

export function normalizeAiEndpoint(
  protocol: AiProtocol,
  rawBaseUrl: string,
  model: string,
  apiKey: string
): { url: string; baseRoot: string } {
  const fallback = AI_PROTOCOL_METAS[protocol].defaultBaseUrl;
  const trimmed = (rawBaseUrl.trim() || fallback).replace(/\/+$/, '');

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
  detailedMaxChars?: number;
  companionTargetDt?: MessageDateTime | null;
  lastMessageDateTime?: MessageDateTime | null;
  now?: Date;
  members?: VoiceMember[];
  webSearchEnabled?: boolean;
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

  const lengthRule =
    replyLength === 'short'
      ? 'Length rule (ULTRA-BRIEF): Output ONLY 1 tiny phrase, reaction, fragment, or single word (e.g. "うん", "まじ？", "了解", "眠い…", "おつ", "嗯", "先睡了", "yeah", "got it")—typically 1–14 CJK/Japanese characters (or 1–6 English words), STRICTLY 1 sentence/fragment max. NEVER tack on a second sentence or follow-up question. Even if hours or days passed since the previous message, do NOT write a recap or explain where you were—just drop a crisp late-night ping.'
      : replyLength === 'detailed'
        ? `Length rule (RICH & VARIED WITH STRICT CAP): Favor detailed, expressive messages most of the time, while occasionally mixing in a brief/snappy reaction so pacing never feels uniform. Use concrete details from the task/feelings instead of padded filler, and keep your spoken reply strictly at or below ${detailedMaxChars} characters (never exceed ${detailedMaxChars}).`
        : 'Length rule (DYNAMIC VARIED RHYTHM): Keep messages feeling like real Nightcord IM chat, NOT polished paragraphs. Intentionally vary lengths across turns—freely alternate between crisp 1-line pings ("うん", "聴いたよ", "マジで？") and medium 2–4 sentence thoughts rather than repeating uniform 2-sentence replies.';

  const fileRule =
    replyLength === 'short'
      ? `Contextual file sharing: ONLY attach a file in short mode when you are directly handing off a specific track, sketch, MV, or lyric sheet requested right now—almost always skip file attachments. When sharing, append [[FILE:filename.ext|sizeLabel]] at the end.`
      : `Contextual file sharing: judge naturally from the conversation context and your Nightcord role whether and what file to share (e.g. audio rough .mp3, rough MV .mp4, illustration/sketch .jpg, or lyrics/notes .txt). You do not have to wait for someone to explicitly ask; when sharing a file fits the moment, append [[FILE:filename.ext|sizeLabel]] (e.g. [[FILE:nightcord_demo_01.mp3|4MB MP3]] or [[FILE:lyrics_draft.txt|2KB テキスト]]) at the very end of your message. Do NOT attach a file on every message—only occasionally when it feels genuinely fitting.`;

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

function createStructuredFileMedia(rawFilename: string, customSizeLabel?: string): ChatFileMedia | undefined {
  const safeName = rawFilename.trim().replace(/[/\\]+/g, '_');
  if (!safeName) {
    return undefined;
  }
  const kind = detectFileMediaKind(safeName, '');
  const fallbackMeta = formatNightcordFileMeta(
    buildDefaultDummySizeBytes(kind),
    safeName,
    kind
  );
  return {
    mediaId: '',
    filename: safeName,
    kind,
    sizeLabel: customSizeLabel?.trim() || fallbackMeta.sizeLabel,
    fileType: extractFileType(safeName) || fallbackMeta.fileType,
    displayMode: 'card',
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
        fileMedia = createStructuredFileMedia(
          fileObj.filename,
          typeof fileObj.size_label === 'string'
            ? fileObj.size_label
            : typeof fileObj.sizeLabel === 'string'
              ? fileObj.sizeLabel
              : undefined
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

  const filePattern = /\[\[FILE:([^|\]]+)(?:\|([^\]]*))?\]\]/i;
  const fileMatch = filePattern.exec(working);
  if (fileMatch) {
    fileMedia = createStructuredFileMedia(fileMatch[1], fileMatch[2]);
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
      detailedMaxChars: params.globalConfig.detailedMaxChars,
      companionTargetDt: params.companionTargetDt,
      lastMessageDateTime: prevDt,
      now,
      members: params.members,
      webSearchEnabled: needWebSearch,
    }
  );
  const requestSummary = `turns=${turns.length}, sys=${systemInstruction.length}ch, temp=${creds.temperature}, time=${needTimeTool ? 'ai' : 'local'}, search=${needWebSearch ? 'on' : 'off'}, think=${wantThinking ? 'on' : 'off'}`;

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
