import { useEffect, useMemo, useState } from 'react';
import type { ErrorContextItem, ErrorDiagnosticReport, UiLanguage } from '../types/nightcord';
import {
  collectAsyncStorageTelemetry,
  formatDiagnosticReportText,
  type AsyncStorageTelemetry,
} from '../utils/errorDiagnostics';
import { getUiText } from '../utils/i18n';

interface ErrorDiagnosticsModalProps {
  report: ErrorDiagnosticReport | null;
  lang: UiLanguage;
  onClose: () => void;
}

type GroupKey = 'request' | 'state' | 'storage' | 'runtime' | 'other';

function getGroupLabel(group: GroupKey, lang: UiLanguage): string {
  if (lang === 'zh') {
    if (group === 'request') return '请求与响应参数';
    if (group === 'state') return '应用实时状态快照';
    if (group === 'storage') return '本地存储与文件数据';
    if (group === 'runtime') return '运行时与回调环境';
    return '附加上下文';
  }
  if (lang === 'ja') {
    if (group === 'request') return 'リクエスト・応答パラメータ';
    if (group === 'state') return 'アプリ状態スナップショット';
    if (group === 'storage') return 'ストレージ・ファイル情報';
    if (group === 'runtime') return 'ランタイム・コールバック';
    return '追加コンテキスト';
  }
  if (group === 'request') return 'Request & Response';
  if (group === 'state') return 'Live App State';
  if (group === 'storage') return 'Storage & Files';
  if (group === 'runtime') return 'Runtime Context';
  return 'Context';
}

export function ErrorDiagnosticsModal({ report, lang, onClose }: ErrorDiagnosticsModalProps) {
  const t = getUiText(lang);
  const [copied, setCopied] = useState(false);
  const [asyncStorage, setAsyncStorage] = useState<AsyncStorageTelemetry | null>(null);

  useEffect(() => {
    setCopied(false);
  }, [report?.id]);

  useEffect(() => {
    if (!report) {
      setAsyncStorage(null);
      return;
    }
    let cancelled = false;
    collectAsyncStorageTelemetry()
      .then((telemetry) => {
        if (!cancelled) {
          setAsyncStorage(telemetry);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAsyncStorage(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [report?.id]);

  useEffect(() => {
    if (!report) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [report, onClose]);

  const groupedContext = useMemo(() => {
    if (!report) {
      return [];
    }
    const order: GroupKey[] = ['request', 'state', 'storage', 'runtime', 'other'];
    const buckets: Record<GroupKey, ErrorContextItem[]> = {
      request: [],
      state: [],
      storage: [],
      runtime: [],
      other: [],
    };
    for (const item of report.contextItems) {
      const key: GroupKey =
        item.group === 'request' ||
        item.group === 'state' ||
        item.group === 'storage' ||
        item.group === 'runtime'
          ? item.group
          : 'other';
      buckets[key].push(item);
    }
    return order
      .filter((key) => buckets[key].length > 0)
      .map((key) => ({
        key,
        label: getGroupLabel(key, lang),
        items: buckets[key],
      }));
  }, [report, lang]);

  if (!report) {
    return null;
  }

  const handleCopy = async () => {
    const text = formatDiagnosticReportText(report, lang, asyncStorage);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
        return;
      }
    } catch {
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (ok) {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      }
    } catch {
    }
  };

  const d = report.deviceInfo;
  const quotaValue = asyncStorage?.quotaSummary ?? (lang === 'zh' ? '检测中...' : lang === 'ja' ? '計測中...' : 'Probing...');
  const idbValue = asyncStorage?.indexedDbSummary ?? (lang === 'zh' ? '检测中...' : lang === 'ja' ? '計測中...' : 'Probing...');
  const ncKeysValue =
    asyncStorage?.nightcordBreakdown ?? (lang === 'zh' ? '检测中...' : lang === 'ja' ? '計測中...' : 'Probing...');

  const deviceEntries: { label: string; value: string }[] =
    lang === 'zh'
      ? [
          { label: '操作系统', value: d.os },
          { label: '浏览器引擎', value: d.browser },
          { label: '页面运行时长', value: d.uptime },
          { label: '布局视口', value: d.viewport },
          { label: '视觉视口 (VV)', value: d.visualViewport },
          { label: '浏览器外框', value: d.outerViewport },
          { label: '屏幕与缩放', value: `${d.screen} (${d.pixelRatio})` },
          { label: '可用屏幕 / 色深', value: d.availScreen },
          { label: '屏幕方向', value: d.orientation },
          { label: '硬件规格', value: d.hardware },
          { label: '输入与悬停', value: `${d.touchSupport} · ${d.pointerEnv}` },
          { label: '运行形态', value: d.displayMode },
          { label: '网络链路', value: `${d.online} (${d.connection})` },
          { label: '上下文与可见性', value: d.securityAndVisibility },
          { label: '浏览器能力', value: d.capabilities },
          { label: 'JS 堆内存', value: d.jsHeap },
          { label: 'LocalStorage 占用', value: d.storageSync },
          { label: '存储配额估算', value: quotaValue },
          { label: 'IndexedDB 实例', value: idbValue },
          { label: 'Nightcord 键值分布', value: ncKeysValue },
          { label: '界面 / 系统语言', value: `${d.uiLanguage} / ${d.browserLanguage}` },
          { label: '时区与偏移', value: `${d.timezone} (${d.utcOffset})` },
          { label: '页面 Origin', value: d.origin },
          { label: '当前路径', value: d.currentRoute },
          { label: '来源页面 (Referrer)', value: d.referrer },
        ]
      : lang === 'ja'
        ? [
            { label: 'OS / 端末', value: d.os },
            { label: 'ブラウザ', value: d.browser },
            { label: '稼働時間', value: d.uptime },
            { label: 'レイアウト幅・高', value: d.viewport },
            { label: 'VisualViewport', value: d.visualViewport },
            { label: 'ウィンドウ外寸', value: d.outerViewport },
            { label: '画面 / 倍率', value: `${d.screen} (${d.pixelRatio})` },
            { label: '有効領域 / 色深度', value: d.availScreen },
            { label: '画面の向き', value: d.orientation },
            { label: 'ハードウェア', value: d.hardware },
            { label: 'ポインタ / タッチ', value: `${d.touchSupport} · ${d.pointerEnv}` },
            { label: '表示モード', value: d.displayMode },
            { label: 'ネットワーク', value: `${d.online} (${d.connection})` },
            { label: 'セキュリティ / 可視', value: d.securityAndVisibility },
            { label: 'ブラウザ機能', value: d.capabilities },
            { label: 'JS ヒープメモリ', value: d.jsHeap },
            { label: 'LocalStorage 使用量', value: d.storageSync },
            { label: 'ストレージ使用枠', value: quotaValue },
            { label: 'IndexedDB DB', value: idbValue },
            { label: 'Nightcord キー内訳', value: ncKeysValue },
            { label: 'UI / 端末言語', value: `${d.uiLanguage} / ${d.browserLanguage}` },
            { label: 'タイムゾーン', value: `${d.timezone} (${d.utcOffset})` },
            { label: 'Origin', value: d.origin },
            { label: '現在のルート', value: d.currentRoute },
            { label: 'Referrer', value: d.referrer },
          ]
        : [
            { label: 'OS / Platform', value: d.os },
            { label: 'Browser Engine', value: d.browser },
            { label: 'Page Uptime', value: d.uptime },
            { label: 'Layout Viewport', value: d.viewport },
            { label: 'Visual Viewport', value: d.visualViewport },
            { label: 'Outer Window', value: d.outerViewport },
            { label: 'Screen / DPR', value: `${d.screen} (${d.pixelRatio})` },
            { label: 'Avail Screen / Depth', value: d.availScreen },
            { label: 'Orientation', value: d.orientation },
            { label: 'Hardware', value: d.hardware },
            { label: 'Touch / Pointer', value: `${d.touchSupport} · ${d.pointerEnv}` },
            { label: 'Display Mode', value: d.displayMode },
            { label: 'Network', value: `${d.online} (${d.connection})` },
            { label: 'Security & Visibility', value: d.securityAndVisibility },
            { label: 'Capabilities', value: d.capabilities },
            { label: 'JS Heap', value: d.jsHeap },
            { label: 'LocalStorage Sync', value: d.storageSync },
            { label: 'Storage Quota', value: quotaValue },
            { label: 'IndexedDB DBs', value: idbValue },
            { label: 'Nightcord Keys', value: ncKeysValue },
            { label: 'UI / Browser Locale', value: `${d.uiLanguage} / ${d.browserLanguage}` },
            { label: 'Timezone / Offset', value: `${d.timezone} (${d.utcOffset})` },
            { label: 'Origin', value: d.origin },
            { label: 'Current Route', value: d.currentRoute },
            { label: 'Referrer', value: d.referrer },
          ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.errorModalTitle}
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/72 p-2.5 sm:p-4"
    >
      <div
        data-testid="error-diagnostics-modal"
        onClick={(e) => e.stopPropagation()}
        className="nc-modal-enter flex max-h-[calc(var(--nc-app-height,100dvh)-20px)] w-full max-w-[780px] flex-col overflow-hidden rounded-[10px] border border-[#6B6483] bg-[#3E365B] shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
      >
        {/* Nightcord 顶栏（保留三色圆点，不使用叉号关闭按钮） */}
        <div className="flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-[#29203B] bg-[#3E365B] px-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#FE55A8]" aria-hidden="true" />
            <h2 className="truncate text-[14.5px] font-bold tracking-tight text-[#EFEBF5]">
              {t.errorModalTitle}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
            <span className="h-[10px] w-[10px] rounded-full bg-[#45DDFD]" />
            <span className="h-[10px] w-[10px] rounded-full bg-[#FFDD57]" />
            <span className="h-[10px] w-[10px] rounded-full bg-[#FE55A8]" />
          </div>
        </div>

        {/* 单行紧凑元数据摘要条（无胶囊边框，使用间隔符区分） */}
        <div className="shrink-0 border-b border-[#2C2946] bg-[#29203B] px-4 py-2 text-[11px] leading-[1.45] tabular-nums text-[#C5BED4] sm:px-5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 [overflow-wrap:anywhere]">
            <span className="font-semibold text-[#EFEBF5]">{report.title}</span>
            <span aria-hidden="true" className="text-[#6B6483]">·</span>
            <span className="font-mono text-[#FF9BC9]">
              {report.code ?? 'ERR'}
              {report.httpStatus && report.code !== `HTTP_${report.httpStatus}`
                ? ` · HTTP ${report.httpStatus}`
                : ''}
            </span>
            <span aria-hidden="true" className="text-[#6B6483]">·</span>
            <span className="font-mono text-[#DCD7E5]">{report.category}</span>
            <span aria-hidden="true" className="text-[#6B6483]">·</span>
            <span className="font-mono text-[#B8B0C8]">{report.occurredAt}</span>
            <span aria-hidden="true" className="text-[#6B6483]">·</span>
            <span className="font-mono text-[#45DDFD]">Uptime {d.uptime}</span>
          </div>
        </div>

        {/* 截图提示条 */}
        <div
          data-testid="error-screenshot-hint"
          className="shrink-0 border-b border-[#2C2946] bg-[#51476A] px-4 py-2 text-[11.5px] font-medium leading-[1.45] text-[#EFEBF5] sm:px-5"
        >
          {t.errorScreenshotHint}
        </div>

        {/* 高密度扁平分割线诊断主区 */}
        <div className="nc-scroll flex-1 divide-y divide-[#2C2946] overflow-y-auto bg-[#29203B]">
          {/* 01. 原因分析与排查步骤 */}
          <section className="px-4 py-3.5 sm:px-5">
            <h3 className="text-[12px] font-bold tracking-wide text-[#EFEBF5]">
              01. {t.errorSummaryHeading}
            </h3>
            <p className="mt-1.5 text-[13px] font-semibold leading-[1.5] text-[#FF9BC9] [overflow-wrap:anywhere]">
              {report.summary}
            </p>
            {report.detail && report.detail !== report.summary && (
              <p className="mt-1 text-[12px] leading-[1.55] text-[#DCD7E5] [overflow-wrap:anywhere]">
                {report.detail}
              </p>
            )}

            {report.suggestions.length > 0 && (
              <div className="mt-3 border-t border-[#2C2946] pt-2.5">
                <div className="text-[11.5px] font-semibold text-[#45DDFD]">
                  {t.errorSuggestionsHeading}
                </div>
                <ol className="mt-1.5 space-y-1 text-[12px] leading-[1.5] text-[#DCD7E5]">
                  {report.suggestions.map((tip, idx) => (
                    <li key={tip} className="flex items-baseline gap-2">
                      <span className="w-4 shrink-0 font-mono text-[11px] tabular-nums text-[#45DDFD]">
                        {idx + 1}.
                      </span>
                      <span className="[overflow-wrap:anywhere]">{tip}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </section>

          {/* 02. 发生过程、分组上下文快照与 12 步操作时间线 */}
          <section className="space-y-3 px-4 py-3.5 sm:px-5">
            <div>
              <h3 className="text-[12px] font-bold tracking-wide text-[#EFEBF5]">
                02. {t.errorWhatHappenedHeading}
              </h3>
              <p className="mt-1 text-[12px] leading-[1.55] text-[#DCD7E5] [overflow-wrap:anywhere]">
                {report.whatHappened}
              </p>
            </div>

            {groupedContext.map((grp) => (
              <div key={grp.key} className="border-t border-[#2C2946] pt-2.5">
                <div className="mb-1.5 text-[11px] font-semibold text-[#B8B0C8]">
                  {grp.label}
                </div>
                <dl className="grid grid-cols-1 gap-x-5 gap-y-1.5 sm:grid-cols-2">
                  {grp.items.map((item, idx) => (
                    <div
                      key={`${grp.key}-${idx}-${item.label}`}
                      className="min-w-0 border-b border-[#2C2946]/60 pb-1 last:border-b-0 sm:border-b-0 sm:pb-0"
                    >
                      <dt className="text-[10.5px] text-[#A89FC0]">{item.label}</dt>
                      <dd className="mt-0.5 font-mono text-[11px] tabular-nums leading-[1.4] text-[#EFEBF5] [overflow-wrap:anywhere]">
                        {item.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}

            {report.recentActions.length > 0 && (
              <div className="border-t border-[#2C2946] pt-2.5">
                <div className="mb-1.5 text-[11px] font-semibold text-[#B8B0C8]">
                  {t.errorRecentActionsHeading} ({report.recentActions.length})
                </div>
                <ol className="space-y-0.5 font-mono text-[11px] tabular-nums leading-[1.45] text-[#DCD7E5]">
                  {report.recentActions.map((act, idx) => (
                    <li key={`${idx}-${act}`} className="flex items-baseline gap-2">
                      <span className="w-5 shrink-0 text-right text-[#6B6483]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="[overflow-wrap:anywhere]">{act}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </section>

          {/* 03. 设备、视口、硬件、网络与本地存储全量指标 */}
          <section className="px-4 py-3.5 sm:px-5">
            <h3 className="text-[12px] font-bold tracking-wide text-[#EFEBF5]">
              03. {t.errorDeviceHeading}
            </h3>
            <dl className="mt-2 grid grid-cols-1 gap-x-5 gap-y-2 sm:grid-cols-2 md:grid-cols-3">
              {deviceEntries.map((entry) => (
                <div key={entry.label} className="min-w-0">
                  <dt className="text-[10.5px] text-[#A89FC0]">{entry.label}</dt>
                  <dd className="mt-0.5 font-mono text-[11px] tabular-nums leading-[1.4] text-[#EFEBF5] [overflow-wrap:anywhere]">
                    {entry.value}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 border-t border-[#2C2946] pt-2">
              <div className="text-[10.5px] text-[#A89FC0]">User-Agent</div>
              <div className="mt-0.5 break-all font-mono text-[10.5px] leading-[1.45] text-[#B8B0C8]">
                {d.userAgent}
              </div>
            </div>
          </section>

          {/* 04. 原始响应头、状态与完整堆栈 */}
          <section className="px-4 py-3.5 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[12px] font-bold tracking-wide text-[#EFEBF5]">
                04. {t.errorTechnicalHeading}
              </h3>
              <span className="font-mono text-[11px] tabular-nums text-[#B8B0C8]">
                {report.category}
                {report.httpStatus ? ` / HTTP ${report.httpStatus}` : ''}
              </span>
            </div>
            <pre className="nc-scroll nc-selectable-text mt-2 max-h-[180px] overflow-auto whitespace-pre-wrap break-all rounded-[6px] border border-[#2C2946] bg-[#1F1830] p-3 font-mono text-[11px] leading-[1.45] text-[#E2DCEB]">
              {report.technicalMessage || '(none)'}
            </pre>
          </section>
        </div>

        {/* 底部操作栏 */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#29203B] bg-[#3E365B] px-4 py-3 sm:px-5">
          <button
            type="button"
            data-action="error-copy-report"
            onClick={handleCopy}
            className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#51476A] px-3.5 py-2 text-[12px] font-medium whitespace-nowrap text-[#EFEBF5] transition-colors hover:border-[#45DDFD]/70 hover:bg-[#6B6483] hover:text-white"
          >
            {copied ? t.errorCopiedReportToast : t.errorCopyReportBtn}
          </button>
          <button
            type="button"
            data-action="error-modal-close"
            onClick={onClose}
            className="ml-auto cursor-pointer rounded-[6px] border border-[#7D7694] bg-[#51476A] px-4 py-2 text-[12.5px] font-bold whitespace-nowrap text-white transition-colors hover:bg-[#6B6483]"
          >
            {t.closeModal}
          </button>
        </div>
      </div>
    </div>
  );
}
