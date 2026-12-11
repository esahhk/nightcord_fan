import { memo } from 'react';

export const StageNightcordEmblem = memo(function StageNightcordEmblem({
  size = 76,
  activeTheme,
}: {
  size?: number;
  activeTheme: 'colors' | 'colorslist2';
}) {
  const src =
    activeTheme === 'colorslist2'
      ? '/assets/stage-emblem-colorslist2.png'
      : '/assets/stage-emblem-colors.png';
  const radius = Math.max(8, Math.round(size * 0.19));

  return (
    <span
      className="relative block shrink-0 overflow-hidden bg-[#0E0F2A]"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: `${radius}px`,
      }}
      aria-hidden="true"
    >
      <img
        src={src}
        alt=""
        draggable={false}
        className="h-full w-full scale-[1.04] object-cover select-none"
      />
    </span>
  );
});
