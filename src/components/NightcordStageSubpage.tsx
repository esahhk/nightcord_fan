import { memo, useEffect, useState } from 'react';
import type { UiLanguage } from '../types/nightcord';
import { getUiText } from '../utils/i18n';
import {
  isStageOnboardingCompleted,
  markStageOnboardingCompleted,
} from '../utils/localStorageStore';
import { StageNightcordEmblem } from './NightcordStageArt';

export type StageThemeId = 'colors' | 'colorslist2';

interface NightcordStageSubpageProps {
  lang: UiLanguage;
  onBack: () => void;
}

interface StageChannelMember {
  name: string;
  dotColor: string;
}

const STAGE_THEME_DATA: Record<
  StageThemeId,
  {
    pillText: string;
    imageSrc: string;
    imageAlt: string;
    rightPanelGradient: string;
    members: StageChannelMember[];
  }
> = {
  colors: {
    pillText: '不完全なまま持ち寄って',
    imageSrc: '/assets/stage-colors-original.png',
    imageAlt: 'Nightcord Stage — Mafuyu & Kanade (colors): 不完全なまま持ち寄って',
    rightPanelGradient: 'linear-gradient(180deg, #C7C3D7 0%, #DFDBEA 52%, #F6F4FB 100%)',
    members: [
      { name: 'KANADE', dotColor: '#C94688' },
      { name: 'MAFUYU', dotColor: '#707AE0' },
      { name: 'ENA', dotColor: '#858B9D' },
      { name: 'MIZUKI', dotColor: '#858B9D' },
    ],
  },
  colorslist2: {
    pillText: '不安定なまま寄り添って',
    imageSrc: '/assets/stage-colorslist2-original.png',
    imageAlt: 'Nightcord Stage — Mizuki & Ena (colorslist2): 不安定なまま寄り添って',
    rightPanelGradient: 'linear-gradient(180deg, #CDC8DD 0%, #F4E2EE 56%, #FBF8FE 100%)',
    members: [
      { name: 'KANADE', dotColor: '#3E3E4A' },
      { name: 'MAFUYU', dotColor: '#41404D' },
      { name: 'ENA', dotColor: '#D8A18D' },
      { name: 'MIZUKI', dotColor: '#F5A4DE' },
    ],
  },
};

export const NightcordStageSubpage = memo(function NightcordStageSubpage({
  lang,
  onBack,
}: NightcordStageSubpageProps) {
  const t = getUiText(lang);
  const [theme, setTheme] = useState<StageThemeId>('colors');
  const [menuSelected, setMenuSelected] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [guideOpen, setGuideOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        return false;
      }
    }
    return !isStageOnboardingCompleted();
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && guideOpen) {
        markStageOnboardingCompleted();
        setGuideOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [guideOpen]);

  const themeCfg = STAGE_THEME_DATA[theme];

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'colors' ? 'colorslist2' : 'colors'));
  };

  const handleDismissGuide = () => {
    markStageOnboardingCompleted();
    setGuideOpen(false);
  };

  return (
    <div
      data-testid="nightcord-stage-page"
      data-stage-theme={theme}
      className="fixed inset-x-0 top-0 flex w-full flex-col overflow-hidden bg-white select-none"
      style={{
        height: 'var(--nc-app-height, 100dvh)',
        top: 'var(--nc-app-offset-top, 0px)',
      }}
    >
      {/* Top dark Nightcord bar */}
      <header className="flex h-[28px] min-h-[28px] w-full shrink-0 items-center justify-between bg-[#0C121E] px-2.5 sm:px-3">
        <button
          type="button"
          data-action="stage-back-home"
          aria-label={t.stageLogoBackAria}
          title={t.stageLogoBackAria}
          onClick={onBack}
          className="group relative flex cursor-pointer items-center rounded px-1.5 py-0.5 transition-all hover:bg-[#1A2138]/90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A8A4F2]"
        >
          <span
            className="font-sans text-[11px] font-black tracking-[0.14em] text-[#9A96E4] transition-colors group-hover:text-[#D1CEFF]"
            style={{
              textShadow:
                '0 0 8px rgba(138, 134, 232, 0.85), 0 0 16px rgba(114, 108, 218, 0.55)',
            }}
          >
            NIGHTCORD
          </span>
        </button>

        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="h-[6px] w-[6px] rounded-full bg-[#3A3E59]/70" />
          <span className="h-[6px] w-[6px] rounded-full bg-[#3A3E59]/70" />
        </div>
      </header>

      {/* Main 3-column desktop / stacked responsive stage layout */}
      <div className="relative flex min-h-0 flex-1 flex-col md:flex-row">
        {/* Left Glass-Grid Voice Channels Panel */}
        <aside
          aria-label="voice channels"
          className="relative flex shrink-0 flex-col justify-between overflow-hidden border-b border-[#D8D7E8] bg-[#EDEFFB] md:w-[11.6%] md:min-w-[148px] md:max-w-[186px] md:border-r md:border-b-0"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(169, 175, 214, 0.25) 1px, transparent 1px), linear-gradient(to bottom, rgba(169, 175, 214, 0.25) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        >
          {/* Translucent diagonal X light beams matching screenshots */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-10 -left-10 h-[230px] w-[260px] opacity-60"
            style={{
              background:
                'linear-gradient(135deg, transparent 38%, rgba(255,255,255,0.85) 47%, rgba(255,255,255,0.85) 53%, transparent 62%), linear-gradient(45deg, transparent 38%, rgba(255,255,255,0.82) 47%, rgba(255,255,255,0.82) 53%, transparent 62%)',
            }}
          />

          <div className="relative z-10 flex items-center justify-between gap-3 px-3 py-2.5 md:flex-col md:items-start md:justify-start md:gap-4 md:px-3.5 md:pt-4 md:pb-3">
            {/* Large Square Emblem Toggle */}
            <button
              type="button"
              data-action="stage-toggle-theme"
              aria-label={t.stageToggleThemeAria}
              title={t.stageToggleThemeAria}
              onClick={handleToggleTheme}
              className="group relative flex shrink-0 cursor-pointer items-center justify-center rounded-[15px] shadow-[0_6px_18px_rgba(32,26,84,0.28)] transition-transform duration-150 hover:scale-[1.04] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#707AE0]"
            >
              <span className="hidden md:block">
                <StageNightcordEmblem size={76} activeTheme={theme} />
              </span>
              <span className="block md:hidden">
                <StageNightcordEmblem size={50} activeTheme={theme} />
              </span>
            </button>

            {/* Voice channels label + 4 member dots */}
            <div className="flex min-w-0 flex-1 flex-col md:w-full">
              <div className="flex items-center border-b border-[#C7CAE0]/80 pb-1 text-[9.5px] font-medium tracking-[0.06em] text-[#7E829B]">
                <span className="truncate">voice channels</span>
              </div>

              <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 md:mt-2 md:flex-col md:gap-2.5 md:pl-1">
                {themeCfg.members.map((member) => (
                  <li
                    key={member.name}
                    data-stage-dot={member.name}
                    data-stage-dot-color={member.dotColor}
                    className="flex items-center gap-1.5 text-[9.5px] font-semibold tracking-[0.14em] text-[#6E738E]"
                  >
                    <span
                      className="inline-block h-[6.5px] w-[6.5px] shrink-0 rounded-full transition-colors duration-200"
                      style={{ backgroundColor: member.dotColor }}
                      aria-hidden="true"
                    />
                    <span>{member.name}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </aside>

        {/* Center White Stage Canvas */}
        <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-white p-1 sm:p-2">
          <div className="relative flex h-full w-full items-center justify-center">
            <img
              src={themeCfg.imageSrc}
              alt={themeCfg.imageAlt}
              draggable={false}
              className="max-h-full max-w-full object-contain select-none"
            />
            <span data-testid="stage-lyric-pill" className="sr-only">
              {themeCfg.pillText}
            </span>
          </div>
        </main>

        {/* Right Cool Lavender-Grey Utility Panel (UI-only selectable controls) */}
        <aside
          aria-label="stage utility panel"
          className="relative flex shrink-0 items-center justify-between gap-3 border-t border-[#D8D3E4] px-3 py-2.5 transition-colors duration-300 md:w-[11.2%] md:min-w-[144px] md:max-w-[180px] md:flex-col md:items-stretch md:justify-start md:gap-4 md:border-t-0 md:border-l md:border-[#D4CFE2]/75 md:px-2.5 md:pt-4"
          style={{ background: themeCfg.rightPanelGradient }}
        >
          {/* Selectable 3-line hamburger button (UI-only) */}
          <div className="flex items-center justify-end md:w-full">
            <button
              type="button"
              data-action="stage-hamburger"
              aria-label={t.stageMenuAria}
              aria-pressed={menuSelected}
              onClick={() => setMenuSelected((prev) => !prev)}
              className={`flex h-8 w-9 cursor-pointer flex-col items-center justify-center gap-[4.5px] rounded-[6px] border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#707AE0] ${
                menuSelected
                  ? 'border-[#6E67A8] bg-[#464193]/18 shadow-[inset_0_0_0_1px_rgba(70,65,147,0.35)]'
                  : 'border-transparent bg-transparent hover:border-[#8E89A6]/60 hover:bg-white/45'
              }`}
            >
              <span
                className={`h-[2px] w-[20px] rounded-full transition-colors ${
                  menuSelected ? 'bg-[#3C3578]' : 'bg-[#68647D]'
                }`}
              />
              <span
                className={`h-[2px] w-[20px] rounded-full transition-colors ${
                  menuSelected ? 'bg-[#3C3578]' : 'bg-[#68647D]'
                }`}
              />
              <span
                className={`h-[2px] w-[20px] rounded-full transition-colors ${
                  menuSelected ? 'bg-[#3C3578]' : 'bg-[#68647D]'
                }`}
              />
            </button>
          </div>

          {/* Selectable search bar (UI-only) */}
          <label className="group flex h-[24px] min-w-0 flex-1 cursor-text items-center gap-1 rounded-[5px] border border-[#8E89A6]/80 bg-white/40 px-2 transition-all focus-within:border-[#464193] focus-within:bg-white/85 focus-within:ring-2 focus-within:ring-[#707AE0]/45 md:flex-none">
            <input
              type="text"
              data-action="stage-search-input"
              aria-label={t.stageSearchAria}
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              className="min-w-0 flex-1 border-none bg-transparent text-[12px] text-[#2B2940] outline-none placeholder:text-[#78748E]"
            />
            <svg
              width="11"
              height="11"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
              className="shrink-0 text-[#6F6B86] transition-colors group-focus-within:text-[#464193]"
            >
              <circle cx="6.8" cy="6.8" r="4.6" stroke="currentColor" strokeWidth="1.5" />
              <path d="M10.4 10.4L13.8 13.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </label>
        </aside>
      </div>

      {/* First-entry navigation onboarding dialog */}
      {guideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.stageGuideTitle}
          data-testid="stage-guide-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C121E]/65 p-4 backdrop-blur-[2px]"
          onClick={handleDismissGuide}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="nc-modal-enter w-full max-w-[440px] overflow-hidden rounded-[12px] border border-[#6B6483] bg-[#3E365B] shadow-[0_24px_60px_rgba(0,0,0,0.68)]"
          >
            <div className="flex items-center justify-between border-b border-[#29203B] bg-[#322B4A] px-4 py-3">
              <h2 className="text-[14.5px] font-bold text-[#EFEBF5]">{t.stageGuideTitle}</h2>
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="h-[9px] w-[9px] rounded-full bg-[#45DDFD]" />
                <span className="h-[9px] w-[9px] rounded-full bg-[#FFDD57]" />
                <span className="h-[9px] w-[9px] rounded-full bg-[#FE55A8]" />
              </div>
            </div>

            <div className="space-y-3 p-4 text-[12.5px] leading-[1.6] text-[#DCD7E5]">
              <div className="flex items-start gap-3 rounded-[8px] border border-[#2C2946] bg-[#29203B] p-3">
                <div className="shrink-0 pt-0.5">
                  <StageNightcordEmblem size={38} activeTheme={theme} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-[#EFEBF5]">{t.stageGuideStep1Title}</div>
                  <p className="mt-0.5 text-[12px] text-[#C5BED4]">{t.stageGuideStep1Desc}</p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-[8px] border border-[#2C2946] bg-[#29203B] p-3">
                <span className="mt-0.5 inline-flex shrink-0 items-center rounded bg-[#0C121E] px-2 py-1 text-[9.5px] font-black tracking-[0.12em] text-[#9A96E4]">
                  NIGHTCORD
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-[#EFEBF5]">{t.stageGuideStep2Title}</div>
                  <p className="mt-0.5 text-[12px] text-[#C5BED4]">{t.stageGuideStep2Desc}</p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end border-t border-[#2C2946] bg-[#322B4A] px-4 py-3">
              <button
                type="button"
                data-action="stage-guide-dismiss"
                onClick={handleDismissGuide}
                className="cursor-pointer rounded-[6px] bg-[#FFDD57] px-4 py-1.5 text-[12.5px] font-bold text-[#29203B] transition-colors hover:bg-[#FFE67C]"
              >
                {t.stageGuideDismissBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
