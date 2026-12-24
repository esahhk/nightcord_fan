import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import type {
  AiCharacterConfig,
  AiFileFrequency,
  AiGlobalConfig,
  AiMediaEndpointConfig,
  AiMediaKind,
  AiOutputLanguage,
  AiProtocol,
  AiReplyLength,
  AiTextFileConfig,
  AiTimeFrequency,
  AiUsageRecord,
  AvatarType,
  CharacterProfile,
  ErrorDiagnosticReport,
  UiLanguage,
  VoiceMember,
} from '../types/nightcord';
import {
  AI_IMAGE_PROVIDER_PRESETS,
  AI_MUSIC_PROVIDER_PRESETS,
  AI_OFFICIAL_PROVIDER_PRESETS,
  AI_PROTOCOL_METAS,
  AI_VIDEO_PROVIDER_PRESETS,
  AiRequestError,
  clampAiTemperature,
  clampDetailedMaxChars,
  createDefaultMediaEndpointConfig,
  createDefaultTextFileConfig,
  detectOfficialProviderPresetId,
  fetchAiModels,
  getAiCharacterConfig,
  getEligibleAiCharacters,
  getMediaPresetsForKind,
  getNightcordCharacterPresetPrompt,
  getOfficialProviderPresetById,
  getPresetModelsForEndpoint,
  isMemberOnlineForAi,
  resolveEffectiveAiCredentials,
  sanitizeAiFileFrequency,
  sanitizeAiMediaEndpointConfig,
  sanitizeAiTextFileConfig,
  testAiConnection,
  testAiMediaConnection,
} from '../utils/aiClient';
import {
  analyzeAiError,
  createErrorDiagnosticReport,
  maskSecretValue,
  sanitizeUrlForDiagnostics,
} from '../utils/errorDiagnostics';
import { getUiText } from '../utils/i18n';
import { saveLocalMediaBlob } from '../utils/localStorageStore';
import { CharacterAvatar } from './LocalMedia';

const USER_PRESET_AVATARS: AvatarType[] = ['k', 'k-pink', 'yuki', 'enanan', 'amia'];

type SettingsTab = 'profile' | 'chat' | 'media' | 'api';

interface InlineStatusState {
  ok: boolean;
  text: string;
  report?: ErrorDiagnosticReport;
}

interface AiGlobalSettingsModalProps {
  lang: UiLanguage;
  open: boolean;
  conversationTitle?: string;
  aiConversationsCount?: number;
  globalConfig: AiGlobalConfig;
  characters: CharacterProfile[];
  members?: VoiceMember[];
  characterConfigs: Record<string, AiCharacterConfig>;
  recentActions?: string[];
  onClose: () => void;
  onExportAiTranscript?: () => void;
  onUsageRecord?: (record: AiUsageRecord) => void;
  onOpenUsageModal?: () => void;
  onInspectErrorReport?: (report: ErrorDiagnosticReport) => void;
  onOpenAddMember?: () => void;
  onOpenEditMember?: (character: CharacterProfile) => void;
  onRemoveMember?: (character: CharacterProfile) => void;
  onApplyConfigToAllAiChats?: (
    nextGlobal: AiGlobalConfig,
    nextCharacterConfigs: Record<string, AiCharacterConfig>
  ) => void;
  onSave: (
    nextGlobal: AiGlobalConfig,
    nextCharacterConfigs: Record<string, AiCharacterConfig>
  ) => void;
}

export function AiGlobalSettingsModal({
  lang,
  open,
  conversationTitle,
  aiConversationsCount = 1,
  globalConfig,
  characters,
  members,
  characterConfigs,
  recentActions = [],
  onClose,
  onExportAiTranscript,
  onUsageRecord,
  onOpenUsageModal,
  onInspectErrorReport,
  onOpenAddMember,
  onOpenEditMember,
  onRemoveMember,
  onApplyConfigToAllAiChats,
  onSave,
}: AiGlobalSettingsModalProps) {
  const t = getUiText(lang);
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');
  const [draftGlobal, setDraftGlobal] = useState<AiGlobalConfig>(globalConfig);
  const [draftCharConfigs, setDraftCharConfigs] = useState<Record<string, AiCharacterConfig>>(
    characterConfigs
  );
  const [selectedCharId, setSelectedCharId] = useState<string>(characters[0]?.id ?? '');
  const [showGlobalKey, setShowGlobalKey] = useState(false);
  const [fetchedModels, setFetchedModels] = useState<string[]>([]);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [fetchStatus, setFetchStatus] = useState<InlineStatusState | null>(null);
  const [testingGlobalConn, setTestingGlobalConn] = useState(false);
  const [globalConnStatus, setGlobalConnStatus] = useState<InlineStatusState | null>(null);
  const [showCharKey, setShowCharKey] = useState(false);
  const [charFetchedModels, setCharFetchedModels] = useState<string[]>([]);
  const [charFetchingModels, setCharFetchingModels] = useState(false);
  const [charFetchStatus, setCharFetchStatus] = useState<InlineStatusState | null>(null);
  const [testingCharConn, setTestingCharConn] = useState(false);
  const [charConnStatus, setCharConnStatus] = useState<InlineStatusState | null>(null);
  const [showMediaKeys, setShowMediaKeys] = useState<Record<AiMediaKind | 'text', boolean>>({
    image: false,
    music: false,
    video: false,
    text: false,
  });
  const [testingMediaKind, setTestingMediaKind] = useState<AiMediaKind | 'text' | null>(null);
  const [mediaConnStatus, setMediaConnStatus] = useState<
    Partial<Record<AiMediaKind | 'text', InlineStatusState>>
  >({});
  const [globalCustomUrlMode, setGlobalCustomUrlMode] = useState(false);
  const [charCustomUrlMode, setCharCustomUrlMode] = useState(false);
  const [txtCustomUrlMode, setTxtCustomUrlMode] = useState(false);
  const [avatarUploadError, setAvatarUploadError] = useState<InlineStatusState | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const globalBaseUrlInputRef = useRef<HTMLInputElement | null>(null);
  const charBaseUrlInputRef = useRef<HTMLInputElement | null>(null);
  const txtBaseUrlInputRef = useRef<HTMLInputElement | null>(null);
  const mediaBaseUrlRefs = useRef<Record<AiMediaKind, HTMLInputElement | null>>({
    image: null,
    music: null,
    video: null,
  });
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    const isFreshOpen = !wasOpenRef.current;
    wasOpenRef.current = true;
    if (isFreshOpen) {
      const nextTxtCfg = sanitizeAiTextFileConfig(globalConfig.textFileConfig);
      const nextGlobal: AiGlobalConfig = {
        ...globalConfig,
        fileFrequency: sanitizeAiFileFrequency(globalConfig.fileFrequency),
        imageGenConfig: sanitizeAiMediaEndpointConfig('image', globalConfig.imageGenConfig),
        musicGenConfig: sanitizeAiMediaEndpointConfig('music', globalConfig.musicGenConfig),
        videoGenConfig: sanitizeAiMediaEndpointConfig('video', globalConfig.videoGenConfig),
        textFileConfig: nextTxtCfg,
      };
      setDraftGlobal(nextGlobal);
      const cloned: Record<string, AiCharacterConfig> = {};
      for (const char of characters) {
        cloned[char.id] = { ...getAiCharacterConfig(characterConfigs, char.id) };
      }
      setDraftCharConfigs(cloned);
      const nextSelectedCharId = characters.some((c) => c.id === selectedCharId)
        ? selectedCharId
        : characters[0]?.id ?? '';
      setSelectedCharId(nextSelectedCharId);
      setGlobalCustomUrlMode(
        detectOfficialProviderPresetId(nextGlobal.protocol, nextGlobal.baseUrl) === 'custom'
      );
      const initialCharCfg = nextSelectedCharId ? cloned[nextSelectedCharId] : null;
      setCharCustomUrlMode(
        initialCharCfg
          ? detectOfficialProviderPresetId(initialCharCfg.protocol, initialCharCfg.baseUrl) ===
              'custom'
          : false
      );
      setTxtCustomUrlMode(
        detectOfficialProviderPresetId(nextTxtCfg.protocol, nextTxtCfg.baseUrl) === 'custom'
      );
      setFetchedModels([]);
      setFetchStatus(null);
      setGlobalConnStatus(null);
      setShowGlobalKey(false);
      setCharFetchedModels([]);
      setCharFetchStatus(null);
      setCharConnStatus(null);
      setShowCharKey(false);
      setShowMediaKeys({ image: false, music: false, video: false, text: false });
      setTestingMediaKind(null);
      setMediaConnStatus({});
      setAvatarUploadError(null);
      return;
    }
    setDraftCharConfigs((prev) => {
      const next: Record<string, AiCharacterConfig> = {};
      for (const char of characters) {
        next[char.id] = prev[char.id]
          ? { ...prev[char.id] }
          : { ...getAiCharacterConfig(characterConfigs, char.id) };
      }
      return next;
    });
    setSelectedCharId((prev) =>
      characters.some((c) => c.id === prev) ? prev : characters[0]?.id ?? ''
    );
  }, [open, globalConfig, characterConfigs, characters]);

  if (!open) {
    return null;
  }

  const selectedChar = characters.find((c) => c.id === selectedCharId) ?? characters[0];
  const rawSelectedCharCfg = selectedChar ? draftCharConfigs[selectedChar.id] : undefined;
  const baseSelectedCharCfg = selectedChar
    ? getAiCharacterConfig(draftCharConfigs, selectedChar.id)
    : null;
  const selectedCharCfg = baseSelectedCharCfg
    ? {
        ...baseSelectedCharCfg,
        baseUrl:
          rawSelectedCharCfg && typeof rawSelectedCharCfg.baseUrl === 'string'
            ? rawSelectedCharCfg.baseUrl
            : baseSelectedCharCfg.baseUrl,
        model:
          rawSelectedCharCfg && typeof rawSelectedCharCfg.model === 'string'
            ? rawSelectedCharCfg.model
            : baseSelectedCharCfg.model,
      }
    : null;

  const readyCharacters = getEligibleAiCharacters(
    characters,
    draftCharConfigs,
    draftGlobal,
    members
  );

  const handleGlobalProtocolChange = (nextProtocol: AiProtocol) => {
    const prevDefaultUrl = AI_PROTOCOL_METAS[draftGlobal.protocol].defaultBaseUrl;
    const prevDefaultModel = AI_PROTOCOL_METAS[draftGlobal.protocol].defaultModel;
    setDraftGlobal((prev) => ({
      ...prev,
      protocol: nextProtocol,
      baseUrl:
        !prev.baseUrl.trim() || prev.baseUrl.trim() === prevDefaultUrl
          ? AI_PROTOCOL_METAS[nextProtocol].defaultBaseUrl
          : prev.baseUrl,
      model:
        !prev.model.trim() || prev.model.trim() === prevDefaultModel
          ? AI_PROTOCOL_METAS[nextProtocol].defaultModel
          : prev.model,
    }));
    setFetchedModels([]);
    setFetchStatus(null);
  };

  const handleGlobalProviderPresetChange = (presetId: string) => {
    if (presetId === 'custom') {
      setGlobalCustomUrlMode(true);
      setDraftGlobal((prev) => ({
        ...prev,
        baseUrl:
          detectOfficialProviderPresetId(prev.protocol, prev.baseUrl) !== 'custom'
            ? ''
            : prev.baseUrl,
      }));
      setFetchedModels([]);
      setFetchStatus(null);
      window.setTimeout(() => globalBaseUrlInputRef.current?.focus(), 0);
      return;
    }
    const preset = getOfficialProviderPresetById(presetId);
    if (!preset) {
      return;
    }
    setGlobalCustomUrlMode(false);
    setDraftGlobal((prev) => ({
      ...prev,
      protocol: preset.protocol,
      baseUrl: preset.baseUrl,
      model: preset.defaultModel,
    }));
    setFetchedModels([]);
    setFetchStatus(null);
  };

  const buildAiOpReport = (params: {
    scopeLabel: string;
    operationName: string;
    protocol: AiProtocol;
    baseUrl: string;
    apiKey: string;
    model?: string;
    rawMessage: string;
    httpStatus?: number;
    statusText?: string;
    method?: string;
    contentType?: string;
    responseHeaders?: Record<string, string>;
    requestSummary?: string;
    providerCode?: string;
    providerType?: string;
    rawBody?: string;
    endpointUrl?: string;
    latencyMs?: number;
    keySource?: string;
  }): { summaryText: string; report: ErrorDiagnosticReport } => {
    const analysis = analyzeAiError({
      rawMessage: params.rawMessage,
      httpStatus: params.httpStatus,
      providerCode: params.providerCode,
      providerType: params.providerType,
      protocol: params.protocol,
      model: params.model,
      lang,
    });
    const endpointShown = sanitizeUrlForDiagnostics(
      params.endpointUrl || params.baseUrl || AI_PROTOCOL_METAS[params.protocol].defaultBaseUrl
    );
    const maskedKey = params.apiKey.trim() ? maskSecretValue(params.apiKey.trim()) : '(empty)';
    const whatHappened =
      lang === 'zh'
        ? `在 AI 设置「${params.scopeLabel}」执行「${params.operationName}」失败。`
        : lang === 'ja'
          ? `AI 設定「${params.scopeLabel}」で「${params.operationName}」が失敗しました。`
          : `Running "${params.operationName}" in AI Settings (${params.scopeLabel}) failed.`;

    const headerLines = params.responseHeaders
      ? Object.entries(params.responseHeaders)
          .map(([k, v]) => `${k}: ${v}`)
          .join('\n')
      : '';
    const technicalParts = [
      params.rawMessage,
      headerLines ? `[Response Headers]\n${headerLines}` : '',
      params.rawBody ? `[Response Body]\n${params.rawBody}` : '',
    ].filter(Boolean);

    const report = createErrorDiagnosticReport({
      category: analysis.category,
      title: `${params.scopeLabel} · ${params.operationName}`,
      summary: analysis.summary,
      detail: analysis.detail,
      technicalMessage: technicalParts.join('\n\n'),
      whatHappened,
      uiLanguage: lang,
      code: analysis.code,
      httpStatus: analysis.httpStatus,
      contextItems: [
        { label: lang === 'zh' ? '作用域' : lang === 'ja' ? '対象' : 'Scope', value: params.scopeLabel, group: 'state' },
        { label: lang === 'zh' ? '操作' : lang === 'ja' ? '操作' : 'Action', value: params.operationName, group: 'state' },
        { label: lang === 'zh' ? '协议' : lang === 'ja' ? 'プロトコル' : 'Protocol', value: params.protocol, group: 'request' },
        ...(params.method
          ? [{ label: 'Method', value: params.method, group: 'request' as const }]
          : []),
        { label: lang === 'zh' ? '接口地址' : lang === 'ja' ? '接続先URL' : 'Endpoint', value: endpointShown, group: 'request' },
        ...(params.model
          ? [{ label: lang === 'zh' ? '模型' : lang === 'ja' ? 'モデル' : 'Model', value: params.model, group: 'request' as const }]
          : []),
        ...(params.statusText
          ? [{ label: 'HTTP StatusText', value: params.statusText, group: 'request' as const }]
          : []),
        ...(params.contentType
          ? [{ label: 'Content-Type', value: params.contentType, group: 'request' as const }]
          : []),
        ...(params.requestSummary
          ? [{ label: lang === 'zh' ? '请求参数' : lang === 'ja' ? '送信条件' : 'Payload', value: params.requestSummary, group: 'request' as const }]
          : []),
        {
          label: lang === 'zh' ? '密钥状态' : lang === 'ja' ? 'APIキー' : 'API Key',
          value: params.keySource ? `${params.keySource} (${maskedKey})` : maskedKey,
          group: 'request',
        },
        ...(typeof params.latencyMs === 'number' && params.latencyMs > 0
          ? [{ label: lang === 'zh' ? '耗时' : lang === 'ja' ? '応答時間' : 'Latency', value: `${params.latencyMs}ms`, group: 'request' as const }]
          : []),
        ...(params.providerCode
          ? [{ label: 'Provider Code', value: params.providerCode, group: 'request' as const }]
          : []),
        ...(params.providerType
          ? [{ label: 'Provider Type', value: params.providerType, group: 'request' as const }]
          : []),
        ...(params.responseHeaders?.['cf-ray']
          ? [{ label: 'CF-Ray', value: params.responseHeaders['cf-ray'], group: 'request' as const }]
          : []),
        ...(params.responseHeaders?.['x-request-id'] || params.responseHeaders?.['request-id']
          ? [
              {
                label: 'Request ID',
                value: params.responseHeaders['x-request-id'] || params.responseHeaders['request-id'],
                group: 'request' as const,
              },
            ]
          : []),
        ...(params.responseHeaders?.['retry-after']
          ? [{ label: 'Retry-After', value: params.responseHeaders['retry-after'], group: 'request' as const }]
          : []),
      ],
      recentActions,
      suggestions: analysis.suggestions,
    });
    return {
      summaryText: analysis.summary,
      report,
    };
  };

  const handleFetchGlobalModels = async () => {
    const scopeLabel = lang === 'zh' ? '共享 API 接口' : lang === 'ja' ? '共通 API 設定' : 'Shared API';
    const opLabel = lang === 'zh' ? '获取模型列表' : lang === 'ja' ? 'モデル一覧の取得' : 'Fetch Model List';
    if (!draftGlobal.apiKey.trim()) {
      const built = buildAiOpReport({
        scopeLabel,
        operationName: opLabel,
        protocol: draftGlobal.protocol,
        baseUrl: draftGlobal.baseUrl,
        apiKey: '',
        rawMessage: 'NO_API_KEY',
      });
      setFetchStatus({
        ok: false,
        text: `${t.aiFetchModelsFail} (${built.summaryText})`,
        report: built.report,
      });
      return;
    }
    setFetchingModels(true);
    setFetchStatus(null);
    try {
      const list = await fetchAiModels(
        draftGlobal.protocol,
        draftGlobal.baseUrl,
        draftGlobal.apiKey
      );
      setFetchedModels(list);
      if (list.length > 0 && !list.includes(draftGlobal.model)) {
        setDraftGlobal((prev) => ({ ...prev, model: list[0] }));
      }
      setFetchStatus({ ok: true, text: t.aiFetchModelsOk(list.length) });
    } catch (err) {
      const reqErr = err instanceof AiRequestError ? err : null;
      const rawMsg = err instanceof Error ? err.message : String(err || 'UNKNOWN_ERROR');
      const built = buildAiOpReport({
        scopeLabel,
        operationName: opLabel,
        protocol: reqErr?.protocol ?? draftGlobal.protocol,
        baseUrl: draftGlobal.baseUrl,
        apiKey: draftGlobal.apiKey,
        rawMessage: rawMsg,
        httpStatus: reqErr?.httpStatus,
        statusText: reqErr?.statusText,
        method: reqErr?.method ?? 'GET',
        contentType: reqErr?.contentType,
        responseHeaders: reqErr?.responseHeaders,
        requestSummary: reqErr?.requestSummary,
        providerCode: reqErr?.providerCode,
        providerType: reqErr?.providerType,
        rawBody: reqErr?.rawBody,
        endpointUrl: reqErr?.endpointUrl,
        latencyMs: reqErr?.latencyMs,
      });
      setFetchStatus({
        ok: false,
        text: `${t.aiFetchModelsFail} · ${built.summaryText}`,
        report: built.report,
      });
    } finally {
      setFetchingModels(false);
    }
  };

  const updateSelectedCharConfig = (patch: Partial<AiCharacterConfig>) => {
    if (!selectedChar) {
      return;
    }
    setDraftCharConfigs((prev) => {
      const base = getAiCharacterConfig(prev, selectedChar.id);
      const raw = prev[selectedChar.id];
      return {
        ...prev,
        [selectedChar.id]: {
          ...base,
          ...(raw && typeof raw.baseUrl === 'string' ? { baseUrl: raw.baseUrl } : {}),
          ...(raw && typeof raw.model === 'string' ? { model: raw.model } : {}),
          ...patch,
        },
      };
    });
  };

  const handleCharProtocolChange = (nextProtocol: AiProtocol) => {
    if (!selectedCharCfg) {
      return;
    }
    const prevDefaultUrl = AI_PROTOCOL_METAS[selectedCharCfg.protocol].defaultBaseUrl;
    const prevDefaultModel = AI_PROTOCOL_METAS[selectedCharCfg.protocol].defaultModel;
    const nextBaseUrl =
      !selectedCharCfg.baseUrl.trim() || selectedCharCfg.baseUrl.trim() === prevDefaultUrl
        ? AI_PROTOCOL_METAS[nextProtocol].defaultBaseUrl
        : selectedCharCfg.baseUrl;
    const nextModel =
      !selectedCharCfg.model.trim() || selectedCharCfg.model.trim() === prevDefaultModel
        ? AI_PROTOCOL_METAS[nextProtocol].defaultModel
        : selectedCharCfg.model;
    updateSelectedCharConfig({
      protocol: nextProtocol,
      baseUrl: nextBaseUrl,
      model: nextModel,
    });
    setCharFetchedModels([]);
    setCharFetchStatus(null);
  };

  const handleCharProviderPresetChange = (presetId: string) => {
    if (presetId === 'custom') {
      setCharCustomUrlMode(true);
      if (selectedCharCfg) {
        updateSelectedCharConfig({
          baseUrl:
            detectOfficialProviderPresetId(selectedCharCfg.protocol, selectedCharCfg.baseUrl) !==
            'custom'
              ? ''
              : selectedCharCfg.baseUrl,
        });
      }
      setCharFetchedModels([]);
      setCharFetchStatus(null);
      window.setTimeout(() => charBaseUrlInputRef.current?.focus(), 0);
      return;
    }
    const preset = getOfficialProviderPresetById(presetId);
    if (!preset) {
      return;
    }
    setCharCustomUrlMode(false);
    updateSelectedCharConfig({
      protocol: preset.protocol,
      baseUrl: preset.baseUrl,
      model: preset.defaultModel,
    });
    setCharFetchedModels([]);
    setCharFetchStatus(null);
  };

  const handleTestGlobalConn = async () => {
    const scopeLabel = lang === 'zh' ? '共享 API 接口' : lang === 'ja' ? '共通 API 設定' : 'Shared API';
    const opLabel = lang === 'zh' ? '测试连接' : lang === 'ja' ? '接続テスト' : 'Test Connection';
    setTestingGlobalConn(true);
    setGlobalConnStatus(null);
    try {
      const res = await testAiConnection(
        draftGlobal.protocol,
        draftGlobal.baseUrl,
        draftGlobal.apiKey,
        draftGlobal.model,
        onUsageRecord
      );
      if (res.ok) {
        setGlobalConnStatus({ ok: true, text: t.aiTestConnOk(res.latencyMs, res.detail) });
      } else {
        const built = buildAiOpReport({
          scopeLabel,
          operationName: opLabel,
          protocol: res.errorDetails?.protocol ?? draftGlobal.protocol,
          baseUrl: draftGlobal.baseUrl,
          apiKey: draftGlobal.apiKey,
          model: res.errorDetails?.model ?? draftGlobal.model,
          rawMessage: res.detail,
          httpStatus: res.errorDetails?.httpStatus,
          statusText: res.errorDetails?.statusText,
          method: res.errorDetails?.method ?? 'POST',
          contentType: res.errorDetails?.contentType,
          responseHeaders: res.errorDetails?.responseHeaders,
          requestSummary: res.errorDetails?.requestSummary,
          providerCode: res.errorDetails?.providerCode,
          providerType: res.errorDetails?.providerType,
          rawBody: res.errorDetails?.rawBody,
          endpointUrl: res.errorDetails?.endpointUrl,
          latencyMs: res.latencyMs,
        });
        setGlobalConnStatus({
          ok: false,
          text: t.aiTestConnFail(built.summaryText),
          report: built.report,
        });
      }
    } finally {
      setTestingGlobalConn(false);
    }
  };

  const handleTestCharConn = async () => {
    if (!selectedCharCfg || !selectedChar) {
      return;
    }
    const ownKey = selectedCharCfg.apiKey.trim();
    const effectiveKey = ownKey || (draftGlobal.useGlobalApi ? draftGlobal.apiKey.trim() : '');
    const testProtocol = ownKey ? selectedCharCfg.protocol : draftGlobal.useGlobalApi ? draftGlobal.protocol : selectedCharCfg.protocol;
    const testUrl = ownKey ? selectedCharCfg.baseUrl : draftGlobal.useGlobalApi ? draftGlobal.baseUrl : selectedCharCfg.baseUrl;
    const testModel = ownKey ? selectedCharCfg.model : draftGlobal.useGlobalApi ? draftGlobal.model : selectedCharCfg.model;
    const keySource = ownKey
      ? lang === 'zh' ? '角色独立 Key' : lang === 'ja' ? '個別 Key' : 'Character Key'
      : draftGlobal.useGlobalApi && draftGlobal.apiKey.trim()
        ? lang === 'zh' ? '全局共享 Key' : lang === 'ja' ? '共通 Key' : 'Shared Global Key'
        : lang === 'zh' ? '未配置' : lang === 'ja' ? '未設定' : 'None';

    setTestingCharConn(true);
    setCharConnStatus(null);
    try {
      const res = await testAiConnection(
        testProtocol,
        testUrl,
        effectiveKey,
        testModel,
        onUsageRecord
      );
      if (res.ok) {
        setCharConnStatus({ ok: true, text: t.aiTestConnOk(res.latencyMs, res.detail) });
      } else {
        const built = buildAiOpReport({
          scopeLabel: selectedChar.name,
          operationName: lang === 'zh' ? '成员测试连接' : lang === 'ja' ? 'メンバー接続テスト' : 'Member Connection Test',
          protocol: res.errorDetails?.protocol ?? testProtocol,
          baseUrl: testUrl,
          apiKey: effectiveKey,
          model: res.errorDetails?.model ?? testModel,
          rawMessage: res.detail,
          httpStatus: res.errorDetails?.httpStatus,
          statusText: res.errorDetails?.statusText,
          method: res.errorDetails?.method ?? 'POST',
          contentType: res.errorDetails?.contentType,
          responseHeaders: res.errorDetails?.responseHeaders,
          requestSummary: res.errorDetails?.requestSummary,
          providerCode: res.errorDetails?.providerCode,
          providerType: res.errorDetails?.providerType,
          rawBody: res.errorDetails?.rawBody,
          endpointUrl: res.errorDetails?.endpointUrl,
          latencyMs: res.latencyMs,
          keySource,
        });
        setCharConnStatus({
          ok: false,
          text: t.aiTestConnFail(built.summaryText),
          report: built.report,
        });
      }
    } finally {
      setTestingCharConn(false);
    }
  };

  const handleFetchCharModels = async () => {
    if (!selectedCharCfg || !selectedChar) {
      return;
    }
    const ownKey = selectedCharCfg.apiKey.trim();
    const effectiveKey =
      ownKey || (draftGlobal.useGlobalApi ? draftGlobal.apiKey.trim() : '');
    const keySource = ownKey
      ? lang === 'zh' ? '角色独立 Key' : lang === 'ja' ? '個別 Key' : 'Character Key'
      : draftGlobal.useGlobalApi && draftGlobal.apiKey.trim()
        ? lang === 'zh' ? '共享 Key' : lang === 'ja' ? '共通 Key' : 'Shared Key'
        : lang === 'zh' ? '未配置' : lang === 'ja' ? '未設定' : 'None';
    const opLabel = lang === 'zh' ? '获取成员模型列表' : lang === 'ja' ? 'メンバーのモデル一覧取得' : 'Fetch Member Models';

    if (!effectiveKey) {
      const built = buildAiOpReport({
        scopeLabel: selectedChar.name,
        operationName: opLabel,
        protocol: selectedCharCfg.protocol,
        baseUrl: selectedCharCfg.baseUrl,
        apiKey: '',
        rawMessage: 'NO_API_KEY',
        keySource,
      });
      setCharFetchStatus({
        ok: false,
        text: `${t.aiFetchModelsFail} (${built.summaryText})`,
        report: built.report,
      });
      return;
    }
    setCharFetchingModels(true);
    setCharFetchStatus(null);
    try {
      const list = await fetchAiModels(
        selectedCharCfg.protocol,
        selectedCharCfg.baseUrl,
        effectiveKey
      );
      setCharFetchedModels(list);
      if (list.length > 0 && !list.includes(selectedCharCfg.model)) {
        updateSelectedCharConfig({ model: list[0] });
      }
      setCharFetchStatus({ ok: true, text: t.aiFetchModelsOk(list.length) });
    } catch (err) {
      const reqErr = err instanceof AiRequestError ? err : null;
      const rawMsg = err instanceof Error ? err.message : String(err || 'UNKNOWN_ERROR');
      const built = buildAiOpReport({
        scopeLabel: selectedChar.name,
        operationName: opLabel,
        protocol: reqErr?.protocol ?? selectedCharCfg.protocol,
        baseUrl: selectedCharCfg.baseUrl,
        apiKey: effectiveKey,
        rawMessage: rawMsg,
        httpStatus: reqErr?.httpStatus,
        statusText: reqErr?.statusText,
        method: reqErr?.method ?? 'GET',
        contentType: reqErr?.contentType,
        responseHeaders: reqErr?.responseHeaders,
        requestSummary: reqErr?.requestSummary,
        providerCode: reqErr?.providerCode,
        providerType: reqErr?.providerType,
        rawBody: reqErr?.rawBody,
        endpointUrl: reqErr?.endpointUrl,
        latencyMs: reqErr?.latencyMs,
        keySource,
      });
      setCharFetchStatus({
        ok: false,
        text: `${t.aiFetchModelsFail} · ${built.summaryText}`,
        report: built.report,
      });
    } finally {
      setCharFetchingModels(false);
    }
  };

  const handleUserAvatarUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    setAvatarUploadError(null);
    try {
      const mediaId = `ai-user-avatar-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await saveLocalMediaBlob(mediaId, file);
      setDraftGlobal((prev) => ({
        ...prev,
        userAvatarMediaId: mediaId,
      }));
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err || 'Failed to save image');
      const summary =
        lang === 'zh'
          ? `保存头像失败：${rawMsg}`
          : lang === 'ja'
            ? `アイコンの保存に失敗：${rawMsg}`
            : `Avatar save failed: ${rawMsg}`;
      const report = createErrorDiagnosticReport({
        category: 'storage',
        title: lang === 'zh' ? '头像本地存储失败' : lang === 'ja' ? 'アイコン保存エラー' : 'Avatar Storage Error',
        summary,
        detail:
          lang === 'zh'
            ? '读取图片或写入 IndexedDB 失败，存储配额可能已满或处于受限浏览模式。'
            : lang === 'ja'
              ? '画像の読み込みまたは IndexedDB への書き込みに失敗しました。容量上限や制限モードをご確認ください。'
              : 'Failed reading the image or writing to IndexedDB. Storage may be full or restricted.',
        technicalMessage: rawMsg,
        whatHappened:
          lang === 'zh'
            ? `上传用户头像「${file.name}」（${file.size} bytes）写入 IndexedDB 失败。`
            : lang === 'ja'
              ? `アイコン画像「${file.name}」（${file.size} bytes）の IndexedDB 保存に失敗しました。`
              : `Saving uploaded avatar "${file.name}" (${file.size} bytes) to IndexedDB failed.`,
        uiLanguage: lang,
        code: 'AVATAR_STORAGE_ERROR',
        contextItems: [
          { label: lang === 'zh' ? '文件名' : lang === 'ja' ? 'ファイル名' : 'Filename', value: file.name, group: 'storage' },
          { label: lang === 'zh' ? '大小' : lang === 'ja' ? 'サイズ' : 'Size', value: `${file.size} bytes`, group: 'storage' },
          { label: 'MIME', value: file.type || 'unknown', group: 'storage' },
        ],
        recentActions,
        suggestions:
          lang === 'zh'
            ? ['更换 2MB 以内的图片重试。', '检查浏览器隐私模式或本地存储权限。']
            : lang === 'ja'
              ? ['2MB 以下の画像でお試しください。', 'プライベートブラウズの保存制限を確認してください。']
              : ['Retry with an image under 2 MB.', 'Verify IndexedDB / local storage is allowed.'],
      });
      setAvatarUploadError({ ok: false, text: summary, report });
    }
  };

  const globalProviderPresetId = globalCustomUrlMode
    ? 'custom'
    : detectOfficialProviderPresetId(draftGlobal.protocol, draftGlobal.baseUrl);
  const globalBaseModels =
    fetchedModels.length > 0
      ? fetchedModels
      : getPresetModelsForEndpoint(draftGlobal.protocol, draftGlobal.baseUrl);
  const globalModelChoices = Array.from(
    new Set([
      ...globalBaseModels,
      ...(draftGlobal.model.trim() ? [draftGlobal.model.trim()] : []),
    ])
  );

  const charProviderPresetId = charCustomUrlMode
    ? 'custom'
    : selectedCharCfg
      ? detectOfficialProviderPresetId(selectedCharCfg.protocol, selectedCharCfg.baseUrl)
      : 'custom';
  const charBaseModels = selectedCharCfg
    ? charFetchedModels.length > 0
      ? charFetchedModels
      : getPresetModelsForEndpoint(selectedCharCfg.protocol, selectedCharCfg.baseUrl)
    : [];
  const charModelChoices = selectedCharCfg
    ? Array.from(
        new Set([
          ...charBaseModels,
          ...(selectedCharCfg.model.trim() ? [selectedCharCfg.model.trim()] : []),
        ])
      )
    : [];

  const updateMediaConfig = (
    kind: AiMediaKind,
    patch: Partial<AiMediaEndpointConfig>
  ) => {
    setDraftGlobal((prev) => {
      const current =
        kind === 'image'
          ? prev.imageGenConfig ?? createDefaultMediaEndpointConfig('image')
          : kind === 'music'
            ? prev.musicGenConfig ?? createDefaultMediaEndpointConfig('music')
            : prev.videoGenConfig ?? createDefaultMediaEndpointConfig('video');
      const nextCfg = { ...current, ...patch };
      if (kind === 'image') {
        return { ...prev, imageGenConfig: nextCfg };
      }
      if (kind === 'music') {
        return { ...prev, musicGenConfig: nextCfg };
      }
      return { ...prev, videoGenConfig: nextCfg };
    });
    setMediaConnStatus((prev) => {
      const copy = { ...prev };
      delete copy[kind];
      return copy;
    });
  };

  const updateTextFileConfig = (patch: Partial<AiTextFileConfig>) => {
    setDraftGlobal((prev) => ({
      ...prev,
      textFileConfig: {
        ...(prev.textFileConfig ?? createDefaultTextFileConfig()),
        ...patch,
      },
    }));
    setMediaConnStatus((prev) => {
      const copy = { ...prev };
      delete copy.text;
      return copy;
    });
  };

  const handleTestMediaConn = async (kind: AiMediaKind) => {
    const rawCfg =
      kind === 'image'
        ? draftGlobal.imageGenConfig ?? createDefaultMediaEndpointConfig('image')
        : kind === 'music'
          ? draftGlobal.musicGenConfig ?? createDefaultMediaEndpointConfig('music')
          : draftGlobal.videoGenConfig ?? createDefaultMediaEndpointConfig('video');
    setTestingMediaKind(kind);
    setMediaConnStatus((prev) => {
      const copy = { ...prev };
      delete copy[kind];
      return copy;
    });
    try {
      const res = await testAiMediaConnection(kind, rawCfg, {
        baseUrl: draftGlobal.baseUrl,
        apiKey: draftGlobal.apiKey,
      });
      if (res.ok) {
        setMediaConnStatus((prev) => ({
          ...prev,
          [kind]: { ok: true, text: t.aiMediaTestOk(res.latencyMs, res.detail) },
        }));
      } else {
        const built = buildAiOpReport({
          scopeLabel: `${kind.toUpperCase()} API`,
          operationName: t.aiMediaTestBtn,
          protocol: rawCfg.protocol.startsWith('gemini') ? 'gemini' : 'openai',
          baseUrl: rawCfg.baseUrl,
          apiKey: rawCfg.apiKey || (rawCfg.reuseChatApi ? draftGlobal.apiKey : ''),
          model: res.errorDetails?.model ?? rawCfg.model,
          rawMessage: res.detail,
          httpStatus: res.errorDetails?.httpStatus,
          statusText: res.errorDetails?.statusText,
          method: res.errorDetails?.method ?? 'GET',
          contentType: res.errorDetails?.contentType,
          responseHeaders: res.errorDetails?.responseHeaders,
          providerCode: res.errorDetails?.providerCode,
          providerType: res.errorDetails?.providerType,
          rawBody: res.errorDetails?.rawBody,
          endpointUrl: res.errorDetails?.endpointUrl ?? rawCfg.baseUrl,
          latencyMs: res.latencyMs,
        });
        setMediaConnStatus((prev) => ({
          ...prev,
          [kind]: {
            ok: false,
            text: t.aiMediaTestFail(built.summaryText),
            report: built.report,
          },
        }));
      }
    } finally {
      setTestingMediaKind(null);
    }
  };

  const handleTestTextFileConn = async () => {
    const tf = draftGlobal.textFileConfig ?? createDefaultTextFileConfig();
    setTestingMediaKind('text');
    setMediaConnStatus((prev) => {
      const copy = { ...prev };
      delete copy.text;
      return copy;
    });
    try {
      const res = await testAiConnection(
        tf.protocol,
        tf.baseUrl,
        tf.apiKey,
        tf.model,
        onUsageRecord
      );
      if (res.ok) {
        setMediaConnStatus((prev) => ({
          ...prev,
          text: { ok: true, text: t.aiMediaTestOk(res.latencyMs, res.detail) },
        }));
      } else {
        const built = buildAiOpReport({
          scopeLabel: 'TXT File API',
          operationName: t.aiMediaTestBtn,
          protocol: res.errorDetails?.protocol ?? tf.protocol,
          baseUrl: tf.baseUrl,
          apiKey: tf.apiKey,
          model: res.errorDetails?.model ?? tf.model,
          rawMessage: res.detail,
          httpStatus: res.errorDetails?.httpStatus,
          statusText: res.errorDetails?.statusText,
          method: res.errorDetails?.method ?? 'POST',
          contentType: res.errorDetails?.contentType,
          responseHeaders: res.errorDetails?.responseHeaders,
          providerCode: res.errorDetails?.providerCode,
          providerType: res.errorDetails?.providerType,
          rawBody: res.errorDetails?.rawBody,
          endpointUrl: res.errorDetails?.endpointUrl ?? tf.baseUrl,
          latencyMs: res.latencyMs,
        });
        setMediaConnStatus((prev) => ({
          ...prev,
          text: {
            ok: false,
            text: t.aiMediaTestFail(built.summaryText),
            report: built.report,
          },
        }));
      }
    } finally {
      setTestingMediaKind(null);
    }
  };

  const buildCleanedGlobalConfig = (): AiGlobalConfig => ({
    ...draftGlobal,
    baseUrl:
      draftGlobal.baseUrl.trim() || AI_PROTOCOL_METAS[draftGlobal.protocol].defaultBaseUrl,
    apiKey: draftGlobal.apiKey.trim(),
    model: draftGlobal.model.trim() || AI_PROTOCOL_METAS[draftGlobal.protocol].defaultModel,
    detailedMaxChars: clampDetailedMaxChars(draftGlobal.detailedMaxChars),
    fileFrequency: sanitizeAiFileFrequency(draftGlobal.fileFrequency),
    imageGenConfig: sanitizeAiMediaEndpointConfig('image', draftGlobal.imageGenConfig),
    musicGenConfig: sanitizeAiMediaEndpointConfig('music', draftGlobal.musicGenConfig),
    videoGenConfig: sanitizeAiMediaEndpointConfig('video', draftGlobal.videoGenConfig),
    textFileConfig: sanitizeAiTextFileConfig(draftGlobal.textFileConfig),
    userDisplayName: draftGlobal.userDisplayName.trim() || 'あなた',
    userPersona: draftGlobal.userPersona.trim(),
    worldviewPrompt: draftGlobal.worldviewPrompt.trim(),
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanedCharConfigs: Record<string, AiCharacterConfig> = {};
    for (const [charId, cfg] of Object.entries(draftCharConfigs)) {
      cleanedCharConfigs[charId] = {
        ...cfg,
        baseUrl: cfg.baseUrl.trim() || AI_PROTOCOL_METAS[cfg.protocol].defaultBaseUrl,
        apiKey: cfg.apiKey.trim(),
        model: cfg.model.trim() || AI_PROTOCOL_METAS[cfg.protocol].defaultModel,
      };
    }
    onSave(buildCleanedGlobalConfig(), cleanedCharConfigs);
    onClose();
  };

  const tabs: { id: SettingsTab; label: string }[] = [
    { id: 'profile', label: t.aiGlobalTabProfile },
    { id: 'chat', label: t.aiGlobalTabChat },
    { id: 'media', label: t.aiGlobalTabMedia },
    { id: 'api', label: t.aiGlobalTabApi },
  ];

  const renderMediaApiCard = (
    kind: AiMediaKind,
    title: string,
    desc: string,
    cfg: AiMediaEndpointConfig
  ) => {
    const presets = getMediaPresetsForKind(kind);
    const activePreset = presets.find((p) => p.id === cfg.presetId) ?? presets[0];
    const modelOptions = Array.from(
      new Set([...activePreset.models, ...(cfg.model.trim() ? [cfg.model.trim()] : [])])
    );
    const status = mediaConnStatus[kind];
    const isTesting = testingMediaKind === kind;
    const keyVisible = showMediaKeys[kind];

    return (
      <div
        key={kind}
        className="space-y-2.5 rounded-[8px] border border-[#5E547A] bg-[#29203B] p-3"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="text-[12.5px] font-semibold text-[#EFEBF5]">{title}</div>
            <p className="mt-0.5 text-[11px] leading-[1.4] text-[#C7BED8]">{desc}</p>
          </div>
          <label className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[6px] border border-[#5E547A] bg-[#3E365B] px-2.5 py-1 text-[11px] font-medium text-[#EFEBF5]">
            <input
              type="checkbox"
              data-action={`global-ai-media-${kind}-enable`}
              checked={cfg.enabled}
              onChange={(e) => updateMediaConfig(kind, { enabled: e.target.checked })}
              className="h-3.5 w-3.5 accent-[#45DDFD]"
            />
            <span>{t.aiMediaEnableToggle}</span>
          </label>
        </div>

        {cfg.enabled && (
          <div className="space-y-2 border-t border-[#3E365B] pt-2.5">
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-[#C7BED8]">
                {t.aiMediaPresetLabel}
              </label>
              <select
                data-action={`global-ai-media-${kind}-preset`}
                value={activePreset.id}
                onChange={(e) => {
                  const chosen = presets.find((p) => p.id === e.target.value);
                  if (!chosen) {
                    return;
                  }
                  updateMediaConfig(kind, {
                    presetId: chosen.id,
                    protocol: chosen.protocol,
                    baseUrl: chosen.baseUrl,
                    model: chosen.defaultModel,
                    ...(chosen.voices?.[0] ? { voice: chosen.voices[0] } : {}),
                  });
                  if (chosen.id.startsWith('custom_')) {
                    window.setTimeout(() => {
                      const el = mediaBaseUrlRefs.current[kind];
                      el?.focus();
                      el?.select();
                    }, 0);
                  }
                }}
                className="h-[34px] w-full cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-2 text-[12px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
              >
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            {kind === 'image' && (
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-[#C7BED8]">
                  {t.aiImageDisplayModeLabel}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    data-action="global-ai-media-image-display-image"
                    onClick={() => updateMediaConfig('image', { displayMode: 'image' })}
                    className={`h-[32px] cursor-pointer rounded-[6px] border px-2 text-[11px] font-medium transition-colors ${
                      (cfg.displayMode ?? 'image') === 'image'
                        ? 'border-[#45DDFD] bg-[#51476A] text-white'
                        : 'border-[#5E547A] bg-[#3E365B] text-[#DCD7E5] hover:bg-[#51476A]/65'
                    }`}
                  >
                    {t.aiImageDisplayModeImage}
                  </button>
                  <button
                    type="button"
                    data-action="global-ai-media-image-display-card"
                    onClick={() => updateMediaConfig('image', { displayMode: 'card' })}
                    className={`h-[32px] cursor-pointer rounded-[6px] border px-2 text-[11px] font-medium transition-colors ${
                      cfg.displayMode === 'card'
                        ? 'border-[#45DDFD] bg-[#51476A] text-white'
                        : 'border-[#5E547A] bg-[#3E365B] text-[#DCD7E5] hover:bg-[#51476A]/65'
                    }`}
                  >
                    {t.aiImageDisplayModeCard}
                  </button>
                </div>
              </div>
            )}

            <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#DCD7E5]">
              <input
                type="checkbox"
                data-action={`global-ai-media-${kind}-reuse-chat`}
                checked={Boolean(cfg.reuseChatApi)}
                onChange={(e) => updateMediaConfig(kind, { reuseChatApi: e.target.checked })}
                className="h-3.5 w-3.5 shrink-0 accent-[#45DDFD]"
              />
              <span>{t.aiMediaReuseChatToggle}</span>
            </label>

            <div className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap">
              <input
                ref={(el) => {
                  mediaBaseUrlRefs.current[kind] = el;
                }}
                type="text"
                data-action={`global-ai-media-${kind}-baseurl`}
                value={cfg.baseUrl}
                onChange={(e) => updateMediaConfig(kind, { baseUrl: e.target.value })}
                placeholder={activePreset.baseUrl}
                className="h-[34px] min-w-[160px] flex-1 rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-2.5 text-[12px] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
              />
              <button
                type="button"
                data-action={`global-ai-media-${kind}-reset-url`}
                onClick={() => updateMediaConfig(kind, { baseUrl: activePreset.baseUrl })}
                className="h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-[6px] border border-[#6B6483] bg-[#51476A] px-2.5 text-[11px] text-[#DCD7E5] transition-colors hover:bg-[#6B6483] hover:text-white"
              >
                {t.aiResetDefaultUrl}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <input
                type={keyVisible ? 'text' : 'password'}
                data-action={`global-ai-media-${kind}-apikey`}
                value={cfg.apiKey}
                onChange={(e) => updateMediaConfig(kind, { apiKey: e.target.value })}
                placeholder={
                  cfg.reuseChatApi
                    ? `${t.aiApiKeyPlaceholder} (${t.aiMediaReuseChatToggle})`
                    : t.aiApiKeyPlaceholder
                }
                autoComplete="off"
                className="h-[34px] min-w-0 flex-1 rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-2.5 text-[12px] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
              />
              <button
                type="button"
                data-action={`global-ai-media-${kind}-toggle-key`}
                aria-label={keyVisible ? 'Hide API key' : 'Show API key'}
                onClick={() =>
                  setShowMediaKeys((prev) => ({ ...prev, [kind]: !prev[kind] }))
                }
                className="flex h-[34px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-[#6B6483] bg-[#51476A] px-2.5 text-[11px] text-[#DCD7E5] hover:bg-[#6B6483] hover:text-white"
              >
                {keyVisible ? '🙈' : '👁'}
              </button>
            </div>

            <div
              className={`grid grid-cols-1 gap-1.5 ${
                activePreset.voices && activePreset.voices.length > 0 ? 'sm:grid-cols-2' : ''
              }`}
            >
              <select
                data-action={`global-ai-media-${kind}-model-select`}
                value={modelOptions.includes(cfg.model) ? cfg.model : ''}
                onChange={(e) => {
                  if (e.target.value) {
                    updateMediaConfig(kind, { model: e.target.value });
                  }
                }}
                className="h-[34px] w-full cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-2 text-[12px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
              >
                {!modelOptions.includes(cfg.model) && (
                  <option value="" disabled>
                    {t.aiCustomModelPlaceholder}
                  </option>
                )}
                {modelOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              {activePreset.voices && activePreset.voices.length > 0 && (
                <select
                  data-action={`global-ai-media-${kind}-voice`}
                  value={cfg.voice || activePreset.voices[0]}
                  onChange={(e) => updateMediaConfig(kind, { voice: e.target.value })}
                  className="h-[34px] w-full cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-2 text-[12px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
                >
                  {activePreset.voices.map((v) => (
                    <option key={v} value={v}>
                      {t.aiMediaVoiceLabel}: {v}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="text"
                data-action={`global-ai-media-${kind}-model-input`}
                value={cfg.model}
                onChange={(e) => updateMediaConfig(kind, { model: e.target.value })}
                placeholder={t.aiMediaModelPlaceholder}
                className="h-[34px] min-w-[150px] flex-1 rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-2.5 text-[12px] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
              />
              <button
                type="button"
                data-action={`global-ai-media-${kind}-test`}
                disabled={isTesting}
                onClick={() => handleTestMediaConn(kind)}
                className="h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-[6px] border border-[#6B6483] bg-[#51476A] px-3 text-[11px] font-medium text-[#EFEBF5] transition-colors hover:border-[#45DDFD]/60 hover:bg-[#6B6483] disabled:opacity-50"
              >
                {isTesting ? t.aiMediaTestingBtn : t.aiMediaTestBtn}
              </button>
            </div>

            {status && (
              <div
                data-testid={`global-ai-media-${kind}-status`}
                className={`flex flex-wrap items-center gap-2 text-[11px] ${
                  status.ok ? 'text-[#45DDFD]' : 'text-[#FF9BC9]'
                }`}
              >
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{status.text}</span>
                {!status.ok && status.report && onInspectErrorReport && (
                  <button
                    type="button"
                    data-action={`global-ai-media-${kind}-error-details`}
                    onClick={() => onInspectErrorReport(status.report!)}
                    className="shrink-0 cursor-pointer rounded border border-[#FE55A8]/60 bg-[#3E365B] px-2 py-0.5 text-[10.5px] font-semibold text-[#FFD8EC] hover:border-[#FE55A8] hover:text-white"
                  >
                    {t.errorDetailsBtn}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.aiGlobalModalTitle}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-4"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="nc-modal-enter flex max-h-[calc(var(--nc-app-height,100dvh)-24px)] w-full max-w-[560px] flex-col overflow-hidden rounded-[12px] border border-[#6B6483] bg-[#3E365B] shadow-[0_24px_60px_rgba(0,0,0,0.68)]"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#29203B] bg-[#322B4A] px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h2 className="text-[15px] font-bold text-[#EFEBF5]">{t.aiGlobalModalTitle}</h2>
              {conversationTitle && (
                <span className="rounded bg-[#29203B] px-1.5 py-0.5 text-[10.5px] font-medium text-[#D8D2E3]">
                  {t.aiScopedConvHint(conversationTitle)}
                </span>
              )}
              <span className="text-[11px] text-[#45DDFD] tabular-nums">
                {t.aiConfiguredCharsCount(readyCharacters.length, characters.length)}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] leading-[1.4] text-[#C5BED4]">{t.aiGlobalModalSub}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 pt-1" aria-hidden="true">
            <span className="h-[9px] w-[9px] rounded-full bg-[#45DDFD]" />
            <span className="h-[9px] w-[9px] rounded-full bg-[#FFDD57]" />
            <span className="h-[9px] w-[9px] rounded-full bg-[#FE55A8]" />
          </div>
        </div>

        <div className="grid shrink-0 grid-cols-4 border-b border-[#2C2946] bg-[#322B4A] px-1.5 sm:px-5">
          {tabs.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-action={`global-ai-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`relative cursor-pointer px-1 py-2.5 text-center text-[11px] font-medium whitespace-nowrap transition-colors sm:px-2 sm:text-[12px] ${
                  selected ? 'font-semibold text-white' : 'text-[#C7BED8] hover:text-white'
                }`}
              >
                <span className="block truncate">{tab.label}</span>
                {selected && (
                  <span className="absolute inset-x-1.5 bottom-0 h-[2px] rounded-full bg-[#45DDFD] sm:inset-x-3" />
                )}
              </button>
            );
          })}
        </div>

        <div className="nc-scroll min-h-0 flex-1 space-y-4 p-4 sm:p-5">
          {activeTab === 'profile' && (
            <>
              <div className="space-y-3">
                <div className="text-[12.5px] font-semibold text-[#EFEBF5]">
                  {t.aiUserIdentityTitle}
                </div>
                <div className="flex flex-wrap items-start gap-3">
                  <CharacterAvatar
                    avatarType={draftGlobal.userAvatar || 'k'}
                    customAvatarMediaId={draftGlobal.userAvatarMediaId}
                    size={42}
                  />
                  <div className="min-w-0 flex-1 space-y-2">
                    <input
                      type="text"
                      data-action="global-ai-user-name"
                      value={draftGlobal.userDisplayName}
                      onChange={(e) =>
                        setDraftGlobal((prev) => ({ ...prev, userDisplayName: e.target.value }))
                      }
                      placeholder={t.aiUserNamePlaceholder}
                      className="h-[34px] w-full rounded-[6px] border border-[#6B6483] bg-[#29203B] px-2.5 text-[12.5px] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={avatarFileInputRef}
                        type="file"
                        accept="image/*"
                        data-action="global-ai-user-avatar-input"
                        onChange={handleUserAvatarUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        data-action="global-ai-user-avatar-upload"
                        onClick={() => avatarFileInputRef.current?.click()}
                        className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#51476A] px-2.5 py-1 text-[11px] font-medium text-[#EFEBF5] transition-colors hover:bg-[#6B6483]"
                      >
                        {t.aiUploadAvatarBtn}
                      </button>
                      {draftGlobal.userAvatarMediaId && (
                        <button
                          type="button"
                          data-action="global-ai-user-avatar-reset"
                          onClick={() =>
                            setDraftGlobal((prev) => ({ ...prev, userAvatarMediaId: undefined }))
                          }
                          className="cursor-pointer text-[11px] text-[#C7BED8] hover:text-white"
                        >
                          {t.aiResetAvatarBtn}
                        </button>
                      )}
                    </div>
                    {avatarUploadError && (
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#FF9BC9]">
                        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{avatarUploadError.text}</span>
                        {avatarUploadError.report && onInspectErrorReport && (
                          <button
                            type="button"
                            data-action="global-ai-avatar-error-details"
                            onClick={() => onInspectErrorReport(avatarUploadError.report!)}
                            className="shrink-0 cursor-pointer rounded border border-[#FE55A8]/60 bg-[#29203B] px-2 py-0.5 text-[10.5px] font-semibold text-[#FFD8EC] hover:border-[#FE55A8] hover:text-white"
                          >
                            {t.errorDetailsBtn}
                          </button>
                        )}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[11px] text-[#C7BED8]">{t.aiUserAvatarPresetLabel}:</span>
                      {USER_PRESET_AVATARS.map((preset) => {
                        const selected =
                          !draftGlobal.userAvatarMediaId && draftGlobal.userAvatar === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            data-action={`global-ai-avatar-preset-${preset}`}
                            onClick={() =>
                              setDraftGlobal((prev) => ({
                                ...prev,
                                userAvatar: preset,
                                userAvatarMediaId: undefined,
                              }))
                            }
                            className={`cursor-pointer rounded-full p-0.5 transition-all ${
                              selected
                                ? 'ring-2 ring-[#45DDFD] ring-offset-1 ring-offset-[#3E365B]'
                                : 'opacity-70 hover:opacity-100'
                            }`}
                          >
                            <CharacterAvatar avatarType={preset} size={22} />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 pt-1">
                  <label className="block text-[11.5px] font-medium text-[#DCD7E5]">
                    {t.aiUserPersonaLabel}
                  </label>
                  <textarea
                    data-action="global-ai-user-persona"
                    value={draftGlobal.userPersona}
                    onChange={(e) =>
                      setDraftGlobal((prev) => ({ ...prev, userPersona: e.target.value }))
                    }
                    rows={3}
                    placeholder={t.aiUserPersonaPlaceholder}
                    className="nc-scroll w-full resize-y rounded-[6px] border border-[#6B6483] bg-[#29203B] px-3 py-2 text-[12px] leading-[1.5] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
                  />
                </div>
              </div>

              <div className="space-y-1.5 border-t border-[#51476A] pt-4">
                <label className="block text-[12.5px] font-semibold text-[#EFEBF5]">
                  {t.aiWorldviewTitle}
                </label>
                <textarea
                  data-action="global-ai-worldview"
                  value={draftGlobal.worldviewPrompt}
                  onChange={(e) =>
                    setDraftGlobal((prev) => ({ ...prev, worldviewPrompt: e.target.value }))
                  }
                  rows={4}
                  placeholder={t.aiWorldviewPlaceholder}
                  className="nc-scroll w-full resize-y rounded-[6px] border border-[#6B6483] bg-[#29203B] px-3 py-2 text-[12px] leading-[1.5] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
                />
              </div>
            </>
          )}

          {activeTab === 'chat' && (
            <>
              <div className="space-y-2.5">
                <div className="text-[12.5px] font-semibold text-[#EFEBF5]">
                  {t.aiTimeModeTitle}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    data-action="global-ai-time-realtime"
                    onClick={() => setDraftGlobal((prev) => ({ ...prev, timeMode: 'realtime' }))}
                    className={`flex cursor-pointer flex-col items-start rounded-[7px] border px-3 py-2.5 text-left transition-colors ${
                      draftGlobal.timeMode === 'realtime'
                        ? 'border-[#45DDFD] bg-[#51476A] text-white'
                        : 'border-[#5E547A] bg-[#29203B] text-[#DCD7E5] hover:bg-[#51476A]/65'
                    }`}
                  >
                    <span className="text-[12px] font-semibold">{t.aiTimeModeRealtime}</span>
                    <span className="mt-0.5 text-[11px] leading-[1.4] text-[#C7BED8]">
                      {t.aiTimeModeRealtimeSub}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-action="global-ai-time-inferred"
                    onClick={() =>
                      setDraftGlobal((prev) => ({ ...prev, timeMode: 'ai_inferred' }))
                    }
                    className={`flex cursor-pointer flex-col items-start rounded-[7px] border px-3 py-2.5 text-left transition-colors ${
                      draftGlobal.timeMode === 'ai_inferred'
                        ? 'border-[#45DDFD] bg-[#51476A] text-white'
                        : 'border-[#5E547A] bg-[#29203B] text-[#DCD7E5] hover:bg-[#51476A]/65'
                    }`}
                  >
                    <span className="text-[12px] font-semibold">{t.aiTimeModeInferred}</span>
                    <span className="mt-0.5 text-[11px] leading-[1.4] text-[#C7BED8]">
                      {t.aiTimeModeInferredSub}
                    </span>
                  </button>
                </div>

                {draftGlobal.timeMode === 'ai_inferred' && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11.5px] font-medium text-[#DCD7E5]">
                      {t.aiTimeFrequencyLabel}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                      {(
                        [
                          { id: 'high', label: t.aiTimeFreqHigh },
                          { id: 'somewhat_high', label: t.aiTimeFreqSomewhatHigh },
                          { id: 'balanced', label: t.aiTimeFreqBalanced },
                          { id: 'somewhat_low', label: t.aiTimeFreqSomewhatLow },
                          { id: 'low', label: t.aiTimeFreqLow },
                        ] as { id: AiTimeFrequency; label: string }[]
                      ).map((freq) => (
                        <button
                          key={freq.id}
                          type="button"
                          data-action={`global-ai-freq-${freq.id}`}
                          onClick={() =>
                            setDraftGlobal((prev) => ({ ...prev, timeFrequency: freq.id }))
                          }
                          className={`cursor-pointer rounded-[6px] border px-1.5 py-1.5 text-[11px] font-medium transition-colors ${
                            draftGlobal.timeFrequency === freq.id
                              ? 'border-[#45DDFD] bg-[#51476A] text-white'
                              : 'border-[#5E547A] bg-[#29203B] text-[#C7BED8] hover:bg-[#51476A]/65'
                          }`}
                        >
                          {freq.label}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] leading-[1.45] text-[#C7BED8]">
                      {draftGlobal.timeFrequency === 'high'
                        ? t.aiTimeFreqHighDesc
                        : draftGlobal.timeFrequency === 'somewhat_high'
                          ? t.aiTimeFreqSomewhatHighDesc
                          : draftGlobal.timeFrequency === 'somewhat_low'
                            ? t.aiTimeFreqSomewhatLowDesc
                            : draftGlobal.timeFrequency === 'low'
                              ? t.aiTimeFreqLowDesc
                              : t.aiTimeFreqBalancedDesc}
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-2 border-t border-[#51476A] pt-4">
                <div className="text-[12.5px] font-semibold text-[#EFEBF5]">
                  {t.aiOutputLanguageLabel}
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                  {(
                    [
                      { id: 'auto', label: t.aiOutputLangAuto },
                      { id: 'zh-CN', label: t.aiOutputLangZhCn },
                      { id: 'zh-TW', label: t.aiOutputLangZhTw },
                      { id: 'en', label: t.aiOutputLangEn },
                      { id: 'ja', label: t.aiOutputLangJa },
                    ] as { id: AiOutputLanguage; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      data-action={`global-ai-output-lang-${item.id}`}
                      onClick={() =>
                        setDraftGlobal((prev) => ({ ...prev, outputLanguage: item.id }))
                      }
                      className={`cursor-pointer rounded-[6px] border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                        draftGlobal.outputLanguage === item.id
                          ? 'border-[#45DDFD] bg-[#51476A] text-white'
                          : 'border-[#5E547A] bg-[#29203B] text-[#C7BED8] hover:bg-[#51476A]/65'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 border-t border-[#51476A] pt-4">
                <div className="text-[12.5px] font-semibold text-[#EFEBF5]">
                  {t.aiReplyLengthLabel}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'short', label: t.aiReplyLengthShort },
                      { id: 'normal', label: t.aiReplyLengthNormal },
                      { id: 'detailed', label: t.aiReplyLengthDetailed },
                    ] as { id: AiReplyLength; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      data-action={`global-ai-length-${opt.id}`}
                      onClick={() => setDraftGlobal((prev) => ({ ...prev, replyLength: opt.id }))}
                      className={`cursor-pointer rounded-[6px] border py-1.5 text-[11.5px] font-medium transition-colors ${
                        draftGlobal.replyLength === opt.id
                          ? 'border-[#45DDFD] bg-[#51476A] text-white'
                          : 'border-[#5E547A] bg-[#29203B] text-[#C7BED8] hover:bg-[#51476A]/65'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <p className="text-[11px] leading-[1.45] text-[#C7BED8]">
                  {t.aiReplyLengthCadenceHint}
                </p>

                {draftGlobal.replyLength === 'detailed' && (
                  <div className="space-y-1.5 rounded-[7px] border border-[#5E547A] bg-[#29203B] p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] font-medium text-[#DCD7E5]">
                      <span className="tabular-nums">
                        {t.aiDetailedMaxCharsLabel(
                          clampDetailedMaxChars(draftGlobal.detailedMaxChars)
                        )}
                      </span>
                      <input
                        type="number"
                        min={40}
                        max={2000}
                        step={10}
                        data-action="global-ai-detailed-max-input"
                        value={clampDetailedMaxChars(draftGlobal.detailedMaxChars)}
                        onChange={(e) =>
                          setDraftGlobal((prev) => ({
                            ...prev,
                            detailedMaxChars: clampDetailedMaxChars(Number(e.target.value)),
                          }))
                        }
                        className="h-[26px] w-[76px] rounded-[5px] border border-[#6B6483] bg-[#3E365B] px-2 text-right font-mono text-[11.5px] tabular-nums text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
                      />
                    </div>
                    <input
                      type="range"
                      min={40}
                      max={1000}
                      step={20}
                      data-action="global-ai-detailed-max-range"
                      value={Math.min(1000, clampDetailedMaxChars(draftGlobal.detailedMaxChars))}
                      onChange={(e) =>
                        setDraftGlobal((prev) => ({
                          ...prev,
                          detailedMaxChars: clampDetailedMaxChars(Number(e.target.value)),
                        }))
                      }
                      className="w-full cursor-pointer accent-[#45DDFD]"
                    />
                  </div>
                )}

                <div className="space-y-1 pt-2">
                  <div className="flex items-center justify-between text-[11.5px] tabular-nums text-[#DCD7E5]">
                    <span>{t.aiTemperatureLabel(clampAiTemperature(draftGlobal.temperature))}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.05}
                    data-action="global-ai-temp-range"
                    value={clampAiTemperature(draftGlobal.temperature)}
                    onChange={(e) =>
                      setDraftGlobal((prev) => ({
                        ...prev,
                        temperature: clampAiTemperature(Number(e.target.value)),
                      }))
                    }
                    className="w-full cursor-pointer accent-[#45DDFD]"
                  />
                </div>
              </div>

              <div className="space-y-2 border-t border-[#51476A] pt-4">
                <div className="text-[12.5px] font-semibold text-[#EFEBF5]">
                  {t.aiFileFreqLabel}
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                  {(
                    [
                      { id: 'off', label: t.aiFileFreqOff },
                      { id: 'low', label: t.aiFileFreqLow },
                      { id: 'normal', label: t.aiFileFreqNormal },
                      { id: 'high', label: t.aiFileFreqHigh },
                      { id: 'frequent', label: t.aiFileFreqFrequent },
                    ] as { id: AiFileFrequency; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      data-action={`global-ai-file-freq-${opt.id}`}
                      onClick={() =>
                        setDraftGlobal((prev) => ({ ...prev, fileFrequency: opt.id }))
                      }
                      className={`cursor-pointer rounded-[6px] border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                        draftGlobal.fileFrequency === opt.id
                          ? 'border-[#45DDFD] bg-[#51476A] text-white'
                          : 'border-[#5E547A] bg-[#29203B] text-[#C7BED8] hover:bg-[#51476A]/65'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] leading-[1.45] text-[#C7BED8]">{t.aiFileFreqHint}</p>
              </div>

              <div className="space-y-3 border-t border-[#51476A] pt-4">
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    data-action="global-ai-follow-up-toggle"
                    checked={draftGlobal.aiFollowUpEnabled}
                    onChange={(e) =>
                      setDraftGlobal((prev) => ({
                        ...prev,
                        aiFollowUpEnabled: e.target.checked,
                      }))
                    }
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#45DDFD]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-semibold text-[#EFEBF5]">
                      {t.aiFollowUpToggle}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-[1.45] text-[#C7BED8]">
                      {t.aiFollowUpDesc}
                    </p>
                  </div>
                </label>

                {draftGlobal.aiFollowUpEnabled && (
                  <div className="space-y-1 pl-6">
                    <div className="flex items-center justify-between text-[11.5px] tabular-nums text-[#DCD7E5]">
                      <span>{t.aiFollowUpProbLabel(draftGlobal.aiFollowUpProbability)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      data-action="global-ai-follow-up-range"
                      value={draftGlobal.aiFollowUpProbability}
                      onChange={(e) =>
                        setDraftGlobal((prev) => ({
                          ...prev,
                          aiFollowUpProbability: Number(e.target.value),
                        }))
                      }
                      className="w-full cursor-pointer accent-[#45DDFD]"
                    />
                  </div>
                )}

                <label className="flex cursor-pointer items-start gap-2.5 border-t border-[#51476A] pt-3">
                  <input
                    type="checkbox"
                    data-action="global-ai-web-search-toggle"
                    checked={draftGlobal.webSearchEnabled}
                    onChange={(e) =>
                      setDraftGlobal((prev) => ({
                        ...prev,
                        webSearchEnabled: e.target.checked,
                      }))
                    }
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#45DDFD]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-semibold text-[#EFEBF5]">
                      {t.aiWebSearchToggle}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-[1.45] text-[#C7BED8]">
                      {t.aiWebSearchDesc}
                    </p>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 border-t border-[#51476A] pt-3">
                  <input
                    type="checkbox"
                    data-action="global-ai-thinking-toggle"
                    checked={draftGlobal.thinkingEnabled}
                    onChange={(e) =>
                      setDraftGlobal((prev) => ({
                        ...prev,
                        thinkingEnabled: e.target.checked,
                      }))
                    }
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#45DDFD]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-semibold text-[#EFEBF5]">
                      {t.aiThinkingToggle}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-[1.45] text-[#C7BED8]">
                      {t.aiThinkingDesc}
                    </p>
                  </div>
                </label>
              </div>
            </>
          )}

          {activeTab === 'media' && (() => {
            const tf = draftGlobal.textFileConfig ?? createDefaultTextFileConfig();
            const tfPresetId = txtCustomUrlMode
              ? 'custom'
              : detectOfficialProviderPresetId(tf.protocol, tf.baseUrl);
            const tfStatus = mediaConnStatus.text;
            const tfModels = getPresetModelsForEndpoint(tf.protocol, tf.baseUrl);
            const tfModelChoices = Array.from(
              new Set([...tfModels, ...(tf.model.trim() ? [tf.model.trim()] : [])])
            );
            const imgCfg =
              draftGlobal.imageGenConfig ?? createDefaultMediaEndpointConfig('image');
            const musicCfg =
              draftGlobal.musicGenConfig ?? createDefaultMediaEndpointConfig('music');
            const videoCfg =
              draftGlobal.videoGenConfig ?? createDefaultMediaEndpointConfig('video');

            return (
              <div className="space-y-3.5">
                <p className="text-[11.5px] leading-[1.45] text-[#DCD7E5]">{t.aiMediaIntro}</p>

                <div className="space-y-2.5 rounded-[8px] border border-[#5E547A] bg-[#29203B] p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] font-semibold text-[#EFEBF5]">
                        {t.aiTextFileSectionTitle}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-[1.4] text-[#C7BED8]">
                        {t.aiTextFileSectionDesc}
                      </p>
                    </div>
                    <label className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[6px] border border-[#5E547A] bg-[#3E365B] px-2.5 py-1 text-[11px] font-medium text-[#EFEBF5]">
                      <input
                        type="checkbox"
                        data-action="global-ai-txt-enable"
                        checked={tf.enabled !== false}
                        onChange={(e) => updateTextFileConfig({ enabled: e.target.checked })}
                        className="h-3.5 w-3.5 accent-[#45DDFD]"
                      />
                      <span>{t.aiTextFileEnableToggle}</span>
                    </label>
                  </div>
                  {tf.enabled !== false && (
                    <>
                      <div className="grid grid-cols-1 gap-2 border-t border-[#3E365B] pt-2.5 sm:grid-cols-2">
                        <button
                          type="button"
                          data-action="global-ai-txt-mode-chat"
                          onClick={() => updateTextFileConfig({ mode: 'chat_api' })}
                          className={`flex cursor-pointer flex-col items-start rounded-[7px] border px-3 py-2 text-left transition-colors ${
                            tf.mode === 'chat_api'
                              ? 'border-[#45DDFD] bg-[#51476A] text-white'
                              : 'border-[#5E547A] bg-[#3E365B] text-[#DCD7E5] hover:bg-[#51476A]/65'
                          }`}
                        >
                          <span className="text-[11.5px] font-semibold">{t.aiTextFileModeChatApi}</span>
                          <span className="mt-0.5 text-[10.5px] leading-[1.35] text-[#C7BED8]">
                            {t.aiTextFileModeChatApiSub}
                          </span>
                        </button>
                        <button
                          type="button"
                          data-action="global-ai-txt-mode-custom"
                          onClick={() => updateTextFileConfig({ mode: 'custom' })}
                          className={`flex cursor-pointer flex-col items-start rounded-[7px] border px-3 py-2 text-left transition-colors ${
                            tf.mode === 'custom'
                              ? 'border-[#45DDFD] bg-[#51476A] text-white'
                              : 'border-[#5E547A] bg-[#3E365B] text-[#DCD7E5] hover:bg-[#51476A]/65'
                          }`}
                        >
                          <span className="text-[11.5px] font-semibold">{t.aiTextFileModeCustom}</span>
                          <span className="mt-0.5 text-[10.5px] leading-[1.35] text-[#C7BED8]">
                            {t.aiTextFileModeCustomSub}
                          </span>
                        </button>
                      </div>

                      {tf.mode === 'custom' && (
                    <div className="space-y-2 border-t border-[#3E365B] pt-2.5">
                      <select
                        data-action="global-ai-txt-preset"
                        value={tfPresetId}
                        onChange={(e) => {
                          if (e.target.value === 'custom') {
                            setTxtCustomUrlMode(true);
                            if (detectOfficialProviderPresetId(tf.protocol, tf.baseUrl) !== 'custom') {
                              updateTextFileConfig({ baseUrl: '' });
                            }
                            window.setTimeout(() => txtBaseUrlInputRef.current?.focus(), 0);
                            return;
                          }
                          const p = getOfficialProviderPresetById(e.target.value);
                          if (!p) {
                            return;
                          }
                          setTxtCustomUrlMode(false);
                          updateTextFileConfig({
                            protocol: p.protocol,
                            baseUrl: p.baseUrl,
                            model: p.defaultModel,
                          });
                        }}
                        className="h-[34px] w-full cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-2 text-[12px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
                      >
                        {AI_OFFICIAL_PROVIDER_PRESETS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                        <option value="custom">{t.aiProviderPresetCustom}</option>
                      </select>

                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        <select
                          data-action="global-ai-txt-protocol"
                          value={tf.protocol}
                          onChange={(e) => {
                            const nextProto = e.target.value as AiProtocol;
                            const prevDefaultUrl = AI_PROTOCOL_METAS[tf.protocol].defaultBaseUrl;
                            const prevDefaultModel = AI_PROTOCOL_METAS[tf.protocol].defaultModel;
                            updateTextFileConfig({
                              protocol: nextProto,
                              baseUrl:
                                !tf.baseUrl.trim() || tf.baseUrl.trim() === prevDefaultUrl
                                  ? AI_PROTOCOL_METAS[nextProto].defaultBaseUrl
                                  : tf.baseUrl,
                              model:
                                !tf.model.trim() || tf.model.trim() === prevDefaultModel
                                  ? AI_PROTOCOL_METAS[nextProto].defaultModel
                                  : tf.model,
                            });
                          }}
                          className="h-[34px] w-full cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-2 text-[12px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
                        >
                          <option value="openai">{t.aiProtocolOpenai}</option>
                          <option value="deepseek">{t.aiProtocolDeepseek}</option>
                          <option value="gemini">{t.aiProtocolGemini}</option>
                          <option value="anthropic">{t.aiProtocolAnthropic}</option>
                        </select>
                        <select
                          data-action="global-ai-txt-model-select"
                          value={tfModelChoices.includes(tf.model) ? tf.model : ''}
                          onChange={(e) => {
                            if (e.target.value) {
                              updateTextFileConfig({ model: e.target.value });
                            }
                          }}
                          className="h-[34px] w-full cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-2 text-[12px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
                        >
                          {!tfModelChoices.includes(tf.model) && (
                            <option value="" disabled>
                              {t.aiCustomModelPlaceholder}
                            </option>
                          )}
                          {tfModelChoices.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap">
                        <input
                          ref={txtBaseUrlInputRef}
                          type="text"
                          data-action="global-ai-txt-baseurl"
                          value={tf.baseUrl}
                          onChange={(e) => updateTextFileConfig({ baseUrl: e.target.value })}
                          placeholder={AI_PROTOCOL_METAS[tf.protocol].defaultBaseUrl}
                          className="h-[34px] min-w-[160px] flex-1 rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-2.5 text-[12px] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
                        />
                        <button
                          type="button"
                          data-action="global-ai-txt-reset-url"
                          onClick={() => {
                            setTxtCustomUrlMode(false);
                            updateTextFileConfig({
                              baseUrl: AI_PROTOCOL_METAS[tf.protocol].defaultBaseUrl,
                            });
                          }}
                          className="h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-[6px] border border-[#6B6483] bg-[#51476A] px-2.5 text-[11px] text-[#DCD7E5] hover:bg-[#6B6483] hover:text-white"
                        >
                          {t.aiResetDefaultUrl}
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <input
                          type={showMediaKeys.text ? 'text' : 'password'}
                          data-action="global-ai-txt-apikey"
                          value={tf.apiKey}
                          onChange={(e) => updateTextFileConfig({ apiKey: e.target.value })}
                          placeholder={t.aiApiKeyPlaceholder}
                          autoComplete="off"
                          className="h-[34px] min-w-0 flex-1 rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-2.5 text-[12px] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
                        />
                        <button
                          type="button"
                          data-action="global-ai-txt-toggle-key"
                          aria-label={showMediaKeys.text ? 'Hide API key' : 'Show API key'}
                          onClick={() =>
                            setShowMediaKeys((prev) => ({ ...prev, text: !prev.text }))
                          }
                          className="flex h-[34px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-[#6B6483] bg-[#51476A] px-2.5 text-[11px] text-[#DCD7E5] hover:bg-[#6B6483] hover:text-white"
                        >
                          {showMediaKeys.text ? '🙈' : '👁'}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="text"
                          data-action="global-ai-txt-model-input"
                          value={tf.model}
                          onChange={(e) => updateTextFileConfig({ model: e.target.value })}
                          placeholder={t.aiCustomModelPlaceholder}
                          className="h-[34px] min-w-[150px] flex-1 rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-2.5 text-[12px] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
                        />
                        <button
                          type="button"
                          data-action="global-ai-txt-test"
                          disabled={testingMediaKind === 'text'}
                          onClick={handleTestTextFileConn}
                          className="h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-[6px] border border-[#6B6483] bg-[#51476A] px-3 text-[11px] font-medium text-[#EFEBF5] transition-colors hover:border-[#45DDFD]/60 hover:bg-[#6B6483] disabled:opacity-50"
                        >
                          {testingMediaKind === 'text' ? t.aiMediaTestingBtn : t.aiMediaTestBtn}
                        </button>
                      </div>

                      {tfStatus && (
                        <div
                          data-testid="global-ai-txt-status"
                          className={`flex flex-wrap items-center gap-2 text-[11px] ${
                            tfStatus.ok ? 'text-[#45DDFD]' : 'text-[#FF9BC9]'
                          }`}
                        >
                          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                            {tfStatus.text}
                          </span>
                          {!tfStatus.ok && tfStatus.report && onInspectErrorReport && (
                            <button
                              type="button"
                              data-action="global-ai-txt-error-details"
                              onClick={() => onInspectErrorReport(tfStatus.report!)}
                              className="shrink-0 cursor-pointer rounded border border-[#FE55A8]/60 bg-[#3E365B] px-2 py-0.5 text-[10.5px] font-semibold text-[#FFD8EC] hover:border-[#FE55A8] hover:text-white"
                            >
                              {t.errorDetailsBtn}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                    </>
                  )}
                </div>

                {renderMediaApiCard(
                  'image',
                  t.aiMediaImageSectionTitle,
                  t.aiMediaImageSectionDesc,
                  imgCfg
                )}
                {renderMediaApiCard(
                  'music',
                  t.aiMediaMusicSectionTitle,
                  t.aiMediaMusicSectionDesc,
                  musicCfg
                )}
                {renderMediaApiCard(
                  'video',
                  t.aiMediaVideoSectionTitle,
                  t.aiMediaVideoSectionDesc,
                  videoCfg
                )}
              </div>
            );
          })()}

          {activeTab === 'api' && (
            <>
              <div>
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    data-action="global-ai-key-toggle"
                    checked={draftGlobal.useGlobalApi}
                    onChange={(e) =>
                      setDraftGlobal((prev) => ({
                        ...prev,
                        useGlobalApi: e.target.checked,
                      }))
                    }
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#45DDFD]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-semibold text-[#EFEBF5]">
                      {t.aiGlobalApiToggle}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-[1.45] text-[#C7BED8]">
                      {t.aiGlobalApiDesc}
                    </p>
                  </div>
                </label>

                {draftGlobal.useGlobalApi && (
                  <div className="mt-3 space-y-2.5 border-t border-[#51476A] pt-3">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[#C7BED8]">
                        {t.aiProviderPresetLabel}
                      </label>
                      <select
                        data-action="global-ai-provider-preset"
                        value={globalProviderPresetId}
                        onChange={(e) => handleGlobalProviderPresetChange(e.target.value)}
                        className="h-[34px] w-full cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#29203B] px-2 text-[12px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
                      >
                        {AI_OFFICIAL_PROVIDER_PRESETS.map((preset) => (
                          <option key={preset.id} value={preset.id}>
                            {preset.label}
                          </option>
                        ))}
                        <option value="custom">{t.aiProviderPresetCustom}</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-[#C7BED8]">
                          {t.aiProtocolLabel}
                        </label>
                        <select
                          data-action="global-ai-protocol"
                          value={draftGlobal.protocol}
                          onChange={(e) => handleGlobalProtocolChange(e.target.value as AiProtocol)}
                          className="h-[34px] w-full cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#29203B] px-2 text-[12px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
                        >
                          <option value="openai">{t.aiProtocolOpenai}</option>
                          <option value="deepseek">{t.aiProtocolDeepseek}</option>
                          <option value="gemini">{t.aiProtocolGemini}</option>
                          <option value="anthropic">{t.aiProtocolAnthropic}</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="block text-[11px] font-medium text-[#C7BED8]">
                            {t.aiModelLabel}
                          </label>
                          <button
                            type="button"
                            data-action="global-ai-fetch-models"
                            disabled={fetchingModels}
                            onClick={handleFetchGlobalModels}
                            className="cursor-pointer text-[11px] text-[#45DDFD] hover:underline disabled:opacity-50"
                          >
                            {fetchingModels ? t.aiFetchingModels : t.aiFetchModelsBtn}
                          </button>
                        </div>
                        <select
                          data-action="global-ai-model-select"
                          value={
                            globalModelChoices.includes(draftGlobal.model) ? draftGlobal.model : ''
                          }
                          onChange={(e) => {
                            if (e.target.value) {
                              setDraftGlobal((prev) => ({ ...prev, model: e.target.value }));
                            }
                          }}
                          className="h-[34px] w-full cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#29203B] px-2 text-[12px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
                        >
                          {!globalModelChoices.includes(draftGlobal.model) && (
                            <option value="" disabled>
                              {t.aiCustomModelPlaceholder}
                            </option>
                          )}
                          {globalModelChoices.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap">
                      <input
                        ref={globalBaseUrlInputRef}
                        type="text"
                        data-action="global-ai-baseurl"
                        value={draftGlobal.baseUrl}
                        onChange={(e) => {
                          setDraftGlobal((prev) => ({ ...prev, baseUrl: e.target.value }));
                          setFetchedModels([]);
                          setFetchStatus(null);
                        }}
                        placeholder={AI_PROTOCOL_METAS[draftGlobal.protocol].defaultBaseUrl}
                        className="h-[34px] min-w-[160px] flex-1 rounded-[6px] border border-[#6B6483] bg-[#29203B] px-2.5 text-[12px] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
                      />
                      <button
                        type="button"
                        data-action="global-ai-reset-url"
                        onClick={() => {
                          setGlobalCustomUrlMode(false);
                          setDraftGlobal((prev) => ({
                            ...prev,
                            baseUrl: AI_PROTOCOL_METAS[prev.protocol].defaultBaseUrl,
                          }));
                          setFetchedModels([]);
                          setFetchStatus(null);
                        }}
                        className="h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-[6px] border border-[#6B6483] bg-[#51476A] px-2.5 text-[11px] text-[#DCD7E5] transition-colors hover:bg-[#6B6483] hover:text-white"
                      >
                        {t.aiResetDefaultUrl}
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        type={showGlobalKey ? 'text' : 'password'}
                        data-action="global-ai-apikey"
                        value={draftGlobal.apiKey}
                        onChange={(e) =>
                          setDraftGlobal((prev) => ({ ...prev, apiKey: e.target.value }))
                        }
                        placeholder={t.aiApiKeyPlaceholder}
                        autoComplete="off"
                        className="h-[34px] min-w-0 flex-1 rounded-[6px] border border-[#6B6483] bg-[#29203B] px-2.5 text-[12px] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
                      />
                      <button
                        type="button"
                        data-action="global-ai-toggle-key"
                        aria-label={showGlobalKey ? 'Hide API key' : 'Show API key'}
                        onClick={() => setShowGlobalKey((prev) => !prev)}
                        className="flex h-[34px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-[#6B6483] bg-[#51476A] px-2.5 text-[11px] text-[#DCD7E5] hover:bg-[#6B6483] hover:text-white"
                      >
                        {showGlobalKey ? '🙈' : '👁'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="text"
                        data-action="global-ai-model-input"
                        value={draftGlobal.model}
                        onChange={(e) =>
                          setDraftGlobal((prev) => ({ ...prev, model: e.target.value }))
                        }
                        placeholder={t.aiCustomModelPlaceholder}
                        className="h-[34px] min-w-[150px] flex-1 rounded-[6px] border border-[#6B6483] bg-[#29203B] px-2.5 text-[12px] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
                      />
                      <button
                        type="button"
                        data-action="global-ai-test-conn"
                        disabled={testingGlobalConn}
                        onClick={handleTestGlobalConn}
                        className="h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-[6px] border border-[#6B6483] bg-[#51476A] px-3 text-[11px] font-medium text-[#EFEBF5] transition-colors hover:border-[#45DDFD]/60 hover:bg-[#6B6483] disabled:opacity-50"
                      >
                        {testingGlobalConn ? t.aiTestingConnBtn : t.aiTestConnBtn}
                      </button>
                    </div>
                    {fetchStatus && (
                      <div
                        data-testid="global-ai-fetch-status"
                        className={`flex flex-wrap items-center gap-2 text-[11px] ${
                          fetchStatus.ok ? 'text-[#45DDFD]' : 'text-[#FF9BC9]'
                        }`}
                      >
                        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{fetchStatus.text}</span>
                        {!fetchStatus.ok && fetchStatus.report && onInspectErrorReport && (
                          <button
                            type="button"
                            data-action="global-ai-fetch-error-details"
                            onClick={() => onInspectErrorReport(fetchStatus.report!)}
                            className="shrink-0 cursor-pointer rounded border border-[#FE55A8]/60 bg-[#29203B] px-2 py-0.5 text-[10.5px] font-semibold text-[#FFD8EC] hover:border-[#FE55A8] hover:text-white"
                          >
                            {t.errorDetailsBtn}
                          </button>
                        )}
                      </div>
                    )}
                    {globalConnStatus && (
                      <div
                        data-testid="global-ai-conn-status"
                        className={`flex flex-wrap items-center gap-2 text-[11px] ${
                          globalConnStatus.ok ? 'text-[#45DDFD]' : 'text-[#FF9BC9]'
                        }`}
                      >
                        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                          {globalConnStatus.text}
                        </span>
                        {!globalConnStatus.ok && globalConnStatus.report && onInspectErrorReport && (
                          <button
                            type="button"
                            data-action="global-ai-conn-error-details"
                            onClick={() => onInspectErrorReport(globalConnStatus.report!)}
                            className="shrink-0 cursor-pointer rounded border border-[#FE55A8]/60 bg-[#29203B] px-2 py-0.5 text-[10.5px] font-semibold text-[#FFD8EC] hover:border-[#FE55A8] hover:text-white"
                          >
                            {t.errorDetailsBtn}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {selectedChar && selectedCharCfg && (
                <div className="space-y-3 border-t border-[#51476A] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[12.5px] font-semibold text-[#EFEBF5]">
                      {t.aiCharPromptSectionTitle}
                    </div>
                    {onOpenAddMember && (
                      <button
                        type="button"
                        data-action="settings-add-member"
                        onClick={onOpenAddMember}
                        className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#29203B] px-2.5 py-1 text-[11px] font-medium text-[#45DDFD] transition-colors hover:border-[#45DDFD]/70 hover:bg-[#51476A] hover:text-white"
                      >
                        + {t.addMemberSidebarBtn}
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {characters.map((char) => {
                      const cfg = getAiCharacterConfig(draftCharConfigs, char.id);
                      const cred = resolveEffectiveAiCredentials(cfg, draftGlobal);
                      const online = isMemberOnlineForAi(char.id, members);
                      const active = char.id === selectedChar.id;
                      return (
                        <button
                          key={char.id}
                          type="button"
                          data-action={`global-ai-select-char-${char.id}`}
                          onClick={() => {
                            const nextCfg = getAiCharacterConfig(draftCharConfigs, char.id);
                            setSelectedCharId(char.id);
                            setCharCustomUrlMode(
                              detectOfficialProviderPresetId(nextCfg.protocol, nextCfg.baseUrl) ===
                                'custom'
                            );
                            setCharFetchedModels([]);
                            setCharFetchStatus(null);
                            setCharConnStatus(null);
                          }}
                          className={`flex cursor-pointer items-center gap-1.5 rounded-[7px] border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                            active
                              ? 'border-[#45DDFD] bg-[#51476A] text-white'
                              : 'border-[#5E547A] bg-[#29203B] text-[#C7BED8] hover:bg-[#51476A]/65 hover:text-white'
                          } ${!online ? 'opacity-65' : ''}`}
                        >
                          <CharacterAvatar
                            avatarType={char.avatarType}
                            customAvatarMediaId={char.customAvatarMediaId}
                            size={17}
                          />
                          <span className="max-w-[84px] truncate">{char.name}</span>
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              !online
                                ? 'bg-[#FE55A8]'
                                : cred.ready
                                  ? 'bg-[#45DDFD]'
                                  : 'bg-[#8D83A3]'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2.5 border-t border-[#51476A] pt-3">
                    {(() => {
                      const selectedCred = resolveEffectiveAiCredentials(
                        selectedCharCfg,
                        draftGlobal
                      );
                      const online = isMemberOnlineForAi(selectedChar.id, members);
                      return (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[#EFEBF5]">{selectedChar.name}</span>
                            {onOpenEditMember && (
                              <button
                                type="button"
                                data-action="settings-edit-member"
                                onClick={() => onOpenEditMember(selectedChar)}
                                className="cursor-pointer rounded border border-[#6B6483] bg-[#29203B] px-1.5 py-0.5 text-[10.5px] font-medium text-[#DCD7E5] transition-colors hover:bg-[#51476A] hover:text-white"
                              >
                                {t.editChar}
                              </button>
                            )}
                            {onRemoveMember && characters.length > 1 && (
                              <button
                                type="button"
                                data-action="settings-remove-member"
                                onClick={() => onRemoveMember(selectedChar)}
                                className="cursor-pointer rounded border border-[#FE55A8]/50 bg-[#29203B] px-1.5 py-0.5 text-[10.5px] font-medium text-[#FF9BC9] transition-colors hover:bg-[#FE55A8]/25 hover:text-white"
                              >
                                {t.removeCharBtn}
                              </button>
                            )}
                          </div>
                          <span className="flex items-center gap-1.5 text-[#C7BED8]">
                            {!online && (
                              <>
                                <span className="text-[#FE55A8]">{t.aiOfflineStatusBadge}</span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span
                              className={selectedCred.ready ? 'text-[#45DDFD]' : 'text-[#C7BED8]'}
                            >
                              {selectedCred.ready
                                ? selectedCred.usingGlobalKey
                                  ? t.aiUsingGlobalKeyBadge
                                  : t.aiOwnKeyBadge
                                : t.aiNoKeyStatusBadge}
                            </span>
                          </span>
                        </div>
                      );
                    })()}

                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[#C7BED8]">
                        {t.aiProviderPresetLabel}
                      </label>
                      <select
                        data-action="global-ai-char-provider-preset"
                        value={charProviderPresetId}
                        onChange={(e) => handleCharProviderPresetChange(e.target.value)}
                        className="h-[34px] w-full cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#29203B] px-2 text-[12px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
                      >
                        {AI_OFFICIAL_PROVIDER_PRESETS.map((preset) => (
                          <option key={preset.id} value={preset.id}>
                            {preset.label}
                          </option>
                        ))}
                        <option value="custom">{t.aiProviderPresetCustom}</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-[#C7BED8]">
                          {t.aiProtocolLabel}
                        </label>
                        <select
                          data-action="global-ai-char-protocol"
                          value={selectedCharCfg.protocol}
                          onChange={(e) => handleCharProtocolChange(e.target.value as AiProtocol)}
                          className="h-[34px] w-full cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#29203B] px-2 text-[12px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
                        >
                          <option value="openai">{t.aiProtocolOpenai}</option>
                          <option value="deepseek">{t.aiProtocolDeepseek}</option>
                          <option value="gemini">{t.aiProtocolGemini}</option>
                          <option value="anthropic">{t.aiProtocolAnthropic}</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="block text-[11px] font-medium text-[#C7BED8]">
                            {t.aiModelLabel}
                          </label>
                          <button
                            type="button"
                            data-action="global-ai-char-fetch-models"
                            disabled={charFetchingModels}
                            onClick={handleFetchCharModels}
                            className="cursor-pointer text-[11px] text-[#45DDFD] hover:underline disabled:opacity-50"
                          >
                            {charFetchingModels ? t.aiFetchingModels : t.aiFetchModelsBtn}
                          </button>
                        </div>
                        <select
                          data-action="global-ai-char-model-select"
                          value={
                            charModelChoices.includes(selectedCharCfg.model)
                              ? selectedCharCfg.model
                              : ''
                          }
                          onChange={(e) => {
                            if (e.target.value) {
                              updateSelectedCharConfig({ model: e.target.value });
                            }
                          }}
                          className="h-[34px] w-full cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#29203B] px-2 text-[12px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
                        >
                          {!charModelChoices.includes(selectedCharCfg.model) && (
                            <option value="" disabled>
                              {t.aiCustomModelPlaceholder}
                            </option>
                          )}
                          {charModelChoices.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap">
                      <input
                        ref={charBaseUrlInputRef}
                        type="text"
                        data-action="global-ai-char-baseurl"
                        value={selectedCharCfg.baseUrl}
                        onChange={(e) => {
                          updateSelectedCharConfig({ baseUrl: e.target.value });
                          setCharFetchedModels([]);
                          setCharFetchStatus(null);
                        }}
                        placeholder={AI_PROTOCOL_METAS[selectedCharCfg.protocol].defaultBaseUrl}
                        className="h-[34px] min-w-[160px] flex-1 rounded-[6px] border border-[#6B6483] bg-[#29203B] px-2.5 text-[12px] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
                      />
                      <button
                        type="button"
                        data-action="global-ai-char-reset-url"
                        onClick={() => {
                          setCharCustomUrlMode(false);
                          updateSelectedCharConfig({
                            baseUrl: AI_PROTOCOL_METAS[selectedCharCfg.protocol].defaultBaseUrl,
                          });
                          setCharFetchedModels([]);
                          setCharFetchStatus(null);
                        }}
                        className="h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-[6px] border border-[#6B6483] bg-[#51476A] px-2.5 text-[11px] text-[#DCD7E5] transition-colors hover:bg-[#6B6483] hover:text-white"
                      >
                        {t.aiResetDefaultUrl}
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        type={showCharKey ? 'text' : 'password'}
                        data-action="global-ai-char-apikey"
                        value={selectedCharCfg.apiKey}
                        onChange={(e) => updateSelectedCharConfig({ apiKey: e.target.value })}
                        placeholder={`${selectedChar.name} API Key`}
                        autoComplete="off"
                        className="h-[34px] min-w-0 flex-1 rounded-[6px] border border-[#6B6483] bg-[#29203B] px-2.5 text-[12px] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
                      />
                      <button
                        type="button"
                        data-action="global-ai-char-toggle-key"
                        aria-label={showCharKey ? 'Hide API key' : 'Show API key'}
                        onClick={() => setShowCharKey((prev) => !prev)}
                        className="flex h-[34px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-[#6B6483] bg-[#51476A] px-2.5 text-[11px] text-[#DCD7E5] hover:bg-[#6B6483] hover:text-white"
                      >
                        {showCharKey ? '🙈' : '👁'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="text"
                        data-action="global-ai-char-model"
                        value={selectedCharCfg.model}
                        onChange={(e) => updateSelectedCharConfig({ model: e.target.value })}
                        placeholder={t.aiCustomModelPlaceholder}
                        className="h-[34px] min-w-[150px] flex-1 rounded-[6px] border border-[#6B6483] bg-[#29203B] px-2.5 text-[12px] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
                      />
                      <button
                        type="button"
                        data-action="global-ai-char-test-conn"
                        disabled={testingCharConn}
                        onClick={handleTestCharConn}
                        className="h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-[6px] border border-[#6B6483] bg-[#51476A] px-3 text-[11px] font-medium text-[#EFEBF5] transition-colors hover:border-[#45DDFD]/60 hover:bg-[#6B6483] disabled:opacity-50"
                      >
                        {testingCharConn ? t.aiTestingConnBtn : t.aiTestConnBtn}
                      </button>
                    </div>
                    {charFetchStatus && (
                      <div
                        data-testid="global-ai-char-fetch-status"
                        className={`flex flex-wrap items-center gap-2 text-[11px] ${
                          charFetchStatus.ok ? 'text-[#45DDFD]' : 'text-[#FF9BC9]'
                        }`}
                      >
                        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                          {charFetchStatus.text}
                        </span>
                        {!charFetchStatus.ok && charFetchStatus.report && onInspectErrorReport && (
                          <button
                            type="button"
                            data-action="global-ai-char-fetch-error-details"
                            onClick={() => onInspectErrorReport(charFetchStatus.report!)}
                            className="shrink-0 cursor-pointer rounded border border-[#FE55A8]/60 bg-[#29203B] px-2 py-0.5 text-[10.5px] font-semibold text-[#FFD8EC] hover:border-[#FE55A8] hover:text-white"
                          >
                            {t.errorDetailsBtn}
                          </button>
                        )}
                      </div>
                    )}
                    {charConnStatus && (
                      <div
                        data-testid="global-ai-char-conn-status"
                        className={`flex flex-wrap items-center gap-2 text-[11px] ${
                          charConnStatus.ok ? 'text-[#45DDFD]' : 'text-[#FF9BC9]'
                        }`}
                      >
                        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                          {charConnStatus.text}
                        </span>
                        {!charConnStatus.ok && charConnStatus.report && onInspectErrorReport && (
                          <button
                            type="button"
                            data-action="global-ai-char-conn-error-details"
                            onClick={() => onInspectErrorReport(charConnStatus.report!)}
                            className="shrink-0 cursor-pointer rounded border border-[#FE55A8]/60 bg-[#29203B] px-2 py-0.5 text-[10.5px] font-semibold text-[#FFD8EC] hover:border-[#FE55A8] hover:text-white"
                          >
                            {t.errorDetailsBtn}
                          </button>
                        )}
                      </div>
                    )}

                    <div className="space-y-1 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums text-[#DCD7E5]">
                        <span>
                          {t.aiTemperatureLabel(
                            clampAiTemperature(
                              selectedCharCfg.temperature ?? draftGlobal.temperature
                            )
                          )}
                        </span>
                        {typeof selectedCharCfg.temperature === 'number' && (
                          <button
                            type="button"
                            data-action="global-ai-char-temp-reset"
                            onClick={() => updateSelectedCharConfig({ temperature: undefined })}
                            className="cursor-pointer text-[11px] text-[#45DDFD] hover:underline"
                          >
                            {t.aiCharTempUseGlobalBtn}
                          </button>
                        )}
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1.5}
                        step={0.05}
                        data-action="global-ai-char-temp-range"
                        value={clampAiTemperature(
                          selectedCharCfg.temperature ?? draftGlobal.temperature
                        )}
                        onChange={(e) =>
                          updateSelectedCharConfig({
                            temperature: clampAiTemperature(Number(e.target.value)),
                          })
                        }
                        className="w-full cursor-pointer accent-[#45DDFD]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] font-medium text-[#C7BED8]">
                        {t.aiPromptLabel}
                      </span>
                      <button
                        type="button"
                        data-action="global-ai-char-fill-preset"
                        onClick={() => {
                          const preset = getNightcordCharacterPresetPrompt(
                            selectedChar.id,
                            selectedChar.name,
                            lang
                          );
                          updateSelectedCharConfig({ systemPrompt: preset });
                        }}
                        className="cursor-pointer text-[11px] font-medium text-[#45DDFD] hover:underline"
                      >
                        {t.aiFillPresetBtn}
                      </button>
                    </div>

                    <textarea
                      data-action="global-ai-char-prompt"
                      value={selectedCharCfg.systemPrompt}
                      onChange={(e) => updateSelectedCharConfig({ systemPrompt: e.target.value })}
                      rows={3}
                      placeholder={t.aiPromptPlaceholder}
                      className="nc-scroll w-full resize-y rounded-[6px] border border-[#6B6483] bg-[#29203B] px-2.5 py-2 text-[12px] leading-[1.45] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#2C2946] bg-[#322B4A] px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            {onExportAiTranscript && (
              <button
                type="button"
                data-action="global-ai-export-transcript"
                onClick={onExportAiTranscript}
                className="h-[34px] cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#51476A] px-3 text-[11.5px] font-medium text-[#DCD7E5] transition-colors hover:bg-[#6B6483] hover:text-white"
              >
                {t.aiExportTranscriptBtn}
              </button>
            )}
            {onOpenUsageModal && (
              <button
                type="button"
                data-action="global-ai-open-usage"
                onClick={() => {
                  onClose();
                  onOpenUsageModal();
                }}
                className="h-[34px] cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#51476A] px-3 text-[11.5px] font-medium text-[#DCD7E5] transition-colors hover:bg-[#6B6483] hover:text-white"
              >
                {t.aiUsageBtn}
              </button>
            )}
            {aiConversationsCount > 1 && onApplyConfigToAllAiChats && (
              <button
                type="button"
                data-action="global-ai-apply-all"
                onClick={() => {
                  const cleanedCharConfigs: Record<string, AiCharacterConfig> = {};
                  for (const [charId, cfg] of Object.entries(draftCharConfigs)) {
                    cleanedCharConfigs[charId] = {
                      ...cfg,
                      baseUrl: cfg.baseUrl.trim() || AI_PROTOCOL_METAS[cfg.protocol].defaultBaseUrl,
                      apiKey: cfg.apiKey.trim(),
                      model: cfg.model.trim() || AI_PROTOCOL_METAS[cfg.protocol].defaultModel,
                    };
                  }
                  onApplyConfigToAllAiChats(buildCleanedGlobalConfig(), cleanedCharConfigs);
                }}
                className="h-[34px] cursor-pointer rounded-[6px] border border-[#45DDFD]/60 bg-[#29203B] px-3 text-[11.5px] font-medium text-[#45DDFD] transition-colors hover:bg-[#51476A] hover:text-white"
              >
                {t.aiGlobalCopyAllBtn}
              </button>
            )}
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <button
              type="button"
              data-action="global-ai-cancel"
              onClick={onClose}
              className="h-[34px] cursor-pointer whitespace-nowrap rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-3.5 text-[12px] font-medium text-[#DCD7E5] transition-colors hover:bg-[#51476A] hover:text-white"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              data-action="global-ai-save"
              className="h-[34px] cursor-pointer whitespace-nowrap rounded-[6px] border border-[#7D7694] bg-[#51476A] px-4 text-[12px] font-bold text-white transition-colors hover:bg-[#6B6483]"
            >
              {t.save}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
