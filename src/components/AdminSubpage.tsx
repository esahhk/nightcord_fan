import { useCallback, useEffect, useState } from 'react';
import type { ErrorDiagnosticReport, UiLanguage } from '../types/nightcord';
import { NIGHTCORD_CHANGELOG, parseAnalyticsCountResponse } from '../utils/analyticsCount';
import {
  analyzeAdminCountError,
  createErrorDiagnosticReport,
} from '../utils/errorDiagnostics';
import { getUiText } from '../utils/i18n';
import { ErrorDiagnosticsModal } from './ErrorDiagnosticsModal';
import { WorkChannelIcon } from './NightcordArt';

interface AdminSubpageProps {
  lang: UiLanguage;
  onSelectLanguage: (lang: UiLanguage) => void;
}

interface AdminLocaleCopy {
  channelTitle: string;
  sidebarTitle: string;
  sectionNav: string;
  navOverview: string;
  sectionDataset: string;
  visitsLabel: string;
  visitsLoading: string;
  visitsUnavailable: string;
  refreshBtn: string;
  changelogTitle: string;
  latestTag: string;
}

const ADMIN_COPY: Record<UiLanguage, AdminLocaleCopy> = {
  zh: {
    channelTitle: '访问统计与更新日志',
    sidebarTitle: '管理面板',
    sectionNav: '频道',
    navOverview: '数据概览',
    sectionDataset: '数据源',
    visitsLabel: '总访问次数',
    visitsLoading: '正在查询...',
    visitsUnavailable: '暂不可用',
    refreshBtn: '刷新',
    changelogTitle: '更新日志',
    latestTag: '最新',
  },
  ja: {
    channelTitle: 'アクセス統計・更新履歴',
    sidebarTitle: '管理パネル',
    sectionNav: 'チャンネル',
    navOverview: '概要',
    sectionDataset: 'データソース',
    visitsLabel: '総アクセス数',
    visitsLoading: '取得中...',
    visitsUnavailable: '取得不可',
    refreshBtn: '更新',
    changelogTitle: '更新履歴',
    latestTag: '最新',
  },
  en: {
    channelTitle: 'Analytics & Changelog',
    sidebarTitle: 'Admin Panel',
    sectionNav: 'Channels',
    navOverview: 'Overview',
    sectionDataset: 'Dataset',
    visitsLabel: 'Total Visits',
    visitsLoading: 'Loading...',
    visitsUnavailable: 'Unavailable',
    refreshBtn: 'Refresh',
    changelogTitle: 'Changelog',
    latestTag: 'Latest',
  },
};

export function AdminSubpage({ lang, onSelectLanguage }: AdminSubpageProps) {
  const copy = ADMIN_COPY[lang];
  const t = getUiText(lang);
  const [visitCount, setVisitCount] = useState<number | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorCode, setErrorCode] = useState('');
  const [errorSummary, setErrorSummary] = useState('');
  const [errorReport, setErrorReport] = useState<ErrorDiagnosticReport | null>(null);
  const [errorModalOpen, setErrorModalOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const loadCount = useCallback(
    async (signal?: AbortSignal) => {
      setStatus('loading');
      setErrorCode('');
      setErrorSummary('');
      setErrorReport(null);
      let httpStatus: number | undefined;
      let statusText = '';
      let contentType = '';
      let apiDetail = '';
      let latencyMs = 0;
      const responseHeaders: Record<string, string> = {};
      const startedAt = Date.now();
      try {
        const response = await fetch('/api/count', {
          method: 'GET',
          cache: 'no-store',
          headers: {
            Accept: 'application/json',
          },
          signal,
        });
        latencyMs = Math.max(1, Date.now() - startedAt);
        httpStatus = response.status;
        statusText = response.statusText || '';
        contentType = response.headers.get('content-type') ?? '';
        for (const h of ['cf-ray', 'server', 'date', 'cache-control', 'content-type']) {
          const v = response.headers.get(h);
          if (v && v.trim()) {
            responseHeaders[h] = v.trim();
          }
        }
        if (!contentType.toLowerCase().includes('application/json')) {
          throw new Error(response.ok ? 'NON_JSON' : `HTTP_${response.status}`);
        }
        const payload: unknown = await response.json();
        if (!response.ok) {
          const obj = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
          const apiError =
            obj && typeof obj.error === 'string' && obj.error ? obj.error : `HTTP_${response.status}`;
          if (obj && typeof obj.detail === 'string') {
            apiDetail = obj.detail;
          }
          throw new Error(apiError);
        }
        const parsed = parseAnalyticsCountResponse(payload);
        if (parsed === null) {
          throw new Error('INVALID_COUNT');
        }
        setVisitCount(parsed);
        setStatus('ready');
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (!latencyMs) {
          latencyMs = Math.max(1, Date.now() - startedAt);
        }
        const rawMsg = err instanceof Error && err.message ? err.message : 'ERROR';
        const analysis = analyzeAdminCountError({
          code: rawMsg,
          httpStatus,
          apiDetail,
          contentType,
          rawMessage: err instanceof Error ? `${err.name}: ${err.message}` : String(err),
          lang,
        });
        setErrorCode(analysis.code);
        setErrorSummary(analysis.summary);
        const headerBlock = Object.keys(responseHeaders).length
          ? `[Response Headers]\n${Object.entries(responseHeaders)
              .map(([k, v]) => `${k}: ${v}`)
              .join('\n')}`
          : '';
        setErrorReport(
          createErrorDiagnosticReport({
            category: analysis.category,
            title: `${copy.channelTitle} (/api/count)`,
            summary: analysis.summary,
            detail: analysis.detail,
            technicalMessage: [
              rawMsg,
              apiDetail ? `Detail: ${apiDetail}` : '',
              headerBlock,
            ]
              .filter(Boolean)
              .join('\n\n'),
            whatHappened:
              lang === 'zh'
                ? '在 /admin 请求 GET /api/count 查询 Cloudflare Analytics Engine 访问统计失败。'
                : lang === 'ja'
                  ? '/admin で GET /api/count からアクセス統計を取得中に失敗しました。'
                  : 'GET /api/count on /admin failed querying Cloudflare Analytics Engine.',
            uiLanguage: lang,
            code: analysis.code,
            httpStatus: analysis.httpStatus,
            contextItems: [
              { label: 'Method', value: 'GET', group: 'request' },
              { label: 'Endpoint', value: '/api/count', group: 'request' },
              { label: 'Dataset', value: 'ANALYTICS -> site_hits', group: 'request' },
              ...(httpStatus ? [{ label: 'HTTP Status', value: String(httpStatus), group: 'request' as const }] : []),
              ...(statusText ? [{ label: 'StatusText', value: statusText, group: 'request' as const }] : []),
              ...(contentType ? [{ label: 'Content-Type', value: contentType, group: 'request' as const }] : []),
              { label: 'Latency', value: `${latencyMs}ms`, group: 'request' },
              ...(responseHeaders['cf-ray'] ? [{ label: 'CF-Ray', value: responseHeaders['cf-ray'], group: 'request' as const }] : []),
              ...(responseHeaders.server ? [{ label: 'Server', value: responseHeaders.server, group: 'request' as const }] : []),
            ],
            recentActions: ['Open /admin overview', `GET /api/count (${latencyMs}ms)`],
            suggestions: analysis.suggestions,
          })
        );
        setStatus('error');
      }
    },
    [copy.channelTitle, lang]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadCount(controller.signal);
    return () => controller.abort();
  }, [loadCount]);

  return (
    <div
      data-testid="admin-subpage"
      className="flex h-dvh w-full flex-col overflow-hidden bg-[#51476A] text-[#EFEBF5] shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
    >
      <div className="flex h-[28px] min-h-[28px] w-full shrink-0 select-none items-center justify-end border-b border-[#29203B] bg-[#3E365B] px-3.5">
        <div className="flex items-center gap-2">
          <span className="h-[11px] w-[11px] rounded-full bg-[#45DDFD]" />
          <span className="h-[11px] w-[11px] rounded-full bg-[#FFDD57]" />
          <span className="h-[11px] w-[11px] rounded-full bg-[#FE55A8]" />
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1">
        {mobileSidebarOpen && (
          <div
            onClick={() => setMobileSidebarOpen(false)}
            className="fixed inset-0 top-[28px] z-20 bg-black/50 md:hidden"
          />
        )}

        <aside
          className={`fixed bottom-0 left-0 top-[28px] z-30 flex w-[228px] shrink-0 flex-col border-r border-[#2C2946] bg-[#3E365B] transition-transform duration-200 md:static md:translate-x-0 ${
            mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-[#2C2946] px-4">
            <span className="truncate text-[13.5px] font-medium text-[#EAE6F1]">
              25時、ナイトコードで。
            </span>
            <span className="font-mono text-[10px] font-semibold tracking-wider text-[#B8B0C8]">
              ADMIN
            </span>
          </div>

          <div className="flex flex-1 flex-col overflow-y-auto pt-3">
            <div className="mb-1.5 px-3.5 text-[11px] font-medium text-[#B8B0C8]">
              {copy.sectionNav}
            </div>
            <div className="px-2.5">
              <div className="flex h-[34px] items-center gap-2.5 rounded-[6px] bg-[#51476A] px-2.5 text-[13.5px] font-medium text-white">
                <WorkChannelIcon size={17} />
                <span className="truncate">{copy.navOverview}</span>
              </div>
            </div>

            <div className="mt-5 mb-1.5 px-3.5 text-[11px] font-medium text-[#B8B0C8]">
              {copy.sectionDataset}
            </div>
            <div className="mx-1.5 flex h-[36px] items-center justify-between px-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="relative h-[22px] w-[22px] shrink-0 rounded-full bg-[#6B6483]">
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#3E365B] ${
                      status === 'error' ? 'bg-[#FE55A8]' : 'bg-[#55D8C1]'
                    }`}
                  />
                </span>
                <span className="truncate font-mono text-[12px] font-medium text-[#DCD7E5]">
                  site_hits
                </span>
              </div>
              <span className="font-mono text-[10.5px] text-[#B8B0C8]">AE</span>
            </div>
          </div>

          <div className="border-t border-[#2C2946] p-3">
            <div className="grid grid-cols-3 gap-0.5 rounded-[7px] border border-[#2C2946] bg-[#29203B] p-0.5">
              <button
                type="button"
                data-action="admin-lang-zh"
                onClick={() => onSelectLanguage('zh')}
                className={`cursor-pointer rounded-[5px] py-1 text-[11px] font-medium transition-colors ${
                  lang === 'zh' ? 'bg-[#6B6483] text-white' : 'text-[#B8B0C8] hover:text-white'
                }`}
              >
                中文
              </button>
              <button
                type="button"
                data-action="admin-lang-ja"
                onClick={() => onSelectLanguage('ja')}
                className={`cursor-pointer rounded-[5px] py-1 text-[11px] font-medium transition-colors ${
                  lang === 'ja' ? 'bg-[#6B6483] text-white' : 'text-[#B8B0C8] hover:text-white'
                }`}
              >
                日本語
              </button>
              <button
                type="button"
                data-action="admin-lang-en"
                onClick={() => onSelectLanguage('en')}
                className={`cursor-pointer rounded-[5px] py-1 text-[11px] font-medium transition-colors ${
                  lang === 'en' ? 'bg-[#6B6483] text-white' : 'text-[#B8B0C8] hover:text-white'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </aside>

        <main className="flex min-w-0 flex-1 flex-col bg-[#51476A]">
          <header className="flex h-[52px] shrink-0 items-center justify-between border-b border-[#2C2946] px-4 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                aria-label={copy.sidebarTitle}
                onClick={() => setMobileSidebarOpen((prev) => !prev)}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[#DCD7E5] hover:bg-[#5E547A] md:hidden"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M2.5 4H13.5M2.5 8H13.5M2.5 12H13.5"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
              <WorkChannelIcon size={20} />
              <h1 className="truncate text-[14.5px] font-bold text-[#EFEBF5] sm:text-[15px]">
                {copy.channelTitle}
              </h1>
            </div>

            <button
              type="button"
              data-action="admin-refresh-count"
              onClick={() => void loadCount()}
              disabled={status === 'loading'}
              className="shrink-0 cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-3 py-1.5 text-[12px] font-medium text-[#EFEBF5] transition-colors hover:border-[#45DDFD]/60 hover:bg-[#463D65] disabled:cursor-not-allowed disabled:opacity-55"
            >
              {copy.refreshBtn}
            </button>
          </header>

          <div className="nc-scroll flex-1 px-4 py-5 sm:px-7 sm:py-6">
            <div className="mx-auto flex w-full max-w-[820px] min-w-0 flex-col gap-5">
              <section
                aria-label={copy.visitsLabel}
                className="flex flex-wrap items-end justify-between gap-4 rounded-[8px] border border-[#6B6483] bg-[#3E365B] px-5 py-4"
              >
                <div className="min-w-0">
                  <div className="text-[12px] font-medium text-[#B8B0C8]">{copy.visitsLabel}</div>
                  <div
                    data-testid="admin-visit-count"
                    className="mt-1.5 font-mono text-[32px] leading-none font-bold tracking-tight tabular-nums text-[#EFEBF5] sm:text-[38px]"
                  >
                    {status === 'ready' && visitCount !== null
                      ? visitCount.toLocaleString()
                      : status === 'loading'
                        ? '...'
                        : '--'}
                  </div>
                </div>
                <div className="flex max-w-full flex-col items-start gap-1.5 sm:items-end">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11.5px] text-[#B8B0C8]">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        status === 'ready'
                          ? 'bg-[#55D8C1]'
                          : status === 'loading'
                            ? 'bg-[#FFDD57]'
                            : 'bg-[#FE55A8]'
                      }`}
                    />
                    <span className="[overflow-wrap:anywhere]">
                      {status === 'ready'
                        ? '/api/count'
                        : status === 'loading'
                          ? copy.visitsLoading
                          : errorCode
                            ? `${copy.visitsUnavailable} (${errorCode})`
                            : copy.visitsUnavailable}
                    </span>
                    {status === 'error' && errorReport && (
                      <button
                        type="button"
                        data-action="admin-error-details"
                        onClick={() => setErrorModalOpen(true)}
                        className="cursor-pointer rounded-[5px] border border-[#FE55A8]/70 bg-[#51476A] px-2.5 py-0.5 font-sans text-[11px] font-semibold text-[#FF9BC9] transition-colors hover:bg-[#6B6483] hover:text-white"
                      >
                        {t.errorDetailsBtn}
                      </button>
                    )}
                  </div>
                  {status === 'error' && errorSummary && (
                    <div className="max-w-[520px] text-left text-[11.5px] leading-[1.45] text-[#FF9BC9] [overflow-wrap:anywhere] sm:text-right">
                      {errorSummary}
                    </div>
                  )}
                </div>
              </section>

              <section aria-label={copy.changelogTitle} className="flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <h2 className="text-[13px] font-bold text-[#DCD7E5]">{copy.changelogTitle}</h2>
                  <div className="h-px flex-1 bg-[#6B6483]" />
                </div>

                <div className="flex flex-col gap-3">
                  {NIGHTCORD_CHANGELOG.map((entry, idx) => {
                    const localized = entry.locales[lang];
                    return (
                      <article
                        key={entry.version}
                        className="rounded-[8px] border border-[#6B6483] bg-[#3E365B] px-4 py-3.5 sm:px-5"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div className="flex min-w-0 items-baseline gap-2.5">
                            <span
                              className="font-mono text-[12.5px] font-bold"
                              style={{ color: entry.accent }}
                            >
                              {entry.version}
                            </span>
                            <h3 className="text-[13.5px] font-bold text-[#EFEBF5]">
                              {localized.title}
                            </h3>
                            {idx === 0 && (
                              <span className="font-mono text-[10.5px] font-medium text-[#45DDFD]">
                                {copy.latestTag}
                              </span>
                            )}
                          </div>
                          <time className="font-mono text-[11px] tabular-nums text-[#B8B0C8]">
                            {entry.date}
                          </time>
                        </div>

                        <ul className="mt-2.5 flex flex-col gap-1.5">
                          {localized.items.map((item) => (
                            <li
                              key={item}
                              className="flex items-start gap-2 text-[12.5px] leading-[1.55] text-[#E2DCEB]"
                            >
                              <span
                                className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: entry.accent }}
                              />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </article>
                    );
                  })}
                </div>
              </section>
            </div>
          </div>
        </main>
      </div>

      <ErrorDiagnosticsModal
        report={errorModalOpen ? errorReport : null}
        lang={lang}
        onClose={() => setErrorModalOpen(false)}
      />
    </div>
  );
}
