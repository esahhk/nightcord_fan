import { useEffect, useState } from 'react';
import type { UiLanguage } from '../types/nightcord';
import { getUiText } from '../utils/i18n';
import { WorkChannelIcon } from './NightcordArt';

interface ClearCacheModalProps {
  open: boolean;
  lang: UiLanguage;
  onCancel: () => void;
  onConfirmClear: () => void;
}

export function ClearCacheModal({
  open,
  lang,
  onCancel,
  onConfirmClear,
}: ClearCacheModalProps) {
  const [step, setStep] = useState<1 | 2>(1);

  useEffect(() => {
    if (open) {
      setStep(1);
    }
  }, [open]);

  if (!open) {
    return null;
  }

  const t = getUiText(lang);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="clear-cache-modal-title"
      onClick={onCancel}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-[390px] flex-col overflow-hidden rounded-[12px] border border-[#6B6483] bg-[#3E365B] text-[#EFEBF5] shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#29203B] bg-[#322B4A] px-4 py-3">
          <div className="flex items-center gap-2">
            <WorkChannelIcon size={17} />
            <h2 id="clear-cache-modal-title" className="text-[13.5px] font-bold text-[#EFEBF5]">
              {t.clearModalTitle}
            </h2>
          </div>
          <span
            className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
              step === 2
                ? 'bg-[#542842] text-[#FFAED2]'
                : 'bg-[#51476A] text-[#DCD7E5]'
            }`}
          >
            {step === 1 ? t.clearStep1Badge : t.clearStep2Badge}
          </span>
        </div>

        <div className="nc-scroll flex flex-col gap-3 px-5 py-4">
          <h3
            className={`text-[15px] font-bold ${
              step === 2 ? 'text-[#FFAED2]' : 'text-white'
            }`}
          >
            {step === 1 ? t.clearStep1Heading : t.clearStep2Heading}
          </h3>
          <p className="text-[13px] leading-[1.6] text-[#DCD7E5]">
            {step === 1 ? t.clearStep1Desc : t.clearStep2Desc}
          </p>
        </div>

        <div className="flex shrink-0 items-center justify-between border-t border-[#2C2946] bg-[#322B4A] px-4 py-3">
          {step === 1 ? (
            <button
              type="button"
              data-action="clear-cache-cancel"
              onClick={onCancel}
              className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-3 py-1.5 text-[12.5px] font-medium text-[#DCD7E5] transition-colors hover:bg-[#51476A] hover:text-white"
            >
              {t.cancel}
            </button>
          ) : (
            <button
              type="button"
              data-action="clear-cache-back"
              onClick={() => setStep(1)}
              className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-3 py-1.5 text-[12.5px] font-medium text-[#DCD7E5] transition-colors hover:bg-[#51476A] hover:text-white"
            >
              {t.back}
            </button>
          )}

          {step === 1 ? (
            <button
              type="button"
              data-action="clear-cache-step1-next"
              onClick={() => setStep(2)}
              className="cursor-pointer rounded-[6px] border border-[#FE55A8]/65 bg-[#542842] px-4 py-1.5 text-[12.5px] font-bold text-[#FFD5E8] transition-colors hover:bg-[#6B3154]"
            >
              {t.clearStep1Next}
            </button>
          ) : (
            <button
              type="button"
              data-action="clear-cache-confirm"
              onClick={onConfirmClear}
              className="cursor-pointer rounded-[6px] bg-[#FE55A8] px-4 py-1.5 text-[12.5px] font-bold text-[#29203B] transition-colors hover:brightness-110"
            >
              {t.clearStep2Confirm}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
