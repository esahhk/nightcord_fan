import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import type {
  AvatarType,
  CharacterProfile,
  CustomMessageTime,
  MessageDateTime,
  UiLanguage,
} from '../types/nightcord';
import { getUiText } from '../utils/i18n';
import { saveLocalMediaBlob } from '../utils/localStorageStore';
import {
  dateTimeToEpochMinutes,
  formatDateTimeBadge,
  getDaysInMonth,
  parseCustomDateTimeInput,
} from '../utils/nightcordState';
import { CharacterAvatar } from './LocalMedia';
import { NightcordAvatar } from './NightcordArt';

const AVATAR_PRESETS: { type: AvatarType; label: string }[] = [
  { type: 'k', label: 'K（紫）' },
  { type: 'k-pink', label: 'K（桃）' },
  { type: 'yuki', label: '雪' },
  { type: 'enanan', label: 'えななん' },
  { type: 'amia', label: 'Amia' },
];

const YEARS_LIST: number[] = Array.from({ length: 1001 }, (_, idx) => 2000 + idx);
const MONTHS_LIST: number[] = Array.from({ length: 12 }, (_, idx) => idx + 1);

interface RoleComposerBarProps {
  lang: UiLanguage;
  characters: CharacterProfile[];
  activeCharacter: CharacterProfile;
  onSelectCharacter: (character: CharacterProfile) => void;
  onSaveCharacter: (draft: {
    id?: string;
    name: string;
    avatarType: AvatarType;
    customAvatarMediaId?: string;
  }) => void;
  onMentionCharacter: (name: string) => void;
  onTriggerImageUpload: () => void;
  onTriggerVideoUpload: () => void;
  onTriggerAudioUpload: () => void;
  customTime: CustomMessageTime;
  lastMessageDateTime: MessageDateTime | null;
  onChangeCustomTime: (next: CustomMessageTime) => void;
  onSyncCustomTimeNow: () => void;
}

export function RoleComposerBar({
  lang,
  characters,
  activeCharacter,
  onSelectCharacter,
  onSaveCharacter,
  onMentionCharacter,
  onTriggerImageUpload,
  onTriggerVideoUpload,
  onTriggerAudioUpload,
  customTime,
  lastMessageDateTime,
  onChangeCustomTime,
  onSyncCustomTimeNow,
}: RoleComposerBarProps) {
  const t = getUiText(lang);
  const [editorMode, setEditorMode] = useState<'closed' | 'edit' | 'create'>('closed');
  const [timePanelOpen, setTimePanelOpen] = useState(false);
  const [charMenuId, setCharMenuId] = useState<string | null>(null);
  const [charMenuLeft, setCharMenuLeft] = useState(10);
  const [draftName, setDraftName] = useState('');
  const [draftAvatarType, setDraftAvatarType] = useState<AvatarType>('k');
  const [draftCustomMediaId, setDraftCustomMediaId] = useState<string | undefined>(undefined);
  const barContainerRef = useRef<HTMLDivElement | null>(null);
  const avatarFileRef = useRef<HTMLInputElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);

  const daysList = useMemo(
    () => Array.from({ length: getDaysInMonth(customTime.year, customTime.month) }, (_, i) => i + 1),
    [customTime.year, customTime.month]
  );

  const parsedCustom = parseCustomDateTimeInput(customTime);
  const isEarlierThanPrevious =
    customTime.enabled &&
    (!parsedCustom ||
      (lastMessageDateTime !== null &&
        dateTimeToEpochMinutes(parsedCustom) < dateTimeToEpochMinutes(lastMessageDateTime)));
  const minTimeLabel = lastMessageDateTime ? formatDateTimeBadge(lastMessageDateTime) : null;

  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressOriginRef.current = null;
  };

  const handleCharPointerMove = (x: number, y: number) => {
    const origin = pressOriginRef.current;
    if (!origin) {
      return;
    }
    if (Math.hypot(x - origin.x, y - origin.y) > 8) {
      clearLongPress();
    }
  };

  const openCharMenuForTarget = (charId: string, targetEl: HTMLElement | null) => {
    if (targetEl && barContainerRef.current) {
      const barRect = barContainerRef.current.getBoundingClientRect();
      const btnRect = targetEl.getBoundingClientRect();
      const maxLeft = Math.max(8, barRect.width - 156);
      const desired = btnRect.left - barRect.left;
      setCharMenuLeft(Math.max(8, Math.min(desired, maxLeft)));
    } else {
      setCharMenuLeft(10);
    }
    setCharMenuId(charId);
  };

  const startCharLongPress = (
    charId: string,
    x: number,
    y: number,
    targetEl: HTMLElement | null
  ) => {
    clearLongPress();
    longPressTriggeredRef.current = false;
    pressOriginRef.current = { x, y };
    longPressTimerRef.current = window.setTimeout(() => {
      window.getSelection?.()?.removeAllRanges();
      longPressTriggeredRef.current = true;
      openCharMenuForTarget(charId, targetEl);
      pressOriginRef.current = null;
    }, 450);
  };

  useEffect(() => {
    setEditorMode((prev) => (prev === 'edit' ? 'closed' : prev));
  }, [activeCharacter.id]);

  useEffect(() => {
    if (charMenuId === null && !timePanelOpen && editorMode === 'closed') {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setCharMenuId(null);
        setTimePanelOpen(false);
        setEditorMode('closed');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [charMenuId, timePanelOpen, editorMode]);

  const openEdit = () => {
    setCharMenuId(null);
    setDraftName(activeCharacter.name);
    setDraftAvatarType(activeCharacter.avatarType);
    setDraftCustomMediaId(activeCharacter.customAvatarMediaId);
    setEditorMode('edit');
  };

  const openCreate = () => {
    setCharMenuId(null);
    setDraftName('');
    setDraftAvatarType('k');
    setDraftCustomMediaId(undefined);
    setEditorMode('create');
  };

  const handleAvatarFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    const mediaId = `avatar-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await saveLocalMediaBlob(mediaId, file);
    setDraftCustomMediaId(mediaId);
  };

  const handleSave = () => {
    if (!draftName.trim()) {
      return;
    }
    onSaveCharacter({
      id: editorMode === 'edit' ? activeCharacter.id : undefined,
      name: draftName,
      avatarType: draftAvatarType,
      customAvatarMediaId: draftCustomMediaId,
    });
    setEditorMode('closed');
  };

  const updateYearOrMonth = (nextYear: number, nextMonth: number) => {
    const maxDay = getDaysInMonth(nextYear, nextMonth);
    onChangeCustomTime({
      ...customTime,
      enabled: true,
      year: nextYear,
      month: nextMonth,
      day: Math.min(customTime.day, maxDay),
    });
  };

  const menuTargetChar = charMenuId ? characters.find((c) => c.id === charMenuId) ?? null : null;

  return (
    <div
      ref={barContainerRef}
      className="relative mb-2 flex flex-col gap-2 rounded-[8px] border border-[#6B6483]/80 bg-[#3E365B] p-2.5"
    >
      {menuTargetChar && (
        <>
          <button
            type="button"
            aria-label="閉じる"
            onClick={() => setCharMenuId(null)}
            className="fixed inset-0 z-40 cursor-default bg-transparent"
          />
          <div
            style={{ left: `${charMenuLeft}px` }}
            className="nc-modal-enter absolute bottom-[calc(100%-6px)] z-50 min-w-[124px] max-w-[calc(100vw-48px)] rounded-[8px] border border-[#6B6483] bg-[#29203B] p-1 shadow-[0_10px_28px_rgba(0,0,0,0.55)]"
          >
            <button
              type="button"
              data-action={`char-mention-${menuTargetChar.id}`}
              onClick={() => {
                onMentionCharacter(menuTargetChar.name);
                setCharMenuId(null);
              }}
              className="w-full cursor-pointer truncate rounded-[6px] px-2.5 py-1.5 text-left text-[12px] font-medium text-[#EFEBF5] transition-colors hover:bg-[#51476A]"
            >
              {t.mentionTargetBtn(menuTargetChar.name)}
            </button>
          </div>
        </>
      )}

      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex w-full min-w-0 items-center gap-1.5 overflow-x-auto pb-0.5 lg:w-auto lg:flex-1">
          {characters.map((char) => {
            const active = char.id === activeCharacter.id;
            return (
              <div key={char.id} className="relative shrink-0">
                <button
                  type="button"
                  data-action={`select-char-${char.id}`}
                  aria-pressed={active}
                  onPointerDown={(e) =>
                    startCharLongPress(char.id, e.clientX, e.clientY, e.currentTarget)
                  }
                  onPointerMove={(e) => handleCharPointerMove(e.clientX, e.clientY)}
                  onPointerUp={clearLongPress}
                  onPointerLeave={clearLongPress}
                  onPointerCancel={clearLongPress}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    window.getSelection?.()?.removeAllRanges();
                    openCharMenuForTarget(char.id, e.currentTarget);
                  }}
                  onClick={() => {
                    if (longPressTriggeredRef.current) {
                      longPressTriggeredRef.current = false;
                      return;
                    }
                    onSelectCharacter(char);
                  }}
                  className={`flex shrink-0 cursor-pointer touch-manipulation select-none items-center gap-1.5 rounded-[6px] px-2 py-1 text-[12px] font-medium transition-colors ${
                    active
                      ? 'bg-[#51476A] text-white ring-1 ring-[#45DDFD]/80'
                      : 'bg-[#322B4A] text-[#D2CCE0] hover:bg-[#51476A] hover:text-white'
                  }`}
                >
                  <CharacterAvatar
                    avatarType={char.avatarType}
                    customAvatarMediaId={char.customAvatarMediaId}
                    size={18}
                  />
                  <span className="max-w-[90px] truncate">{char.name}</span>
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 lg:shrink-0">
          <button
            type="button"
            data-action="char-edit"
            onClick={openEdit}
            className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#51476A] px-2 py-1 text-[11.5px] font-medium text-[#EFEBF5] transition-colors hover:bg-[#6B6483] hover:text-white"
          >
            {t.editChar}
          </button>
          <button
            type="button"
            data-action="char-create"
            onClick={openCreate}
            className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#51476A] px-2 py-1 text-[11.5px] font-medium text-[#EFEBF5] transition-colors hover:bg-[#6B6483] hover:text-white"
          >
            {t.addChar}
          </button>
          <button
            type="button"
            data-action="send-image"
            aria-label={t.sendImage}
            onClick={onTriggerImageUpload}
            className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#51476A] px-2 py-1 text-[11.5px] font-medium text-[#EFEBF5] transition-colors hover:bg-[#6B6483] hover:text-white"
          >
            {t.sendImage}
          </button>
          <button
            type="button"
            data-action="send-mp4"
            aria-label={t.sendMp4}
            onClick={onTriggerVideoUpload}
            className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#51476A] px-2 py-1 text-[11.5px] font-medium text-[#EFEBF5] transition-colors hover:bg-[#6B6483] hover:text-white"
          >
            {t.sendMp4}
          </button>
          <button
            type="button"
            data-action="send-mp3"
            aria-label={t.sendMp3}
            onClick={onTriggerAudioUpload}
            className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#51476A] px-2 py-1 text-[11.5px] font-medium text-[#EFEBF5] transition-colors hover:bg-[#6B6483] hover:text-white"
          >
            {t.sendMp3}
          </button>
          <button
            type="button"
            data-action="toggle-custom-time"
            aria-expanded={timePanelOpen}
            onClick={() => {
              setCharMenuId(null);
              setTimePanelOpen((prev) => !prev);
            }}
            className={`cursor-pointer rounded-[6px] border px-2 py-1 text-[11.5px] font-medium transition-colors ${
              isEarlierThanPrevious
                ? 'border-[#FE55A8] bg-[#4A203E] text-[#FFD8EC]'
                : customTime.enabled
                  ? 'border-[#45DDFD]/80 bg-[#51476A] text-white'
                  : 'border-[#6B6483] bg-[#51476A] text-[#EFEBF5] hover:bg-[#6B6483] hover:text-white'
            }`}
          >
            {customTime.enabled && parsedCustom
              ? formatDateTimeBadge(parsedCustom)
              : t.timeBtnLabel}
          </button>
        </div>
      </div>

      {timePanelOpen && (
        <div className="flex flex-col gap-2 rounded-[6px] border border-[#2C2946] bg-[#29203B] px-2.5 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-1.5 text-[12px] font-medium text-[#EFEBF5]">
              <input
                type="checkbox"
                data-action="custom-time-enable"
                checked={customTime.enabled}
                onChange={(e) =>
                  onChangeCustomTime({ ...customTime, enabled: e.target.checked })
                }
                className="accent-[#45DDFD]"
              />
              <span>{t.timeCustomToggle}</span>
            </label>

            <div className="flex flex-wrap items-center gap-1.5">
              <select
                data-action="custom-time-year"
                aria-label={t.yearUnit}
                value={customTime.year}
                onChange={(e) => updateYearOrMonth(Number(e.target.value), customTime.month)}
                className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-2 py-1 text-[12px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
              >
                {YEARS_LIST.map((y) => (
                  <option key={y} value={y}>
                    {y}
                    {t.yearUnit}
                  </option>
                ))}
              </select>

              <select
                data-action="custom-time-month"
                aria-label={t.monthUnit}
                value={customTime.month}
                onChange={(e) => updateYearOrMonth(customTime.year, Number(e.target.value))}
                className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-2 py-1 text-[12px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
              >
                {MONTHS_LIST.map((m) => (
                  <option key={m} value={m}>
                    {m}
                    {t.monthUnit}
                  </option>
                ))}
              </select>

              <select
                data-action="custom-time-day"
                aria-label={t.dayUnit}
                value={customTime.day}
                onChange={(e) =>
                  onChangeCustomTime({
                    ...customTime,
                    enabled: true,
                    day: Number(e.target.value),
                  })
                }
                className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-2 py-1 text-[12px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
              >
                {daysList.map((d) => (
                  <option key={d} value={d}>
                    {d}
                    {t.dayUnit}
                  </option>
                ))}
              </select>

              <input
                type="time"
                data-action="custom-time-input"
                aria-label={t.timeCustomToggle}
                value={customTime.time}
                onChange={(e) =>
                  onChangeCustomTime({
                    ...customTime,
                    enabled: true,
                    time: e.target.value,
                  })
                }
                className={`rounded-[6px] border bg-[#3E365B] px-2 py-1 text-[12px] text-[#EFEBF5] outline-none ${
                  isEarlierThanPrevious
                    ? 'border-[#FE55A8] focus:border-[#FE55A8]'
                    : 'border-[#6B6483] focus:border-[#45DDFD]'
                }`}
              />

              <button
                type="button"
                data-action="custom-time-sync"
                onClick={onSyncCustomTimeNow}
                className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#51476A] px-2 py-1 text-[11px] text-[#E2DCEB] hover:bg-[#6B6483] hover:text-white"
              >
                {t.timeResetNow}
              </button>
            </div>
          </div>

          <div
            className={`text-[11px] ${
              isEarlierThanPrevious ? 'font-medium text-[#FF9BC9]' : 'text-[#C5BED4]'
            }`}
          >
            {isEarlierThanPrevious && minTimeLabel
              ? t.timeEarlierError(minTimeLabel)
              : minTimeLabel
                ? t.timeMinHint(minTimeLabel)
                : t.timeAnyHint}
          </div>
        </div>
      )}

      {editorMode !== 'closed' && (
        <div className="flex flex-col gap-2.5 rounded-[6px] border border-[#2C2946] bg-[#29203B] p-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <CharacterAvatar
              avatarType={draftAvatarType}
              customAvatarMediaId={draftCustomMediaId}
              size={30}
            />
            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              aria-label={t.charNamePlaceholder}
              placeholder={t.charNamePlaceholder}
              className="min-w-0 flex-1 rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-2.5 py-1.5 text-[13px] text-[#EFEBF5] outline-none focus:border-[#45DDFD]"
            />
            <input
              ref={avatarFileRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarFileChange}
              className="hidden"
            />
            <button
              type="button"
              data-action="char-avatar-upload"
              onClick={() => avatarFileRef.current?.click()}
              className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#51476A] px-2.5 py-1.5 text-[11.5px] text-[#EFEBF5] hover:bg-[#6B6483] hover:text-white"
            >
              {t.chooseImage}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {AVATAR_PRESETS.map((preset) => {
                const selected = !draftCustomMediaId && draftAvatarType === preset.type;
                return (
                  <button
                    key={preset.type}
                    type="button"
                    aria-label={preset.label}
                    onClick={() => {
                      setDraftAvatarType(preset.type);
                      setDraftCustomMediaId(undefined);
                    }}
                    className={`flex cursor-pointer items-center gap-1 rounded-[6px] px-1.5 py-1 text-[11px] transition-colors ${
                      selected
                        ? 'bg-[#51476A] text-white ring-1 ring-[#45DDFD]'
                        : 'bg-[#3E365B] text-[#C5BED4] hover:text-white'
                    }`}
                  >
                    <NightcordAvatar type={preset.type} size={18} />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-action="char-editor-cancel"
                onClick={() => setEditorMode('closed')}
                className="cursor-pointer rounded-[6px] px-2.5 py-1 text-[12px] text-[#C5BED4] hover:text-white"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                data-action="char-editor-save"
                onClick={handleSave}
                className="cursor-pointer rounded-[6px] border border-[#7D7694] bg-[#51476A] px-3 py-1 text-[12px] font-bold text-white hover:bg-[#6B6483]"
              >
                {editorMode === 'edit' ? t.save : t.add}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
