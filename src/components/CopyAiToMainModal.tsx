import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { UiLanguage } from '../types/nightcord';
import { getUiText } from '../utils/i18n';

interface CopyAiToMainModalProps {
  open: boolean;
  lang: UiLanguage;
  suggestedTitle: string;
  messageCount: number;
  onCancel: () => void;
  onConfirm: (title: string) => void;
}

export function CopyAiToMainModal({
  open,
  lang,
  suggestedTitle,
  messageCount,
  onCancel,
  onConfirm,
}: CopyAiToMainModalProps) {
  const t = getUiText(lang);
  const [title, setTitle] = useState(suggestedTitle);

  useEffect(() => {
    if (open) {
      setTitle(suggestedTitle);
    }
  }, [open, suggestedTitle]);

  if (!open) {
    return null;
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleaned = title.trim();
    if (!cleaned) {
      return;
    }
    onConfirm(cleaned);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.copyAiToMainModalTitle}
      data-testid="copy-ai-to-main-modal"
      onClick={onCancel}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-4"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="nc-modal-enter flex max-h-[90dvh] w-full max-w-[420px] flex-col overflow-hidden rounded-[12px] border border-[#6B6483] bg-[#3E365B] shadow-[0_24px_60px_rgba(0,0,0,0.68)]"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#29203B] bg-[#322B4A] px-5 py-3.5">
          <h2 className="min-w-0 truncate text-[14.5px] font-bold text-[#EFEBF5]">
            {t.copyAiToMainModalTitle}
          </h2>
          <div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
            <span className="h-[9px] w-[9px] rounded-full bg-[#45DDFD]" />
            <span className="h-[9px] w-[9px] rounded-full bg-[#FFDD57]" />
            <span className="h-[9px] w-[9px] rounded-full bg-[#FE55A8]" />
          </div>
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          <div className="flex items-center gap-2 rounded-[7px] border border-[#5E547A] bg-[#29203B] px-3.5 py-2.5 text-[12px] text-[#DCD7E5]">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#45DDFD]" />
            <span className="tabular-nums">{t.copyAiToMainSummary(messageCount)}</span>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11.5px] font-medium text-[#C7BED8]">
              {t.copyAiToMainLabel}
            </label>
            <input
              type="text"
              autoFocus
              data-action="copy-ai-main-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t.copyAiToMainPlaceholder}
              className="h-[38px] w-full rounded-[6px] border border-[#6B6483] bg-[#29203B] px-3 text-[13px] text-[#EFEBF5] placeholder-[#9A90AC] outline-none focus:border-[#45DDFD]"
            />
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#2C2946] bg-[#322B4A] px-5 py-3">
          <button
            type="button"
            data-action="copy-ai-main-cancel"
            onClick={onCancel}
            className="h-[34px] cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-3.5 text-[12px] font-medium text-[#DCD7E5] transition-colors hover:bg-[#51476A] hover:text-white"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            disabled={!title.trim()}
            data-action="copy-ai-main-confirm"
            className="h-[34px] cursor-pointer rounded-[6px] border border-[#7D7694] bg-[#51476A] px-4 text-[12px] font-bold text-white transition-colors hover:bg-[#6B6483] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t.copyAiToMainConfirm}
          </button>
        </div>
      </form>
    </div>
  );
}
