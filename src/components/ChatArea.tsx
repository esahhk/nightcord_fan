import { Fragment, memo, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  AppMode,
  AvatarType,
  CharacterProfile,
  ChatAttachment,
  ChatFileMedia,
  ChatMessage,
  CustomMessageTime,
  ErrorDiagnosticReport,
  MessageDateTime,
  UiLanguage,
} from '../types/nightcord';
import { getUiText } from '../utils/i18n';
import {
  CharacterAvatar,
  LocalFileMediaCard,
  LocalImageCard,
  LocalVoicePlayer,
} from './LocalMedia';
import { WorkChannelIcon } from './NightcordArt';
import { RoleComposerBar } from './RoleComposerBar';

interface ChatAreaProps {
  lang: UiLanguage;
  channelTitle: string;
  mode: AppMode;
  messages: ChatMessage[];
  characters: CharacterProfile[];
  activeCharacter: CharacterProfile;
  inputValue: string;
  formatActive: boolean;
  onOpenSidebar: () => void;
  onInputChange: (value: string) => void;
  onSubmitMessage: (event: FormEvent<HTMLFormElement>) => void;
  onChatHeaderClick: () => void;
  onMessageClick: (message: ChatMessage) => void;
  onDeleteMessage: (messageId: string) => void;
  onAvatarClick: (memberId: string, username: string) => void;
  onFileDownload: (file: ChatAttachment) => void;
  onMentionCharacter: (name: string) => void;
  onFormatClick: () => void;
  onEmojiClick: () => void;
  onAttachClick: () => void;
  onSelectCharacter: (character: CharacterProfile) => void;
  onSaveCharacter: (draft: {
    id?: string;
    name: string;
    avatarType: AvatarType;
    customAvatarMediaId?: string;
    applyGlobally?: boolean;
  }) => void;
  onTriggerImageUpload: () => void;
  onTriggerVideoUpload: () => void;
  onTriggerAudioUpload: () => void;
  customTime: CustomMessageTime;
  lastMessageDateTime: MessageDateTime | null;
  onChangeCustomTime: (next: CustomMessageTime) => void;
  onSyncCustomTimeNow: () => void;
  isPlaying?: boolean;
  animatedFromIndex?: number | null;
  aiMode?: boolean;
  aiGeneratingName?: string | null;
  recentActions?: string[];
  onEditMessage?: (messageId: string, nextText: string) => void;
  onRegenerateMessage?: (messageId: string) => void;
  onCopyMessage?: (text: string) => void;
  onStopAi?: () => void;
  onSwitchImmersiveMode?: () => void;
  onInspectErrorReport?: (report: ErrorDiagnosticReport) => void;
}

export const ChatArea = memo(function ChatArea({
  lang,
  channelTitle,
  mode,
  messages,
  characters,
  activeCharacter,
  inputValue,
  formatActive,
  onOpenSidebar,
  onInputChange,
  onSubmitMessage,
  onChatHeaderClick,
  onMessageClick,
  onDeleteMessage,
  onAvatarClick,
  onFileDownload,
  onMentionCharacter,
  onFormatClick,
  onEmojiClick,
  onAttachClick,
  onSelectCharacter,
  onSaveCharacter,
  onTriggerImageUpload,
  onTriggerVideoUpload,
  onTriggerAudioUpload,
  customTime,
  lastMessageDateTime,
  onChangeCustomTime,
  onSyncCustomTimeNow,
  isPlaying = false,
  animatedFromIndex = null,
  aiMode = false,
  aiGeneratingName = null,
  recentActions = [],
  onEditMessage,
  onRegenerateMessage,
  onCopyMessage,
  onStopAi,
  onSwitchImmersiveMode,
  onInspectErrorReport,
}: ChatAreaProps) {
  const t = getUiText(lang);
  const canCompose = mode === 'studio' || aiMode;
  const isStudioEditMode = mode === 'studio' && !aiMode && !isPlaying;
  const streamRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const inlineEditRef = useRef<HTMLTextAreaElement | null>(null);
  const prevCountRef = useRef(messages.length);
  const longPressTimerRef = useRef<number | null>(null);

  const [previewImage, setPreviewImage] = useState<{ url: string; filename: string } | null>(null);
  const [previewVideo, setPreviewVideo] = useState<{ url: string; filename: string } | null>(null);
  const [previewText, setPreviewText] = useState<{
    text: string;
    filename: string;
    url?: string;
  } | null>(null);
  const [previewFileInfo, setPreviewFileInfo] = useState<ChatFileMedia | null>(null);
  const [mentionPickerOpen, setMentionPickerOpen] = useState(false);
  const [avatarMenuMsgId, setAvatarMenuMsgId] = useState<string | null>(null);
  const [avatarMenuFlipUp, setAvatarMenuFlipUp] = useState(false);
  const [deleteMenuMsgId, setDeleteMenuMsgId] = useState<string | null>(null);
  const [deleteMenuFlipUp, setDeleteMenuFlipUp] = useState(false);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');

  useEffect(() => {
    if (messages.length > prevCountRef.current && streamRef.current) {
      if (isPlaying) {
        streamRef.current.scrollTo({
          top: streamRef.current.scrollHeight,
          behavior: 'smooth',
        });
      } else {
        streamRef.current.scrollTop = streamRef.current.scrollHeight;
      }
    }
    prevCountRef.current = messages.length;
  }, [messages.length, isPlaying]);

  useEffect(() => {
    if (!canCompose) {
      setMentionPickerOpen(false);
      setAvatarMenuMsgId(null);
      setDeleteMenuMsgId(null);
      setEditingMsgId(null);
    }
  }, [canCompose]);

  useEffect(() => {
    if (!editingMsgId) {
      return;
    }
    const keepInlineEditorInStream = () => {
      const container = streamRef.current;
      if (!container) {
        return;
      }
      const el = container.querySelector<HTMLElement>(`[data-inline-editor="${editingMsgId}"]`);
      if (!el) {
        return;
      }
      const cRect = container.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      const pad = 12;
      if (eRect.bottom > cRect.bottom - pad) {
        container.scrollTop += eRect.bottom - (cRect.bottom - pad);
      } else if (eRect.top < cRect.top + pad) {
        container.scrollTop -= (cRect.top + pad) - eRect.top;
      }
    };

    const raf = window.requestAnimationFrame(() => {
      const textarea = inlineEditRef.current;
      if (textarea) {
        try {
          textarea.focus({ preventScroll: true });
          const endPos = textarea.value.length;
          textarea.setSelectionRange(endPos, endPos);
        } catch {
          textarea.focus();
        }
      }
      keepInlineEditorInStream();
    });
    const t1 = window.setTimeout(keepInlineEditorInStream, 180);
    const t2 = window.setTimeout(keepInlineEditorInStream, 380);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', keepInlineEditorInStream);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      vv?.removeEventListener('resize', keepInlineEditorInStream);
    };
  }, [editingMsgId]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        longPressTriggeredRef.current = false;
        setPreviewImage(null);
        setPreviewVideo(null);
        setPreviewText(null);
        setMentionPickerOpen(false);
        setAvatarMenuMsgId(null);
        setDeleteMenuMsgId(null);
        setEditingMsgId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressOriginRef.current = null;
  };

  const handleLongPressMove = (x: number, y: number) => {
    const origin = pressOriginRef.current;
    if (!origin) {
      return;
    }
    if (Math.hypot(x - origin.x, y - origin.y) > 8) {
      clearLongPress();
    }
  };

  const shouldFlipMenuUp = (targetEl: HTMLElement | null, neededHeight: number): boolean => {
    if (!targetEl) {
      return false;
    }
    const rect = targetEl.getBoundingClientRect();
    const containerBottom = streamRef.current
      ? streamRef.current.getBoundingClientRect().bottom
      : window.innerHeight;
    const containerTop = streamRef.current
      ? streamRef.current.getBoundingClientRect().top
      : 0;
    const spaceBelow = containerBottom - rect.bottom;
    const spaceAbove = rect.top - containerTop;
    return spaceBelow < neededHeight && spaceAbove > spaceBelow;
  };

  const startLongPress = (callback: () => void, x: number, y: number) => {
    if (!canCompose) {
      return;
    }
    window.getSelection?.()?.removeAllRanges();
    clearLongPress();
    longPressTriggeredRef.current = false;
    pressOriginRef.current = { x, y };
    longPressTimerRef.current = window.setTimeout(() => {
      window.getSelection?.()?.removeAllRanges();
      longPressTriggeredRef.current = true;
      callback();
      pressOriginRef.current = null;
    }, 360);
  };

  const handleMentionPick = (name: string) => {
    onMentionCharacter(name);
    setMentionPickerOpen(false);
    setAvatarMenuMsgId(null);
    inputRef.current?.focus();
  };

  const handleEmoji = () => {
    onEmojiClick();
    inputRef.current?.focus();
  };

  return (
    <main className="flex min-w-0 flex-1 flex-col bg-[#51476A]">
      <header className="flex h-[52px] min-h-[52px] w-full shrink-0 select-none items-center justify-between gap-2 border-b border-[#2C2946] px-2.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-1">
          <button
            type="button"
            data-action="sidebar-open"
            aria-label="チャンネル一覧を開く"
            onClick={onOpenSidebar}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-md text-[#EFEBF5] transition-colors hover:bg-[#6B6483] hover:text-white md:hidden"
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <path
                d="M2.5 4.5H15.5M2.5 9H15.5M2.5 13.5H15.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </button>
          <button
            type="button"
            data-action="chat-header"
            aria-label={`チャンネルヘッダー：${channelTitle}`}
            onClick={onChatHeaderClick}
            className="flex min-w-0 cursor-pointer items-center gap-2.5 rounded-md bg-transparent px-1 py-1 text-left transition-opacity hover:opacity-85"
          >
            <WorkChannelIcon size={22} />
            <h1 className="truncate text-[15px] font-bold text-[#EFEBF5]">{channelTitle}</h1>
          </button>
        </div>

        {isStudioEditMode && onSwitchImmersiveMode && (
          <button
            type="button"
            data-action="switch-immersive-cta"
            onClick={onSwitchImmersiveMode}
            className="inline-flex h-[30px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[6px] bg-[#FFDD57] px-2.5 text-[11.5px] font-bold text-[#29203B] shadow-[0_2px_8px_rgba(0,0,0,0.28)] transition-colors hover:bg-[#FFE67D] active:scale-[0.98] sm:h-[32px] sm:px-3 sm:text-[12px]"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M2.5 12C4.8 7.5 8.1 5.5 12 5.5C15.9 5.5 19.2 7.5 21.5 12C19.2 16.5 15.9 18.5 12 18.5C8.1 18.5 4.8 16.5 2.5 12Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <circle cx="12" cy="12" r="2.75" fill="currentColor" />
            </svg>
            <span>{t.switchImmersiveBtn}</span>
          </button>
        )}
      </header>

      <div
        ref={streamRef}
        data-testid="message-stream"
        className="nc-scroll flex flex-1 flex-col gap-3.5 px-3.5 pt-3.5 pb-4 sm:gap-[15px] sm:px-6 sm:pt-4"
      >
        {messages.length === 0 ? (
          isPlaying ? null : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2.5 py-12 text-center text-[#C5BED4]">
              <WorkChannelIcon size={34} />
              <div className="text-[13.5px] font-semibold text-[#EFEBF5]">
                {aiMode ? t.aiEmptyTitle(channelTitle) : t.emptyConvTitle(channelTitle)}
              </div>
              <div className="max-w-[400px] px-4 text-[12px] leading-[1.5]">
                {aiMode
                  ? t.aiEmptySub
                  : isStudioEditMode
                    ? t.emptyConvSubStudio
                    : t.emptyConvSub}
              </div>
            </div>
          )
        ) : (
          messages.map((msg, idx) => {
            const shouldAnimate = animatedFromIndex !== null && idx >= animatedFromIndex;
            const hasMedia = Boolean(
              msg.fileMedia || msg.imageMedia || msg.voiceMedia || (msg.attachments && msg.attachments.length > 0)
            );
            return (
              <Fragment key={msg.id}>
                {msg.dividerBefore && (
                  <div
                    data-divider-for-message-id={msg.id}
                    className={`my-[3px] flex items-center gap-3.5 ${
                      shouldAnimate ? 'nc-msg-enter' : ''
                    }`}
                  >
                    <div className="h-px flex-1 bg-[#6B6483]" />
                    <span className="shrink-0 whitespace-nowrap text-[11px] font-medium text-[#D5CFE1]">
                      {msg.dividerBefore}
                    </span>
                    <div className="h-px flex-1 bg-[#6B6483]" />
                  </div>
                )}

                <div
                  data-message-id={msg.id}
                  onPointerDown={(e) => {
                    if (editingMsgId === msg.id) {
                      return;
                    }
                    const targetEl = e.target as HTMLElement | null;
                    if (targetEl?.closest('input, textarea, select, button, audio, video, a')) {
                      return;
                    }
                    window.getSelection?.()?.removeAllRanges();
                    const rowEl = e.currentTarget;
                    startLongPress(
                      () => {
                        setAvatarMenuMsgId(null);
                        setDeleteMenuFlipUp(shouldFlipMenuUp(rowEl, 160));
                        setDeleteMenuMsgId(msg.id);
                      },
                      e.clientX,
                      e.clientY
                    );
                  }}
                  onPointerMove={(e) => handleLongPressMove(e.clientX, e.clientY)}
                  onPointerUp={clearLongPress}
                  onPointerLeave={clearLongPress}
                  onPointerCancel={clearLongPress}
                  onContextMenu={(e) => {
                    if (canCompose) {
                      e.preventDefault();
                      window.getSelection?.()?.removeAllRanges();
                      setAvatarMenuMsgId(null);
                      setDeleteMenuFlipUp(shouldFlipMenuUp(e.currentTarget, 130));
                      setDeleteMenuMsgId(msg.id);
                    }
                  }}
                  className={`group relative flex touch-manipulation select-none items-start gap-[13px] rounded-[6px] transition-colors ${
                    isStudioEditMode
                      ? 'pr-8 hover:bg-[#3E365B]/55'
                      : 'hover:bg-[#3E365B]/40'
                  } ${shouldAnimate ? 'nc-msg-enter' : ''}`}
                >
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      data-action={`avatar-${msg.memberId}`}
                      aria-label={`${msg.username}のプロフィール`}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        if (msg.memberId === '__user__') {
                          return;
                        }
                        const btnEl = e.currentTarget;
                        startLongPress(
                          () => {
                            setDeleteMenuMsgId(null);
                            setAvatarMenuFlipUp(shouldFlipMenuUp(btnEl, 64));
                            setAvatarMenuMsgId(msg.id);
                          },
                          e.clientX,
                          e.clientY
                        );
                      }}
                      onPointerMove={(e) => {
                        e.stopPropagation();
                        handleLongPressMove(e.clientX, e.clientY);
                      }}
                      onPointerUp={(e) => {
                        e.stopPropagation();
                        clearLongPress();
                      }}
                      onPointerLeave={clearLongPress}
                      onPointerCancel={clearLongPress}
                      onContextMenu={(e) => {
                        if (canCompose && msg.memberId !== '__user__') {
                          e.preventDefault();
                          e.stopPropagation();
                          window.getSelection?.()?.removeAllRanges();
                          setDeleteMenuMsgId(null);
                          setAvatarMenuFlipUp(shouldFlipMenuUp(e.currentTarget, 64));
                          setAvatarMenuMsgId(msg.id);
                        }
                      }}
                      onClick={() => {
                        if (longPressTriggeredRef.current) {
                          longPressTriggeredRef.current = false;
                          return;
                        }
                        onAvatarClick(msg.memberId, msg.username);
                      }}
                      className="shrink-0 cursor-pointer touch-manipulation select-none rounded-full bg-transparent p-0"
                    >
                      <CharacterAvatar
                        avatarType={msg.avatar}
                        customAvatarMediaId={msg.customAvatarMediaId}
                        size={36}
                      />
                    </button>

                    {canCompose && avatarMenuMsgId === msg.id && (
                      <>
                        <button
                          type="button"
                          aria-label="閉じる"
                          onClick={(e) => {
                            e.stopPropagation();
                            longPressTriggeredRef.current = false;
                            setAvatarMenuMsgId(null);
                          }}
                          className="fixed inset-0 z-40 cursor-default bg-transparent"
                        />
                        <div
                          className={`nc-modal-enter absolute left-0 z-50 min-w-[120px] max-w-[calc(100vw-32px)] rounded-[8px] border border-[#6B6483] bg-[#29203B] p-1 shadow-[0_10px_28px_rgba(0,0,0,0.55)] ${
                            avatarMenuFlipUp ? 'bottom-[40px]' : 'top-[40px]'
                          }`}
                        >
                          <button
                            type="button"
                            data-action={`avatar-mention-${msg.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              longPressTriggeredRef.current = false;
                              handleMentionPick(msg.username);
                            }}
                            className="w-full cursor-pointer rounded-[6px] px-2.5 py-1.5 text-left text-[12px] font-medium text-[#EFEBF5] transition-colors hover:bg-[#51476A]"
                          >
                            {t.mentionTargetBtn(msg.username)}
                          </button>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="mb-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <button
                        type="button"
                        data-action={`message-author-${msg.id}`}
                        onClick={() => onMessageClick(msg)}
                        className="cursor-pointer bg-transparent p-0 text-[13.5px] font-bold text-[#EFEBF5] hover:underline"
                      >
                        {msg.username}
                      </button>
                      <span className="shrink-0 whitespace-nowrap text-[10.5px] font-normal text-[#C5BED4]">
                        {msg.timestamp}
                      </span>
                    </div>

                    {msg.fileMedia && (
                      <LocalFileMediaCard
                        media={msg.fileMedia}
                        onPreviewImage={(url, filename) => setPreviewImage({ url, filename })}
                        onPreviewVideo={(url, filename) => setPreviewVideo({ url, filename })}
                        onPreviewText={(text, filename, url) =>
                          setPreviewText({ text, filename, url })
                        }
                        onOpenShellFile={(media) => setPreviewFileInfo(media)}
                      />
                    )}

                    {msg.imageMedia && (
                      <LocalImageCard
                        media={msg.imageMedia}
                        onPreview={(url, filename) => setPreviewImage({ url, filename })}
                      />
                    )}

                    {msg.voiceMedia && <LocalVoicePlayer media={msg.voiceMedia} />}

                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="mt-1.5 flex flex-col gap-2">
                        {msg.attachments.map((file) => (
                          <button
                            key={file.id}
                            type="button"
                            data-action={`download-${file.id}`}
                            aria-label={`${file.filename}をダウンロード`}
                            onClick={() => onFileDownload(file)}
                            className="flex h-[54px] w-full max-w-[310px] cursor-pointer items-center justify-between rounded-[6px] border border-[#7D7694] bg-[#6B6483] px-3.5 text-left transition-all hover:bg-[#766F8E] active:scale-[0.99]"
                          >
                            <span className="flex min-w-0 items-center gap-3">
                              <svg
                                width="26"
                                height="32"
                                viewBox="0 0 26 32"
                                fill="none"
                                className="shrink-0"
                                aria-hidden="true"
                              >
                                <path
                                  d="M3 1.5H17.5L23.5 7.5V29.5C23.5 30.1 23.0 30.5 22.4 30.5H3C2.4 30.5 2 30.1 2 29.5V2.5C2 1.9 2.4 1.5 3 1.5Z"
                                  stroke="#E2DCEB"
                                  strokeWidth="1.5"
                                  strokeLinejoin="round"
                                />
                                <path
                                  d="M17.5 1.5V7.5H23.5"
                                  stroke="#E2DCEB"
                                  strokeWidth="1.5"
                                  strokeLinejoin="round"
                                />
                                <text
                                  x="12.8"
                                  y="21.5"
                                  textAnchor="middle"
                                  fill="#E2DCEB"
                                  fontSize="7"
                                  fontWeight="700"
                                  fontFamily="Inter, sans-serif"
                                >
                                  {file.fileType}
                                </text>
                              </svg>
                              <span className="flex min-w-0 flex-col">
                                <span className="truncate text-[13.5px] leading-[1.25] font-bold text-white">
                                  {file.filename}
                                </span>
                                <span className="mt-0.5 text-[10.5px] font-normal text-[#D8D2E3]">
                                  {file.sizeLabel}
                                </span>
                              </span>
                            </span>
                            <span className="flex shrink-0 items-center justify-center p-1 text-[#EFEBF5]">
                              <svg
                                width="16"
                                height="16"
                                viewBox="0 0 16 16"
                                fill="currentColor"
                                aria-hidden="true"
                              >
                                <path d="M3.5 3.5H12.5L8 9.5L3.5 3.5Z" />
                                <rect x="3" y="11" width="10" height="1.7" rx="0.5" />
                              </svg>
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {editingMsgId === msg.id ? (
                      <div
                        data-inline-editor={msg.id}
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => e.stopPropagation()}
                        className="mt-1 flex flex-col gap-1.5 rounded-[7px] border border-[#6B6483] bg-[#29203B] p-2"
                      >
                        <textarea
                          ref={inlineEditRef}
                          data-action={`edit-message-input-${msg.id}`}
                          value={editingDraft}
                          onChange={(e) => setEditingDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              e.stopPropagation();
                              setEditingMsgId(null);
                              return;
                            }
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              if ((editingDraft.trim() || hasMedia) && onEditMessage) {
                                onEditMessage(msg.id, editingDraft);
                              }
                              setEditingMsgId(null);
                            }
                          }}
                          rows={2}
                          className="nc-scroll w-full resize-y rounded-[5px] border border-[#6B6483] bg-[#3E365B] px-2.5 py-1.5 text-[16px] text-[#EFEBF5] outline-none focus:border-[#45DDFD] sm:text-[13px]"
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            data-action={`edit-message-cancel-${msg.id}`}
                            onClick={() => setEditingMsgId(null)}
                            className="cursor-pointer rounded-[5px] bg-[#3E365B] px-2.5 py-1 text-[11px] font-medium text-[#D5CFE1] hover:bg-[#51476A]"
                          >
                            {t.cancel}
                          </button>
                          <button
                            type="button"
                            data-action={`edit-message-save-${msg.id}`}
                            disabled={!editingDraft.trim() && !hasMedia}
                            onClick={() => {
                              if ((editingDraft.trim() || hasMedia) && onEditMessage) {
                                onEditMessage(msg.id, editingDraft);
                                setEditingMsgId(null);
                              }
                            }}
                            className="cursor-pointer rounded-[5px] bg-[#45DDFD] px-2.5 py-1 text-[11px] font-bold text-[#29203B] transition-colors hover:bg-[#6BE6FF] disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            {t.saveEditBtn}
                          </button>
                        </div>
                      </div>
                    ) : (
                      msg.text && (
                        <div
                          className={`break-words [overflow-wrap:anywhere] text-[13.5px] leading-[1.44] ${
                            msg.isBold ? 'font-bold text-white' : 'font-normal text-[#EFEBF5]'
                          } ${
                            msg.fileMedia || msg.imageMedia || msg.attachments?.length ? 'mt-2' : ''
                          }`}
                        >
                          {msg.text}
                        </div>
                      )
                    )}
                  </div>

                  {isStudioEditMode && editingMsgId !== msg.id && (
                    <button
                      type="button"
                      data-action={`msg-menu-${msg.id}`}
                      aria-label={`${msg.username} ${t.editMessageBtn} / ${t.deleteMessageBtn}`}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        longPressTriggeredRef.current = false;
                        setAvatarMenuMsgId(null);
                        const rowEl = e.currentTarget.closest('[data-message-id]') as HTMLElement | null;
                        setDeleteMenuFlipUp(shouldFlipMenuUp(rowEl ?? e.currentTarget, 130));
                        setDeleteMenuMsgId((prev) => (prev === msg.id ? null : msg.id));
                      }}
                      className={`absolute right-1 top-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded-[5px] text-[#C5BED4] transition-opacity hover:bg-[#51476A] hover:text-white ${
                        deleteMenuMsgId === msg.id
                          ? 'bg-[#51476A] text-white opacity-100'
                          : 'opacity-55 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100'
                      }`}
                    >
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                        <circle cx="3.2" cy="8" r="1.25" />
                        <circle cx="8" cy="8" r="1.25" />
                        <circle cx="12.8" cy="8" r="1.25" />
                      </svg>
                    </button>
                  )}

                  {canCompose && deleteMenuMsgId === msg.id && (
                    <>
                      <button
                        type="button"
                        aria-label="閉じる"
                        onClick={(e) => {
                          e.stopPropagation();
                          longPressTriggeredRef.current = false;
                          setDeleteMenuMsgId(null);
                        }}
                        className="fixed inset-0 z-40 cursor-default bg-transparent"
                      />
                      <div
                        className={`nc-modal-enter absolute right-2 z-50 min-w-[126px] max-w-[calc(100vw-32px)] rounded-[8px] border border-[#6B6483] bg-[#29203B] p-1 shadow-[0_10px_28px_rgba(0,0,0,0.55)] ${
                          deleteMenuFlipUp ? 'bottom-8' : 'top-1'
                        }`}
                      >
                        {aiMode && onRegenerateMessage && (
                          <button
                            type="button"
                            disabled={Boolean(aiGeneratingName)}
                            data-action={`regenerate-message-${msg.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              longPressTriggeredRef.current = false;
                              onRegenerateMessage(msg.id);
                              setDeleteMenuMsgId(null);
                            }}
                            className="w-full cursor-pointer rounded-[6px] px-2.5 py-1.5 text-left text-[12px] font-medium text-[#45DDFD] transition-colors hover:bg-[#51476A] hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            {t.regenerateMessageBtn}
                          </button>
                        )}
                        {msg.text?.trim() && (
                          <button
                            type="button"
                            data-action={`copy-message-${msg.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              longPressTriggeredRef.current = false;
                              const txt = msg.text?.trim() ?? '';
                              if (txt) {
                                onCopyMessage?.(txt);
                              }
                              setDeleteMenuMsgId(null);
                            }}
                            className="w-full cursor-pointer rounded-[6px] px-2.5 py-1.5 text-left text-[12px] font-medium text-[#E2DCEB] transition-colors hover:bg-[#51476A] hover:text-white"
                          >
                            {t.copyMessageBtn}
                          </button>
                        )}
                        {onEditMessage && (
                          <button
                            type="button"
                            data-action={`edit-message-${msg.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              longPressTriggeredRef.current = false;
                              setEditingMsgId(msg.id);
                              setEditingDraft(msg.text ?? '');
                              setDeleteMenuMsgId(null);
                            }}
                            className="w-full cursor-pointer rounded-[6px] px-2.5 py-1.5 text-left text-[12px] font-medium text-[#E2DCEB] transition-colors hover:bg-[#51476A] hover:text-white"
                          >
                            {t.editMessageBtn}
                          </button>
                        )}
                        <button
                          type="button"
                          data-action={`delete-message-${msg.id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            longPressTriggeredRef.current = false;
                            onDeleteMessage(msg.id);
                            setDeleteMenuMsgId(null);
                          }}
                          className="w-full cursor-pointer rounded-[6px] px-2.5 py-1.5 text-left text-[12px] font-medium text-[#FF9BC9] transition-colors hover:bg-[#FE55A8]/25 hover:text-white"
                        >
                          {t.deleteMessageBtn}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </Fragment>
            );
          })
        )}

        {aiMode && aiGeneratingName && (
          <div
            data-testid="ai-generating-indicator"
            className="nc-msg-enter flex items-center justify-between gap-2 px-1 py-1 text-[12px] text-[#D5CFE1]"
          >
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#45DDFD]" />
              <span>{t.aiGeneratingStatus(aiGeneratingName)}</span>
            </span>
            {onStopAi && (
              <button
                type="button"
                data-action="ai-inline-stop"
                onClick={onStopAi}
                className="cursor-pointer rounded-[5px] border border-[#6B6483] bg-[#3E365B] px-2.5 py-0.5 text-[11px] font-medium text-[#EFEBF5] transition-colors hover:border-[#FE55A8]/80 hover:text-white"
              >
                {t.aiHeaderStopBtn}
              </button>
            )}
          </div>
        )}
      </div>

      <div
        className="relative shrink-0 px-3 pt-1.5 sm:px-5 sm:pb-4 sm:pt-1"
        style={{ paddingBottom: 'max(0.875rem, env(safe-area-inset-bottom))' }}
      >
        {mode === 'studio' && !aiMode && (
          <RoleComposerBar
            lang={lang}
            characters={characters}
            activeCharacter={activeCharacter}
            recentActions={recentActions}
            onSelectCharacter={onSelectCharacter}
            onSaveCharacter={onSaveCharacter}
            onMentionCharacter={handleMentionPick}
            onTriggerImageUpload={onTriggerImageUpload}
            onTriggerVideoUpload={onTriggerVideoUpload}
            onTriggerAudioUpload={onTriggerAudioUpload}
            customTime={customTime}
            lastMessageDateTime={lastMessageDateTime}
            onChangeCustomTime={onChangeCustomTime}
            onSyncCustomTimeNow={onSyncCustomTimeNow}
            onInspectErrorReport={onInspectErrorReport}
          />
        )}

        {canCompose && mentionPickerOpen && (
          <>
            <button
              type="button"
              aria-label="閉じる"
              onClick={() => setMentionPickerOpen(false)}
              className="fixed inset-0 z-40 cursor-default bg-transparent"
            />
            <div className="nc-modal-enter absolute bottom-[62px] right-4 z-50 min-w-[165px] rounded-[8px] border border-[#6B6483] bg-[#29203B] p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.6)] sm:right-6">
              <div className="mb-1 px-2 text-[11px] font-bold text-[#C5BED4]">
                {t.mentionPickerTitle}
              </div>
              <div className="flex flex-col gap-0.5">
                {characters.map((char) => (
                  <button
                    key={char.id}
                    type="button"
                    data-action={`mention-option-${char.id}`}
                    onClick={() => handleMentionPick(char.name)}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-[6px] px-2 py-1.5 text-left text-[12.5px] font-medium text-[#EFEBF5] transition-colors hover:bg-[#51476A]"
                  >
                    <CharacterAvatar
                      avatarType={char.avatarType}
                      customAvatarMediaId={char.customAvatarMediaId}
                      size={18}
                    />
                    <span className="truncate">@{char.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <form
          onSubmit={onSubmitMessage}
          className={`flex h-[44px] w-full items-center justify-between rounded-[6px] border border-[#6B6483]/85 bg-[#3E365B] transition-colors focus-within:border-[#8D85A8] sm:h-[42px] sm:px-[15px] ${
            isStudioEditMode ? 'gap-1.5 px-2.5' : 'gap-2 px-3'
          }`}
        >
          <input
            ref={inputRef}
            type="text"
            value={canCompose ? inputValue : ''}
            readOnly={!canCompose}
            onChange={(event) => {
              if (canCompose) {
                onInputChange(event.target.value);
              }
            }}
            aria-label="メッセージを送信"
            aria-readonly={!canCompose}
            placeholder={
              aiMode
                ? 'メッセージを送信'
                : mode === 'studio'
                  ? t.studioInputPlaceholder(activeCharacter.name)
                  : 'メッセージを送信'
            }
            autoComplete="off"
            className={`min-w-0 flex-1 border-none bg-transparent text-[16px] text-[#EFEBF5] outline-none placeholder:text-[#A8A0B9] sm:text-[13px] ${
              formatActive && canCompose ? 'font-bold' : 'font-normal'
            } ${!canCompose ? 'cursor-default select-none' : ''}`}
          />
          <div
            className={`flex shrink-0 select-none items-center ${
              isStudioEditMode ? 'gap-2 sm:gap-3' : 'gap-3 sm:gap-3.5'
            }`}
          >
            <button
              type="button"
              data-action="input-mention"
              aria-label="メンション"
              aria-expanded={canCompose && mentionPickerOpen}
              title="メンション"
              onClick={() => {
                if (canCompose) {
                  setMentionPickerOpen((prev) => !prev);
                }
              }}
              className={`flex items-center justify-center bg-transparent p-0 text-[13.5px] font-semibold transition-colors ${
                canCompose && mentionPickerOpen ? 'text-[#45DDFD]' : 'text-[#A8A0B9]'
              } ${canCompose ? 'cursor-pointer hover:text-white' : 'cursor-default'}`}
            >
              @
            </button>
            <button
              type="button"
              data-action="input-format"
              aria-label="書式"
              aria-pressed={formatActive && canCompose}
              title="書式"
              onClick={onFormatClick}
              className={`flex items-center justify-center bg-transparent p-0 text-[13.5px] font-semibold transition-colors ${
                formatActive && canCompose ? 'text-white' : 'text-[#A8A0B9]'
              } ${canCompose ? 'cursor-pointer hover:text-white' : 'cursor-default'}`}
            >
              Aa
            </button>
            <button
              type="button"
              data-action="input-emoji"
              aria-label="絵文字"
              title="絵文字"
              onClick={handleEmoji}
              className={`flex items-center justify-center bg-transparent p-0 text-[#E2DCEB] transition-colors ${
                canCompose ? 'cursor-pointer hover:text-white' : 'cursor-default'
              }`}
            >
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <circle cx="10" cy="10" r="8.5" fill="currentColor" />
                <circle cx="7.2" cy="8.2" r="1.15" fill="#3E365B" />
                <circle cx="12.8" cy="8.2" r="1.15" fill="#3E365B" />
                <path
                  d="M6.8 11.8C7.5 13.3 8.7 14 10 14C11.3 14 12.5 13.3 13.2 11.8"
                  stroke="#3E365B"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            </button>
            <button
              type="button"
              data-action="input-attach"
              aria-label="ファイルを添付"
              title="ファイルを添付"
              onClick={onAttachClick}
              className={`flex items-center justify-center bg-transparent p-0 text-[#C5BED4] transition-colors ${
                canCompose ? 'cursor-pointer hover:text-white' : 'cursor-default'
              }`}
            >
              <svg width="15" height="16" viewBox="0 0 16 18" fill="none" aria-hidden="true">
                <path
                  d="M2.5 1.5H10.2L14 5.3V16C14 16.55 13.55 17 13 17H2.5C1.95 17 1.5 16.55 1.5 16V2.5C1.5 1.95 1.95 1.5 2.5 1.5Z"
                  fill="currentColor"
                />
                <path d="M10 1.5V5.5H14" fill="#3E365B" />
              </svg>
            </button>
            {isStudioEditMode && (
              <button
                type="submit"
                data-action="studio-send-submit"
                disabled={!inputValue.trim()}
                aria-label={t.send}
                className="inline-flex h-[28px] shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-[5px] bg-[#45DDFD] px-2.5 text-[11.5px] font-bold text-[#29203B] transition-colors hover:bg-[#6FE5FF] disabled:cursor-not-allowed disabled:bg-[#51476A] disabled:text-[#A8A0B9]"
              >
                {t.send}
              </button>
            )}
          </div>
        </form>
      </div>

      {previewImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewImage.filename}
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] max-w-[92vw] flex-col overflow-hidden rounded-[10px] border border-[#6B6483] bg-[#3E365B]"
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#29203B] bg-[#322B4A] px-3.5 py-2 text-[12.5px] text-[#EFEBF5]">
              <span className="truncate font-semibold">{previewImage.filename}</span>
              <button
                type="button"
                aria-label={t.cancel}
                onClick={() => setPreviewImage(null)}
                className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 transition-opacity hover:opacity-85"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-[#45DDFD]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#FFDD57]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#FE55A8]" />
              </button>
            </div>
            <img
              src={previewImage.url}
              alt={previewImage.filename}
              className="max-h-[80vh] max-w-[88vw] object-contain"
            />
          </div>
        </div>
      )}

      {previewVideo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewVideo.filename}
          onClick={() => setPreviewVideo(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] max-w-[92vw] flex-col overflow-hidden rounded-[10px] border border-[#6B6483] bg-[#3E365B]"
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#29203B] bg-[#322B4A] px-3.5 py-2 text-[12.5px] text-[#EFEBF5]">
              <span className="truncate font-semibold">{previewVideo.filename}</span>
              <button
                type="button"
                aria-label={t.cancel}
                onClick={() => setPreviewVideo(null)}
                className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 transition-opacity hover:opacity-85"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-[#45DDFD]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#FFDD57]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#FE55A8]" />
              </button>
            </div>
            <video
              src={previewVideo.url}
              controls
              autoPlay
              className="max-h-[80vh] max-w-[88vw] bg-black"
            />
          </div>
        </div>
      )}

      {previewText && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewText.filename}
          onClick={() => setPreviewText(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="nc-modal-enter flex max-h-[85dvh] w-full max-w-[640px] flex-col overflow-hidden rounded-[10px] border border-[#6B6483] bg-[#3E365B] shadow-[0_24px_60px_rgba(0,0,0,0.68)]"
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#29203B] bg-[#322B4A] px-3.5 py-2.5 text-[12.5px] text-[#EFEBF5]">
              <span className="truncate font-semibold">{previewText.filename}</span>
              <button
                type="button"
                aria-label={t.cancel}
                onClick={() => setPreviewText(null)}
                className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 transition-opacity hover:opacity-85"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-[#45DDFD]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#FFDD57]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#FE55A8]" />
              </button>
            </div>
            <pre className="nc-scroll nc-selectable-text min-h-0 flex-1 whitespace-pre-wrap break-words bg-[#29203B] p-4 font-sans text-[13px] leading-[1.65] text-[#EFEBF5]">
              {previewText.text}
            </pre>
            <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#2C2946] bg-[#322B4A] px-4 py-2.5">
              {onCopyMessage && (
                <button
                  type="button"
                  onClick={() => onCopyMessage(previewText.text)}
                  className="h-[32px] cursor-pointer rounded-[6px] border border-[#7D7694] bg-[#3E365B] px-3 text-[11.5px] font-medium text-[#EFEBF5] hover:bg-[#51476A]"
                >
                  {t.copyMessageBtn}
                </button>
              )}
              {previewText.url && (
                <a
                  href={previewText.url}
                  download={previewText.filename}
                  className="inline-flex h-[32px] cursor-pointer items-center rounded-[6px] bg-[#45DDFD] px-3.5 text-[11.5px] font-bold text-[#29203B] hover:bg-[#6BE6FF]"
                >
                  {t.downloadsBtnLabel}
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {previewFileInfo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewFileInfo.filename}
          onClick={() => setPreviewFileInfo(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="nc-modal-enter flex max-h-[85dvh] w-full max-w-[480px] flex-col overflow-hidden rounded-[10px] border border-[#6B6483] bg-[#3E365B] shadow-[0_24px_60px_rgba(0,0,0,0.68)]"
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#29203B] bg-[#322B4A] px-3.5 py-2.5 text-[12.5px] text-[#EFEBF5]">
              <span className="truncate font-semibold">{previewFileInfo.filename}</span>
              <button
                type="button"
                aria-label={t.cancel}
                onClick={() => setPreviewFileInfo(null)}
                className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 transition-opacity hover:opacity-85"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-[#45DDFD]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#FFDD57]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#FE55A8]" />
              </button>
            </div>
            <div className="nc-scroll space-y-3 bg-[#29203B] p-4 text-[12.5px] leading-[1.6] text-[#EFEBF5]">
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#C7BED8]">
                <span className="rounded border border-[#5E547A] bg-[#3E365B] px-2 py-0.5 font-semibold text-[#EFEBF5]">
                  {previewFileInfo.fileType || previewFileInfo.kind.toUpperCase()}
                </span>
                <span>{previewFileInfo.sizeLabel}</span>
                <span className="rounded border border-[#FE55A8]/45 bg-[#3E365B] px-2 py-0.5 text-[#FFD8EC]">
                  {t.aiShellFileStatusNotGenerated}
                </span>
              </div>
              <p className="text-[12px] text-[#DCD7E5]">{t.aiShellFileNoDataHint}</p>
              {previewFileInfo.mediaPrompt && (
                <div className="space-y-1.5 rounded-[7px] border border-[#5E547A] bg-[#3E365B]/75 p-3">
                  <div className="text-[11px] font-semibold text-[#45DDFD]">
                    {t.aiShellFilePromptLabel}
                  </div>
                  <pre className="nc-selectable-text whitespace-pre-wrap break-words font-sans text-[12px] leading-[1.55] text-[#EFEBF5]">
                    {previewFileInfo.mediaPrompt}
                  </pre>
                  <p className="text-[10.5px] text-[#B8B0C8]">{t.aiShellFileActionHint}</p>
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#2C2946] bg-[#322B4A] px-4 py-2.5">
              {previewFileInfo.mediaPrompt && onCopyMessage && (
                <button
                  type="button"
                  data-action="shell-file-copy-prompt"
                  onClick={() => onCopyMessage(previewFileInfo.mediaPrompt!)}
                  className="h-[32px] cursor-pointer rounded-[6px] border border-[#7D7694] bg-[#3E365B] px-3 text-[11.5px] font-medium text-[#EFEBF5] hover:bg-[#51476A]"
                >
                  {t.copyMessageBtn}
                </button>
              )}
              <button
                type="button"
                data-action="shell-file-close"
                onClick={() => setPreviewFileInfo(null)}
                className="h-[32px] cursor-pointer rounded-[6px] bg-[#45DDFD] px-3.5 text-[11.5px] font-bold text-[#29203B] hover:bg-[#6BE6FF]"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
});
