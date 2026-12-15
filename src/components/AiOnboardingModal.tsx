import { useEffect, useState } from 'react';
import type { UiLanguage } from '../types/nightcord';
import { getUiText } from '../utils/i18n';
import { WorkChannelIcon } from './NightcordArt';

interface AiOnboardingModalProps {
  open: boolean;
  lang: UiLanguage;
  onComplete: () => void;
  onOpenGlobalSettings: () => void;
  onOpenPrivacy?: () => void;
}

export function AiOnboardingModal({
  open,
  lang,
  onComplete,
  onOpenGlobalSettings,
  onOpenPrivacy,
}: AiOnboardingModalProps) {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setStepIndex(0);
    }
  }, [open]);

  if (!open) {
    return null;
  }

  const t = getUiText(lang);
  const steps = [
    {
      badge: t.aiGuideBadges[0],
      title: t.aiGuideStep1Title,
      description: t.aiGuideStep1Desc,
      note: t.aiGuideStep1Note,
      visual: 'entry' as const,
    },
    {
      badge: t.aiGuideBadges[1],
      title: t.aiGuideStep2Title,
      description: t.aiGuideStep2Desc,
      note: '',
      visual: 'member' as const,
    },
    {
      badge: t.aiGuideBadges[2],
      title: t.aiGuideStep3Title,
      description: t.aiGuideStep3Desc,
      note: '',
      visual: 'timing' as const,
    },
    {
      badge: t.aiGuideBadges[3],
      title: t.aiGuideStep4Title,
      description: t.aiGuideStep4Desc,
      note: '',
      visual: 'autochat' as const,
    },
    {
      badge: t.aiGuideBadges[4],
      title: t.aiGuideStep5Title,
      description: t.aiGuideStep5Desc,
      note: '',
      visual: 'tools' as const,
    },
  ];

  const current = steps[stepIndex];
  const isLast = stepIndex === steps.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-onboarding-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
    >
      <div className="nc-modal-enter flex max-h-[90dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-[12px] border border-[#6B6483] bg-[#3E365B] text-[#EFEBF5] shadow-[0_24px_60px_rgba(0,0,0,0.68)]">
        <div className="flex shrink-0 items-center justify-between border-b border-[#29203B] bg-[#322B4A] px-4 py-3">
          <div className="flex items-center gap-2">
            <WorkChannelIcon size={18} />
            <span className="text-[13px] font-bold tracking-wide text-[#EFEBF5]">
              {t.aiGuideTitle}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-[11px] font-semibold tabular-nums text-[#DCD7E5]">
              {current.badge}
            </span>
            <div className="flex items-center gap-1" aria-hidden="true">
              <span className="h-[8px] w-[8px] rounded-full bg-[#45DDFD]" />
              <span className="h-[8px] w-[8px] rounded-full bg-[#FFDD57]" />
              <span className="h-[8px] w-[8px] rounded-full bg-[#FE55A8]" />
            </div>
          </div>
        </div>

        <div className="nc-scroll px-5 py-5">
          <div className="mb-4 flex min-h-[82px] items-center justify-center rounded-[8px] border border-[#2C2946] bg-[#29203B] px-4 py-3">
            {current.visual === 'entry' && (
              <div className="flex items-center gap-2.5 rounded-[6px] border border-[#2C2946] bg-[#3E365B] px-3.5 py-2">
                <span className="inline-flex h-3 w-3 rounded-full bg-[#45DDFD]" />
                <span className="text-[12.5px] font-semibold text-[#EFEBF5]">
                  {t.aiGlobalModalTitle}
                </span>
                <span className="text-[#9A90AC]" aria-hidden="true">·</span>
                <span className="text-[11.5px] text-[#D8D2E3]">{t.aiWebSearchToggle}</span>
              </div>
            )}

            {current.visual === 'member' && (
              <div className="flex w-full items-center justify-between gap-2 rounded-[6px] border border-[#2C2946] bg-[#3E365B] px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#45DDFD]" />
                  <span className="text-[12px] font-semibold text-[#EFEBF5]">K / えななん</span>
                </div>
                <span className="text-[11px] text-[#D8D2E3]">OpenAI · DeepSeek · Gemini · Claude</span>
              </div>
            )}

            {current.visual === 'timing' && (
              <div className="flex items-center gap-2.5 rounded-[6px] border border-[#2C2946] bg-[#3E365B] px-3.5 py-2 text-[11.5px]">
                <span className="h-2 w-2 rounded-full bg-[#45DDFD]" />
                <span className="font-medium text-[#EFEBF5]">{t.statusVoiceBtn}</span>
                <span className="text-[#9A90AC]" aria-hidden="true">·</span>
                <span className="text-[#C7BED8]">{t.aiOfflineStatusBadge}</span>
                <span className="text-[#9A90AC]" aria-hidden="true">·</span>
                <span className="text-[#45DDFD]">{t.aiTimeFreqBalanced}</span>
              </div>
            )}

            {current.visual === 'autochat' && (
              <div className="flex items-center gap-2.5 rounded-[6px] border border-[#2C2946] bg-[#3E365B] px-3.5 py-2">
                <span className="inline-flex h-3 w-3 rounded-full bg-[#FFDD57]" />
                <span className="text-[12.5px] font-semibold text-[#EFEBF5]">
                  {t.aiAutoChatModalTitle}
                </span>
                <span className="text-[#9A90AC]" aria-hidden="true">·</span>
                <span className="text-[11.5px] text-[#D8D2E3]">{t.aiOutputLanguageLabel}</span>
              </div>
            )}

            {current.visual === 'tools' && (
              <div className="flex flex-wrap items-center justify-center gap-2 rounded-[6px] border border-[#2C2946] bg-[#3E365B] px-3.5 py-2 text-[11.5px]">
                <span className="font-medium text-[#45DDFD]">{t.aiUsageBtn}</span>
                <span className="text-[#9A90AC]" aria-hidden="true">·</span>
                <span className="text-[#DCD7E5]">{t.regenerateMessageBtn}</span>
                <span className="text-[#9A90AC]" aria-hidden="true">·</span>
                <span className="text-[#DCD7E5]">{t.aiCopyToMainBtn}</span>
              </div>
            )}
          </div>

          <h2 id="ai-onboarding-title" className="mb-2 text-[15.5px] font-bold text-white">
            {current.title}
          </h2>
          <p className="text-[13px] leading-[1.68] text-[#DCD7E5]">{current.description}</p>
          {current.note && (
            <p className="mt-2.5 text-[11.5px] leading-[1.55] text-[#C7BED8]">{current.note}</p>
          )}

          {isLast && (
            <div className="mt-4 space-y-2.5">
              <div
                data-testid="ai-onboarding-reopen-hint"
                className="flex items-center justify-center gap-2 rounded-[7px] border border-[#5E547A] bg-[#29203B] px-3 py-2 text-[11.5px] font-medium text-[#D8D2E3]"
              >
                <span className="truncate font-semibold text-[#EFEBF5]">25時、ナイトコードで。▾</span>
                <span className="text-[#9A90AC]">→</span>
                <span className="shrink-0 font-semibold text-[#45DDFD]">{t.aiGuideMenuBtn}</span>
              </div>
              <button
                type="button"
                data-action="ai-onboarding-open-settings"
                onClick={() => {
                  onComplete();
                  onOpenGlobalSettings();
                }}
                className="flex h-[36px] w-full cursor-pointer items-center justify-center gap-2 rounded-[6px] border border-[#6B6483] bg-[#51476A] px-3 text-[12px] font-semibold text-[#EFEBF5] transition-colors hover:border-[#45DDFD]/65 hover:bg-[#6B6483] hover:text-white"
              >
                <span className="h-2 w-2 rounded-full bg-[#45DDFD]" />
                <span>{t.aiGuideOpenConfigBtn}</span>
              </button>
            </div>
          )}

          <div className="mt-5 flex items-center justify-center gap-1.5">
            {steps.map((step, idx) => (
              <span
                key={step.badge}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex ? 'w-5 bg-[#45DDFD]' : 'w-1.5 bg-[#6B6483]'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-between border-t border-[#2C2946] bg-[#322B4A] px-4 py-3">
          <button
            type="button"
            data-action="ai-onboarding-skip"
            onClick={onComplete}
            className="cursor-pointer rounded px-2.5 py-1.5 text-[12px] font-medium text-[#C7BED8] transition-colors hover:text-[#EFEBF5]"
          >
            {t.skip}
          </button>
          <div className="flex items-center gap-2">
            {stepIndex > 0 && (
              <button
                type="button"
                data-action="ai-onboarding-prev"
                onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-3 py-1.5 text-[12.5px] font-medium text-[#DCD7E5] transition-colors hover:bg-[#51476A]"
              >
                {t.back}
              </button>
            )}
            <button
              type="button"
              data-action={isLast ? 'ai-onboarding-finish' : 'ai-onboarding-next'}
              onClick={() => {
                if (isLast) {
                  onComplete();
                } else {
                  setStepIndex((prev) => prev + 1);
                }
              }}
              className="cursor-pointer rounded-[6px] border border-[#7D7694] bg-[#51476A] px-4 py-1.5 text-[12.5px] font-bold text-white transition-colors hover:bg-[#6B6483]"
            >
              {isLast ? t.start : t.next}
            </button>
          </div>
        </div>

        {onOpenPrivacy && (
          <div className="shrink-0 border-t border-[#29203B]/90 bg-[#2C2540] px-4 py-2 text-center">
            <button
              type="button"
              data-action="ai-onboarding-privacy"
              onClick={onOpenPrivacy}
              className="cursor-pointer text-[11px] text-[#B8B0C8] underline decoration-[#6B6483]/80 underline-offset-2 transition-colors hover:text-[#EFEBF5]"
            >
              {t.privacyGuideHint}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
