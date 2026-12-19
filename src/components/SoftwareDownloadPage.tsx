import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ErrorDiagnosticReport, UiLanguage } from '../types/nightcord';
import { createErrorDiagnosticReport } from '../utils/errorDiagnostics';
import { getUiText } from '../utils/i18n';
import {
  buildPlatformDownloadGroups,
  detectUserPlatform,
  formatBinarySize,
  formatReleaseDateLabel,
  loadSyncedSoftwareData,
  resolveAssetDownloadUrls,
  resolveReleaseNotes,
  type DownloadSourceMode,
  type LoadedSoftwareData,
  type SoftwarePlatformId,
} from '../utils/softwareDownloads';
import { WorkChannelIcon } from './NightcordArt';

interface SoftwareDownloadPageProps {
  lang: UiLanguage;
  recentActions?: string[];
  onSelectLanguage: (lang: UiLanguage) => void;
  onBack: () => void;
  onNotify: (text: string) => void;
  onError?: (text: string, report: ErrorDiagnosticReport) => void;
  onInspectErrorReport?: (report: ErrorDiagnosticReport) => void;
}

function PlatformGlyph({ platform }: { platform: SoftwarePlatformId }) {
  if (platform === 'android') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M7.5 10.5C7.5 8 9.5 6.2 12 6.2C14.5 6.2 16.5 8 16.5 10.5V16.5C16.5 17.6 15.6 18.5 14.5 18.5H9.5C8.4 18.5 7.5 17.6 7.5 16.5V10.5Z"
          stroke="currentColor"
          strokeWidth="1.7"
        />
        <path d="M9 5.5L7.6 3.5M15 5.5L16.4 3.5M7.5 11H16.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    );
  }
  if (platform === 'windows') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M4 5.5L11 4.5V11.2H4V5.5ZM12.6 4.3L20 3.3V11.2H12.6V4.3ZM4 12.8H11V19.5L4 18.5V12.8ZM12.6 12.8H20V20.7L12.6 19.7V12.8Z"
          fill="currentColor"
        />
      </svg>
    );
  }
  if (platform === 'macos') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3.5" y="4.5" width="17" height="12" rx="2" stroke="currentColor" strokeWidth="1.7" />
        <path d="M9.5 19.5H14.5M12 16.5V19.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    );
  }
  if (platform === 'linux') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4" y="4.5" width="16" height="15" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
        <path d="M8 9.5L11 12L8 14.5M12.5 14.5H16" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="6.5" y="3" width="11" height="18" rx="2.2" stroke="currentColor" strokeWidth="1.7" />
      <path d="M10.5 17.8H13.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

export function SoftwareDownloadPage({
  lang,
  recentActions = [],
  onSelectLanguage,
  onBack,
  onNotify,
  onError,
  onInspectErrorReport,
}: SoftwareDownloadPageProps) {
  const t = getUiText(lang);
  const [data, setData] = useState<LoadedSoftwareData | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lastErrorReport, setLastErrorReport] = useState<ErrorDiagnosticReport | null>(null);
  const [copiedSha, setCopiedSha] = useState<string | null>(null);
  const [downloadSource, setDownloadSource] = useState<DownloadSourceMode>('primary');

  const detectedPlatform = useMemo<SoftwarePlatformId | 'unknown'>(() => {
    if (typeof navigator === 'undefined') {
      return 'unknown';
    }
    const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
    return detectUserPlatform({
      userAgent: navigator.userAgent,
      platform: navigator.platform,
      maxTouchPoints: navigator.maxTouchPoints,
      userAgentDataPlatform: nav.userAgentData?.platform,
    });
  }, []);

  const getPlatformLabel = useCallback(
    (platform: SoftwarePlatformId | 'unknown'): string => {
      if (platform === 'android') return t.downloadsPlatformAndroid;
      if (platform === 'windows') return t.downloadsPlatformWindows;
      if (platform === 'macos') return t.downloadsPlatformMacos;
      if (platform === 'linux') return t.downloadsPlatformLinux;
      if (platform === 'ios') return t.downloadsPlatformIos;
      return t.downloadsPlatformUnknown;
    },
    [t]
  );

  const latestContextRef = useRef({
    lang,
    recentActions,
    onError,
    loadErrorTitle: t.downloadsLoadErrorTitle,
  });
  latestContextRef.current = {
    lang,
    recentActions,
    onError,
    loadErrorTitle: t.downloadsLoadErrorTitle,
  };

  const fetchReleases = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setLastErrorReport(null);
    try {
      const loaded = await loadSyncedSoftwareData();
      setData(loaded);
      const firstVersion =
        loaded.catalog.latestVersion || loaded.catalog.releases[0]?.version || '';
      setSelectedVersion((prev) => {
        if (prev && loaded.catalog.releases.some((r) => r.version === prev)) {
          return prev;
        }
        return firstVersion;
      });
    } catch (err) {
      const ctx = latestContextRef.current;
      const msg = err instanceof Error ? err.message : String(err);
      const report = createErrorDiagnosticReport({
        category: 'network',
        title: ctx.loadErrorTitle,
        summary: msg,
        detail: msg,
        technicalMessage: msg,
        whatHappened: 'Failed fetching /app/version.json or /app/releases/catalog.json',
        uiLanguage: ctx.lang,
        code: 'SOFTWARE_CATALOG_LOAD_FAILED',
        recentActions: ctx.recentActions,
      });
      setLoadError(msg);
      setLastErrorReport(report);
      ctx.onError?.(ctx.loadErrorTitle, report);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchReleases();
  }, [fetchReleases]);

  const activeRelease = useMemo(() => {
    if (!data || data.catalog.releases.length === 0) {
      return null;
    }
    return (
      data.catalog.releases.find((r) => r.version === selectedVersion) ||
      data.catalog.releases[0]
    );
  }, [data, selectedVersion]);

  const platformGroups = useMemo(() => {
    if (!activeRelease) {
      return [];
    }
    const isLatest =
      !data?.catalog.latestVersion || activeRelease.version === data.catalog.latestVersion;
    return buildPlatformDownloadGroups(
      activeRelease,
      detectedPlatform,
      isLatest ? data?.latestManifest ?? null : null
    );
  }, [activeRelease, data, detectedPlatform]);

  const primaryApkAsset = useMemo(() => {
    const androidGroup = platformGroups.find((g) => g.platform === 'android');
    if (!androidGroup) return null;
    return (
      androidGroup.assets.find((a) => a.format.toUpperCase() === 'APK') ||
      androidGroup.assets[0] ||
      null
    );
  }, [platformGroups]);

  const primaryApkUrls = useMemo(() => {
    if (!activeRelease || !primaryApkAsset) {
      return null;
    }
    const isLatest =
      !data?.catalog.latestVersion || activeRelease.version === data.catalog.latestVersion;
    return resolveAssetDownloadUrls(
      activeRelease,
      primaryApkAsset,
      data?.catalog.sourceRepo,
      isLatest ? data?.latestManifest ?? null : null
    );
  }, [activeRelease, data, primaryApkAsset]);

  const releaseNotesText = useMemo(() => {
    if (!activeRelease) {
      return '';
    }
    const isLatest =
      !data?.catalog.latestVersion || activeRelease.version === data.catalog.latestVersion;
    return resolveReleaseNotes(activeRelease, isLatest ? data?.latestManifest ?? null : null);
  }, [activeRelease, data]);

  const handleCopySha256 = async (sha: string) => {
    if (!sha) return;
    try {
      await navigator.clipboard.writeText(sha);
      setCopiedSha(sha);
      onNotify(t.downloadsCopiedSha256Toast);
      window.setTimeout(() => {
        setCopiedSha((prev) => (prev === sha ? null : prev));
      }, 1800);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = sha;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopiedSha(sha);
        onNotify(t.downloadsCopiedSha256Toast);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  return (
    <div
      data-testid="software-downloads-page"
      className="flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-[#51476A] text-[#EFEBF5]"
    >
      <header className="flex min-h-[52px] shrink-0 items-center justify-between gap-3 border-b border-[#2C2946] bg-[#3E365B] px-3 py-2 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            data-action="downloads-back"
            onClick={onBack}
            className="flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-[7px] border border-[#6B6483] bg-[#51476A] px-2.5 py-1.5 text-[12px] font-medium text-[#EFEBF5] transition-colors hover:border-[#45DDFD]/60 hover:bg-[#5E547A]"
          >
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M10 3.5L5.5 8L10 12.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="sm:hidden">{t.back}</span>
            <span className="hidden sm:inline">{t.templateBackBtn}</span>
          </button>
          <div className="flex min-w-0 items-center gap-2">
            <WorkChannelIcon size={17} />
            <span className="whitespace-nowrap text-[14px] font-bold text-white sm:hidden">
              Nightcord
            </span>
            <span className="hidden truncate text-[15.5px] font-bold text-white sm:inline">
              {t.downloadsPageTitle}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="grid grid-cols-3 gap-0.5 rounded-[7px] border border-[#2C2946] bg-[#29203B] p-0.5">
            <button
              type="button"
              data-action="downloads-lang-zh"
              onClick={() => onSelectLanguage('zh')}
              className={`cursor-pointer whitespace-nowrap rounded-[5px] px-2 py-1 text-[11px] font-medium transition-colors ${
                lang === 'zh' ? 'bg-[#6B6483] text-white' : 'text-[#B8B0C8] hover:text-white'
              }`}
            >
              中文
            </button>
            <button
              type="button"
              data-action="downloads-lang-ja"
              onClick={() => onSelectLanguage('ja')}
              className={`cursor-pointer whitespace-nowrap rounded-[5px] px-2 py-1 text-[11px] font-medium transition-colors ${
                lang === 'ja' ? 'bg-[#6B6483] text-white' : 'text-[#B8B0C8] hover:text-white'
              }`}
            >
              日本語
            </button>
            <button
              type="button"
              data-action="downloads-lang-en"
              onClick={() => onSelectLanguage('en')}
              className={`cursor-pointer whitespace-nowrap rounded-[5px] px-2 py-1 text-[11px] font-medium transition-colors ${
                lang === 'en' ? 'bg-[#6B6483] text-white' : 'text-[#B8B0C8] hover:text-white'
              }`}
            >
              EN
            </button>
          </div>
          <a
            href="https://github.com/esahhk/nightcord-software/releases"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden whitespace-nowrap rounded-[7px] border border-[#6B6483] bg-[#51476A] px-2.5 py-1.5 text-[12px] font-medium text-[#DCD7E5] transition-colors hover:bg-[#5E547A] hover:text-white sm:inline-flex"
          >
            GitHub
          </a>
        </div>
      </header>

      <main className="nc-scroll flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto flex w-full max-w-[1040px] min-w-0 flex-col gap-6">
          {loading ? (
            <section
              data-testid="downloads-loading"
              className="rounded-[12px] border border-[#6B6483] bg-[#3E365B] p-6"
            >
              <p className="text-[13.5px] font-medium text-[#D8D2E3]">{t.downloadsLoadingLabel}</p>
              <div className="mt-4 space-y-3">
                <div className="h-14 rounded-[8px] bg-[#322B4A]" />
                <div className="h-14 rounded-[8px] bg-[#322B4A]" />
                <div className="h-14 rounded-[8px] bg-[#322B4A]" />
              </div>
            </section>
          ) : loadError || !data || !activeRelease ? (
            <section
              data-testid="downloads-error"
              className="rounded-[12px] border border-[#FE55A8]/60 bg-[#3E365B] p-6"
            >
              <h2 className="text-[16px] font-bold text-white">{t.downloadsLoadErrorTitle}</h2>
              <p className="mt-2 text-[13px] text-[#FFD8EC]">{loadError || 'No synced release data available.'}</p>
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  data-action="downloads-retry"
                  onClick={() => void fetchReleases()}
                  className="cursor-pointer whitespace-nowrap rounded-[7px] bg-[#45DDFD] px-4 py-2 text-[12.5px] font-bold text-[#29203B] transition-colors hover:brightness-110"
                >
                  {t.downloadsRetryBtn}
                </button>
                {lastErrorReport && onInspectErrorReport && (
                  <button
                    type="button"
                    data-action="downloads-error-details"
                    onClick={() => onInspectErrorReport(lastErrorReport)}
                    className="cursor-pointer whitespace-nowrap rounded-[7px] border border-[#FE55A8]/60 bg-[#29203B] px-3.5 py-2 text-[12.5px] font-semibold text-[#FFD8EC] transition-colors hover:border-[#FE55A8] hover:text-white"
                  >
                    {t.errorDetailsBtn}
                  </button>
                )}
              </div>
            </section>
          ) : (
            <>
              <section className="rounded-[12px] border border-[#6B6483] bg-[#3E365B] p-5 sm:p-6">
                <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] font-medium text-[#B8B0C8]">
                      <span className="whitespace-nowrap tabular-nums">{activeRelease.tagName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="whitespace-nowrap tabular-nums">
                        {t.downloadsPublishedAtLabel} {formatReleaseDateLabel(activeRelease.publishedAt, lang)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="whitespace-nowrap">
                        {t.downloadsDetectedDevice(getPlatformLabel(detectedPlatform))}
                      </span>
                    </div>
                    <h1 className="mt-2 text-[22px] font-bold tracking-[-0.01em] text-white sm:text-[26px]">
                      {activeRelease.name}
                    </h1>
                    <p className="mt-1.5 max-w-[68ch] text-[13.5px] leading-[1.6] text-[#DCD7E5]">
                      {t.downloadsPageSubtitle}
                    </p>
                    <p className="mt-1 text-[12px] text-[#A8A0B9]">{t.downloadsApkPriorityNote}</p>
                  </div>

                  {primaryApkAsset && primaryApkUrls && (
                    <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
                      <a
                        href={
                          downloadSource === 'github'
                            ? primaryApkUrls.githubUrl
                            : primaryApkUrls.primaryUrl
                        }
                        download={primaryApkAsset.name}
                        rel="noopener noreferrer"
                        data-action="downloads-hero-apk"
                        data-source={downloadSource}
                        className="inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-[8px] bg-[#45DDFD] px-5 py-2.5 text-[13px] font-bold text-[#29203B] transition-colors hover:brightness-110"
                      >
                        <span>
                          {t.downloadsBtnLabel} APK ({formatBinarySize(primaryApkAsset.size)})
                        </span>
                      </a>
                      <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-[11.5px]">
                        <button
                          type="button"
                          data-action="downloads-toggle-backup"
                          onClick={() =>
                            setDownloadSource((prev) => (prev === 'primary' ? 'github' : 'primary'))
                          }
                          className="cursor-pointer whitespace-nowrap font-medium text-[#45DDFD] underline decoration-[#45DDFD]/50 underline-offset-2 hover:text-white"
                        >
                          {downloadSource === 'primary'
                            ? t.downloadsSwitchToGithubBtn
                            : t.downloadsSwitchToPrimaryBtn}
                        </button>
                        <a
                          href="/app/version.json"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="whitespace-nowrap font-medium text-[#C5BED4] underline decoration-[#6B6483] underline-offset-2 hover:text-white"
                        >
                          {t.downloadsManifestLinkLabel}
                        </a>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-5 flex flex-col gap-3 border-t border-[#52486E] pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                  {data.catalog.releases.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="mr-1 text-[12px] font-medium text-[#B8B0C8]">
                        {t.downloadsVersionSelectLabel}
                      </span>
                      <div className="flex flex-wrap items-center gap-1 rounded-[8px] border border-[#2C2946] bg-[#29203B] p-1">
                        {data.catalog.releases.map((rel) => {
                          const isSelected = rel.version === activeRelease.version;
                          const isLatest = rel.version === data.catalog.latestVersion;
                          return (
                            <button
                              key={rel.version}
                              type="button"
                              data-action={`select-release-${rel.version}`}
                              aria-pressed={isSelected}
                              onClick={() => setSelectedVersion(rel.version)}
                              className={`cursor-pointer whitespace-nowrap rounded-[6px] px-3 py-1.5 text-[12px] font-medium tabular-nums transition-colors ${
                                isSelected
                                  ? 'bg-[#6B6483] text-white'
                                  : 'text-[#C5BED4] hover:text-white'
                              }`}
                            >
                              {rel.tagName}
                              {isLatest ? ` (${t.downloadsLatestLabel})` : ''}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[12px] font-medium text-[#B8B0C8]">
                      {t.downloadsSourceLabel}
                    </span>
                    <div
                      role="group"
                      aria-label={t.downloadsSourceLabel}
                      className="flex flex-wrap items-center gap-1 rounded-[8px] border border-[#2C2946] bg-[#29203B] p-1"
                    >
                      <button
                        type="button"
                        data-action="select-source-primary"
                        aria-pressed={downloadSource === 'primary'}
                        onClick={() => setDownloadSource('primary')}
                        className={`cursor-pointer whitespace-nowrap rounded-[6px] px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                          downloadSource === 'primary'
                            ? 'bg-[#6B6483] text-white'
                            : 'text-[#C5BED4] hover:text-white'
                        }`}
                      >
                        {t.downloadsSourcePrimaryBtn}
                      </button>
                      <button
                        type="button"
                        data-action="select-source-github"
                        aria-pressed={downloadSource === 'github'}
                        onClick={() => setDownloadSource('github')}
                        className={`cursor-pointer whitespace-nowrap rounded-[6px] px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                          downloadSource === 'github'
                            ? 'bg-[#6B6483] text-white'
                            : 'text-[#C5BED4] hover:text-white'
                        }`}
                      >
                        {t.downloadsSourceGithubBtn}
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              <section
                data-testid="downloads-platform-list"
                className="flex flex-col gap-3"
              >
                {platformGroups.map((group) => {
                  const platformLabel = getPlatformLabel(group.platform);
                  return (
                    <article
                      key={group.platform}
                      data-platform-card={group.platform}
                      data-detected={group.isDetected ? 'true' : 'false'}
                      className={`rounded-[12px] border p-4 sm:p-5 ${
                        group.isDetected
                          ? 'border-[#45DDFD]/75 bg-[#3E365B]'
                          : 'border-[#6B6483] bg-[#3E365B]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] bg-[#322B4A] text-[#EFEBF5]">
                            <PlatformGlyph platform={group.platform} />
                          </span>
                          <div>
                            <h3 className="text-[15px] font-bold text-white">{platformLabel}</h3>
                            <p className="text-[11.5px] text-[#B8B0C8]">
                              {group.isDetected && (
                                <span className="font-semibold text-[#45DDFD]">
                                  {t.downloadsDetectedBadge}
                                </span>
                              )}
                              {group.isDetected && group.minimumVersion && (
                                <span aria-hidden="true" className="mx-1.5">·</span>
                              )}
                              {group.minimumVersion && (
                                <span className="tabular-nums">
                                  {t.downloadsMinVersionLabel(group.minimumVersion)}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                      </div>

                      {group.assets.length === 0 ? (
                        <p className="mt-3.5 border-t border-[#52486E] pt-3 text-[13px] text-[#B8B0C8]">
                          {t.downloadsNoAssetForPlatform(platformLabel)}
                        </p>
                      ) : (
                        <div className="mt-3.5 divide-y divide-[#52486E] border-t border-[#52486E]">
                          {group.assets.map((asset) => {
                            const isPrimaryApk =
                              group.platform === 'android' && asset.format.toUpperCase() === 'APK';
                            const isShaCopied = copiedSha === asset.sha256;
                            const isLatest =
                              !data?.catalog.latestVersion ||
                              activeRelease.version === data.catalog.latestVersion;
                            const assetUrls = resolveAssetDownloadUrls(
                              activeRelease,
                              asset,
                              data.catalog.sourceRepo,
                              isLatest ? data.latestManifest : null
                            );
                            const activeHref =
                              downloadSource === 'github'
                                ? assetUrls.githubUrl
                                : assetUrls.primaryUrl;
                            const fallbackHref =
                              downloadSource === 'github'
                                ? assetUrls.primaryUrl
                                : assetUrls.githubUrl;
                            const fallbackLabel =
                              downloadSource === 'github'
                                ? t.downloadsPrimaryLinkLabel
                                : t.downloadsBackupLinkLabel;
                            return (
                              <div
                                key={asset.name}
                                data-asset-row={asset.name}
                                className="flex flex-col justify-between gap-3 py-3 first:pt-3.5 last:pb-0.5 sm:flex-row sm:items-center"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                                    <span className="truncate font-mono text-[13px] font-semibold text-white">
                                      {asset.name}
                                    </span>
                                    <span className="text-[11.5px] font-medium text-[#C5BED4] tabular-nums">
                                      {asset.format}
                                      <span aria-hidden="true" className="mx-1.5">·</span>
                                      {formatBinarySize(asset.size)}
                                    </span>
                                  </div>
                                  {asset.sha256 && (
                                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#A8A0B9]">
                                      <span className="font-mono tabular-nums">
                                        {t.downloadsSha256Label}: {asset.sha256.slice(0, 16)}…
                                      </span>
                                      <button
                                        type="button"
                                        data-action={`copy-sha-${asset.name}`}
                                        onClick={() => void handleCopySha256(asset.sha256)}
                                        className="cursor-pointer whitespace-nowrap text-[11px] font-medium text-[#D8D2E3] underline decoration-[#6B6483] underline-offset-2 hover:text-white"
                                      >
                                        {isShaCopied ? t.templateCopiedBtn : t.downloadsCopySha256Btn}
                                      </button>
                                    </div>
                                  )}
                                </div>

                                <div className="flex shrink-0 flex-wrap items-center gap-2">
                                  <a
                                    href={fallbackHref}
                                    download={asset.name}
                                    rel="noopener noreferrer"
                                    data-action={`download-fallback-${asset.name}`}
                                    className="inline-flex min-h-[36px] shrink-0 items-center justify-center whitespace-nowrap rounded-[7px] border border-[#6B6483] bg-[#29203B] px-3 py-1.5 text-[11.5px] font-medium text-[#C5BED4] transition-colors hover:border-[#45DDFD]/60 hover:text-white"
                                  >
                                    {fallbackLabel}
                                  </a>
                                  <a
                                    href={activeHref}
                                    download={asset.name}
                                    rel="noopener noreferrer"
                                    data-action={`download-asset-${asset.name}`}
                                    data-source={downloadSource}
                                    className={`inline-flex min-h-[36px] shrink-0 items-center justify-center whitespace-nowrap rounded-[7px] px-4 py-1.5 text-[12px] transition-colors ${
                                      isPrimaryApk || asset.isPrimary
                                        ? 'bg-[#45DDFD] font-bold text-[#29203B] hover:brightness-110'
                                        : 'border border-[#6B6483] bg-[#51476A] font-medium text-[#EFEBF5] hover:border-[#45DDFD]/60 hover:bg-[#5E547A]'
                                    }`}
                                  >
                                    {t.downloadsBtnLabel} ({asset.format})
                                  </a>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </article>
                  );
                })}
              </section>

              <section className="rounded-[12px] border border-[#6B6483] bg-[#3E365B] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-[14.5px] font-bold text-white">{t.downloadsChangelogTitle}</h3>
                  <span className="text-[11.5px] text-[#A8A0B9] tabular-nums">
                    {t.downloadsSyncedAtLabel}: {formatReleaseDateLabel(data.catalog.syncedAt, lang)}
                  </span>
                </div>
                <p className="mt-2.5 whitespace-pre-wrap text-[13px] leading-[1.65] text-[#E2DCEB]">
                  {releaseNotesText || t.downloadsChangelogEmpty}
                </p>
              </section>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
