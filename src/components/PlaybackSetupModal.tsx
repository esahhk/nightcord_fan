import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  ChatMessage,
  MemberPresenceStatus,
  MemberStatusEvent,
  PlaybackConfig,
  PlaybackPacingMode,
  PlaybackTimelineSubMode,
  UiLanguage,
  VoiceMember,
} from '../types/nightcord';
import { getUiText } from '../utils/i18n';
import { computeDisplayMessagesForPlayback, formatDateTimeBadge } from '../utils/nightcordState';
import { WorkChannelIcon } from './NightcordArt';

interface PlaybackSetupModalProps {
  open: boolean;
  lang: UiLanguage;
  messages: ChatMessage[];
  statusEvents: MemberStatusEvent[];
  members: VoiceMember[];
  onDeleteStatusEvent: (eventId: string) => void;
  onClearStatusEvents: () => void;
  onCancel: () => void;
  onStart: (config: PlaybackConfig) => void;
  onOpenVideoExport?: (config: PlaybackConfig) => void;
}

const SPEED_SCALES = [10, 30, 60, 120, 300];

function getMessagePreview(msg: ChatMessage): string {
  if (msg.text) {
    const clean = msg.text.replace(/\s+/g, ' ').trim();
    return clean.length > 16 ? `「${clean.slice(0, 16)}…」` : `「${clean}」`;
  }
  if (msg.fileMedia) {
    return `[${msg.fileMedia.filename}]`;
  }
  if (msg.imageMedia) {
    return `[${msg.imageMedia.filename}]`;
  }
  if (msg.voiceMedia) {
    return '[Voice]';
  }
  if (msg.attachments && msg.attachments.length > 0) {
    return `[${msg.attachments[0].filename}]`;
  }
  return '';
}

export function PlaybackSetupModal({
  open,
  lang,
  messages,
  statusEvents,
  members,
  onDeleteStatusEvent,
  onClearStatusEvents,
  onCancel,
  onStart,
  onOpenVideoExport,
}: PlaybackSetupModalProps) {
  const [pacingMode, setPacingMode] = useState<PlaybackPacingMode>('timeline');
  const [timelineSubMode, setTimelineSubMode] =
    useState<PlaybackTimelineSubMode>('proportional');
  const [timelineScale, setTimelineScale] = useState<number>(60);
  const [evenIntervalSec, setEvenIntervalSec] = useState<number>(2.5);
  const [startIndex, setStartIndex] = useState<number>(0);
  const [anchorToToday, setAnchorToToday] = useState<boolean>(true);
  const [includeStatusEvents, setIncludeStatusEvents] = useState<boolean>(true);
  const [showStatusList, setShowStatusList] = useState<boolean>(false);

  const formattedMessages = useMemo(
    () => computeDisplayMessagesForPlayback(messages, true),
    [messages]
  );

  useEffect(() => {
    if (open) {
      setStartIndex((prev) => (prev < messages.length ? prev : 0));
      setShowStatusList(false);
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          onCancel();
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }
  }, [open, messages.length, onCancel]);

  if (!open) {
    return null;
  }

  const t = getUiText(lang);
  const hasMessages = messages.length > 0;
  const canStart = hasMessages || (includeStatusEvents && statusEvents.length > 0);
  const memberNameById = new Map(members.map((m) => [m.id, m.name]));

  const getStatusLabel = (status: MemberPresenceStatus): string => {
    if (status === 'online') {
      return t.statusOnlineBtn;
    }
    if (status === 'voice') {
      return t.statusVoiceBtn;
    }
    return t.statusOfflineBtn;
  };

  const buildConfig = (): PlaybackConfig => ({
    pacingMode,
    timelineSubMode,
    timelineScale,
    evenIntervalSec: Math.min(60, Math.max(0.5, evenIntervalSec)),
    startIndex: hasMessages
      ? Math.min(Math.max(0, startIndex), Math.max(0, messages.length - 1))
      : 0,
    anchorToToday,
    includeStatusEvents,
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canStart) {
      return;
    }
    onStart(buildConfig());
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="playback-modal-title"
      onClick={onCancel}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-4"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="nc-modal-enter flex max-h-[90dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-[12px] border border-[#6B6483] bg-[#3E365B] text-[#EFEBF5] shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#29203B] bg-[#322B4A] px-4 py-3">
          <div className="flex items-center gap-2">
            <WorkChannelIcon size={17} />
            <h2 id="playback-modal-title" className="text-[13.5px] font-bold text-[#EFEBF5]">
              {t.playbackModalTitle}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
            <span className="h-[9px] w-[9px] rounded-full bg-[#45DDFD]" />
            <span className="h-[9px] w-[9px] rounded-full bg-[#FFDD57]" />
            <span className="h-[9px] w-[9px] rounded-full bg-[#FE55A8]" />
          </div>
        </div>

        <div className="nc-scroll flex flex-col gap-4 p-4">
          {!hasMessages && statusEvents.length === 0 ? (
            <div className="rounded-[8px] border border-[#6B6483] bg-[#51476A] px-3.5 py-3 text-[12.5px] text-[#FFD5E8]">
              {t.playbackNoMessages}
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-2">
                <span className="text-[11.5px] font-bold text-[#C7BED8]">
                  {t.playbackPacingLabel}
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    data-action="playback-pacing-timeline"
                    aria-pressed={pacingMode === 'timeline'}
                    onClick={() => setPacingMode('timeline')}
                    className={`flex cursor-pointer flex-col items-start rounded-[8px] border p-2.5 text-left transition-colors ${
                      pacingMode === 'timeline'
                        ? 'border-[#45DDFD] bg-[#51476A] text-white'
                        : 'border-[#5E547A] bg-[#322B4A] text-[#DCD7E5] hover:bg-[#51476A]/70'
                    }`}
                  >
                    <span className="text-[12.5px] font-bold">{t.playbackTimelineTitle}</span>
                    <span className="mt-1 text-[11px] leading-[1.4] text-[#C7BED8]">
                      {t.playbackTimelineSub}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-action="playback-pacing-even"
                    aria-pressed={pacingMode === 'even'}
                    onClick={() => setPacingMode('even')}
                    className={`flex cursor-pointer flex-col items-start rounded-[8px] border p-2.5 text-left transition-colors ${
                      pacingMode === 'even'
                        ? 'border-[#45DDFD] bg-[#51476A] text-white'
                        : 'border-[#5E547A] bg-[#322B4A] text-[#DCD7E5] hover:bg-[#51476A]/70'
                    }`}
                  >
                    <span className="text-[12.5px] font-bold">{t.playbackEvenTitle}</span>
                    <span className="mt-1 text-[11px] leading-[1.4] text-[#C7BED8]">
                      {t.playbackEvenSub}
                    </span>
                  </button>
                </div>

                {pacingMode === 'timeline' && (
                  <div className="mt-1 flex flex-col gap-2 rounded-[8px] border border-[#5E547A] bg-[#29203B] p-2.5">
                    <span className="text-[11px] font-medium text-[#C7BED8]">
                      {t.playbackTimelineModeLabel}
                    </span>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      <button
                        type="button"
                        data-action="playback-timeline-exact"
                        aria-pressed={timelineSubMode === 'exact'}
                        onClick={() => setTimelineSubMode('exact')}
                        className={`flex cursor-pointer flex-col items-start rounded-[7px] border px-2.5 py-2 text-left transition-colors ${
                          timelineSubMode === 'exact'
                            ? 'border-[#45DDFD] bg-[#51476A] text-white'
                            : 'border-[#5E547A] bg-[#3E365B] text-[#D7D0E4] hover:bg-[#51476A]/70'
                        }`}
                      >
                        <span className="text-[12px] font-semibold">{t.playbackTimelineExact}</span>
                        <span className="mt-0.5 text-[10.5px] leading-[1.35] text-[#C7BED8]">
                          {t.playbackTimelineExactSub}
                        </span>
                      </button>

                      <button
                        type="button"
                        data-action="playback-timeline-proportional"
                        aria-pressed={timelineSubMode === 'proportional'}
                        onClick={() => setTimelineSubMode('proportional')}
                        className={`flex cursor-pointer flex-col items-start rounded-[7px] border px-2.5 py-2 text-left transition-colors ${
                          timelineSubMode === 'proportional'
                            ? 'border-[#45DDFD] bg-[#51476A] text-white'
                            : 'border-[#5E547A] bg-[#3E365B] text-[#D7D0E4] hover:bg-[#51476A]/70'
                        }`}
                      >
                        <span className="text-[12px] font-semibold">{t.playbackTimelineProp}</span>
                        <span className="mt-0.5 text-[10.5px] leading-[1.35] text-[#C7BED8]">
                          {t.playbackTimelinePropSub}
                        </span>
                      </button>
                    </div>

                    {timelineSubMode === 'proportional' && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#51476A] pt-2">
                        <span className="text-[11.5px] text-[#DCD7E5]">
                          {t.playbackSpeedLabel(timelineScale)}
                        </span>
                        <div className="flex flex-wrap items-center gap-1">
                          {SPEED_SCALES.map((scale) => (
                            <button
                              key={scale}
                              type="button"
                              data-action={`playback-scale-${scale}`}
                              onClick={() => setTimelineScale(scale)}
                              className={`cursor-pointer rounded-[5px] px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                timelineScale === scale
                                  ? 'bg-[#45DDFD] text-[#29203B]'
                                  : 'bg-[#3E365B] text-[#D7D0E4] hover:bg-[#51476A] hover:text-white'
                              }`}
                            >
                              {scale}×
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {pacingMode === 'even' && (
                  <div className="mt-1 flex flex-col gap-1.5 rounded-[8px] border border-[#5E547A] bg-[#29203B] px-3 py-2.5">
                    <div className="flex items-center justify-between text-[12px] text-[#EFEBF5]">
                      <span>{t.playbackIntervalLabel(evenIntervalSec)}</span>
                      <span className="text-[11px] text-[#C7BED8]">0.5s – 60s</span>
                    </div>
                    <input
                      type="range"
                      data-action="playback-interval-range"
                      min={0.5}
                      max={60}
                      step={0.5}
                      value={evenIntervalSec}
                      onChange={(e) => setEvenIntervalSec(Number(e.target.value))}
                      className="w-full cursor-pointer accent-[#45DDFD]"
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-[11.5px] font-bold text-[#C7BED8]">
                  {t.playbackAnchorLabel}
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    data-action="playback-anchor-today"
                    aria-pressed={anchorToToday}
                    onClick={() => setAnchorToToday(true)}
                    className={`flex cursor-pointer flex-col items-start rounded-[8px] border p-2.5 text-left transition-colors ${
                      anchorToToday
                        ? 'border-[#45DDFD] bg-[#51476A] text-white'
                        : 'border-[#5E547A] bg-[#322B4A] text-[#DCD7E5] hover:bg-[#51476A]/70'
                    }`}
                  >
                    <span className="text-[12.5px] font-bold">{t.playbackAnchorTodayTitle}</span>
                    <span className="mt-1 text-[11px] leading-[1.4] text-[#C7BED8]">
                      {t.playbackAnchorTodaySub}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-action="playback-anchor-flow"
                    aria-pressed={!anchorToToday}
                    onClick={() => setAnchorToToday(false)}
                    className={`flex cursor-pointer flex-col items-start rounded-[8px] border p-2.5 text-left transition-colors ${
                      !anchorToToday
                        ? 'border-[#45DDFD] bg-[#51476A] text-white'
                        : 'border-[#5E547A] bg-[#322B4A] text-[#DCD7E5] hover:bg-[#51476A]/70'
                    }`}
                  >
                    <span className="text-[12.5px] font-bold">{t.playbackAnchorFlowTitle}</span>
                    <span className="mt-1 text-[11px] leading-[1.4] text-[#C7BED8]">
                      {t.playbackAnchorFlowSub}
                    </span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-[11.5px] font-bold text-[#C7BED8]">
                  {t.playbackStatusSyncLabel}
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    data-action="playback-status-sync-on"
                    aria-pressed={includeStatusEvents}
                    onClick={() => setIncludeStatusEvents(true)}
                    className={`flex cursor-pointer flex-col items-start rounded-[8px] border p-2.5 text-left transition-colors ${
                      includeStatusEvents
                        ? 'border-[#45DDFD] bg-[#51476A] text-white'
                        : 'border-[#5E547A] bg-[#322B4A] text-[#DCD7E5] hover:bg-[#51476A]/70'
                    }`}
                  >
                    <span className="text-[12.5px] font-bold">{t.playbackStatusSyncOnTitle}</span>
                    <span className="mt-1 text-[11px] leading-[1.4] text-[#C7BED8]">
                      {t.playbackStatusSyncOnSub(statusEvents.length)}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-action="playback-status-sync-off"
                    aria-pressed={!includeStatusEvents}
                    onClick={() => setIncludeStatusEvents(false)}
                    className={`flex cursor-pointer flex-col items-start rounded-[8px] border p-2.5 text-left transition-colors ${
                      !includeStatusEvents
                        ? 'border-[#45DDFD] bg-[#51476A] text-white'
                        : 'border-[#5E547A] bg-[#322B4A] text-[#DCD7E5] hover:bg-[#51476A]/70'
                    }`}
                  >
                    <span className="text-[12.5px] font-bold">{t.playbackStatusSyncOffTitle}</span>
                    <span className="mt-1 text-[11px] leading-[1.4] text-[#C7BED8]">
                      {t.playbackStatusSyncOffSub}
                    </span>
                  </button>
                </div>

                {statusEvents.length > 0 && (
                  <div className="rounded-[8px] border border-[#5E547A] bg-[#29203B] px-2.5 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        data-action="playback-toggle-status-list"
                        onClick={() => setShowStatusList((prev) => !prev)}
                        className="cursor-pointer text-[11px] font-medium text-[#45DDFD] hover:underline"
                      >
                        {t.playbackStatusEventsManage(statusEvents.length)}
                      </button>
                      <button
                        type="button"
                        data-action="playback-clear-status-events"
                        onClick={onClearStatusEvents}
                        className="cursor-pointer text-[11px] text-[#FE55A8] hover:underline"
                      >
                        {t.playbackClearStatusEventsBtn}
                      </button>
                    </div>
                    {showStatusList && (
                      <div className="mt-2 flex max-h-[120px] flex-col gap-1 overflow-y-auto nc-scroll">
                        {statusEvents.map((ev) => (
                          <div
                            key={ev.id}
                            className="flex items-center justify-between gap-2 rounded-[5px] bg-[#3E365B] px-2 py-1 text-[11px] text-[#DCD7E5]"
                          >
                            <span className="truncate">
                              {formatDateTimeBadge(ev.sentAt)} ·{' '}
                              {memberNameById.get(ev.memberId) ?? ev.memberId} →{' '}
                              {getStatusLabel(ev.status)}
                            </span>
                            <button
                              type="button"
                              data-action={`playback-delete-status-event-${ev.id}`}
                              aria-label={t.deleteMessageBtn}
                              onClick={() => onDeleteStatusEvent(ev.id)}
                              className="flex shrink-0 cursor-pointer items-center justify-center rounded p-1 text-[#C7BED8] hover:text-[#FE55A8]"
                            >
                              <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                                <path
                                  d="M2.5 4.2H13.5M6.2 2.2H9.8M5.5 4.2L6 13H10L10.5 4.2"
                                  stroke="currentColor"
                                  strokeWidth="1.4"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {hasMessages && (
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="playback-start-select"
                    className="text-[11.5px] font-bold text-[#C7BED8]"
                  >
                    {t.playbackStartLabel}
                  </label>
                  <select
                    id="playback-start-select"
                    data-action="playback-start-select"
                    value={startIndex}
                    onChange={(e) => setStartIndex(Number(e.target.value))}
                    className="w-full cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#29203B] px-3 py-2 text-[12.5px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
                  >
                    <option value={0}>{t.playbackStartEmpty}</option>
                    {formattedMessages.slice(1).map((msg, offset) => {
                      const idx = offset + 1;
                      return (
                        <option key={msg.id} value={idx}>
                          {t.playbackStartFromMsg(
                            idx + 1,
                            msg.username,
                            msg.timestamp,
                            getMessagePreview(msg)
                          )}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              <p className="text-[11px] leading-[1.5] text-[#C7BED8]">{t.playbackCapNote}</p>
            </>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#2C2946] bg-[#322B4A] px-4 py-3">
          {onOpenVideoExport ? (
            <button
              type="button"
              data-action="playback-open-video-export"
              disabled={!canStart}
              onClick={() => {
                if (canStart) {
                  onOpenVideoExport(buildConfig());
                }
              }}
              className={`rounded-[6px] border px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                canStart
                  ? 'cursor-pointer border-[#45DDFD]/70 bg-[#29203B] text-[#45DDFD] hover:bg-[#45DDFD]/15'
                  : 'cursor-not-allowed border-[#5E547A] bg-[#3E365B] text-[#9A90AC]'
              }`}
            >
              {t.playbackExportVideoBtn}
            </button>
          ) : (
            <span />
          )}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <button
              type="button"
              data-action="playback-cancel"
              onClick={onCancel}
              className="cursor-pointer whitespace-nowrap rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-3.5 py-1.5 text-[12.5px] font-medium text-[#DCD7E5] transition-colors hover:bg-[#51476A] hover:text-white"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              data-action="playback-start"
              disabled={!canStart}
              className={`whitespace-nowrap rounded-[6px] px-4 py-1.5 text-[12.5px] font-bold transition-colors ${
                canStart
                  ? 'cursor-pointer bg-[#FE55A8] text-[#29203B] hover:brightness-110'
                  : 'cursor-not-allowed bg-[#51476A] text-[#9A90AC]'
              }`}
            >
              {t.playbackStartBtn}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
