import { useEffect } from 'react';
import type { UiLanguage } from '../types/nightcord';
import { getUiText } from '../utils/i18n';
import { WorkChannelIcon } from './NightcordArt';

interface PrivacyModalProps {
  open: boolean;
  lang: UiLanguage;
  onClose: () => void;
}

export function PrivacyModal({ open, lang, onClose }: PrivacyModalProps) {
  useEffect(() => {
    if (!open || typeof window === 'undefined') {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const t = getUiText(lang);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-modal-title"
      data-testid="privacy-modal"
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/68 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="nc-modal-enter flex max-h-[88dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-[12px] border border-[#6B6483] bg-[#3E365B] text-[#EFEBF5] shadow-[0_24px_60px_rgba(0,0,0,0.68)]"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#29203B] bg-[#322B4A] px-4 py-3">
          <div className="flex items-center gap-2">
            <WorkChannelIcon size={17} />
            <h2 id="privacy-modal-title" className="text-[13.5px] font-bold tracking-wide text-[#EFEBF5]">
              {t.privacyModalTitle}
            </h2>
          </div>
          <div className="flex items-center gap-1" aria-hidden="true">
            <span className="h-[8px] w-[8px] rounded-full bg-[#45DDFD]" />
            <span className="h-[8px] w-[8px] rounded-full bg-[#FFDD57]" />
            <span className="h-[8px] w-[8px] rounded-full bg-[#FE55A8]" />
          </div>
        </div>

        <div className="nc-scroll flex-1 space-y-2.5 overflow-y-auto px-4 py-4">
          <p className="px-0.5 text-[12px] leading-[1.6] text-[#C7BED8]">
            {t.privacyModalSubtitle}
          </p>

          {t.privacySections.map((section) => (
            <section
              key={section.title}
              className="rounded-[8px] border border-[#2C2946] bg-[#29203B] px-3.5 py-3"
            >
              <h3 className="mb-1.5 flex items-center gap-2 text-[12.5px] font-bold text-white">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: section.dotColor }}
                  aria-hidden="true"
                />
                <span>{section.title}</span>
              </h3>
              <p className="text-[12px] leading-[1.65] text-[#DCD7E5]">{section.body}</p>
            </section>
          ))}
        </div>

        <div className="flex shrink-0 items-center justify-end border-t border-[#2C2946] bg-[#322B4A] px-4 py-3">
          <button
            type="button"
            data-action="privacy-modal-close"
            onClick={onClose}
            className="cursor-pointer rounded-[6px] border border-[#7D7694] bg-[#51476A] px-4 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#6B6483]"
          >
            {t.closeModal}
          </button>
        </div>
      </div>
    </div>
  );
}
