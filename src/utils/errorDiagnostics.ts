import type {
  AiProtocol,
  DeviceEnvironmentInfo,
  ErrorCategory,
  ErrorContextItem,
  ErrorDiagnosticReport,
  UiLanguage,
} from '../types/nightcord';

export function maskSecretValue(secret: string): string {
  const trimmed = secret.trim();
  if (!trimmed) {
    return '';
  }
  if (trimmed.length <= 8) {
    return '***';
  }
  return `${trimmed.slice(0, 4)}***${trimmed.slice(-4)}`;
}

export function sanitizeUrlForDiagnostics(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return '';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) {
      parsed.username = parsed.username ? '***' : '';
      parsed.password = parsed.password ? '***' : '';
    }
    const sensitiveParams = ['key', 'api_key', 'apikey', 'token', 'access_token', 'secret', 'auth', 'password'];
    for (const param of sensitiveParams) {
      if (parsed.searchParams.has(param)) {
        parsed.searchParams.set(param, '***');
      }
    }
    return parsed.toString();
  } catch {
    return trimmed.replace(
      /([?&](?:key|api_key|apikey|token|access_token|secret|auth|password)=)[^&\s]+/gi,
      '$1***'
    );
  }
}

export function sanitizeTextSecrets(rawText: string): string {
  if (!rawText) {
    return '';
  }
  return rawText
    .replace(/([?&](?:key|api_key|apikey|token|access_token|secret|auth|password)=)[^&\s"'<>]+/gi, '$1***')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1***')
    .replace(/((?:x-api-key|x-goog-api-key|api-key|authorization)\s*[:=]\s*["']?)[A-Za-z0-9._~+/=-]{8,}/gi, '$1***')
    .replace(/\b(sk-[A-Za-z0-9_-]{8,}|AIza[A-Za-z0-9_-]{12,}|xai-[A-Za-z0-9_-]{8,}|sf-[A-Za-z0-9_-]{8,})\b/g, (token) =>
      maskSecretValue(token)
    );
}

export interface ParsedProviderErrorBody {
  message: string;
  providerType?: string;
  providerCode?: string;
  rawSnippet: string;
}

export function extractProviderHttpErrorDetail(rawBody: string): ParsedProviderErrorBody {
  const trimmed = sanitizeTextSecrets(rawBody.trim());
  if (!trimmed) {
    return { message: '', rawSnippet: '' };
  }
  const rawSnippet = trimmed.length > 600 ? `${trimmed.slice(0, 600)}...` : trimmed;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    const rootObj = Array.isArray(parsed) ? parsed[0] : parsed;
    if (rootObj && typeof rootObj === 'object') {
      const record = rootObj as Record<string, unknown>;
      const nestedErr =
        record.error && typeof record.error === 'object'
          ? (record.error as Record<string, unknown>)
          : record;
      const msg =
        (typeof nestedErr.message === 'string' && nestedErr.message.trim()) ||
        (typeof record.message === 'string' && record.message.trim()) ||
        (typeof record.detail === 'string' && record.detail.trim()) ||
        (typeof record.msg === 'string' && record.msg.trim()) ||
        '';
      const providerType =
        typeof nestedErr.type === 'string'
          ? nestedErr.type.trim()
          : typeof nestedErr.status === 'string'
            ? nestedErr.status.trim()
            : undefined;
      const rawCode = nestedErr.code ?? record.code;
      const providerCode =
        typeof rawCode === 'string'
          ? rawCode.trim()
          : typeof rawCode === 'number'
            ? String(rawCode)
            : undefined;
      if (msg || providerType || providerCode) {
        return {
          message: sanitizeTextSecrets(msg || rawSnippet),
          providerType,
          providerCode,
          rawSnippet,
        };
      }
    }
  } catch {
  }
  if (/^\s*<!doctype\s+html|^\s*<html/i.test(trimmed)) {
    const titleMatch = /<title>([^<]+)<\/title>/i.exec(trimmed);
    return {
      message: titleMatch ? titleMatch[1].trim() : 'HTML error page returned by server/proxy',
      rawSnippet,
    };
  }
  return {
    message: rawSnippet.slice(0, 260),
    rawSnippet,
  };
}

export interface DiagnosticAnalysis {
  code: string;
  httpStatus?: number;
  category: ErrorCategory;
  summary: string;
  detail: string;
  suggestions: string[];
}

export function analyzeAiError(params: {
  rawMessage: string;
  httpStatus?: number;
  providerCode?: string;
  providerType?: string;
  protocol?: AiProtocol;
  model?: string;
  lang: UiLanguage;
}): DiagnosticAnalysis {
  const { rawMessage, httpStatus, providerCode, providerType, lang } = params;
  const msg = sanitizeTextSecrets(rawMessage.trim());
  const statusFromMsg = /^HTTP\s+(\d{3})\b/i.exec(msg);
  const status = httpStatus ?? (statusFromMsg ? Number(statusFromMsg[1]) : undefined);
  const lower = msg.toLowerCase();

  if (msg === 'NO_API_KEY' || lower.includes('no_api_key')) {
    return {
      code: 'NO_API_KEY',
      category: 'config',
      summary:
        lang === 'zh'
          ? '未填写 API Key（角色独立 Key 和全局共享 Key 都为空）'
          : lang === 'ja'
            ? 'API Key が未設定（個別キー・共通キーの両方が空です）'
            : 'Missing API Key (character and shared keys are both empty)',
      detail:
        lang === 'zh'
          ? '当前成员和共享设置里都没有填 API Key，请求没法发出去。'
          : lang === 'ja'
            ? 'このメンバーにも共通設定にも API Key が入力されていないため送信できません。'
            : 'Neither this character nor chat Settings has an API Key.',
      suggestions:
        lang === 'zh'
          ? [
              '在「设置 → 接口与成员」开启共享 API Key 并填入密钥。',
              '或者点击（长按/右键）左侧成员的「···」，给该成员单独填一个 API Key。',
            ]
          : lang === 'ja'
            ? [
                '「設定 → 接続・メンバー」で共通 API Key を有効にして入力してください。',
                'または左側のメンバーの「···」（長押し・右クリック）から個別キーを設定してください。',
              ]
            : [
                'Turn on the shared API Key in Settings -> API & Members and paste a key.',
                'Or click "···" / long-press a member in the sidebar to set a per-member key.',
              ],
    };
  }

  if (
    msg === 'INVALID_ENDPOINT_URL' ||
    lower.includes('invalid_endpoint_url') ||
    msg === 'UNSAFE_MEDIA_SOURCE' ||
    lower.includes('unsafe_media_source') ||
    msg === 'MEDIA_TOO_LARGE' ||
    lower.includes('media_too_large')
  ) {
    const isMedia = lower.includes('media');
    return {
      code: msg.includes('MEDIA') ? 'UNSAFE_MEDIA_SOURCE' : 'INVALID_ENDPOINT_URL',
      category: 'validation',
      summary: isMedia
        ? lang === 'zh'
          ? '生成的媒体地址或内容格式不符合安全要求'
          : lang === 'ja'
            ? '生成されたメディア URL またはデータ形式が安全基準を満たしていません'
            : 'Generated media URL or format failed safety validation'
        : lang === 'zh'
          ? '接口地址格式无效，仅支持 https:// 或 http:// 地址'
          : lang === 'ja'
            ? '接続先 URL が無効です（https:// または http:// のみ対応）'
            : 'Invalid endpoint URL (only https:// or http:// URLs are allowed)',
      detail: msg,
      suggestions:
        lang === 'zh'
          ? [
              '确认接口地址以 https://（或本地调试 http://）开头，且不含多余空格或非法字符。',
              '确认媒体生成接口返回的是图片 / 音频 / 视频文件或标准 https 地址。',
            ]
          : lang === 'ja'
            ? [
                'URL が https://（またはローカル用の http://）で始まっているか確認してください。',
                'メディア API の返却形式が画像・音声・動画データであるか確認してください。',
              ]
            : [
                'Ensure the endpoint URL starts with https:// (or http://) without stray characters.',
                'Ensure the media API returns a valid image, audio, or video asset.',
              ],
    };
  }

  if (msg === 'EMPTY_RESPONSE' || lower.includes('empty_response')) {
    return {
      code: 'EMPTY_RESPONSE',
      category: 'ai_api',
      summary:
        lang === 'zh'
          ? '接口返回了 HTTP 200，但正文内容为空'
          : lang === 'ja'
            ? 'HTTP 200 で返答がありましたが本文が空でした'
            : 'API returned HTTP 200 with empty reply text',
      detail:
        lang === 'zh'
          ? '常见原因：开启了深度思考把输出上限占满了、被提供商安全策略拦截，或模型名和接口协议不匹配。'
          : lang === 'ja'
            ? '思考トークンで出力上限を使い切ったか、安全フィルタによる遮断、またはモデルと接続方式の不整合が考えられます。'
            : 'Reasoning tokens may have consumed the output limit, safety filters blocked output, or the model/protocol mismatched.',
      suggestions:
        lang === 'zh'
          ? [
              '关掉「深度思考模式」或换标准对话模型（如 deepseek-chat / gpt-4o-mini / gemini-2.5-flash）。',
              '核对「接口协议」「接口地址」和「模型名称」是否一致，然后点一次「测试连接」。',
            ]
          : lang === 'ja'
            ? [
                '「深い思考モード」をオフにするか、通常モデル（deepseek-chat / gpt-4o-mini 等）へ変更してください。',
                '接続方式・接続先 URL・モデル名を確認して「接続テスト」を実行してください。',
              ]
            : [
                'Turn off Deep Thinking Mode or switch to a standard chat model.',
                'Check Protocol, Base URL, and Model ID, then run Test Connection.',
              ],
    };
  }

  if (lower.includes('cors') || lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('load failed')) {
    return {
      code: 'CORS_OR_NETWORK',
      httpStatus: status,
      category: 'network',
      summary:
        lang === 'zh'
          ? '浏览器跨域被拦 (CORS) 或连不上接口地址'
          : lang === 'ja'
            ? 'CORS 制限またはネットワークエラーで接続できませんでした'
            : 'Blocked by CORS policy or endpoint unreachable',
      detail:
        lang === 'zh'
          ? `浏览器发请求时直接中断（${msg}）。原因通常是目标接口未允许浏览器跨域 (CORS)、URL 拼错、网络断开或代理异常。`
          : lang === 'ja'
            ? `ブラウザからの通信が失敗しました（${msg}）。接続先の CORS 未許可、URL ミス、オフライン、または VPN/プロキシの影響です。`
            : `Browser fetch aborted (${msg}). Usually caused by missing CORS headers on the endpoint, a bad URL, or offline/proxy issues.`,
      suggestions:
        lang === 'zh'
          ? [
              '检查接口地址是不是 https:// 开头，也可以从「常见官方预设」重选标准地址。',
              '检查网络、代理/VPN 是否通畅，以及该中转站是否允许浏览器直接跨域请求。',
              '使用 Anthropic 官方 Key 时保留默认请求头，或确认中转没有屏蔽 Origin。',
            ]
          : lang === 'ja'
            ? [
                '接続先 URL が https:// で始まっているか確認してください（公式プリセットから再選択可）。',
                '回線・VPN と、接続先がブラウザからの CORS 通信を許可しているか確認してください。',
              ]
            : [
                'Verify Base URL starts with https:// (or re-pick from Official Presets).',
                'Check network/VPN status and confirm the endpoint/proxy permits browser CORS.',
              ],
    };
  }

  if (status === 401 || status === 403) {
    return {
      code: `HTTP_${status}`,
      httpStatus: status,
      category: 'ai_api',
      summary:
        lang === 'zh'
          ? `身份认证失败 (HTTP ${status})：API Key 无效、没权限或地址不匹配`
          : lang === 'ja'
            ? `認証エラー (HTTP ${status})：API Key が無効または権限不足です`
            : `Auth failed (HTTP ${status}): Invalid API Key or no permission`,
      detail: msg,
      suggestions:
        lang === 'zh'
          ? [
              '检查 Key 前后有没有多粘空格或换行，或者填错了平台的地址。',
              '去 API 后台确认该 Key 还在有效期内，且有当前模型的调用权限。',
            ]
          : lang === 'ja'
            ? [
                'キー前後に空白や改行が入っていないか、別サービスの URL になっていないか確認してください。',
                '提供元の管理画面でキーが有効かつ対象モデルを使えるか確認してください。',
              ]
            : [
                'Check for trailing spaces/newlines in the key or a mismatched provider URL.',
                'Confirm the key is active and authorized for this model on your provider dashboard.',
              ],
    };
  }

  if (status === 402) {
    return {
      code: 'HTTP_402',
      httpStatus: 402,
      category: 'ai_api',
      summary:
        lang === 'zh'
          ? '账户余额不足或额度用完了 (HTTP 402)'
          : lang === 'ja'
            ? '残高不足または利用枠上限に達しました (HTTP 402)'
            : 'Insufficient balance or quota exhausted (HTTP 402)',
      detail: msg,
      suggestions:
        lang === 'zh'
          ? ['去 API 提供商后台看下账户余额和账单状态。']
          : lang === 'ja'
            ? ['API 提供元の管理画面で残高・請求状況を確認してください。']
            : ['Check account balance and billing status on the provider dashboard.'],
    };
  }

  if (status === 404) {
    return {
      code: 'HTTP_404',
      httpStatus: 404,
      category: 'ai_api',
      summary:
        lang === 'zh'
          ? '找不到接口路径或模型名不存在 (HTTP 404)'
          : lang === 'ja'
            ? 'エンドポイント URL またはモデル名が見つかりません (HTTP 404)'
            : 'Endpoint path or model not found (HTTP 404)',
      detail: msg,
      suggestions:
        lang === 'zh'
          ? [
              '看下接口地址后缀对不对（OpenAI 兼容多为 /v1，智谱为 /api/paas/v4），可直接点「恢复默认」或重选「常见官方预设」。',
              '核对模型 ID 拼写，或点「获取列表」直接拉取可用模型。',
            ]
          : lang === 'ja'
            ? [
                '接続先 URL の末尾（/v1 等）を確認するか、「公式プリセット」から選び直してください。',
                'モデル ID の綴りを確認するか、「一覧を取得」から選択してください。',
              ]
            : [
                'Check the Base URL path suffix (e.g. /v1) or re-select from Official Presets.',
                'Verify Model ID spelling or click Fetch List to load valid models.',
              ],
    };
  }

  if (status === 429) {
    return {
      code: 'HTTP_429',
      httpStatus: 429,
      category: 'ai_api',
      summary:
        lang === 'zh'
          ? '请求太频繁或配额超限 (HTTP 429)'
          : lang === 'ja'
            ? 'リクエスト過多またはクォータ制限に達しました (HTTP 429)'
            : 'Rate limit exceeded or quota exhausted (HTTP 429)',
      detail: msg,
      suggestions:
        lang === 'zh'
          ? [
              '等几十秒再试，或者调大自动互动/陪伴模式的发言间隔。',
              '开启「接话」或「AI 推算时间」会增加请求次数；可先关掉接话或检查提供商 RPM/TPM 限制。',
            ]
          : lang === 'ja'
            ? [
                '少し待ってから再試行するか、自動会話の間隔を広げてください。',
                '提供元の RPM / TPM 上限と残高をご確認ください。',
              ]
            : [
                'Wait briefly before retrying or lengthen Auto Chat intervals.',
                'Check your provider RPM/TPM limits and remaining quota.',
              ],
    };
  }

  if (status === 400 || status === 422) {
    return {
      code: `HTTP_${status}`,
      httpStatus: status,
      category: 'ai_api',
      summary:
        lang === 'zh'
          ? `请求参数被接口拒收 (HTTP ${status})`
          : lang === 'ja'
            ? `リクエストパラメータが拒否されました (HTTP ${status})`
            : `Request parameters rejected by provider (HTTP ${status})`,
      detail: msg,
      suggestions:
        lang === 'zh'
          ? [
              '核对当前「接口协议」和模型/地址是不是配套的（比如 OpenAI 协议里填了 Gemini 原生模型）。',
              '部分第三方中转不支持联网搜索或深度思考参数，先关掉再测一次连接。',
            ]
          : lang === 'ja'
            ? [
                '「接続方式」と接続先 URL／モデル名の組み合わせが合っているか確認してください。',
                'Web検索や深い思考モードをオフにして接続テストをお試しください。',
              ]
            : [
                'Make sure Protocol matches your Base URL and Model ID.',
                'Try turning off Web Search or Deep Thinking if using a third-party proxy.',
              ],
    };
  }

  if (status && status >= 500) {
    return {
      code: `HTTP_${status}`,
      httpStatus: status,
      category: 'ai_api',
      summary:
        lang === 'zh'
          ? `接口服务端异常或过载 (HTTP ${status})`
          : lang === 'ja'
            ? `API サーバー側で一時的なエラーが発生しました (HTTP ${status})`
            : `Upstream API server error (HTTP ${status})`,
      detail: msg,
      suggestions:
        lang === 'zh'
          ? ['接口提供商或中转服务器内部报错，稍后再试或换个模型/节点。']
          : lang === 'ja'
            ? ['サーバー側の一時エラーです。時間を置くか別モデルをお試しください。']
            : ['Provider server error. Retry shortly or switch model/endpoint.'],
    };
  }

  return {
    code: providerCode || providerType || (status ? `HTTP_${status}` : 'AI_REQUEST_ERROR'),
    httpStatus: status,
    category: 'ai_api',
    summary: msg || (lang === 'zh' ? '请求异常' : lang === 'ja' ? 'リクエストエラー' : 'Request error'),
    detail: msg || (lang === 'zh' ? '接口返回未知错误' : lang === 'ja' ? '不明な API エラーが発生しました' : 'Unknown API error'),
    suggestions:
      lang === 'zh'
        ? [
            '点一下设置里的「测试连接」，看协议、地址、Key 和模型能不能通。',
            '需要反馈排查时，可直接截图当前页面。',
          ]
        : lang === 'ja'
          ? [
              '「接続テスト」で接続方式・URL・キー・モデルを確認してください。',
              '解決しない場合はこの画面をスクリーンショットして共有してください。',
            ]
          : [
              'Run Test Connection to check protocol, Base URL, key, and model.',
              'Screenshot this window when asking for support.',
            ],
  };
}

function detectOsLabel(ua: string, platform: string): string {
  const lowerUa = ua.toLowerCase();
  const lowerPlat = platform.toLowerCase();
  if (/iphone|ipad|ipod/.test(lowerUa) || (/macintosh/.test(lowerUa) && typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 1)) {
    const ver = /os (\d+[._]\d+(?:[._]\d+)?)/i.exec(ua)?.[1]?.replace(/_/g, '.');
    const device = /ipad/i.test(ua) || (/macintosh/i.test(ua) && (navigator?.maxTouchPoints ?? 0) > 1) ? 'iPadOS / iOS' : 'iOS';
    return ver ? `${device} ${ver}` : device;
  }
  if (/android/.test(lowerUa)) {
    const ver = /android\s+([\d.]+)/i.exec(ua)?.[1];
    return ver ? `Android ${ver}` : 'Android';
  }
  if (/windows nt/.test(lowerUa) || lowerPlat.includes('win')) {
    const nt = /windows nt ([\d.]+)/i.exec(ua)?.[1];
    const map: Record<string, string> = { '10.0': 'Windows 10/11', '6.3': 'Windows 8.1', '6.2': 'Windows 8', '6.1': 'Windows 7' };
    return (nt && map[nt]) || (nt ? `Windows NT ${nt}` : 'Windows');
  }
  if (/mac os x|macintosh/.test(lowerUa) || lowerPlat.includes('mac')) {
    const ver = /mac os x (\d+[._]\d+(?:[._]\d+)?)/i.exec(ua)?.[1]?.replace(/_/g, '.');
    return ver ? `macOS ${ver}` : 'macOS';
  }
  if (/cros/.test(lowerUa)) {
    return 'ChromeOS';
  }
  if (/linux/.test(lowerUa) || lowerPlat.includes('linux')) {
    return 'Linux';
  }
  return platform || 'Unknown OS';
}

function detectBrowserLabel(ua: string): string {
  if (!ua) {
    return 'Unknown Browser';
  }
  const edge = /edg(?:a|ios)?\/([\d.]+)/i.exec(ua);
  if (edge) {
    return `Microsoft Edge ${edge[1]}`;
  }
  const opera = /(?:opr|opios)\/([\d.]+)/i.exec(ua);
  if (opera) {
    return `Opera ${opera[1]}`;
  }
  const fx = /(?:firefox|fxios)\/([\d.]+)/i.exec(ua);
  if (fx) {
    return `Firefox ${fx[1]}`;
  }
  const chrome = /(?:chrome|crios)\/([\d.]+)/i.exec(ua);
  if (chrome) {
    return `Chrome ${chrome[1]}`;
  }
  const safari = /version\/([\d.]+).*safari/i.exec(ua);
  if (safari) {
    return `Safari ${safari[1]}`;
  }
  if (/safari/i.test(ua)) {
    return 'Safari / WebKit';
  }
  return 'Browser';
}

export function formatUptimeDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) {
    return '0ms';
  }
  const rounded = Math.round(ms);
  if (rounded < 1000) {
    return `${rounded}ms`;
  }
  const totalSec = Math.floor(rounded / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${h}h ${m}m ${s}s`;
  }
  if (m > 0) {
    return `${m}m ${s}s`;
  }
  return `${(rounded / 1000).toFixed(1)}s`;
}

function measureLocalStorageSync(): string {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return 'Unavailable';
    }
    let keyCount = 0;
    let totalChars = 0;
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (!k) {
        continue;
      }
      keyCount += 1;
      const v = window.localStorage.getItem(k) ?? '';
      totalChars += k.length + v.length;
    }
    const approxKb = ((totalChars * 2) / 1024).toFixed(1);
    return `${keyCount} keys (~${approxKb} KB)`;
  } catch (err) {
    return `Restricted (${err instanceof Error ? err.message : 'blocked'})`;
  }
}

export interface AsyncStorageTelemetry {
  quotaSummary: string;
  indexedDbSummary: string;
  nightcordBreakdown: string;
}

export async function collectAsyncStorageTelemetry(): Promise<AsyncStorageTelemetry> {
  if (typeof window === 'undefined') {
    return {
      quotaSummary: 'SSR / Node',
      indexedDbSummary: 'SSR / Node',
      nightcordBreakdown: 'SSR / Node',
    };
  }

  let quotaSummary = 'Estimate unsupported';
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      const usedMb = typeof est.usage === 'number' ? (est.usage / (1024 * 1024)).toFixed(2) : '?';
      const quotaMb = typeof est.quota === 'number' ? (est.quota / (1024 * 1024)).toFixed(0) : '?';
      const pct =
        typeof est.usage === 'number' && typeof est.quota === 'number' && est.quota > 0
          ? `${((est.usage / est.quota) * 100).toFixed(2)}%`
          : '';
      quotaSummary = `${usedMb} MB / ${quotaMb} MB${pct ? ` (${pct})` : ''}`;
      if (navigator.storage.persisted) {
        const persisted = await navigator.storage.persisted().catch(() => false);
        quotaSummary += persisted ? ' · persisted' : ' · best-effort';
      }
    }
  } catch (err) {
    quotaSummary = `Error (${err instanceof Error ? err.message : 'blocked'})`;
  }

  let indexedDbSummary = typeof window.indexedDB === 'undefined' ? 'Unavailable' : 'Available';
  try {
    const idbAny = window.indexedDB as IDBFactory & {
      databases?: () => Promise<{ name?: string; version?: number }[]>;
    };
    if (idbAny?.databases) {
      const dbs = await idbAny.databases();
      if (dbs.length === 0) {
        indexedDbSummary = '0 DBs';
      } else {
        indexedDbSummary = dbs
          .map((d) => `${d.name || 'unnamed'}@v${d.version ?? '?'}`)
          .join(', ');
      }
    }
  } catch (err) {
    indexedDbSummary = `Probe failed (${err instanceof Error ? err.message : 'blocked'})`;
  }

  let nightcordBreakdown = 'N/A';
  try {
    const parts: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith('nightcord_')) {
        continue;
      }
      const len = window.localStorage.getItem(k)?.length ?? 0;
      const kb = ((len * 2) / 1024).toFixed(1);
      parts.push(`${k.replace(/^nightcord_/, '')}:${kb}KB`);
    }
    nightcordBreakdown = parts.length > 0 ? parts.join(' · ') : 'No nightcord_* keys';
  } catch {
    nightcordBreakdown = 'Restricted';
  }

  return {
    quotaSummary,
    indexedDbSummary,
    nightcordBreakdown,
  };
}

export function collectDeviceEnvironmentInfo(uiLanguage: UiLanguage): DeviceEnvironmentInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      os: 'Node / SSR',
      browser: 'Non-browser environment',
      viewport: 'N/A',
      visualViewport: 'N/A',
      outerViewport: 'N/A',
      screen: 'N/A',
      availScreen: 'N/A',
      pixelRatio: '1x',
      orientation: 'N/A',
      touchSupport: 'N/A',
      pointerEnv: 'N/A',
      displayMode: 'N/A',
      hardware: 'N/A',
      online: 'N/A',
      connection: 'N/A',
      securityAndVisibility: 'N/A',
      uiLanguage,
      browserLanguage: 'N/A',
      timezone: 'UTC',
      utcOffset: 'UTC+00:00',
      origin: 'N/A',
      currentRoute: '/',
      referrer: 'Direct',
      capabilities: 'N/A',
      jsHeap: 'N/A',
      uptime: '0ms',
      storageSync: 'N/A',
      userAgent: 'N/A',
    };
  }

  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const maxTouch = navigator.maxTouchPoints ?? 0;
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  const netInfo = (
    navigator as Navigator & {
      connection?: { effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean };
      deviceMemory?: number;
    }
  ).connection;
  const connText = netInfo
    ? [
        netInfo.effectiveType || '',
        typeof netInfo.downlink === 'number' ? `${netInfo.downlink}Mbps` : '',
        typeof netInfo.rtt === 'number' ? `RTT ${netInfo.rtt}ms` : '',
        netInfo.saveData ? 'saveData' : '',
      ]
        .filter(Boolean)
        .join(' · ') || 'Available'
    : 'N/A';

  let tz = 'Unknown';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown';
  } catch {
  }

  const offsetMin = -new Date().getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const absMin = Math.abs(offsetMin);
  const utcOffset = `UTC${sign}${String(Math.floor(absMin / 60)).padStart(2, '0')}:${String(absMin % 60).padStart(2, '0')}`;

  const vv = window.visualViewport;
  const visualViewport = vv
    ? `${Math.round(vv.width)} × ${Math.round(vv.height)} px @ ${vv.scale.toFixed(2)}x (off ${Math.round(vv.offsetLeft)},${Math.round(vv.offsetTop)})`
    : 'Unsupported';
  const outerViewport = `${window.outerWidth || 0} × ${window.outerHeight || 0} px`;
  const availScreen = window.screen
    ? `${window.screen.availWidth} × ${window.screen.availHeight} px · ${window.screen.colorDepth}bit`
    : 'N/A';

  const orientationType = window.screen?.orientation?.type;
  const orientationAngle = window.screen?.orientation?.angle;
  const orientation = orientationType
    ? `${orientationType} (${orientationAngle ?? 0}°)`
    : window.innerWidth >= window.innerHeight
      ? 'landscape'
      : 'portrait';

  const devMem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const hwParts = [
    typeof navigator.hardwareConcurrency === 'number' ? `${navigator.hardwareConcurrency} cores` : '',
    typeof devMem === 'number' ? `~${devMem} GB RAM` : '',
    platform ? `plat:${platform}` : '',
  ].filter(Boolean);
  const hardware = hwParts.join(' · ') || 'Unknown';

  const coarse = window.matchMedia?.('(pointer: coarse)')?.matches;
  const fine = window.matchMedia?.('(pointer: fine)')?.matches;
  const hoverNone = window.matchMedia?.('(hover: none)')?.matches;
  const pointerEnv = `${coarse ? 'coarse' : fine ? 'fine' : 'unknown'} / hover:${hoverNone ? 'none' : 'yes'}`;

  const perfMem = (
    performance as Performance & {
      memory?: { usedJSHeapSize: number; totalJSHeapSize: number; jsHeapSizeLimit: number };
    }
  ).memory;
  const jsHeap = perfMem
    ? `${(perfMem.usedJSHeapSize / (1024 * 1024)).toFixed(1)} / ${(perfMem.totalJSHeapSize / (1024 * 1024)).toFixed(1)} MB (max ${(perfMem.jsHeapSizeLimit / (1024 * 1024)).toFixed(0)} MB)`
    : 'Not exposed';

  const caps = [
    `IDB:${typeof window.indexedDB !== 'undefined' ? 'y' : 'n'}`,
    `Clip:${navigator.clipboard ? 'y' : 'n'}`,
    `Mic:${typeof navigator.mediaDevices?.getUserMedia === 'function' ? 'y' : 'n'}`,
    `VV:${vv ? 'y' : 'n'}`,
    `SW:${navigator.serviceWorker ? 'y' : 'n'}`,
  ].join(' · ');

  const secParts = [
    window.isSecureContext ? 'Secure' : 'Non-Secure',
    typeof document !== 'undefined' ? document.visibilityState : 'unknown',
    `cookies:${navigator.cookieEnabled ? 'on' : 'off'}`,
    `hist:${window.history?.length ?? '?'}`,
  ];

  const rawRoute = `${window.location.pathname || '/'}${window.location.search || ''}${window.location.hash || ''}`;
  const touchText = maxTouch > 0 ? `Touch (${maxTouch} pts)` : 'Desktop pointer (0 pts)';

  let refOut = 'Direct';
  try {
    if (typeof document !== 'undefined' && document.referrer) {
      refOut = sanitizeUrlForDiagnostics(document.referrer);
    }
  } catch {
  }

  return {
    os: detectOsLabel(ua, platform),
    browser: detectBrowserLabel(ua),
    viewport: `${window.innerWidth} × ${window.innerHeight} px`,
    visualViewport,
    outerViewport,
    screen: window.screen ? `${window.screen.width} × ${window.screen.height} px` : 'N/A',
    availScreen,
    pixelRatio: `${window.devicePixelRatio || 1}x`,
    orientation,
    touchSupport: touchText,
    pointerEnv,
    displayMode: isStandalone ? 'Standalone (PWA)' : 'Browser Tab',
    hardware,
    online: navigator.onLine ? 'Online' : 'Offline',
    connection: connText,
    securityAndVisibility: secParts.join(' · '),
    uiLanguage,
    browserLanguage: navigator.languages?.slice(0, 4).join(', ') || navigator.language || 'Unknown',
    timezone: tz,
    utcOffset,
    origin: sanitizeUrlForDiagnostics(window.location.origin || ''),
    currentRoute: sanitizeUrlForDiagnostics(rawRoute),
    referrer: refOut,
    capabilities: caps,
    jsHeap,
    uptime: formatUptimeDuration(typeof performance !== 'undefined' ? performance.now() : 0),
    storageSync: measureLocalStorageSync(),
    userAgent: sanitizeTextSecrets(ua),
  };
}

export function formatOccurredTimestamp(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const local = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  return `${local} (${date.toISOString()})`;
}

export function createErrorDiagnosticReport(params: {
  category: ErrorCategory;
  title: string;
  summary: string;
  detail: string;
  technicalMessage: string;
  whatHappened: string;
  uiLanguage: UiLanguage;
  code?: string;
  httpStatus?: number;
  contextItems?: ErrorContextItem[];
  recentActions?: string[];
  suggestions?: string[];
  now?: Date;
}): ErrorDiagnosticReport {
  const safeContext = (params.contextItems ?? [])
    .filter((item) => item.label && item.value)
    .map((item) => ({
      label: item.label,
      value: sanitizeTextSecrets(item.value),
      ...(item.group ? { group: item.group } : {}),
    }));

  return {
    id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    category: params.category,
    title: sanitizeTextSecrets(params.title),
    summary: sanitizeTextSecrets(params.summary),
    detail: sanitizeTextSecrets(params.detail),
    technicalMessage: sanitizeTextSecrets(params.technicalMessage),
    code: params.code,
    httpStatus: params.httpStatus,
    occurredAt: formatOccurredTimestamp(params.now),
    whatHappened: sanitizeTextSecrets(params.whatHappened),
    contextItems: safeContext,
    recentActions: (params.recentActions ?? []).slice(-12).map((step) => sanitizeTextSecrets(step)),
    suggestions: (params.suggestions ?? []).map((s) => sanitizeTextSecrets(s)),
    deviceInfo: collectDeviceEnvironmentInfo(params.uiLanguage),
  };
}

export function formatDiagnosticReportText(
  report: ErrorDiagnosticReport,
  lang: UiLanguage,
  asyncStorage?: AsyncStorageTelemetry | null
): string {
  const header =
    lang === 'zh'
      ? '=== Nightcord 报错诊断报告 ==='
      : lang === 'ja'
        ? '=== Nightcord エラー診断レポート ==='
        : '=== Nightcord Error Diagnostic Report ===';
  const lines: string[] = [
    header,
    `Title: ${report.title}`,
    `Code: ${report.code ?? 'N/A'}${report.httpStatus ? ` (HTTP ${report.httpStatus})` : ''}`,
    `Category: ${report.category}`,
    `Time: ${report.occurredAt}`,
    `Page Uptime: ${report.deviceInfo.uptime}`,
    '',
    `[Summary]`,
    report.summary,
  ];
  if (report.detail && report.detail !== report.summary) {
    lines.push('', `[Detail]`, report.detail);
  }
  lines.push('', `[What Happened]`, report.whatHappened);

  if (report.contextItems.length > 0) {
    lines.push('', '[Context & Snapshot]');
    for (const item of report.contextItems) {
      lines.push(`- ${item.group ? `[${item.group}] ` : ''}${item.label}: ${item.value}`);
    }
  }
  if (report.recentActions.length > 0) {
    lines.push('', '[Recent Actions]');
    report.recentActions.forEach((act, idx) => {
      lines.push(`${idx + 1}. ${act}`);
    });
  }
  if (report.suggestions.length > 0) {
    lines.push('', '[Next Steps]');
    report.suggestions.forEach((tip) => {
      lines.push(`- ${tip}`);
    });
  }
  const d = report.deviceInfo;
  lines.push(
    '',
    '[Technical Raw Message]',
    report.technicalMessage || '(none)',
    '',
    '[Device & Environment]',
    `- OS: ${d.os}`,
    `- Browser: ${d.browser}`,
    `- Viewport: ${d.viewport} | VisualViewport: ${d.visualViewport} | Outer: ${d.outerViewport}`,
    `- Screen: ${d.screen} | Avail: ${d.availScreen} | DPR: ${d.pixelRatio} | Orientation: ${d.orientation}`,
    `- Hardware: ${d.hardware}`,
    `- Touch / Pointer: ${d.touchSupport} (${d.pointerEnv}) | Display: ${d.displayMode}`,
    `- Network: ${d.online} (${d.connection})`,
    `- Security / State: ${d.securityAndVisibility}`,
    `- Capabilities: ${d.capabilities}`,
    `- JS Heap: ${d.jsHeap} | Uptime: ${d.uptime}`,
    `- LocalStorage: ${d.storageSync}`,
    ...(asyncStorage
      ? [
          `- Storage Quota: ${asyncStorage.quotaSummary}`,
          `- IndexedDB: ${asyncStorage.indexedDbSummary}`,
          `- Nightcord Keys: ${asyncStorage.nightcordBreakdown}`,
        ]
      : []),
    `- UI Lang: ${d.uiLanguage} | Browser Lang: ${d.browserLanguage}`,
    `- Timezone: ${d.timezone} (${d.utcOffset})`,
    `- Origin: ${d.origin} | Route: ${d.currentRoute} | Referrer: ${d.referrer}`,
    `- UserAgent: ${d.userAgent}`
  );
  return lines.join('\n');
}

export function analyzeAdminCountError(params: {
  code: string;
  httpStatus?: number;
  apiDetail?: string;
  contentType?: string;
  rawMessage: string;
  lang: UiLanguage;
}): DiagnosticAnalysis {
  const { code, httpStatus, apiDetail, contentType, rawMessage, lang } = params;
  const safeDetail = sanitizeTextSecrets(apiDetail || '');
  const cleanCode = sanitizeTextSecrets(code || 'ERROR');

  if (cleanCode === 'NON_JSON' || (contentType && contentType.toLowerCase().includes('text/html') && !httpStatus)) {
    return {
      code: 'NON_JSON',
      httpStatus: httpStatus ?? 200,
      category: 'network',
      summary:
        lang === 'zh'
          ? '接口 /api/count 没返回 JSON（本地预览未启动 Functions，或路由被页面回退）'
          : lang === 'ja'
            ? '/api/count が JSON 以外を返しました（ローカル環境または Functions 未動作）'
            : '/api/count returned non-JSON (local preview or Pages Functions inactive)',
      detail:
        lang === 'zh'
          ? `返回头 Content-Type 为「${contentType || 'unknown'}」。本地 npm run dev 默认不跑 functions/api/count.js；线上遇到则是 _redirects 或路由回退到了 HTML。`
          : lang === 'ja'
            ? `応答の Content-Type が「${contentType || 'unknown'}」です。ローカルの npm run dev では Pages Functions は動かず、本番環境ではルーティング設定を確認してください。`
            : `Expected application/json from /api/count, received "${contentType || 'unknown'}". Local Vite dev does not execute Cloudflare Pages Functions.`,
      suggestions:
        lang === 'zh'
          ? [
              '本地 npm run dev 看到这是正常情况，在 Cloudflare Pages 线上或 wrangler pages dev 下才能查真实数据。',
              '确认仓库根目录有 functions/api/count.js，且 Pages 构建目录设为 ./dist。',
            ]
          : lang === 'ja'
            ? [
                'ローカル開発サーバーではこの表示が正常です。Cloudflare Pages 本番環境か wrangler pages dev で確認してください。',
                'リポジトリ直下に functions/api/count.js があるか確認してください。',
              ]
            : [
                'Expected on local `npm run dev`; deploy to Cloudflare Pages or run `wrangler pages dev` for live stats.',
                'Ensure `functions/api/count.js` exists at repo root and Pages output dir is `./dist`.',
              ],
    };
  }

  if (cleanCode === 'MISSING_DB_BINDING') {
    return {
      code: 'MISSING_DB_BINDING',
      httpStatus: httpStatus ?? 500,
      category: 'config',
      summary:
        lang === 'zh'
          ? 'Cloudflare Pages 缺少 D1 绑定 DB (HTTP 500)'
          : lang === 'ja'
            ? 'Cloudflare Pages の D1 バインディング DB が未設定 (HTTP 500)'
            : 'Missing Cloudflare Pages D1 binding DB (HTTP 500)',
      detail:
        lang === 'zh'
          ? 'functions/api/count.js 无法读取 context.env.DB，无法查询 nightcord-db 中的 site_stats。'
          : lang === 'ja'
            ? 'functions/api/count.js が context.env.DB を取得できないため、D1 を参照できません。'
            : 'functions/api/count.js could not access context.env.DB from Cloudflare Pages bindings.',
      suggestions:
        lang === 'zh'
          ? [
              '核对 wrangler.jsonc 中 d1_databases 是否配置 binding: "DB" 与 database_name: "nightcord-db"。',
              '在 Cloudflare Dashboard -> Pages -> Settings -> Functions -> D1 database bindings 中添加绑定名 DB -> nightcord-db 并重新部署。',
            ]
          : lang === 'ja'
            ? [
                'wrangler.jsonc の d1_databases で binding: "DB"（nightcord-db）が設定されているか確認してください。',
                'Cloudflare Pages -> Settings -> Functions -> D1 database bindings に DB を追加して再デプロイしてください。',
              ]
            : [
                'Verify wrangler.jsonc defines d1_databases binding "DB" for "nightcord-db".',
                'Bind DB -> nightcord-db in Cloudflare Pages -> Settings -> Functions -> D1 database bindings and redeploy.',
              ],
    };
  }

  if (cleanCode === 'SITE_STATS_NOT_FOUND') {
    return {
      code: 'SITE_STATS_NOT_FOUND',
      httpStatus: httpStatus ?? 500,
      category: 'config',
      summary:
        lang === 'zh'
          ? 'D1 数据表 site_stats 缺少 id=1 初始化记录 (HTTP 500)'
          : lang === 'ja'
            ? 'D1 テーブル site_stats に id=1 の初期レコードがありません (HTTP 500)'
            : 'D1 site_stats row (id=1) not found (HTTP 500)',
      detail:
        lang === 'zh'
          ? '已连接 D1 数据库 nightcord-db，但 SELECT total FROM site_stats WHERE id = 1 未返回记录。'
          : lang === 'ja'
            ? 'nightcord-db に接続できましたが、site_stats (id = 1) の行が存在しません。'
            : 'Connected to nightcord-db, but SELECT total FROM site_stats WHERE id = 1 returned no row.',
      suggestions:
        lang === 'zh'
          ? [
              '在 Cloudflare D1 Console 中执行仓库 migrations/0001_create_site_stats.sql 初始化表和 id=1 初始行。',
              '若已有历史访问量，再执行 UPDATE site_stats SET total = 历史数值 WHERE id = 1;。',
            ]
          : lang === 'ja'
            ? [
                'Cloudflare D1 Console で migrations/0001_create_site_stats.sql を実行してテーブルと初期行を作成してください。',
              ]
            : [
                'Run migrations/0001_create_site_stats.sql in Cloudflare D1 Console to create site_stats and seed id = 1.',
              ],
    };
  }

  if (cleanCode === 'D1_QUERY_FAILED' || cleanCode === 'INVALID_D1_VALUE') {
    return {
      code: cleanCode,
      httpStatus: httpStatus ?? 500,
      category: 'network',
      summary:
        lang === 'zh'
          ? `Cloudflare D1 查询异常 (${cleanCode})${safeDetail ? `：${safeDetail}` : ''}`
          : lang === 'ja'
            ? `Cloudflare D1 クエリエラー (${cleanCode})${safeDetail ? `：${safeDetail}` : ''}`
            : `Cloudflare D1 query error (${cleanCode})${safeDetail ? `: ${safeDetail}` : ''}`,
      detail: sanitizeTextSecrets(
        safeDetail ||
          (lang === 'zh'
            ? 'D1 查询 site_stats 时返回异常，请检查表是否已创建及 D1 绑定是否正确。'
            : lang === 'ja'
              ? 'D1 の site_stats 参照に失敗しました。テーブル作成状況とバインディングを確認してください。'
              : 'D1 query against site_stats failed. Verify schema migration and DB binding.')
      ),
      suggestions:
        lang === 'zh'
          ? [
              '确认已在 nightcord-db 中执行 migrations/0001_create_site_stats.sql 创建 site_stats 表。',
              '核对 wrangler.jsonc 与 Pages 后台的 D1 绑定名称均为 DB。',
            ]
          : lang === 'ja'
            ? [
                'nightcord-db で migrations/0001_create_site_stats.sql が実行済みか確認してください。',
                'wrangler.jsonc と Pages 設定の D1 バインディング名 DB を確認してください。',
              ]
            : [
                'Confirm migrations/0001_create_site_stats.sql has been executed on nightcord-db.',
                'Verify the D1 binding name DB in wrangler.jsonc and Pages dashboard.',
              ],
    };
  }

  if (cleanCode === 'HTTP_404') {
    return {
      code: 'HTTP_404',
      httpStatus: 404,
      category: 'network',
      summary:
        lang === 'zh'
          ? '未找到 /api/count 接口 (HTTP 404)'
          : lang === 'ja'
            ? '/api/count エンドポイントが見つかりません (HTTP 404)'
            : 'Endpoint /api/count not found (HTTP 404)',
      detail: sanitizeTextSecrets(rawMessage),
      suggestions:
        lang === 'zh'
          ? [
              '检查当前是否为纯静态预览（如 npm run dev 或未启用 Pages Functions 的托管环境）。',
              '确认 functions/api/count.js 已提交且在 Cloudflare Pages 中部署成功。',
            ]
          : lang === 'ja'
            ? [
                'Pages Functions が有効か確認し、functions/api/count.js が含まれているか確認してください。',
              ]
            : [
                'Ensure Cloudflare Pages Functions are active and functions/api/count.js is deployed.',
              ],
    };
  }

  return {
    code: cleanCode,
    httpStatus,
    category: 'network',
    summary:
      lang === 'zh'
        ? `统计数据查询失败 (${cleanCode})${safeDetail ? `：${safeDetail}` : ''}`
        : lang === 'ja'
          ? `アクセス数の取得に失敗しました (${cleanCode})`
          : `Failed loading analytics count (${cleanCode})`,
    detail: sanitizeTextSecrets(safeDetail || rawMessage),
    suggestions:
      lang === 'zh'
        ? [
            '点右上角「刷新」重试；解决不了可直接截取本弹窗，或点下方「复制诊断文本」。',
          ]
        : lang === 'ja'
          ? ['右上の「更新」で再試行し、直らなければこの画面を撮影してください。']
          : ['Click Refresh to retry, or screenshot this dialog for support.'],
  };
}

