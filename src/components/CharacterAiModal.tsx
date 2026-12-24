import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  AiCharacterConfig,
  AiGlobalConfig,
  AiProtocol,
  AiUsageRecord,
  CharacterProfile,
  ErrorDiagnosticReport,
  UiLanguage,
} from '../types/nightcord';
import {
  AI_OFFICIAL_PROVIDER_PRESETS,
  AI_PROTOCOL_METAS,
  AiRequestError,
  clampAiTemperature,
  detectOfficialProviderPresetId,
  fetchAiModels,
  getNightcordCharacterPresetPrompt,
  getOfficialProviderPresetById,
  getPresetModelsForEndpoint,
  resolveEffectiveAiCredentials,
  testAiConnection,
} from '../utils/aiClient';
import {
  analyzeAiError,
  createErrorDiagnosticReport,
  maskSecretValue,
  sanitizeUrlForDiagnostics,
} from '../utils/errorDiagnostics';
import { getUiText } from '../utils/i18n';
import { CharacterAvatar } from './LocalMedia';

interface InlineStatusState {
  ok: boolean;
  text: string;
  report?: ErrorDiagnosticReport;
}

interface CharacterAiModalProps {
  lang: UiLanguage;
  open: boolean;
  conversationTitle?: string;
  character: CharacterProfile | null;
  isOnline?: boolean;
  initialConfig: AiCharacterConfig;
  globalConfig: AiGlobalConfig;
  recentActions?: string[];
  onClose: () => void;
  onUsageRecord?: (record: AiUsageRecord) => void;
  onInspectErrorReport?: (report: ErrorDiagnosticReport) => void;
  onSave: (characterId: string, config: AiCharacterConfig) => void;
}

export function CharacterAiModal({
  lang,
  open,
  conversationTitle,
  character,
  isOnline = true,
  initialConfig,
  globalConfig,
  recentActions = [],
  onClose,
  onUsageRecord,
  onInspectErrorReport,
  onSave,
}: CharacterAiModalProps) {
  const t = getUiText(lang);
  const [protocol, setProtocol] = useState<AiProtocol>(initialConfig.protocol);
  const [baseUrl, setBaseUrl] = useState(initialConfig.baseUrl);
  const [apiKey, setApiKey] = useState(initialConfig.apiKey);
  const [model, setModel] = useState(initialConfig.model);
  const [systemPrompt, setSystemPrompt] = useState(initialConfig.systemPrompt);
  const [temperature, setTemperature] = useState<number | undefined>(initialConfig.temperature);
  const [showKey, setShowKey] = useState(false);
  const [fetchedModels, setFetchedModels] = useState<string[]>([]);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [fetchStatus, setFetchStatus] = useState<InlineStatusState | null>(null);
  const [testingConn, setTestingConn] = useState(false);
  const [connStatus, setConnStatus] = useState<InlineStatusState | null>(null);
  const [customUrlMode, setCustomUrlMode] = useState(false);
  const baseUrlInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const nextUrl = initialConfig.baseUrl || AI_PROTOCOL_METAS[initialConfig.protocol].defaultBaseUrl;
    setProtocol(initialConfig.protocol);
    setBaseUrl(nextUrl);
    setCustomUrlMode(detectOfficialProviderPresetId(initialConfig.protocol, nextUrl) === 'custom');
    setApiKey(initialConfig.apiKey);
    setModel(initialConfig.model || AI_PROTOCOL_METAS[initialConfig.protocol].defaultModel);
    setSystemPrompt(initialConfig.systemPrompt);
    setTemperature(initialConfig.temperature);
    setFetchedModels([]);
    setFetchStatus(null);
    setConnStatus(null);
    setShowKey(false);
  }, [open, character?.id, initialConfig]);

  if (!open || !character) {
    return null;
  }

  const handleProtocolChange = (nextProtocol: AiProtocol) => {
    const prevDefaultUrl = AI_PROTOCOL_METAS[protocol].defaultBaseUrl;
    const prevDefaultModel = AI_PROTOCOL_METAS[protocol].defaultModel;
    setProtocol(nextProtocol);
    if (!baseUrl.trim() || baseUrl.trim() === prevDefaultUrl) {
      setBaseUrl(AI_PROTOCOL_METAS[nextProtocol].defaultBaseUrl);
    }
    if (!model.trim() || model.trim() === prevDefaultModel) {
      setModel(AI_PROTOCOL_METAS[nextProtocol].defaultModel);
    }
    setFetchedModels([]);
    setFetchStatus(null);
  };

  const handleProviderPresetChange = (presetId: string) => {
    if (presetId === 'custom') {
      setCustomUrlMode(true);
      if (detectOfficialProviderPresetId(protocol, baseUrl) !== 'custom') {
        setBaseUrl('');
      }
      setFetchedModels([]);
      setFetchStatus(null);
      window.setTimeout(() => baseUrlInputRef.current?.focus(), 0);
      return;
    }
    const preset = getOfficialProviderPresetById(presetId);
    if (!preset) {
      return;
    }
    setCustomUrlMode(false);
    setProtocol(preset.protocol);
    setBaseUrl(preset.baseUrl);
    setModel(preset.defaultModel);
    setFetchedModels([]);
    setFetchStatus(null);
  };

  const buildCharReport = (params: {
    operationName: string;
    usedProtocol: AiProtocol;
    usedUrl: string;
    usedKey: string;
    usedModel?: string;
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
  }): { summaryText: string; report: ErrorDiagnosticReport } => {
    const analysis = analyzeAiError({
      rawMessage: params.rawMessage,
      httpStatus: params.httpStatus,
      providerCode: params.providerCode,
      providerType: params.providerType,
      protocol: params.usedProtocol,
      model: params.usedModel,
      lang,
    });
    const keySource = apiKey.trim()
      ? lang === 'zh' ? '角色独立 Key' : lang === 'ja' ? '個別 Key' : 'Character Key'
      : globalConfig.useGlobalApi && globalConfig.apiKey.trim()
        ? lang === 'zh' ? '全局共享 Key' : lang === 'ja' ? '共通 Key' : 'Shared Global Key'
        : lang === 'zh' ? '未配置' : lang === 'ja' ? '未設定' : 'None';
    const maskedKey = params.usedKey.trim() ? maskSecretValue(params.usedKey.trim()) : '(empty)';
    const endpointShown = sanitizeUrlForDiagnostics(
      params.endpointUrl || params.usedUrl || AI_PROTOCOL_METAS[params.usedProtocol].defaultBaseUrl
    );
    const whatHappened =
      lang === 'zh'
        ? `在成员「${character.name}」的 AI 设置执行「${params.operationName}」失败。`
        : lang === 'ja'
          ? `メンバー「${character.name}」の AI 設定で「${params.operationName}」が失敗しました。`
          : `Running "${params.operationName}" in "${character.name}" AI settings failed.`;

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
      title: `${character.name} · ${params.operationName}`,
      summary: analysis.summary,
      detail: analysis.detail,
      technicalMessage: technicalParts.join('\n\n'),
      whatHappened,
      uiLanguage: lang,
      code: analysis.code,
      httpStatus: analysis.httpStatus,
      contextItems: [
        { label: lang === 'zh' ? '目标成员' : lang === 'ja' ? '対象メンバー' : 'Member', value: character.name, group: 'state' },
        { label: lang === 'zh' ? '操作' : lang === 'ja' ? '操作' : 'Action', value: params.operationName, group: 'state' },
        { label: lang === 'zh' ? '协议' : lang === 'ja' ? 'プロトコル' : 'Protocol', value: params.usedProtocol, group: 'request' },
        ...(params.method
          ? [{ label: 'Method', value: params.method, group: 'request' as const }]
          : []),
        { label: lang === 'zh' ? '接口地址' : lang === 'ja' ? '接続先URL' : 'Endpoint', value: endpointShown, group: 'request' },
        ...(params.usedModel
          ? [{ label: lang === 'zh' ? '模型' : lang === 'ja' ? 'モデル' : 'Model', value: params.usedModel, group: 'request' as const }]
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
          label: lang === 'zh' ? '密钥来源' : lang === 'ja' ? 'キー種別' : 'Key Source',
          value: `${keySource} (${maskedKey})`,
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
      ],
      recentActions,
      suggestions: analysis.suggestions,
    });
    return { summaryText: analysis.summary, report };
  };

  const handleFetchModels = async () => {
    const effectiveKey = apiKey.trim() || (globalConfig.useGlobalApi ? globalConfig.apiKey.trim() : '');
    const opLabel = lang === 'zh' ? '获取模型列表' : lang === 'ja' ? 'モデル一覧の取得' : 'Fetch Models';
    if (!effectiveKey) {
      const built = buildCharReport({
        operationName: opLabel,
        usedProtocol: protocol,
        usedUrl: baseUrl,
        usedKey: '',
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
      const list = await fetchAiModels(protocol, baseUrl, effectiveKey);
      setFetchedModels(list);
      if (list.length > 0 && !list.includes(model)) {
        setModel(list[0]);
      }
      setFetchStatus({ ok: true, text: t.aiFetchModelsOk(list.length) });
    } catch (err) {
      const reqErr = err instanceof AiRequestError ? err : null;
      const rawMsg = err instanceof Error ? err.message : String(err || 'UNKNOWN_ERROR');
      const built = buildCharReport({
        operationName: opLabel,
        usedProtocol: reqErr?.protocol ?? protocol,
        usedUrl: baseUrl,
        usedKey: effectiveKey,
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

  const handleTestConnection = async () => {
    const effectiveKey = apiKey.trim() || (globalConfig.useGlobalApi ? globalConfig.apiKey.trim() : '');
    const testProtocol = apiKey.trim()
      ? protocol
      : globalConfig.useGlobalApi
        ? globalConfig.protocol
        : protocol;
    const testUrl = apiKey.trim()
      ? baseUrl
      : globalConfig.useGlobalApi
        ? globalConfig.baseUrl
        : baseUrl;
    const testModel = apiKey.trim()
      ? model
      : globalConfig.useGlobalApi
        ? globalConfig.model
        : model;
    const opLabel = lang === 'zh' ? '测试连接' : lang === 'ja' ? '接続テスト' : 'Test Connection';

    setTestingConn(true);
    setConnStatus(null);
    try {
      const res = await testAiConnection(
        testProtocol,
        testUrl,
        effectiveKey,
        testModel,
        onUsageRecord
      );
      if (res.ok) {
        setConnStatus({ ok: true, text: t.aiTestConnOk(res.latencyMs, res.detail) });
      } else {
        const built = buildCharReport({
          operationName: opLabel,
          usedProtocol: res.errorDetails?.protocol ?? testProtocol,
          usedUrl: testUrl,
          usedKey: effectiveKey,
          usedModel: res.errorDetails?.model ?? testModel,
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
        setConnStatus({
          ok: false,
          text: t.aiTestConnFail(built.summaryText),
          report: built.report,
        });
      }
    } finally {
      setTestingConn(false);
    }
  };

  const providerPresetId = customUrlMode
    ? 'custom'
    : detectOfficialProviderPresetId(protocol, baseUrl);
  const baseModels =
    fetchedModels.length > 0 ? fetchedModels : getPresetModelsForEndpoint(protocol, baseUrl);
  const modelChoices = Array.from(
    new Set([...baseModels, ...(model.trim() ? [model.trim()] : [])])
  );

  const effectiveTemp = clampAiTemperature(temperature ?? globalConfig.temperature, 0.85);
  const effectiveCred = resolveEffectiveAiCredentials(
    { protocol, baseUrl, apiKey, model, systemPrompt, temperature },
    globalConfig
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSave(character.id, {
      protocol,
      baseUrl: baseUrl.trim() || AI_PROTOCOL_METAS[protocol].defaultBaseUrl,
      apiKey: apiKey.trim(),
      model: model.trim() || AI_PROTOCOL_METAS[protocol].defaultModel,
      systemPrompt,
      ...(typeof temperature === 'number' ? { temperature } : {}),
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.aiCharModalTitle(character.name)}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-4"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="nc-modal-enter flex max-h-[calc(var(--nc-app-height,100dvh)-24px)] w-full max-w-[460px] flex-col overflow-hidden rounded-[12px] border border-[#6B6483] bg-[#3E365B] shadow-[0_24px_60px_rgba(0,0,0,0.68)]"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#29203B] bg-[#322B4A] px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <CharacterAvatar
              avatarType={character.avatarType}
              customAvatarMediaId={character.customAvatarMediaId}
              size={28}
            />
            <div className="min-w-0">
              <h2 className="truncate text-[14.5px] font-bold text-[#EFEBF5]">
                {t.aiCharModalTitle(character.name)}
              </h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#C7BED8]">
                <span
                  className={`inline-block h-1.5 w-1.5 rounded-full ${
                    !isOnline
                      ? 'bg-[#FE55A8]'
                      : effectiveCred.ready
                        ? 'bg-[#45DDFD]'
                        : 'bg-[#8D83A3]'
                  }`}
                />
                <span className={effectiveCred.ready ? 'text-[#DCD7E5]' : 'text-[#C7BED8]'}>
                  {effectiveCred.ready ? t.aiReadyBadge : t.aiUnconfiguredBadge}
                </span>
                {conversationTitle && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#D8D2E3]">{t.aiScopedConvHint(conversationTitle)}</span>
                  </>
                )}
                {!isOnline && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#FE55A8]">{t.aiOfflineStatusBadge}</span>
                  </>
                )}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
            <span className="h-[9px] w-[9px] rounded-full bg-[#45DDFD]" />
            <span className="h-[9px] w-[9px] rounded-full bg-[#FFDD57]" />
            <span className="h-[9px] w-[9px] rounded-full bg-[#FE55A8]" />
          </div>
        </div>

        <div className="nc-scroll min-h-0 flex-1 space-y-4 p-4 sm:p-5">
          <div className="space-y-1.5">
            <label className="block text-[11.5px] font-semibold text-[#DCD7E5]">
              {t.aiProviderPresetLabel}
            </label>
            <select
              data-action="char-ai-provider-preset"
              value={providerPresetId}
              onChange={(e) => handleProviderPresetChange(e.target.value)}
              className="h-[36px] w-full cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#29203B] px-2.5 text-[12.5px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
            >
              {AI_OFFICIAL_PROVIDER_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
              <option value="custom">{t.aiProviderPresetCustom}</option>
            </select>
          </div>

          <div className="space-y-1.5 border-t border-[#51476A] pt-3.5">
            <label className="block text-[11.5px] font-semibold text-[#DCD7E5]">
              {t.aiProtocolLabel}
            </label>
            <select
              data-action="char-ai-protocol"
              value={protocol}
              onChange={(e) => handleProtocolChange(e.target.value as AiProtocol)}
              className="h-[36px] w-full cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#29203B] px-2.5 text-[12.5px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
            >
              <option value="openai">{t.aiProtocolOpenai}</option>
              <option value="deepseek">{t.aiProtocolDeepseek}</option>
              <option value="gemini">{t.aiProtocolGemini}</option>
              <option value="anthropic">{t.aiProtocolAnthropic}</option>
            </select>
          </div>

          <div className="space-y-1.5 border-t border-[#51476A] pt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-[11.5px] font-semibold text-[#DCD7E5]">
                {t.aiBaseUrlLabel}
              </label>
              <button
                type="button"
                data-action="char-ai-reset-url"
                onClick={() => {
                  setCustomUrlMode(false);
                  setBaseUrl(AI_PROTOCOL_METAS[protocol].defaultBaseUrl);
                  setFetchedModels([]);
                  setFetchStatus(null);
                }}
                className="cursor-pointer whitespace-nowrap text-[11px] text-[#45DDFD] hover:underline"
              >
                {t.aiResetDefaultUrl}
              </button>
            </div>
            <input
              ref={baseUrlInputRef}
              type="text"
              data-action="char-ai-baseurl"
              value={baseUrl}
              onChange={(e) => {
                setBaseUrl(e.target.value);
                setFetchedModels([]);
                setFetchStatus(null);
              }}
              placeholder={AI_PROTOCOL_METAS[protocol].defaultBaseUrl}
              className="h-[36px] w-full rounded-[6px] border border-[#6B6483] bg-[#29203B] px-3 text-[12.5px] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
            />
          </div>

          <div className="space-y-1.5 border-t border-[#51476A] pt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-[11.5px] font-semibold text-[#DCD7E5]">
                {t.aiApiKeyLabel}
              </label>
              {globalConfig.useGlobalApi && globalConfig.apiKey.trim() && !apiKey.trim() && (
                <span className="text-[11px] text-[#45DDFD]">
                  {t.aiUsingGlobalKeyBadge}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type={showKey ? 'text' : 'password'}
                data-action="char-ai-apikey"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={t.aiApiKeyPlaceholder}
                autoComplete="off"
                className="h-[36px] min-w-0 flex-1 rounded-[6px] border border-[#6B6483] bg-[#29203B] px-3 text-[12.5px] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
              />
              <button
                type="button"
                data-action="char-ai-toggle-key"
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                onClick={() => setShowKey((prev) => !prev)}
                className="flex h-[36px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-[#6B6483] bg-[#51476A] px-2.5 text-[11.5px] text-[#DCD7E5] transition-colors hover:bg-[#6B6483] hover:text-white"
              >
                {showKey ? '🙈' : '👁'}
              </button>
            </div>
          </div>

          <div className="space-y-2 border-t border-[#51476A] pt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-[11.5px] font-semibold text-[#DCD7E5]">
                {t.aiModelLabel}
              </label>
              <div className="flex items-center gap-3 text-[11px]">
                <button
                  type="button"
                  data-action="char-ai-test-conn"
                  disabled={testingConn}
                  onClick={handleTestConnection}
                  className="cursor-pointer font-medium text-[#DCD7E5] transition-colors hover:text-white disabled:opacity-50"
                >
                  {testingConn ? t.aiTestingConnBtn : t.aiTestConnBtn}
                </button>
                <button
                  type="button"
                  data-action="char-ai-fetch-models"
                  disabled={fetchingModels}
                  onClick={handleFetchModels}
                  className="cursor-pointer font-medium text-[#45DDFD] hover:underline disabled:opacity-50"
                >
                  {fetchingModels ? t.aiFetchingModels : t.aiFetchModelsBtn}
                </button>
              </div>
            </div>
            <select
              data-action="char-ai-model-select"
              value={modelChoices.includes(model) ? model : ''}
              onChange={(e) => {
                if (e.target.value) {
                  setModel(e.target.value);
                }
              }}
              className="h-[36px] w-full cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#29203B] px-2.5 text-[12.5px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
            >
              {!modelChoices.includes(model) && (
                <option value="" disabled>
                  {t.aiCustomModelPlaceholder}
                </option>
              )}
              {modelChoices.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <input
              type="text"
              data-action="char-ai-model-input"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder={t.aiCustomModelPlaceholder}
              className="h-[34px] w-full rounded-[6px] border border-[#6B6483] bg-[#29203B] px-3 text-[12px] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
            />
            {fetchStatus && (
              <div
                data-testid="char-ai-fetch-status"
                className={`flex flex-wrap items-center gap-2 text-[11px] ${
                  fetchStatus.ok ? 'text-[#45DDFD]' : 'text-[#FF9BC9]'
                }`}
              >
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{fetchStatus.text}</span>
                {!fetchStatus.ok && fetchStatus.report && onInspectErrorReport && (
                  <button
                    type="button"
                    data-action="char-ai-fetch-error-details"
                    onClick={() => onInspectErrorReport(fetchStatus.report!)}
                    className="shrink-0 cursor-pointer rounded border border-[#FE55A8]/60 bg-[#29203B] px-2 py-0.5 text-[10.5px] font-semibold text-[#FFD8EC] hover:border-[#FE55A8] hover:text-white"
                  >
                    {t.errorDetailsBtn}
                  </button>
                )}
              </div>
            )}
            {connStatus && (
              <div
                data-testid="char-ai-conn-status"
                className={`flex flex-wrap items-center gap-2 text-[11px] ${
                  connStatus.ok ? 'text-[#45DDFD]' : 'text-[#FF9BC9]'
                }`}
              >
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{connStatus.text}</span>
                {!connStatus.ok && connStatus.report && onInspectErrorReport && (
                  <button
                    type="button"
                    data-action="char-ai-conn-error-details"
                    onClick={() => onInspectErrorReport(connStatus.report!)}
                    className="shrink-0 cursor-pointer rounded border border-[#FE55A8]/60 bg-[#29203B] px-2 py-0.5 text-[10.5px] font-semibold text-[#FFD8EC] hover:border-[#FE55A8] hover:text-white"
                  >
                    {t.errorDetailsBtn}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5 border-t border-[#51476A] pt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11.5px] font-medium tabular-nums text-[#DCD7E5]">
                {t.aiTemperatureLabel(effectiveTemp)}
              </span>
              {typeof temperature === 'number' && (
                <button
                  type="button"
                  data-action="char-ai-temp-reset"
                  onClick={() => setTemperature(undefined)}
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
              data-action="char-ai-temp-range"
              value={effectiveTemp}
              onChange={(e) => setTemperature(clampAiTemperature(Number(e.target.value)))}
              className="w-full cursor-pointer accent-[#45DDFD]"
            />
          </div>

          <div className="space-y-1.5 border-t border-[#51476A] pt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-[11.5px] font-semibold text-[#DCD7E5]">
                {t.aiPromptLabel}
              </label>
              <button
                type="button"
                data-action="char-ai-fill-preset"
                onClick={() => {
                  const preset = getNightcordCharacterPresetPrompt(
                    character.id,
                    character.name,
                    lang
                  );
                  setSystemPrompt(preset);
                }}
                className="cursor-pointer text-[11px] font-medium text-[#45DDFD] hover:underline"
              >
                {t.aiFillPresetBtn}
              </button>
            </div>
            <textarea
              data-action="char-ai-prompt"
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              rows={4}
              placeholder={t.aiPromptPlaceholder}
              className="nc-scroll w-full resize-y rounded-[6px] border border-[#6B6483] bg-[#29203B] px-3 py-2 text-[12.5px] leading-[1.5] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
            />
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#2C2946] bg-[#322B4A] px-4 py-3 sm:px-5">
          <button
            type="button"
            data-action="char-ai-cancel"
            onClick={onClose}
            className="h-[34px] cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-3.5 text-[12px] font-medium text-[#DCD7E5] transition-colors hover:bg-[#51476A] hover:text-white"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            data-action="char-ai-save"
            className="h-[34px] cursor-pointer rounded-[6px] border border-[#7D7694] bg-[#51476A] px-4 text-[12px] font-bold text-white transition-colors hover:bg-[#6B6483]"
          >
            {t.save}
          </button>
        </div>
      </form>
    </div>
  );
}
