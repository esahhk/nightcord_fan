import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import type {
  AvatarType,
  CharacterProfile,
  CustomMessageTime,
  ErrorDiagnosticReport,
  MessageDateTime,
  UiLanguage,
} from '../types/nightcord';
import { createErrorDiagnosticReport } from '../utils/errorDiagnostics';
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
  recentActions?: string[];
  onSelectCharacter: (character: CharacterProfile) => void;
  onSaveCharacter: (draft: {
    id?: string;
    name: string;
    avatarType: AvatarType;
    customAvatarMediaId?: string;
    applyGlobally?: boolean;
  }) => void;
  onMentionCharacter: (name: string) => void;
  onTriggerImageUpload: () => void;
  onTriggerVideoUpload: () => void;
  onTriggerAudioUpload: () => void;
  customTime: CustomMessageTime;
  lastMessageDateTime: MessageDateTime | null;
  onChangeCustomTime: (next: CustomMessageTime) => void;
  onSyncCustomTimeNow: () => void;
  onInspectErrorReport?: (report: ErrorDiagnosticReport) => void;
}

export const RoleComposerBar = memo(function RoleComposerBar({
  lang,
  characters,
  activeCharacter,
  recentActions = [],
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
  onInspectErrorReport,
}: RoleComposerBarProps) {
  const t = getUiText(lang);
  const [editorMode, setEditorMode] = useState<'closed' | 'edit' | 'create'>('closed');
  const [timePanelOpen, setTimePanelOpen] = useState(false);
  const [charMenuId, setCharMenuId] = useState<string | null>(null);
  const [charMenuLeft, setCharMenuLeft] = useState(10);
  const [draftName, setDraftName] = useState('');
  const [draftAvatarType, setDraftAvatarType] = useState<AvatarType>('k');
  const [draftCustomMediaId, setDraftCustomMediaId] = useState<string | undefined>(undefined);
  const [applyGlobally, setApplyGlobally] = useState(false);
  const [editorError, setEditorError] = useState<{
    text: string;
    report: ErrorDiagnosticReport;
  } | null>(null);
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
        longPressTriggeredRef.current = false;
        setCharMenuId(null);
        setTimePanelOpen(false);
        setEditorMode('closed');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [charMenuId, timePanelOpen, editorMode]);

  const openEdit = () => {
    longPressTriggeredRef.current = false;
    setCharMenuId(null);
    setTimePanelOpen(false);
    setDraftName(activeCharacter.name);
    setDraftAvatarType(activeCharacter.avatarType);
    setDraftCustomMediaId(activeCharacter.customAvatarMediaId);
    setApplyGlobally(false);
    setEditorError(null);
    setEditorMode((prev) => (prev === 'edit' ? 'closed' : 'edit'));
  };

  const openCreate = () => {
    longPressTriggeredRef.current = false;
    setCharMenuId(null);
    setTimePanelOpen(false);
    setDraftName('');
    setDraftAvatarType('k');
    setDraftCustomMediaId(undefined);
    setApplyGlobally(false);
    setEditorError(null);
    setEditorMode((prev) => (prev === 'create' ? 'closed' : 'create'));
  };

  const handleAvatarFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    setEditorError(null);
    try {
      const mediaId = `avatar-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await saveLocalMediaBlob(mediaId, file);
      setDraftCustomMediaId(mediaId);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err || 'Storage write failed');
      const summary =
        lang === 'zh'
          ? `头像写入本地失败：${rawMsg}`
          : lang === 'ja'
            ? `アイコンの保存に失敗：${rawMsg}`
            : `Avatar save failed: ${rawMsg}`;
      setEditorError({
        text: summary,
        report: createErrorDiagnosticReport({
          category: 'storage',
          title: lang === 'zh' ? '头像保存失败' : lang === 'ja' ? 'アイコン保存エラー' : 'Avatar Save Error',
          summary,
          detail:
            lang === 'zh'
              ? '无法将图片写入浏览器 IndexedDB，可能配额已满或受隐私模式限制。'
              : lang === 'ja'
                ? '選択した画像をブラウザの IndexedDB に保存できませんでした。'
                : 'Unable to save selected image to IndexedDB.',
          technicalMessage: rawMsg,
          whatHappened:
            lang === 'zh'
              ? `上传角色头像「${file.name}」（${file.size} bytes）写入 IndexedDB 失败。`
              : lang === 'ja'
                ? `キャラ編集で画像「${file.name}」（${file.size} bytes）の保存に失敗。`
                : `Uploading character avatar "${file.name}" (${file.size} bytes) failed.`,
          uiLanguage: lang,
          code: 'CHAR_AVATAR_STORAGE_ERROR',
          contextItems: [
            { label: lang === 'zh' ? '文件' : lang === 'ja' ? 'ファイル' : 'File', value: `${file.name} (${file.size} bytes)`, group: 'storage' },
            { label: 'MIME', value: file.type || 'unknown', group: 'storage' },
            { label: lang === 'zh' ? '编辑模式' : lang === 'ja' ? '編集種別' : 'Editor Mode', value: editorMode, group: 'state' },
          ],
          recentActions,
          suggestions:
            lang === 'zh'
              ? ['更换较小体积的 PNG / JPG / WebP 图片。', '检查浏览器站点存储权限或隐私窗口限制。']
              : lang === 'ja'
                ? ['小さいサイズの PNG / JPG 画像をお試しください。', 'サイトのストレージ許可を確認してください。']
                : ['Try a smaller PNG/JPG/WebP file.', 'Verify browser storage permissions.'],
        }),
      });
    }
  };

  const handleSave = () => {
    if (!draftName.trim()) {
      setEditorError({
        text: t.errorCharNameRequired,
        report: createErrorDiagnosticReport({
          category: 'validation',
          title: lang === 'zh' ? '角色名称为空' : lang === 'ja' ? 'キャラ名が未入力' : 'Character Name Empty',
          summary: t.errorCharNameRequired,
          detail:
            lang === 'zh'
              ? '保存或新建角色时，名称不能为空或纯空格。'
              : lang === 'ja'
                ? '保存／追加には 1 文字以上の名前が必要です。'
                : 'Character name must contain at least one non-whitespace character.',
          technicalMessage: `EMPTY_CHARACTER_NAME (mode=${editorMode})`,
          whatHappened:
            lang === 'zh'
              ? `在角色编辑栏点击「${editorMode === 'edit' ? t.save : t.add}」时名称为空。`
              : lang === 'ja'
                ? `編集バーで「${editorMode === 'edit' ? t.save : t.add}」を押した際、名前が空欄でした。`
                : `Clicked "${editorMode === 'edit' ? t.save : t.add}" in role bar with empty name.`,
          uiLanguage: lang,
          code: 'EMPTY_CHARACTER_NAME',
          contextItems: [
            { label: lang === 'zh' ? '编辑模式' : lang === 'ja' ? '編集種別' : 'Editor Mode', value: editorMode, group: 'state' },
            { label: lang === 'zh' ? '当前角色' : lang === 'ja' ? '選択中キャラ' : 'Active Character', value: activeCharacter.name, group: 'state' },
            { label: lang === 'zh' ? '成员总数' : lang === 'ja' ? 'キャラ数' : 'Total Roles', value: String(characters.length), group: 'state' },
          ],
          recentActions,
          suggestions:
            lang === 'zh'
              ? ['在名称框输入非空白字符后重新保存。']
              : lang === 'ja'
                ? ['名前欄に入力してから保存してください。']
                : ['Enter a character name and save again.'],
        }),
      });
      return;
    }
    setEditorError(null);
    onSaveCharacter({
      id: editorMode === 'edit' ? activeCharacter.id : undefined,
      name: draftName,
      avatarType: draftAvatarType,
      customAvatarMediaId: draftCustomMediaId,
      applyGlobally,
    });
    setEditorMode('closed');
  };

  const buildCustomTimeReport = (): ErrorDiagnosticReport => {
    const errText = minTimeLabel ? t.timeEarlierError(minTimeLabel) : t.statusTimeInvalid;
    return createErrorDiagnosticReport({
      category: 'validation',
      title: lang === 'zh' ? '发送时间无效' : lang === 'ja' ? '送信時刻エラー' : 'Invalid Message Time',
      summary: errText,
      detail:
        lang === 'zh'
          ? '新消息的自定义发送时间须大于等于当前会话上一条消息，且为合法 24 小时制（HH:MM）。'
          : lang === 'ja'
            ? '送信時刻は直前メッセージ以降かつ有効な 24 時間表記（HH:MM）である必要があります。'
            : 'Custom timestamp must be valid 24h HH:MM and not earlier than the previous message.',
      technicalMessage: `CUSTOM_TIME_VALIDATION_FAILED: input=${customTime.year}-${customTime.month}-${customTime.day} ${customTime.time}, minRequired=${minTimeLabel ?? 'valid HH:MM'}`,
      whatHappened:
        lang === 'zh'
          ? '底部创作栏开启「自定义发送时间」后，输入的时间早于上一条消息或格式无效。'
          : lang === 'ja'
            ? '下部バーで指定した送信時刻が直前メッセージより前、または形式不正でした。'
            : 'Custom message time entered in composer is earlier than previous message or invalid.',
      uiLanguage: lang,
      code: parsedCustom ? 'TIME_EARLIER_THAN_PREVIOUS' : 'INVALID_TIME_FORMAT',
      contextItems: [
        {
          label: lang === 'zh' ? '输入时间' : lang === 'ja' ? '入力値' : 'Entered Time',
          value: `${customTime.year}/${customTime.month}/${customTime.day} ${customTime.time || '(empty)'}`,
          group: 'state',
        },
        ...(minTimeLabel
          ? [
              {
                label: lang === 'zh' ? '上一条消息时间' : lang === 'ja' ? '直前時刻' : 'Previous Message',
                value: minTimeLabel,
                group: 'state' as const,
              },
            ]
          : []),
        { label: lang === 'zh' ? '当前角色' : lang === 'ja' ? '選択中キャラ' : 'Character', value: activeCharacter.name, group: 'state' },
      ],
      recentActions,
      suggestions:
        lang === 'zh'
          ? ['点击「同步当前时间」快速填入有效时间，或手动调晚日期与时钟。', '无需指定时间时可取消勾选「自定义发送时间」。']
          : lang === 'ja'
            ? ['「現在時刻に合わせる」を押すか、日時を後ろに調整してください。']
            : ['Click Sync Now for a valid timestamp, or disable Custom Send Time.'],
    });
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
  const hasDrawerOpen = timePanelOpen || editorMode !== 'closed';

  return (
    <div
      ref={barContainerRef}
      data-testid="studio-composer-dock"
      className="relative mb-2 rounded-[8px] border border-[#2C2946] bg-[#3E365B] shadow-[0_6px_20px_rgba(20,16,36,0.35)]"
    >
      {menuTargetChar && (
        <>
          <button
            type="button"
            aria-label="閉じる"
            onClick={() => {
              longPressTriggeredRef.current = false;
              setCharMenuId(null);
            }}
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
                longPressTriggeredRef.current = false;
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

      {/* Tier 1: Speaker selector & character roster actions */}
      <div className="flex flex-col gap-1.5 rounded-t-[7px] border-b border-[#2C2946] px-2.5 py-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="hidden shrink-0 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#A8A0B9] sm:inline">
            {t.studioSpeakerLabel}
          </span>
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pb-0.5">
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
                    className={`flex shrink-0 cursor-pointer touch-manipulation select-none items-center gap-1.5 rounded-[6px] border px-2 py-1 text-[12px] font-medium transition-colors ${
                      active
                        ? 'border-[#6B6483]/80 bg-[#51476A] text-white shadow-[inset_0_-2px_0_#45DDFD]'
                        : 'border-transparent bg-[#29203B]/75 text-[#C5BED4] hover:border-[#6B6483]/50 hover:bg-[#51476A]/65 hover:text-white'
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
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:border-l sm:border-[#2C2946] sm:pl-2">
          <button
            type="button"
            data-action="char-edit"
            onClick={openEdit}
            className="flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-[5px] border border-[#2C2946] bg-[#29203B]/90 px-2 py-1 text-[11.5px] font-medium text-[#D2CCE0] transition-colors hover:border-[#6B6483] hover:bg-[#51476A] hover:text-white"
          >
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
              <path d="M11.3 2.5 13.5 4.7 5.4 12.8 2.6 13.4 3.2 10.6Z" strokeLinejoin="round" />
            </svg>
            <span>{t.editChar}</span>
          </button>
          <button
            type="button"
            data-action="char-create"
            onClick={openCreate}
            className="flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-[5px] border border-[#2C2946] bg-[#29203B]/90 px-2 py-1 text-[11.5px] font-medium text-[#D2CCE0] transition-colors hover:border-[#6B6483] hover:bg-[#51476A] hover:text-white"
          >
            <span>{t.addChar}</span>
          </button>
        </div>
      </div>

      {/* Tier 2: Recessed media segment strip + gesture hint + timestamp trigger */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 bg-[#332B4C] px-2.5 py-1.5 ${
          hasDrawerOpen ? '' : 'rounded-b-[7px]'
        }`}
      >
        <div className="inline-flex flex-wrap items-center gap-0.5 rounded-[6px] border border-[#2C2946] bg-[#29203B] p-0.5">
          <button
            type="button"
            data-action="send-image"
            aria-label={t.sendImage}
            onClick={onTriggerImageUpload}
            className="flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-[4px] px-2 py-1 text-[11.5px] font-medium text-[#D2CCE0] transition-colors hover:bg-[#51476A] hover:text-white"
          >
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.45" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
              <rect x="2" y="2.8" width="12" height="10.4" rx="1.6" />
              <circle cx="5.4" cy="6" r="1.1" fill="currentColor" stroke="none" />
              <path d="m3.5 11.4 2.9-2.8 2.1 2 2-2.2 2 3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>{t.sendImage}</span>
          </button>
          <button
            type="button"
            data-action="send-mp4"
            aria-label={t.sendMp4}
            onClick={onTriggerVideoUpload}
            className="flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-[4px] px-2 py-1 text-[11.5px] font-medium text-[#D2CCE0] transition-colors hover:bg-[#51476A] hover:text-white"
          >
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.45" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
              <rect x="1.8" y="3.5" width="9" height="9" rx="1.5" />
              <path d="m10.8 6.6 3.4-2v6.8l-3.4-2Z" strokeLinejoin="round" />
            </svg>
            <span>{t.sendMp4}</span>
          </button>
          <button
            type="button"
            data-action="send-mp3"
            aria-label={t.sendMp3}
            onClick={onTriggerAudioUpload}
            className="flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-[4px] px-2 py-1 text-[11.5px] font-medium text-[#D2CCE0] transition-colors hover:bg-[#51476A] hover:text-white"
          >
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.45" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
              <path d="M6.2 11.8V3.7l6.4-1.3v8.1" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="4.5" cy="12.1" r="1.7" />
              <circle cx="10.9" cy="10.8" r="1.7" />
            </svg>
            <span>{t.sendMp3}</span>
          </button>
        </div>

        <span className="hidden min-w-0 truncate text-[11px] text-[#A8A0B9] xl:block">
          {t.studioGestureHint}
        </span>

        <button
          type="button"
          data-action="toggle-custom-time"
          aria-expanded={timePanelOpen}
          onClick={() => {
            setCharMenuId(null);
            setTimePanelOpen((prev) => !prev);
          }}
          className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[6px] border px-2.5 py-1 text-[11.5px] font-medium tabular-nums transition-colors ${
            isEarlierThanPrevious
              ? 'border-[#FE55A8] bg-[#4A203E] text-[#FFD8EC]'
              : customTime.enabled
                ? 'border-[#45DDFD] bg-[#29203B] text-[#45DDFD]'
                : 'border-[#2C2946] bg-[#29203B] text-[#D2CCE0] hover:border-[#6B6483] hover:bg-[#51476A] hover:text-white'
          }`}
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.45" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
            <circle cx="8" cy="8" r="5.6" />
            <path d="M8 4.8v3.5l2.3 1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>
            {customTime.enabled && parsedCustom
              ? formatDateTimeBadge(parsedCustom)
              : t.timeBtnLabel}
          </span>
        </button>
      </div>

      {/* Integrated drawers (flat #29203B beneath #2C2946 hairline) */}
      {hasDrawerOpen && (
        <div className="nc-scroll max-h-[34dvh] divide-y divide-[#2C2946] rounded-b-[7px] border-t border-[#2C2946] bg-[#29203B]">
          {timePanelOpen && (
            <div className="flex flex-col gap-2 px-3 py-2.5">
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

                <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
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
                    className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#51476A] px-2.5 py-1 text-[11px] font-medium text-[#E2DCEB] hover:bg-[#6B6483] hover:text-white"
                  >
                    {t.timeResetNow}
                  </button>
                </div>
              </div>

              <div
                data-testid="custom-time-hint"
                className={`flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                  isEarlierThanPrevious ? 'font-medium text-[#FF9BC9]' : 'text-[#C5BED4]'
                }`}
              >
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  {isEarlierThanPrevious
                    ? minTimeLabel
                      ? t.timeEarlierError(minTimeLabel)
                      : t.statusTimeInvalid
                    : minTimeLabel
                      ? t.timeMinHint(minTimeLabel)
                      : t.timeAnyHint}
                </span>
                {isEarlierThanPrevious && onInspectErrorReport && (
                  <button
                    type="button"
                    data-action="custom-time-error-details"
                    onClick={() => onInspectErrorReport(buildCustomTimeReport())}
                    className="shrink-0 cursor-pointer rounded border border-[#FE55A8]/60 bg-[#3E365B] px-2 py-0.5 text-[10.5px] font-semibold text-[#FFD8EC] hover:border-[#FE55A8] hover:text-white"
                  >
                    {t.errorDetailsBtn}
                  </button>
                )}
              </div>
            </div>
          )}

          {editorMode !== 'closed' && (
            <div className="flex flex-col gap-2.5 px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <CharacterAvatar
                  avatarType={draftAvatarType}
                  customAvatarMediaId={draftCustomMediaId}
                  size={30}
                />
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => {
                    setDraftName(e.target.value);
                    if (editorError) {
                      setEditorError(null);
                    }
                  }}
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
                  className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#51476A] px-2.5 py-1.5 text-[11.5px] font-medium text-[#EFEBF5] hover:bg-[#6B6483] hover:text-white"
                >
                  {t.chooseImage}
                </button>
              </div>

              {editorError && (
                <div
                  data-testid="char-editor-error"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[5px] border border-[#FE55A8]/60 bg-[#4A203E]/80 px-2.5 py-1.5 text-[11px] text-[#FF9BC9]"
                >
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{editorError.text}</span>
                  {onInspectErrorReport && (
                    <button
                      type="button"
                      data-action="char-editor-error-details"
                      onClick={() => onInspectErrorReport(editorError.report)}
                      className="shrink-0 cursor-pointer rounded border border-[#FE55A8]/70 bg-[#29203B] px-2 py-0.5 text-[10.5px] font-semibold text-[#FFD8EC] hover:border-[#FE55A8] hover:text-white"
                    >
                      {t.errorDetailsBtn}
                    </button>
                  )}
                </div>
              )}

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
                        className={`flex cursor-pointer items-center gap-1 rounded-[6px] border px-2 py-1 text-[11px] transition-colors ${
                          selected
                            ? 'border-[#45DDFD] bg-[#51476A] text-white'
                            : 'border-transparent bg-[#3E365B] text-[#C5BED4] hover:border-[#6B6483] hover:text-white'
                        }`}
                      >
                        <NightcordAvatar type={preset.type} size={18} />
                        <span>{preset.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex cursor-pointer items-center gap-2 text-[11.5px] font-medium text-[#D8D2E3] hover:text-white">
                    <input
                      type="checkbox"
                      data-action="char-editor-apply-global"
                      checked={applyGlobally}
                      onChange={(e) => setApplyGlobally(e.target.checked)}
                      className="h-3.5 w-3.5 shrink-0 accent-[#45DDFD]"
                    />
                    <span>{t.charApplyGlobalLabel}</span>
                  </label>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-action="char-editor-cancel"
                      onClick={() => {
                        setEditorError(null);
                        setEditorMode('closed');
                      }}
                      className="cursor-pointer rounded-[6px] px-2.5 py-1 text-[12px] text-[#C5BED4] hover:text-white"
                    >
                      {t.cancel}
                    </button>
                    <button
                      type="button"
                      data-action="char-editor-save"
                      onClick={handleSave}
                      className="cursor-pointer rounded-[6px] bg-[#45DDFD] px-3 py-1 text-[12px] font-bold text-[#29203B] transition-colors hover:bg-[#7BE7FE]"
                    >
                      {editorMode === 'edit' ? t.save : t.add}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
