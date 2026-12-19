import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import type {
  AvatarType,
  CharacterProfile,
  ErrorDiagnosticReport,
  UiLanguage,
} from '../types/nightcord';
import { createErrorDiagnosticReport } from '../utils/errorDiagnostics';
import { getUiText } from '../utils/i18n';
import { saveLocalMediaBlob } from '../utils/localStorageStore';
import { CharacterAvatar } from './LocalMedia';
import { NightcordAvatar } from './NightcordArt';

const AVATAR_PRESETS: { type: AvatarType; label: string }[] = [
  { type: 'k', label: 'K（紫）' },
  { type: 'k-pink', label: 'K（桃）' },
  { type: 'yuki', label: '雪' },
  { type: 'enanan', label: 'えななん' },
  { type: 'amia', label: 'Amia' },
];

export type CharacterEditorMode =
  | { kind: 'create' }
  | { kind: 'edit'; character: CharacterProfile };

interface CharacterEditorModalProps {
  lang: UiLanguage;
  target: CharacterEditorMode | null;
  conversationTitle?: string;
  recentActions?: string[];
  onClose: () => void;
  onInspectErrorReport?: (report: ErrorDiagnosticReport) => void;
  onSave: (draft: {
    id?: string;
    name: string;
    avatarType: AvatarType;
    customAvatarMediaId?: string;
    applyGlobally?: boolean;
  }) => void;
}

export function CharacterEditorModal({
  lang,
  target,
  conversationTitle,
  recentActions = [],
  onClose,
  onInspectErrorReport,
  onSave,
}: CharacterEditorModalProps) {
  const t = getUiText(lang);
  const [draftName, setDraftName] = useState('');
  const [draftAvatarType, setDraftAvatarType] = useState<AvatarType>('k');
  const [draftCustomMediaId, setDraftCustomMediaId] = useState<string | undefined>(undefined);
  const [applyGlobally, setApplyGlobally] = useState(false);
  const [errorState, setErrorState] = useState<{
    text: string;
    report: ErrorDiagnosticReport;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!target) {
      return;
    }
    if (target.kind === 'edit') {
      setDraftName(target.character.name);
      setDraftAvatarType(target.character.avatarType);
      setDraftCustomMediaId(target.character.customAvatarMediaId);
    } else {
      setDraftName('');
      setDraftAvatarType('k');
      setDraftCustomMediaId(undefined);
    }
    setApplyGlobally(false);
    setErrorState(null);
  }, [target]);

  if (!target) {
    return null;
  }

  const isEdit = target.kind === 'edit';
  const title = isEdit ? t.charEditorEditTitle : t.charEditorCreateTitle;

  const handleAvatarUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    setErrorState(null);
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
      setErrorState({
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
              ? `成员管理框上传头像「${file.name}」（${file.size} bytes）写入 IndexedDB 失败。`
              : lang === 'ja'
                ? `メンバー編集モーダルで画像「${file.name}」（${file.size} bytes）の保存に失敗しました。`
                : `Uploading avatar "${file.name}" (${file.size} bytes) in member editor modal failed.`,
          uiLanguage: lang,
          code: 'CHAR_AVATAR_STORAGE_ERROR',
          contextItems: [
            { label: lang === 'zh' ? '文件' : lang === 'ja' ? 'ファイル' : 'File', value: `${file.name} (${file.size} bytes)`, group: 'storage' },
            { label: 'MIME', value: file.type || 'unknown', group: 'storage' },
            { label: lang === 'zh' ? '操作' : lang === 'ja' ? '操作' : 'Action', value: target.kind, group: 'state' },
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

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draftName.trim()) {
      setErrorState({
        text: t.errorCharNameRequired,
        report: createErrorDiagnosticReport({
          category: 'validation',
          title: lang === 'zh' ? '成员名称为空' : lang === 'ja' ? 'メンバー名が未入力' : 'Member Name Empty',
          summary: t.errorCharNameRequired,
          detail:
            lang === 'zh'
              ? '保存或新建成员时，名称不能为空或纯空格。'
              : lang === 'ja'
                ? 'メンバーの保存／追加には 1 文字以上の名前が必要です。'
                : 'Member name must contain at least one non-whitespace character.',
          technicalMessage: `EMPTY_CHARACTER_NAME (modal=${target.kind})`,
          whatHappened:
            lang === 'zh'
              ? `在成员管理框点击「${isEdit ? t.save : t.add}」时名称为空。`
              : lang === 'ja'
                ? `メンバー編集モーダルで「${isEdit ? t.save : t.add}」を押した際、名前が空欄でした。`
                : `Submitted member editor modal ("${target.kind}") with empty name.`,
          uiLanguage: lang,
          code: 'EMPTY_CHARACTER_NAME',
          contextItems: [
            { label: lang === 'zh' ? '会话' : lang === 'ja' ? '会話' : 'Conversation', value: conversationTitle || '-', group: 'state' },
            { label: lang === 'zh' ? '操作' : lang === 'ja' ? '操作' : 'Action', value: target.kind, group: 'state' },
          ],
          recentActions,
          suggestions:
            lang === 'zh'
              ? ['在名称框输入非空白字符后重新保存。']
              : lang === 'ja'
                ? ['名前欄に入力してから保存してください。']
                : ['Enter a member name and save again.'],
        }),
      });
      return;
    }

    setErrorState(null);
    onSave({
      id: isEdit ? target.character.id : undefined,
      name: draftName,
      avatarType: draftAvatarType,
      customAvatarMediaId: draftCustomMediaId,
      applyGlobally,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="char-editor-modal"
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-3 sm:p-4"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="nc-modal-enter flex max-h-[calc(var(--nc-app-height,100dvh)-24px)] w-full max-w-[440px] flex-col overflow-hidden rounded-[12px] border border-[#6B6483] bg-[#3E365B] shadow-[0_24px_60px_rgba(0,0,0,0.68)]"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#29203B] bg-[#322B4A] px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-bold text-[#EFEBF5]">{title}</h2>
            {conversationTitle && (
              <p className="mt-0.5 text-[11px] text-[#C5BED4]">
                {t.charEditorScopedHint(conversationTitle)}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5 pt-1" aria-hidden="true">
            <span className="h-[9px] w-[9px] rounded-full bg-[#45DDFD]" />
            <span className="h-[9px] w-[9px] rounded-full bg-[#FFDD57]" />
            <span className="h-[9px] w-[9px] rounded-full bg-[#FE55A8]" />
          </div>
        </div>

        <div className="nc-scroll min-h-0 flex-1 space-y-3.5 p-4 sm:p-5">
          <div className="flex items-center gap-2.5">
            <CharacterAvatar
              avatarType={draftAvatarType}
              customAvatarMediaId={draftCustomMediaId}
              size={38}
            />
            <input
              type="text"
              autoFocus
              data-action="modal-char-name"
              value={draftName}
              onChange={(e) => {
                setDraftName(e.target.value);
                if (errorState) {
                  setErrorState(null);
                }
              }}
              aria-label={t.charNamePlaceholder}
              placeholder={t.charNamePlaceholder}
              className="h-[36px] min-w-0 flex-1 rounded-[6px] border border-[#6B6483] bg-[#29203B] px-3 text-[13px] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              data-action="modal-char-avatar-input"
              onChange={handleAvatarUpload}
              className="hidden"
            />
            <button
              type="button"
              data-action="modal-char-avatar-upload"
              onClick={() => fileInputRef.current?.click()}
              className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#51476A] px-2.5 py-1.5 text-[11.5px] font-medium text-[#EFEBF5] transition-colors hover:bg-[#6B6483] hover:text-white"
            >
              {t.chooseImage}
            </button>
            {draftCustomMediaId && (
              <button
                type="button"
                data-action="modal-char-avatar-reset"
                onClick={() => setDraftCustomMediaId(undefined)}
                className="cursor-pointer text-[11px] text-[#C7BED8] hover:text-white"
              >
                {t.aiResetAvatarBtn}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {AVATAR_PRESETS.map((preset) => {
              const selected = !draftCustomMediaId && draftAvatarType === preset.type;
              return (
                <button
                  key={preset.type}
                  type="button"
                  data-action={`modal-char-preset-${preset.type}`}
                  aria-label={preset.label}
                  onClick={() => {
                    setDraftAvatarType(preset.type);
                    setDraftCustomMediaId(undefined);
                  }}
                  className={`flex cursor-pointer items-center gap-1 rounded-[6px] border px-2 py-1 text-[11px] transition-colors ${
                    selected
                      ? 'border-[#45DDFD] bg-[#51476A] text-white'
                      : 'border-[#52486E] bg-[#29203B] text-[#C5BED4] hover:border-[#6B6483] hover:text-white'
                  }`}
                >
                  <NightcordAvatar type={preset.type} size={18} />
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>

          {errorState && (
            <div
              data-testid="modal-char-editor-error"
              className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#FE55A8]/60 bg-[#4A203E]/80 px-2.5 py-1.5 text-[11px] text-[#FF9BC9]"
            >
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{errorState.text}</span>
              {onInspectErrorReport && (
                <button
                  type="button"
                  data-action="modal-char-error-details"
                  onClick={() => onInspectErrorReport(errorState.report)}
                  className="shrink-0 cursor-pointer rounded border border-[#FE55A8]/70 bg-[#29203B] px-2 py-0.5 text-[10.5px] font-semibold text-[#FFD8EC] hover:border-[#FE55A8] hover:text-white"
                >
                  {t.errorDetailsBtn}
                </button>
              )}
            </div>
          )}

          <label className="flex cursor-pointer items-center gap-2 border-t border-[#51476A] pt-3 text-[12px] font-medium text-[#D8D2E3] hover:text-white">
            <input
              type="checkbox"
              data-action="modal-char-apply-global"
              checked={applyGlobally}
              onChange={(e) => setApplyGlobally(e.target.checked)}
              className="h-3.5 w-3.5 shrink-0 accent-[#45DDFD]"
            />
            <span>{t.charApplyGlobalLabel}</span>
          </label>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#2C2946] bg-[#322B4A] px-4 py-3 sm:px-5">
          <button
            type="button"
            data-action="modal-char-cancel"
            onClick={onClose}
            className="h-[34px] cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-3.5 text-[12px] font-medium text-[#DCD7E5] transition-colors hover:bg-[#51476A] hover:text-white"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            data-action="modal-char-save"
            className="h-[34px] cursor-pointer rounded-[6px] bg-[#45DDFD] px-4 text-[12px] font-bold text-[#29203B] transition-colors hover:bg-[#7BE7FE]"
          >
            {isEdit ? t.save : t.add}
          </button>
        </div>
      </form>
    </div>
  );
}
