import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  AppMode,
  Conversation,
  ErrorDiagnosticReport,
  MemberPresenceStatus,
  MemberStatusEvent,
  MessageDateTime,
  UiLanguage,
  VoiceMember,
} from '../types/nightcord';
import {
  formatVersionDisplay,
  isNewerAppVersion,
  isValidAppVersion,
} from '../utils/appVersion';
import { createErrorDiagnosticReport } from '../utils/errorDiagnostics';
import { getUiText } from '../utils/i18n';
import {
  formatDateTimeBadge,
  getDaysInMonth,
  parseCustomDateTimeInput,
} from '../utils/nightcordState';
import { CharacterAvatar } from './LocalMedia';
import { WorkChannelIcon } from './NightcordArt';

const STATUS_YEARS: number[] = Array.from({ length: 1001 }, (_, idx) => 2000 + idx);
const STATUS_MONTHS: number[] = Array.from({ length: 12 }, (_, idx) => idx + 1);

interface SidebarProps {
  lang: UiLanguage;
  mode: AppMode;
  aiMode?: boolean;
  aiReadyMemberIds?: Set<string>;
  conversations: Conversation[];
  activeConversationId: string;
  activeChannelTitle: string;
  voiceExpanded: boolean;
  offlineExpanded: boolean;
  members: VoiceMember[];
  mobileOpen: boolean;
  serverMenuOpen: boolean;
  suggestedStatusTime: { year: number; month: number; day: number; time: string };
  activeStatusEvents: MemberStatusEvent[];
  onSelectLanguage: (lang: UiLanguage) => void;
  onCloseMobile: () => void;
  onToggleServerMenu: () => void;
  onCloseServerMenu: () => void;
  onSelectConversation: (conversationId: string) => void;
  onCreateConversation: (title: string, fromTemplate: boolean) => void;
  onDeleteConversation: (conversationId: string) => void;
  onChannelSelect: (channelId: string) => void;
  onVoiceToggle: () => void;
  onOfflineToggle: () => void;
  onMicToggle: (member: VoiceMember) => void;
  onSetMemberStatus: (member: VoiceMember, status: MemberPresenceStatus) => void;
  onScheduleMemberStatus: (
    member: VoiceMember,
    status: MemberPresenceStatus,
    sentAt: MessageDateTime
  ) => void;
  onDeleteStatusEvent: (eventId: string) => void;
  canRemoveCharacter: boolean;
  onRemoveCharacter: (member: VoiceMember) => void;
  onRemoveCharacterGlobally?: (member: VoiceMember) => void;
  onOpenEditMember?: (member: VoiceMember) => void;
  onExportData: () => void;
  onTriggerImportData: () => void;
  onRequestClearCache: () => void;
  onOpenTutorial: () => void;
  onOpenTemplatePage: () => void;
  onOpenDownloadsPage?: () => void;
  onOpenStageMode?: () => void;
  onOpenPrivacy?: () => void;
  onOpenAiMode?: () => void;
  onExitAiMode?: () => void;
  onCopyAiToMain?: () => void;
  onOpenMemberAiSettings?: (member: VoiceMember) => void;
  onOpenAiGlobalSettings?: () => void;
  onOpenAiUsage?: () => void;
  aiSessionRequestCount?: number;
  recentActions?: string[];
  onInspectErrorReport?: (report: ErrorDiagnosticReport) => void;
}

export const Sidebar = memo(function Sidebar({
  lang,
  mode,
  aiMode = false,
  aiReadyMemberIds,
  conversations,
  activeConversationId,
  activeChannelTitle,
  voiceExpanded,
  offlineExpanded,
  members,
  mobileOpen,
  serverMenuOpen,
  suggestedStatusTime,
  activeStatusEvents,
  onSelectLanguage,
  onCloseMobile,
  onToggleServerMenu,
  onCloseServerMenu,
  onSelectConversation,
  onCreateConversation,
  onDeleteConversation,
  onChannelSelect,
  onVoiceToggle,
  onOfflineToggle,
  onMicToggle,
  onSetMemberStatus,
  onScheduleMemberStatus,
  onDeleteStatusEvent,
  canRemoveCharacter,
  onRemoveCharacter,
  onRemoveCharacterGlobally,
  onOpenEditMember,
  onExportData,
  onTriggerImportData,
  onRequestClearCache,
  onOpenTutorial,
  onOpenTemplatePage,
  onOpenDownloadsPage,
  onOpenStageMode,
  onOpenPrivacy,
  onOpenAiMode,
  onExitAiMode,
  onCopyAiToMain,
  onOpenMemberAiSettings,
  onOpenAiGlobalSettings,
  onOpenAiUsage,
  aiSessionRequestCount = 0,
  recentActions = [],
  onInspectErrorReport,
}: SidebarProps) {
  const t = getUiText(lang);
  const canManageMembers = mode === 'studio' || aiMode;
  const [newTitle, setNewTitle] = useState('');
  const [fromTemplate, setFromTemplate] = useState(false);
  const [createExpanded, setCreateExpanded] = useState(false);
  const [createTitleError, setCreateTitleError] = useState<string | null>(null);
  const [memberMenuId, setMemberMenuId] = useState<string | null>(null);
  const [memberMenuFlipUp, setMemberMenuFlipUp] = useState(false);
  const [statusTimeEnabled, setStatusTimeEnabled] = useState(false);
  const [statusTimeYear, setStatusTimeYear] = useState(suggestedStatusTime.year);
  const [statusTimeMonth, setStatusTimeMonth] = useState(suggestedStatusTime.month);
  const [statusTimeDay, setStatusTimeDay] = useState(suggestedStatusTime.day);
  const [statusTimeClock, setStatusTimeClock] = useState(suggestedStatusTime.time);
  const [statusTimeError, setStatusTimeError] = useState<string | null>(null);
  const activeMemberRowRef = useRef<HTMLElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);
  const bundledVersion =
    typeof __NIGHTCORD_WEB_VERSION__ === 'string' && isValidAppVersion(__NIGHTCORD_WEB_VERSION__)
      ? __NIGHTCORD_WEB_VERSION__
      : '2.7.5';
  const [liveVersion, setLiveVersion] = useState<string>(bundledVersion);
  const [updateAvailableVersion, setUpdateAvailableVersion] = useState<string | null>(null);

  useEffect(() => {
    if (!serverMenuOpen || typeof fetch !== 'function') {
      return;
    }
    let active = true;
    fetch(`/version.json?_ts=${Date.now()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { version?: unknown } | null) => {
        if (!active || !data || !isValidAppVersion(data.version)) {
          return;
        }
        const remote = data.version.trim();
        if (isNewerAppVersion(bundledVersion, remote)) {
          setUpdateAvailableVersion(remote);
        } else {
          setUpdateAvailableVersion(null);
          setLiveVersion(bundledVersion);
        }
      })
      .catch(() => {
        // Keep bundled version silently when offline
      });
    return () => {
      active = false;
    };
  }, [serverMenuOpen, bundledVersion]);

  const onlineMembers = members.filter((m) => m.status === 'online');
  const voiceMembers = members.filter((m) => m.status === 'voice');
  const offlineMembers = members.filter((m) => m.status === 'offline');

  const statusDaysList = useMemo(
    () => Array.from({ length: getDaysInMonth(statusTimeYear, statusTimeMonth) }, (_, i) => i + 1),
    [statusTimeYear, statusTimeMonth]
  );

  useEffect(() => {
    if (!canManageMembers) {
      setMemberMenuId(null);
      setStatusTimeEnabled(false);
      setStatusTimeError(null);
    }
  }, [canManageMembers]);

  useEffect(() => {
    setMemberMenuId(null);
    setStatusTimeError(null);
  }, [activeConversationId, aiMode]);

  useEffect(() => {
    if (!serverMenuOpen) {
      setCreateExpanded(false);
    }
  }, [serverMenuOpen]);

  useEffect(() => {
    if (!memberMenuId && !createExpanded) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        longPressTriggeredRef.current = false;
        setMemberMenuId(null);
        setCreateExpanded(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [memberMenuId, createExpanded]);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressOriginRef.current = null;
  };

  const handleMemberPointerMove = (x: number, y: number) => {
    const origin = pressOriginRef.current;
    if (!origin) {
      return;
    }
    if (Math.hypot(x - origin.x, y - origin.y) > 8) {
      clearLongPress();
    }
  };

  const computeFlipUp = (rowEl: HTMLElement | null, expanded: boolean): boolean => {
    if (!rowEl) {
      return false;
    }
    const rect = rowEl.getBoundingClientRect();
    const neededHeight = expanded ? 340 : 210;
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    return spaceBelow < neededHeight && spaceAbove > spaceBelow;
  };

  const openMemberMenu = (memberId: string, rowEl: HTMLElement | null) => {
    activeMemberRowRef.current = rowEl;
    setStatusTimeYear(suggestedStatusTime.year);
    setStatusTimeMonth(suggestedStatusTime.month);
    setStatusTimeDay(suggestedStatusTime.day);
    setStatusTimeClock(suggestedStatusTime.time);
    setStatusTimeError(null);
    setMemberMenuFlipUp(computeFlipUp(rowEl, statusTimeEnabled));
    setMemberMenuId(memberId);
  };

  const startMemberLongPress = (
    memberId: string,
    x: number,
    y: number,
    rowEl: HTMLElement | null
  ) => {
    if (!canManageMembers) {
      return;
    }
    window.getSelection?.()?.removeAllRanges();
    clearLongPress();
    longPressTriggeredRef.current = false;
    pressOriginRef.current = { x, y };
    longPressTimerRef.current = window.setTimeout(() => {
      window.getSelection?.()?.removeAllRanges();
      longPressTriggeredRef.current = true;
      openMemberMenu(memberId, rowEl);
      pressOriginRef.current = null;
    }, 360);
  };

  const handleCreateSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newTitle.trim()) {
      setCreateTitleError(
        lang === 'zh'
          ? '请输入对话名称'
          : lang === 'ja'
            ? '会話名を入力してください'
            : 'Enter a conversation name'
      );
      return;
    }
    setCreateTitleError(null);
    onCreateConversation(newTitle, fromTemplate);
    setNewTitle('');
    setFromTemplate(false);
    setCreateExpanded(false);
  };

  const updateStatusYearOrMonth = (nextYear: number, nextMonth: number) => {
    const maxDay = getDaysInMonth(nextYear, nextMonth);
    setStatusTimeYear(nextYear);
    setStatusTimeMonth(nextMonth);
    setStatusTimeDay((prev) => Math.min(prev, maxDay));
    setStatusTimeError(null);
  };

  const getStatusLabel = (status: MemberPresenceStatus): string => {
    if (status === 'online') {
      return t.statusOnlineBtn;
    }
    if (status === 'voice') {
      return t.statusVoiceBtn;
    }
    return t.statusOfflineBtn;
  };

  const renderStatusPopover = (member: VoiceMember) => {
    if (!canManageMembers || memberMenuId !== member.id) {
      return null;
    }
    const options: { value: MemberPresenceStatus; label: string; dotClass: string }[] = [
      { value: 'online', label: t.statusOnlineBtn, dotClass: 'bg-[#55D8C1]' },
      { value: 'voice', label: t.statusVoiceBtn, dotClass: 'bg-[#45DDFD]' },
      { value: 'offline', label: t.statusOfflineBtn, dotClass: 'bg-[#857A99]' },
    ];
    const memberEvents = activeStatusEvents.filter((ev) => ev.memberId === member.id);
    const isAiReady = aiReadyMemberIds?.has(member.id) ?? false;

    return (
      <div
        role="menu"
        className={`nc-modal-enter nc-scroll absolute left-1.5 z-50 max-h-[min(68dvh,360px)] w-[216px] max-w-[calc(100vw-24px)] overflow-y-auto overflow-x-hidden rounded-[9px] border border-[#6B6483] bg-[#29203B] p-1.5 shadow-[0_12px_28px_rgba(0,0,0,0.68)] ${
          memberMenuFlipUp ? 'bottom-[38px]' : 'top-[38px]'
        }`}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {aiMode && onOpenMemberAiSettings && (
          <>
            <button
              type="button"
              data-action="open-member-ai-settings"
              onClick={() => {
                onOpenMemberAiSettings(member);
                setMemberMenuId(null);
              }}
              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-[6px] bg-[#3E365B] px-2.5 py-1.5 text-left text-[12px] font-semibold text-[#EFEBF5] transition-colors hover:bg-[#51476A] hover:text-white"
            >
              <span className="flex items-center gap-2 truncate">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    isAiReady ? 'bg-[#45DDFD]' : 'bg-[#857A99]'
                  }`}
                />
                <span className="truncate">{t.aiCharSettingsBtn}</span>
              </span>
              <span
                className={`shrink-0 text-[10.5px] font-normal ${
                  isAiReady ? 'text-[#45DDFD]' : 'text-[#C5BED4]'
                }`}
              >
                {isAiReady ? t.aiReadyBadge : t.aiUnconfiguredBadge}
              </span>
            </button>
            <div className="my-1 h-px w-full bg-[#3E365B]" />
          </>
        )}
        {options.map((opt) => {
          const isCurrent = member.status === opt.value && !statusTimeEnabled;
          return (
            <button
              key={opt.value}
              type="button"
              data-action={`set-member-status-${opt.value}`}
              onClick={() => {
                if (statusTimeEnabled) {
                  const parsed = parseCustomDateTimeInput({
                    year: statusTimeYear,
                    month: statusTimeMonth,
                    day: statusTimeDay,
                    time: statusTimeClock,
                  });
                  if (!parsed) {
                    setStatusTimeError(t.statusTimeInvalid);
                    return;
                  }
                  onScheduleMemberStatus(member, opt.value, parsed);
                  setStatusTimeError(null);
                  setMemberMenuId(null);
                  return;
                }
                onSetMemberStatus(member, opt.value);
                setMemberMenuId(null);
              }}
              className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-[6px] px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                isCurrent
                  ? 'bg-[#51476A] font-medium text-white'
                  : 'text-[#E2DCEB] hover:bg-[#3E365B] hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${opt.dotClass}`} />
                <span>{opt.label}</span>
              </span>
              {isCurrent && <span className="text-[10px] text-[#45DDFD]">✓</span>}
            </button>
          );
        })}

        {!aiMode && (
          <>
            <div className="my-1 h-px w-full bg-[#3E365B]" />

            <div className="rounded-[6px] px-1 py-1">
              <label className="flex cursor-pointer items-start gap-2 px-1.5 py-0.5 text-[11.5px] font-medium text-[#E2DCEB] hover:text-white">
                <input
                  type="checkbox"
                  data-action="toggle-member-status-time"
                  checked={statusTimeEnabled}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setStatusTimeEnabled(next);
                    setStatusTimeError(null);
                    setMemberMenuFlipUp(computeFlipUp(activeMemberRowRef.current, next));
                  }}
                  className="mt-0.5 shrink-0 accent-[#45DDFD]"
                />
                <span className="leading-[1.35]">{t.statusAddTimeToggle}</span>
              </label>

              {statusTimeEnabled && (
                <div className="mt-1.5 flex flex-col gap-1.5 rounded-[6px] border border-[#52486E] bg-[#322B4A] p-2">
                  <p className="text-[10px] leading-[1.35] text-[#C5BED4]">{t.statusAddTimeHint}</p>
                  <div className="grid grid-cols-[1.3fr_0.9fr_0.8fr] gap-1">
                    <select
                      data-action="member-status-year"
                      aria-label={t.yearUnit}
                      value={statusTimeYear}
                      onChange={(e) => updateStatusYearOrMonth(Number(e.target.value), statusTimeMonth)}
                      className="min-w-0 w-full cursor-pointer rounded-[5px] border border-[#6B6483] bg-[#3E365B] px-1 py-0.5 text-[10.5px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
                    >
                      {STATUS_YEARS.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                    <select
                      data-action="member-status-month"
                      aria-label={t.monthUnit}
                      value={statusTimeMonth}
                      onChange={(e) => updateStatusYearOrMonth(statusTimeYear, Number(e.target.value))}
                      className="min-w-0 w-full cursor-pointer rounded-[5px] border border-[#6B6483] bg-[#3E365B] px-1 py-0.5 text-[10.5px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
                    >
                      {STATUS_MONTHS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                          {t.monthUnit}
                        </option>
                      ))}
                    </select>
                    <select
                      data-action="member-status-day"
                      aria-label={t.dayUnit}
                      value={statusTimeDay}
                      onChange={(e) => {
                        setStatusTimeDay(Number(e.target.value));
                        setStatusTimeError(null);
                      }}
                      className="min-w-0 w-full cursor-pointer rounded-[5px] border border-[#6B6483] bg-[#3E365B] px-1 py-0.5 text-[10.5px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
                    >
                      {statusDaysList.map((d) => (
                        <option key={d} value={d}>
                          {d}
                          {t.dayUnit}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-1">
                    <input
                      type="time"
                      data-action="member-status-time-input"
                      aria-label={t.statusAddTimeToggle}
                      value={statusTimeClock}
                      onChange={(e) => {
                        setStatusTimeClock(e.target.value);
                        setStatusTimeError(null);
                      }}
                      className="min-w-0 flex-1 rounded-[5px] border border-[#6B6483] bg-[#3E365B] px-1.5 py-0.5 text-[11px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
                    />
                    <button
                      type="button"
                      data-action="member-status-time-sync"
                      onClick={() => {
                        setStatusTimeYear(suggestedStatusTime.year);
                        setStatusTimeMonth(suggestedStatusTime.month);
                        setStatusTimeDay(suggestedStatusTime.day);
                        setStatusTimeClock(suggestedStatusTime.time);
                        setStatusTimeError(null);
                      }}
                      className="shrink-0 cursor-pointer rounded-[5px] border border-[#6B6483] bg-[#51476A] px-1.5 py-0.5 text-[10px] text-[#E2DCEB] hover:bg-[#6B6483] hover:text-white"
                    >
                      {t.statusTimeSyncBtn}
                    </button>
                  </div>
                  {statusTimeError && (
                    <div
                      data-testid="status-time-error"
                      className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-medium text-[#FF9BC9]"
                    >
                      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{statusTimeError}</span>
                      {onInspectErrorReport && (
                        <button
                          type="button"
                          data-action="status-time-error-details"
                          onClick={() =>
                            onInspectErrorReport(
                              createErrorDiagnosticReport({
                                category: 'validation',
                                title:
                                  lang === 'zh'
                                    ? '定时状态时间无效'
                                    : lang === 'ja'
                                      ? '状態切替時刻エラー'
                                      : 'Scheduled Status Time Invalid',
                                summary: statusTimeError,
                                detail:
                                  lang === 'zh'
                                    ? '成员上下线/进出语音事件需要有效的年月日及 24 小时制时钟（HH:MM）。'
                                    : lang === 'ja'
                                      ? 'メンバーの状態変更予約には有効な日付と時刻（HH:MM）が必要です。'
                                      : 'Scheduled member status changes require a valid date and 24-hour HH:MM time.',
                                technicalMessage: `INVALID_STATUS_SCHEDULE_TIME: year=${statusTimeYear}, month=${statusTimeMonth}, day=${statusTimeDay}, time="${statusTimeClock}"`,
                                whatHappened:
                                  lang === 'zh'
                                    ? `在成员「${member.name}」长按菜单中勾选「为状态切换添加时间」并点击状态时，日期或时间格式校验未通过。`
                                    : lang === 'ja'
                                      ? `メンバー「${member.name}」のメニューで時刻指定付きステータス変更を実行しようとしましたが、時刻形式が無効でした。`
                                      : `Failed scheduling a timed status event for "${member.name}" due to invalid date/time.`,
                                uiLanguage: lang,
                                code: 'INVALID_STATUS_TIME',
                                contextItems: [
                                  { label: lang === 'zh' ? '目标成员' : lang === 'ja' ? '対象メンバー' : 'Member', value: member.name },
                                  { label: lang === 'zh' ? '当前频道' : lang === 'ja' ? 'チャンネル' : 'Channel', value: activeChannelTitle },
                                  {
                                    label: lang === 'zh' ? '输入日期时间' : lang === 'ja' ? '入力日時' : 'Input Date/Time',
                                    value: `${statusTimeYear}/${statusTimeMonth}/${statusTimeDay} ${statusTimeClock || '(empty)'}`,
                                  },
                                ],
                                recentActions,
                                suggestions:
                                  lang === 'zh'
                                    ? ['点击日期框旁的「同步推荐」填入合法时间后再选择状态。']
                                    : lang === 'ja'
                                      ? ['「推奨時刻をセット」を押して有効な日時を入力してください。']
                                      : ['Click Sync to fill a valid suggested timestamp and try again.'],
                              })
                            )
                          }
                          className="shrink-0 cursor-pointer rounded border border-[#FE55A8]/60 bg-[#29203B] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#FFD8EC] hover:border-[#FE55A8] hover:text-white"
                        >
                          {t.errorDetailsBtn}
                        </button>
                      )}
                    </div>
                  )}
                  {memberEvents.length > 0 && (
                    <div className="mt-0.5 flex flex-col gap-1 border-t border-[#52486E] pt-1.5">
                      <span className="text-[10px] font-medium text-[#C5BED4]">
                        {t.statusScheduledListLabel(memberEvents.length)}
                      </span>
                      {memberEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className="flex items-center justify-between gap-1 rounded-[4px] bg-[#29203B] px-1.5 py-1 text-[10px] text-[#E2DCEB]"
                        >
                          <span className="truncate">
                            {formatDateTimeBadge(ev.sentAt)} · {getStatusLabel(ev.status)}
                          </span>
                          <button
                            type="button"
                            data-action={`delete-status-event-${ev.id}`}
                            aria-label={t.cancel}
                            onClick={() => onDeleteStatusEvent(ev.id)}
                            className="shrink-0 cursor-pointer rounded p-0.5 text-[#C5BED4] hover:text-[#FE55A8]"
                          >
                            <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                              <path d="M3.5 4.5H12.5M6.2 4.5V3H9.8V4.5M5.2 4.5L5.7 13H10.3L10.8 4.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        <div className="my-1 h-px w-full bg-[#3E365B]" />
        {onOpenEditMember && (
          <button
            type="button"
            data-action="edit-member-character"
            onClick={() => {
              onOpenEditMember(member);
              setMemberMenuId(null);
            }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left text-[12px] font-medium text-[#E2DCEB] transition-colors hover:bg-[#3E365B] hover:text-white"
          >
            <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="shrink-0 text-[#C5BED4]" aria-hidden="true">
              <path d="M11.3 2.5 13.5 4.7 5.4 12.8 2.6 13.4 3.2 10.6Z" strokeLinejoin="round" />
            </svg>
            <span className="truncate">{t.editCharMenuBtn}</span>
          </button>
        )}
        <button
          type="button"
          data-action="remove-member-character"
          aria-disabled={!canRemoveCharacter}
          onClick={() => {
            onRemoveCharacter(member);
            setMemberMenuId(null);
          }}
          className={`flex w-full cursor-pointer items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left text-[12px] font-medium transition-colors ${
            canRemoveCharacter
              ? 'text-[#FF9BC9] hover:bg-[#FE55A8]/25 hover:text-white'
              : 'text-[#8B7D9B] opacity-70 hover:bg-[#3E365B]'
          }`}
        >
          <span className="h-2 w-2 rounded-full bg-[#FE55A8]" />
          <span>{t.removeCharBtn}</span>
        </button>
        {onRemoveCharacterGlobally && (
          <button
            type="button"
            data-action="remove-member-character-global"
            onClick={() => {
              onRemoveCharacterGlobally(member);
              setMemberMenuId(null);
            }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left text-[11.5px] font-medium text-[#FFB7D8] transition-colors hover:bg-[#FE55A8]/25 hover:text-white"
          >
            <span className="h-2 w-2 rounded-full border border-[#FE55A8] bg-transparent" />
            <span>{t.removeCharGlobalBtn}</span>
          </button>
        )}
      </div>
    );
  };

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          aria-label="サイドバーを閉じる"
          onClick={onCloseMobile}
          className="fixed inset-0 z-20 bg-black/50 md:hidden"
        />
      )}

      {(serverMenuOpen || memberMenuId) && (
        <div
          aria-hidden="true"
          onClick={() => {
            longPressTriggeredRef.current = false;
            if (serverMenuOpen) {
              onCloseServerMenu();
            }
            if (memberMenuId) {
              setMemberMenuId(null);
            }
          }}
          className={`fixed inset-0 z-30 bg-transparent ${mobileOpen ? '' : 'hidden md:block'}`}
        />
      )}

      <aside
        onClick={() => {
          if (longPressTriggeredRef.current) {
            longPressTriggeredRef.current = false;
            return;
          }
          if (serverMenuOpen) {
            onCloseServerMenu();
          }
          if (memberMenuId) {
            setMemberMenuId(null);
          }
        }}
        className={`fixed bottom-0 left-0 top-[28px] z-40 flex w-[248px] max-w-[86vw] shrink-0 flex-col border-r border-[#2C2946] bg-[#3E365B] transition-transform duration-200 md:relative md:top-0 md:z-40 md:w-[228px] md:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative z-50 flex h-[52px] shrink-0 items-center border-b border-[#2C2946] px-4"
        >
          <button
            type="button"
            data-action="server-menu"
            aria-label="サーバーメニュー：25時、ナイトコードで。"
            aria-expanded={serverMenuOpen}
            onClick={onToggleServerMenu}
            className="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-[13.5px] font-medium tracking-[0.02em] text-[#EAE6F1] transition-colors hover:text-white"
          >
            <span className="truncate">25時、ナイトコードで。</span>
            <svg
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
              className={`shrink-0 text-[#C5BED4] transition-transform duration-150 ${
                serverMenuOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            >
              <path
                d="M2.4 4.3L6 7.9L9.6 4.3"
                stroke="currentColor"
                strokeWidth="1.35"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          {serverMenuOpen && (
            <div
              role="menu"
              data-testid="server-dropdown"
              onClick={(e) => e.stopPropagation()}
              className="nc-modal-enter nc-scroll absolute left-2 right-2 top-[54px] z-50 max-h-[calc(var(--nc-app-height,100dvh)-96px)] overflow-y-auto overflow-x-hidden rounded-[10px] border border-[#6B6483] bg-[#29203B] p-3 shadow-[0_18px_42px_rgba(0,0,0,0.72)]"
            >
              <div className="mb-2 flex items-center justify-between gap-1 px-0.5">
                <span className="truncate text-[11px] font-medium tracking-[0.04em] text-[#C5BED4]">
                  {t.convListTitle}
                </span>
                <button
                  type="button"
                  data-action="open-create-conv"
                  onClick={() => setCreateExpanded((prev) => !prev)}
                  className="shrink-0 cursor-pointer rounded-[6px] bg-[#3E365B] px-2 py-0.5 text-[10.5px] font-medium text-[#EFEBF5] transition-colors hover:bg-[#51476A] hover:text-white"
                >
                  {createExpanded ? t.cancel : `+ ${t.createConvTitle}`}
                </button>
              </div>

              <div className="nc-scroll max-h-[144px] space-y-1 pr-0.5">
                {conversations.map((conv) => {
                  const active = conv.id === activeConversationId;
                  return (
                    <div
                      key={conv.id}
                      className={`group flex items-center justify-between gap-1.5 rounded-[7px] px-2.5 py-2 text-[12.5px] transition-colors ${
                        active
                          ? 'bg-[#51476A] text-white'
                          : 'text-[#D8D2E3] hover:bg-[#3E365B] hover:text-white'
                      }`}
                    >
                      <button
                        type="button"
                        data-action={`select-conv-${conv.id}`}
                        onClick={() => onSelectConversation(conv.id)}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                      >
                        <WorkChannelIcon size={14} />
                        <span className="truncate font-medium">{conv.title}</span>
                        {conv.isTemplate && (
                          <span className="shrink-0 rounded bg-[#322B4A] px-1.5 py-0.5 text-[9.5px] text-[#C5BED4]">
                            {t.templateBadge}
                          </span>
                        )}
                      </button>
                      {!conv.isTemplate && (
                        <button
                          type="button"
                          aria-label={`${t.deleteMessageBtn}: ${conv.title}`}
                          onClick={() => onDeleteConversation(conv.id)}
                          className="shrink-0 cursor-pointer rounded p-0.5 text-[#C5BED4] opacity-75 transition-colors hover:bg-[#FE55A8]/25 hover:text-[#FE55A8] hover:opacity-100"
                        >
                          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                            <path
                              d="M3.5 4.5H12.5M6.2 4.5V3H9.8V4.5M5.2 4.5L5.7 13H10.3L10.8 4.5"
                              stroke="currentColor"
                              strokeWidth="1.4"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {createExpanded && (
                <form
                  onSubmit={handleCreateSubmit}
                  className="mt-2.5 space-y-2 rounded-[9px] border border-[#52486E] bg-[#322B4A] p-2.5"
                >
                  <input
                    type="text"
                    data-action="new-conv-title"
                    value={newTitle}
                    onChange={(e) => {
                      setNewTitle(e.target.value);
                      if (createTitleError) {
                        setCreateTitleError(null);
                      }
                    }}
                    placeholder={t.createConvPlaceholder}
                    className="h-[32px] w-full rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-2.5 text-[12px] text-[#EFEBF5] placeholder-[#A8A0B9] outline-none focus:border-[#45DDFD]/80"
                  />
                  {createTitleError && (
                    <div
                      data-testid="create-conv-error"
                      className="flex flex-wrap items-center justify-between gap-1.5 text-[10.5px] text-[#FF9BC9]"
                    >
                      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{createTitleError}</span>
                      {onInspectErrorReport && (
                        <button
                          type="button"
                          data-action="create-conv-error-details"
                          onClick={() =>
                            onInspectErrorReport(
                              createErrorDiagnosticReport({
                                category: 'validation',
                                title:
                                  lang === 'zh'
                                    ? '对话名称为空'
                                    : lang === 'ja'
                                      ? '会話名が未入力'
                                      : 'Conversation Title Empty',
                                summary: createTitleError,
                                detail:
                                  lang === 'zh'
                                    ? '新建对话需要填写非空白名称。'
                                    : lang === 'ja'
                                      ? '新規会話の作成には 1 文字以上の名前が必要です。'
                                      : 'Enter at least one non-whitespace character for the conversation title.',
                                technicalMessage: 'EMPTY_CONVERSATION_TITLE',
                                whatHappened:
                                  lang === 'zh'
                                    ? '提交新建对话表单时名称为空。'
                                    : lang === 'ja'
                                      ? '新規会話フォームをタイトル空欄のまま送信しました。'
                                      : 'Submitted the New Conversation form with an empty title.',
                                uiLanguage: lang,
                                code: 'EMPTY_CONVERSATION_TITLE',
                                contextItems: [
                                  { label: lang === 'zh' ? '当前模式' : lang === 'ja' ? 'モード' : 'Mode', value: aiMode ? 'AI' : mode, group: 'state' },
                                  { label: lang === 'zh' ? '复制模板' : lang === 'ja' ? 'テンプレ複製' : 'Copy Template', value: String(fromTemplate), group: 'state' },
                                  { label: lang === 'zh' ? '现有对话数' : lang === 'ja' ? '会話数' : 'Conversations', value: String(conversations.length), group: 'state' },
                                  { label: lang === 'zh' ? '当前会话' : lang === 'ja' ? '選択中会話' : 'Active Chat', value: activeConversationId, group: 'state' },
                                ],
                                recentActions,
                                suggestions:
                                  lang === 'zh'
                                    ? ['填入对话名称后再次提交。']
                                    : lang === 'ja'
                                      ? ['タイトルを入力してから作成を押してください。']
                                      : ['Type a conversation title and submit again.'],
                              })
                            )
                          }
                          className="shrink-0 cursor-pointer rounded border border-[#FE55A8]/60 bg-[#29203B] px-1.5 py-0.5 text-[10px] font-semibold text-[#FFD8EC] hover:border-[#FE55A8] hover:text-white"
                        >
                          {t.errorDetailsBtn}
                        </button>
                      )}
                    </div>
                  )}
                  <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#D8D2E3]">
                    <input
                      type="checkbox"
                      checked={fromTemplate}
                      onChange={(e) => setFromTemplate(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-[#45DDFD]"
                    />
                    <span>{t.copyTemplateLabel}</span>
                  </label>
                  <button
                    type="submit"
                    data-action="confirm-create-conv"
                    className="h-[30px] w-full cursor-pointer rounded-[6px] border border-[#7D7694] bg-[#51476A] text-[12px] font-medium text-white transition-colors hover:bg-[#6B6483]"
                  >
                    {t.createConvBtn}
                  </button>
                </form>
              )}

              {aiMode ? (
                <div className="mt-2.5 overflow-hidden rounded-[9px] border border-[#52486E] bg-[#322B4A] divide-y divide-[#3E365B]">
                  {onOpenAiGlobalSettings && (
                    <button
                      type="button"
                      data-action="dropdown-ai-global-settings"
                      onClick={onOpenAiGlobalSettings}
                      className="flex h-[34px] w-full cursor-pointer items-center justify-between gap-2 px-2.5 text-left text-[12px] font-medium text-[#EFEBF5] transition-colors hover:bg-[#51476A] hover:text-white"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="h-2 w-2 shrink-0 rounded-full bg-[#45DDFD]" />
                        <span className="truncate">{t.aiDropdownSettingsBtn}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-[#45DDFD]">→</span>
                    </button>
                  )}
                  {onOpenAiUsage && (
                    <button
                      type="button"
                      data-action="dropdown-ai-usage"
                      onClick={onOpenAiUsage}
                      className="flex h-[34px] w-full cursor-pointer items-center justify-between gap-2 px-2.5 text-left text-[12px] font-medium text-[#EFEBF5] transition-colors hover:bg-[#51476A] hover:text-white"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="h-2 w-2 shrink-0 rounded-full bg-[#FFDD57]" />
                        <span className="truncate">{t.aiUsageBtn}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#C5BED4]">
                        {aiSessionRequestCount}
                      </span>
                    </button>
                  )}
                  {onCopyAiToMain && (
                    <button
                      type="button"
                      data-action="copy-ai-conv-to-main"
                      onClick={onCopyAiToMain}
                      className="flex h-[34px] w-full cursor-pointer items-center justify-between gap-2 px-2.5 text-left text-[12px] font-medium text-[#EFEBF5] transition-colors hover:bg-[#51476A] hover:text-white"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" className="shrink-0 text-[#C5BED4]" aria-hidden="true">
                          <rect x="5" y="2.5" width="8.5" height="9.5" rx="1.6" stroke="currentColor" strokeWidth="1.4" />
                          <path d="M3 5.5V12.5C3 13.3 3.7 14 4.5 14H10.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                        </svg>
                        <span className="truncate">{t.aiCopyToMainBtn}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-[#C5BED4]">→</span>
                    </button>
                  )}
                  <a
                    href="#/"
                    data-action="back-main-mode"
                    onClick={(e) => {
                      if (onExitAiMode) {
                        e.preventDefault();
                        onExitAiMode();
                      }
                    }}
                    className="flex h-[34px] w-full cursor-pointer items-center justify-between gap-2 bg-[#3E365B]/75 px-2.5 text-[12px] font-medium text-[#EFEBF5] transition-colors hover:bg-[#51476A] hover:text-white"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[#FE55A8]" />
                      <span className="truncate">{t.aiModeBackBtn}</span>
                    </span>
                    <span className="shrink-0 text-[11px] text-[#D8D2E3]">←</span>
                  </a>
                </div>
              ) : (
                <a
                  href="#ai"
                  data-action="open-ai-mode"
                  onClick={(e) => {
                    if (onOpenAiMode) {
                      e.preventDefault();
                      onOpenAiMode();
                    }
                  }}
                  className="mt-2.5 flex min-h-[36px] w-full cursor-pointer items-center justify-between rounded-[8px] border border-[#6B6483] bg-[#3E365B] px-2.5 py-1.5 text-[12px] font-semibold text-[#EFEBF5] transition-colors hover:border-[#45DDFD]/75 hover:bg-[#51476A] hover:text-white"
                >
                  <span className="flex items-center gap-2 truncate">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-[#45DDFD]" />
                    <span className="truncate">{t.aiModeBtn}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-[#45DDFD]">→</span>
                </a>
              )}

              <div className="mt-2.5 space-y-2.5 rounded-[9px] border border-[#52486E] bg-[#322B4A] p-2.5">
                <div className="space-y-1.5">
                  <span className="block text-[10.5px] font-medium text-[#C5BED4]">
                    {t.langLabel}
                  </span>
                  <div className="grid grid-cols-3 gap-0.5 rounded-[6px] bg-[#29203B] p-0.5">
                    <button
                      type="button"
                      data-action="lang-zh"
                      onClick={() => onSelectLanguage('zh')}
                      className={`cursor-pointer whitespace-nowrap rounded-[5px] px-1.5 py-1 text-center text-[10.5px] font-medium transition-colors ${
                        lang === 'zh'
                          ? 'bg-[#51476A] text-white'
                          : 'text-[#C5BED4] hover:text-white'
                      }`}
                    >
                      中文
                    </button>
                    <button
                      type="button"
                      data-action="lang-ja"
                      onClick={() => onSelectLanguage('ja')}
                      className={`cursor-pointer whitespace-nowrap rounded-[5px] px-1.5 py-1 text-center text-[10.5px] font-medium transition-colors ${
                        lang === 'ja'
                          ? 'bg-[#51476A] text-white'
                          : 'text-[#C5BED4] hover:text-white'
                      }`}
                    >
                      日本語
                    </button>
                    <button
                      type="button"
                      data-action="lang-en"
                      onClick={() => onSelectLanguage('en')}
                      className={`cursor-pointer whitespace-nowrap rounded-[5px] px-1.5 py-1 text-center text-[10.5px] font-medium transition-colors ${
                        lang === 'en'
                          ? 'bg-[#51476A] text-white'
                          : 'text-[#C5BED4] hover:text-white'
                      }`}
                    >
                      EN
                    </button>
                  </div>
                </div>

                <div className="h-px w-full bg-[#3E365B]" />

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    data-action="export-local-data"
                    onClick={onExportData}
                    className="flex h-[30px] cursor-pointer items-center justify-center gap-1.5 rounded-[6px] bg-[#3E365B] px-2 text-[11.5px] font-medium text-[#EFEBF5] transition-colors hover:bg-[#51476A] hover:text-white"
                  >
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                      <path
                        d="M8 2.5V10.5M8 10.5L5 7.5M8 10.5L11 7.5M3 13H13"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <span className="truncate">{t.exportDataBtn}</span>
                  </button>
                  <button
                    type="button"
                    data-action="import-local-data"
                    onClick={onTriggerImportData}
                    className="flex h-[30px] cursor-pointer items-center justify-center gap-1.5 rounded-[6px] bg-[#3E365B] px-2 text-[11.5px] font-medium text-[#EFEBF5] transition-colors hover:bg-[#51476A] hover:text-white"
                  >
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                      <path
                        d="M8 10.5V2.5M8 2.5L5 5.5M8 2.5L11 5.5M3 13H13"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <span className="truncate">{t.importDataBtn}</span>
                  </button>
                </div>

                <button
                  type="button"
                  data-action="clear-local-cache"
                  onClick={onRequestClearCache}
                  className="flex h-[30px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[6px] border border-[#FE55A8]/45 bg-[#4A203E]/85 text-[11px] font-medium text-[#FFBCDD] transition-colors hover:border-[#FE55A8]/80 hover:bg-[#5E284E] hover:text-white"
                >
                  <span>{t.clearCacheBtn}</span>
                </button>
              </div>

              <a
                href="/downloads"
                data-action="open-downloads"
                onClick={(e) => {
                  if (onOpenDownloadsPage) {
                    e.preventDefault();
                    onOpenDownloadsPage();
                  }
                }}
                className="mt-2.5 flex min-h-[42px] w-full cursor-pointer items-center justify-between rounded-[9px] border border-[#635982] bg-[#362E50] px-3 py-2 text-[12.5px] font-semibold text-[#EFEBF5] transition-colors hover:border-[#7E74A3] hover:bg-[#493E66] hover:text-white"
              >
                <span className="flex items-center gap-2.5 truncate">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M12 4V15M12 15L7.5 10.5M12 15L16.5 10.5M4.5 19.5H19.5"
                      stroke="currentColor"
                      strokeWidth="1.85"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span className="truncate">{t.downloadsPageBtn}</span>
                </span>
                <span className="shrink-0 text-[12px] text-[#C5BED4]">→</span>
              </a>

              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <a
                  href="https://github.com/esahhk/nightcord_fan"
                  target="_blank"
                  rel="noopener noreferrer"
                  data-action="link-github"
                  className="flex flex-col items-center justify-center gap-1.5 rounded-[8px] border border-[#52486E] bg-[#322B4A] px-2 py-2.5 text-[#EFEBF5] transition-colors hover:border-[#6B6483] hover:bg-[#51476A] hover:text-white"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.37-2.22-.26-4.55-1.14-4.55-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.72 0 0 .84-.28 2.75 1.05A9.38 9.38 0 0 1 12 6.84c.85 0 1.71.12 2.51.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.46.1 2.72.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.6.69.49A10.22 10.22 0 0 0 22 12.23C22 6.58 17.52 2 12 2Z" />
                  </svg>
                  <span className="text-center text-[10.5px] font-medium leading-[1.2] text-[#D8D2E3]">
                    {t.githubLabel}
                  </span>
                </a>

                <a
                  href="https://space.bilibili.com/2058030122"
                  target="_blank"
                  rel="noopener noreferrer"
                  data-action="link-bilibili"
                  className="flex flex-col items-center justify-center gap-1.5 rounded-[8px] border border-[#52486E] bg-[#322B4A] px-2 py-2.5 text-[#EFEBF5] transition-colors hover:border-[#FE55A8]/65 hover:bg-[#51476A] hover:text-white"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M7.5 4.2L10 6.8M16.5 4.2L14 6.8"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                    />
                    <rect
                      x="3.2"
                      y="6.8"
                      width="17.6"
                      height="12.6"
                      rx="3.2"
                      stroke="currentColor"
                      strokeWidth="1.75"
                    />
                    <path
                      d="M8.8 11.6V14.2M15.2 11.6V14.2"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="text-center text-[10.5px] font-medium leading-[1.2] text-[#D8D2E3]">
                    {t.bilibiliLabel}
                  </span>
                </a>

                <a
                  href="https://esahhk.xyz"
                  target="_blank"
                  rel="noopener noreferrer"
                  data-action="link-homepage"
                  className="flex flex-col items-center justify-center gap-1.5 rounded-[8px] border border-[#52486E] bg-[#322B4A] px-2 py-2.5 text-[#EFEBF5] transition-colors hover:border-[#6B6483] hover:bg-[#51476A] hover:text-white"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.75" />
                    <path
                      d="M3.5 12H20.5M12 3C14.5 5.4 15.8 8.5 15.8 12C15.8 15.5 14.5 18.6 12 21C9.5 18.6 8.2 15.5 8.2 12C8.2 8.5 9.5 5.4 12 3Z"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span className="text-center text-[10.5px] font-medium leading-[1.2] text-[#D8D2E3]">
                    {t.homepageLabel}
                  </span>
                </a>

                <button
                  type="button"
                  data-action="open-tutorial"
                  onClick={onOpenTutorial}
                  className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[8px] border border-[#52486E] bg-[#322B4A] px-1.5 py-2.5 text-[#EFEBF5] transition-colors hover:border-[#45DDFD]/65 hover:bg-[#51476A] hover:text-white"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M4.5 6.5C4.5 5.4 5.4 4.5 6.5 4.5H11.5C12.6 4.5 13.5 5.4 13.5 6.5V19.5C13.5 18.7 12.8 18 12 18H6.5C5.4 18 4.5 17.1 4.5 16V6.5Z"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M19.5 6.5C19.5 5.4 18.6 4.5 17.5 4.5H15C14.2 4.5 13.5 5.2 13.5 6V19.5C13.5 18.7 14.2 18 15 18H17.5C18.6 18 19.5 17.1 19.5 16V6.5Z"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span className="text-center text-[10.5px] font-medium leading-[1.2] text-[#D8D2E3]">
                    {aiMode ? t.aiGuideMenuBtn : t.tutorialLabel}
                  </span>
                </button>
              </div>

              <button
                type="button"
                data-action="open-ui-template"
                onClick={onOpenTemplatePage}
                className="mt-2 flex h-[34px] w-full cursor-pointer items-center justify-between rounded-[8px] border border-[#52486E] bg-[#322B4A] px-2.5 text-[11.5px] font-medium text-[#EFEBF5] transition-colors hover:border-[#45DDFD]/65 hover:bg-[#51476A] hover:text-white"
              >
                <span className="flex items-center gap-2 truncate">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M8.5 8L4.5 12L8.5 16M15.5 8L19.5 12L15.5 16M13.5 6L10.5 18"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span className="truncate">{t.templatePageBtn}</span>
                </span>
                <span className="shrink-0 text-[11px] text-[#45DDFD]">→</span>
              </button>

              <a
                href="#stage"
                data-action="open-stage-mode"
                onClick={(e) => {
                  if (onOpenStageMode) {
                    e.preventDefault();
                    onOpenStageMode();
                  }
                }}
                className="mt-1.5 flex h-[34px] w-full cursor-pointer items-center justify-between rounded-[8px] border border-[#52486E] bg-[#322B4A] px-2.5 text-[11.5px] font-medium text-[#EFEBF5] transition-colors hover:border-[#9A96E4]/80 hover:bg-[#51476A] hover:text-white"
              >
                <span className="flex items-center gap-2 truncate">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-[#9A96E4]" aria-hidden="true" />
                  <span className="truncate">{t.stagePageBtn}</span>
                </span>
                <span className="shrink-0 text-[11px] text-[#9A96E4]">→</span>
              </a>

              <div className="mt-2.5 flex items-center justify-center gap-1.5 border-t border-[#3E365B] pt-2 text-[10.5px] text-[#A8A0B9]">
                <span>{t.reportIssueLabel}:</span>
                <a
                  href="mailto:esahhk@outlook.com"
                  className="text-[#D5CFE1] underline decoration-[#6B6483] underline-offset-2 transition-colors hover:text-white"
                >
                  esahhk@outlook.com
                </a>
              </div>

              {onOpenPrivacy && (
                <div className="mt-1.5 flex items-center justify-center">
                  <button
                    type="button"
                    data-action="dropdown-privacy"
                    onClick={onOpenPrivacy}
                    className="cursor-pointer text-[10.5px] text-[#A8A0B9] underline decoration-[#6B6483]/80 underline-offset-2 transition-colors hover:text-[#EFEBF5]"
                  >
                    {t.privacyLinkLabel}
                  </button>
                </div>
              )}

              <div
                data-testid="dropdown-app-version"
                className="mt-1.5 flex items-center justify-center gap-1.5 text-[10px] tracking-[0.02em] text-[#8F87A3]"
              >
                <span className="tabular-nums">{formatVersionDisplay(liveVersion)}</span>
                {updateAvailableVersion && (
                  <button
                    type="button"
                    data-action="dropdown-version-upgrade"
                    onClick={() => window.location.reload()}
                    className="cursor-pointer rounded border border-[#45DDFD]/45 bg-[#322B4A] px-1.5 py-px text-[9.5px] font-medium text-[#45DDFD] transition-colors hover:bg-[#51476A] hover:text-white"
                  >
                    → {formatVersionDisplay(updateAvailableVersion)}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="nc-scroll flex flex-1 flex-col pt-3 pb-16">
          <div className="px-2.5">
            <button
              type="button"
              data-action="channel-work"
              aria-label={`チャンネル：${activeChannelTitle}`}
              onClick={() => onChannelSelect(activeConversationId)}
              className="flex h-[34px] w-full cursor-pointer items-center gap-2.5 rounded-[6px] bg-[#51476A] px-2.5 text-left text-[13.5px] font-medium text-[#FFFFFF] transition-colors hover:bg-[#5B5076]"
            >
              <WorkChannelIcon size={19} />
              <span className="truncate">{activeChannelTitle}</span>
            </button>
          </div>

          {onlineMembers.length > 0 && (
            <div className="mt-2.5 flex flex-col gap-0.5">
              {onlineMembers.map((member) => (
                <div
                  key={member.id}
                  data-member-row={member.id}
                  data-member-status={member.status}
                  onPointerDown={(e) =>
                    startMemberLongPress(member.id, e.clientX, e.clientY, e.currentTarget)
                  }
                  onPointerMove={(e) => handleMemberPointerMove(e.clientX, e.clientY)}
                  onPointerUp={clearLongPress}
                  onPointerLeave={clearLongPress}
                  onPointerCancel={clearLongPress}
                  onContextMenu={(e) => {
                    if (canManageMembers) {
                      e.preventDefault();
                      window.getSelection?.()?.removeAllRanges();
                      openMemberMenu(member.id, e.currentTarget);
                    }
                  }}
                  className={`group relative mx-1.5 flex h-[36px] touch-manipulation select-none items-center justify-between rounded-[6px] pl-4 pr-3 ${
                    canManageMembers ? 'hover:bg-[#51476A]/45' : ''
                  } ${memberMenuId === member.id ? 'z-40' : ''}`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5 py-1">
                    <CharacterAvatar
                      avatarType={member.avatar}
                      customAvatarMediaId={member.customAvatarMediaId}
                      size={25}
                      showOnlineDot={true}
                      isOnline={true}
                    />
                    <span className="truncate text-[13px] font-medium text-[#ECE8F4]">
                      {member.name}
                    </span>
                  </div>
                  {canManageMembers && (
                    <button
                      type="button"
                      data-action={`member-menu-${member.id}`}
                      aria-label={`${member.name} menu`}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        longPressTriggeredRef.current = false;
                        const rowEl = e.currentTarget.closest('[data-member-row]') as HTMLElement | null;
                        if (memberMenuId === member.id) {
                          setMemberMenuId(null);
                        } else {
                          openMemberMenu(member.id, rowEl);
                        }
                      }}
                      className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-[#B2A9C5] transition-opacity hover:bg-[#51476A] hover:text-white ${
                        memberMenuId === member.id
                          ? 'bg-[#51476A] text-white opacity-100'
                          : 'opacity-55 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100'
                      }`}
                    >
                      <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                        <circle cx="3.2" cy="8" r="1.25" />
                        <circle cx="8" cy="8" r="1.25" />
                        <circle cx="12.8" cy="8" r="1.25" />
                      </svg>
                    </button>
                  )}
                  {renderStatusPopover(member)}
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            data-action="voice-category"
            aria-expanded={voiceExpanded}
            onClick={onVoiceToggle}
            className="mt-4 mb-1.5 flex w-full cursor-pointer items-center gap-1.5 px-3.5 text-left text-[11px] font-medium tracking-[0.02em] text-[#B8B0C8] transition-colors hover:text-[#EFEBF5]"
          >
            <span
              className={`inline-block text-[10px] transition-transform duration-150 ${
                voiceExpanded ? 'rotate-0' : '-rotate-90'
              }`}
              aria-hidden="true"
            >
              &gt;
            </span>
            <span>ボイスチャット</span>
          </button>

          {voiceExpanded && (
            <div className="mb-3 flex flex-col gap-0.5">
              {voiceMembers.map((member) => (
                <div
                  key={member.id}
                  data-member-row={member.id}
                  data-member-status={member.status}
                  onPointerDown={(e) =>
                    startMemberLongPress(member.id, e.clientX, e.clientY, e.currentTarget)
                  }
                  onPointerMove={(e) => handleMemberPointerMove(e.clientX, e.clientY)}
                  onPointerUp={clearLongPress}
                  onPointerLeave={clearLongPress}
                  onPointerCancel={clearLongPress}
                  onContextMenu={(e) => {
                    if (canManageMembers) {
                      e.preventDefault();
                      window.getSelection?.()?.removeAllRanges();
                      openMemberMenu(member.id, e.currentTarget);
                    }
                  }}
                  className={`group relative mx-1.5 flex h-[36px] touch-manipulation select-none items-center justify-between rounded-[6px] pl-4 pr-3 ${
                    canManageMembers ? 'hover:bg-[#51476A]/45' : ''
                  } ${memberMenuId === member.id ? 'z-40' : ''}`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5 py-1">
                    <CharacterAvatar
                      avatarType={member.avatar}
                      customAvatarMediaId={member.customAvatarMediaId}
                      size={25}
                      showOnlineDot={true}
                      isOnline={true}
                    />
                    <span className="truncate text-[13px] font-medium text-[#E2DCEB]">
                      {member.name}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    {canManageMembers && (
                      <button
                        type="button"
                        data-action={`member-menu-${member.id}`}
                        aria-label={`${member.name} menu`}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          longPressTriggeredRef.current = false;
                          const rowEl = e.currentTarget.closest('[data-member-row]') as HTMLElement | null;
                          if (memberMenuId === member.id) {
                            setMemberMenuId(null);
                          } else {
                            openMemberMenu(member.id, rowEl);
                          }
                        }}
                        className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-[#B2A9C5] transition-opacity hover:bg-[#51476A] hover:text-white ${
                          memberMenuId === member.id
                            ? 'bg-[#51476A] text-white opacity-100'
                            : 'opacity-55 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100'
                        }`}
                      >
                        <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                          <circle cx="3.2" cy="8" r="1.25" />
                          <circle cx="8" cy="8" r="1.25" />
                          <circle cx="12.8" cy="8" r="1.25" />
                        </svg>
                      </button>
                    )}
                    <button
                      type="button"
                      data-action={`mic-${member.id}`}
                      aria-label={`${member.name}のマイク切替`}
                      aria-pressed={member.muted}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => onMicToggle(member)}
                      className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded transition-colors ${
                        member.muted
                          ? 'text-[#FE55A8] hover:bg-[#51476A]'
                          : 'text-[#B2A9C5] hover:bg-[#51476A] hover:text-white'
                      }`}
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <rect x="9" y="2.5" width="6" height="11.5" rx="3" fill="currentColor" />
                        <path
                          d="M5.5 11.5a6.5 6.5 0 0 0 13 0"
                          stroke="currentColor"
                          strokeWidth="2.1"
                          strokeLinecap="round"
                        />
                        <line
                          x1="12"
                          y1="18"
                          x2="12"
                          y2="21.5"
                          stroke="currentColor"
                          strokeWidth="2.1"
                          strokeLinecap="round"
                        />
                        <line
                          x1="8.5"
                          y1="21.5"
                          x2="15.5"
                          y2="21.5"
                          stroke="currentColor"
                          strokeWidth="2.1"
                          strokeLinecap="round"
                        />
                        {member.muted && (
                          <line
                            x1="4"
                            y1="4"
                            x2="20"
                            y2="20"
                            stroke="#FE55A8"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                          />
                        )}
                      </svg>
                    </button>
                  </div>
                  {renderStatusPopover(member)}
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            data-action="offline-category"
            aria-expanded={offlineExpanded}
            onClick={onOfflineToggle}
            className="mt-1 mb-1.5 flex w-full cursor-pointer items-center gap-1.5 px-3.5 text-left text-[11px] font-medium tracking-[0.02em] text-[#B8B0C8] transition-colors hover:text-[#EFEBF5]"
          >
            <span
              className={`inline-block text-[10px] transition-transform duration-150 ${
                offlineExpanded ? 'rotate-0' : '-rotate-90'
              }`}
              aria-hidden="true"
            >
              &gt;
            </span>
            <span>オフライン</span>
          </button>

          {offlineExpanded && offlineMembers.length > 0 && (
            <div className="mb-3 flex flex-col gap-0.5">
              {offlineMembers.map((member) => (
                <div
                  key={member.id}
                  data-member-row={member.id}
                  data-member-status={member.status}
                  onPointerDown={(e) =>
                    startMemberLongPress(member.id, e.clientX, e.clientY, e.currentTarget)
                  }
                  onPointerMove={(e) => handleMemberPointerMove(e.clientX, e.clientY)}
                  onPointerUp={clearLongPress}
                  onPointerLeave={clearLongPress}
                  onPointerCancel={clearLongPress}
                  onContextMenu={(e) => {
                    if (canManageMembers) {
                      e.preventDefault();
                      window.getSelection?.()?.removeAllRanges();
                      openMemberMenu(member.id, e.currentTarget);
                    }
                  }}
                  className={`group relative mx-1.5 flex h-[36px] touch-manipulation select-none items-center justify-between rounded-[6px] pl-4 pr-3 ${
                    canManageMembers ? 'hover:bg-[#51476A]/45' : ''
                  } ${memberMenuId === member.id ? 'z-40' : ''}`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5 py-1">
                    <CharacterAvatar
                      avatarType={member.avatar}
                      customAvatarMediaId={member.customAvatarMediaId}
                      size={25}
                      showOnlineDot={false}
                      isOnline={false}
                      className="opacity-50"
                    />
                    <span className="truncate text-[13px] font-medium text-[#8B819F]">
                      {member.name}
                    </span>
                  </div>
                  {canManageMembers && (
                    <button
                      type="button"
                      data-action={`member-menu-${member.id}`}
                      aria-label={`${member.name} menu`}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        longPressTriggeredRef.current = false;
                        const rowEl = e.currentTarget.closest('[data-member-row]') as HTMLElement | null;
                        if (memberMenuId === member.id) {
                          setMemberMenuId(null);
                        } else {
                          openMemberMenu(member.id, rowEl);
                        }
                      }}
                      className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-[#B2A9C5] transition-opacity hover:bg-[#51476A] hover:text-white ${
                        memberMenuId === member.id
                          ? 'bg-[#51476A] text-white opacity-100'
                          : 'opacity-55 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100'
                      }`}
                    >
                      <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                        <circle cx="3.2" cy="8" r="1.25" />
                        <circle cx="8" cy="8" r="1.25" />
                        <circle cx="12.8" cy="8" r="1.25" />
                      </svg>
                    </button>
                  )}
                  {renderStatusPopover(member)}
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </>
  );
});
