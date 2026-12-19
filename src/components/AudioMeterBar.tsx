import React from 'react';

interface AudioMeterBarProps {
  /** Normalized audio level 0..1 */
  level: number;
  muted: boolean;
  label?: string;
}

const SEGMENTS = 24;

export const AudioMeterBar: React.FC<AudioMeterBarProps> = ({
  level,
  muted,
  label,
}) => {
  const clamped = muted ? 0 : Math.max(0, Math.min(1, level));
  const activeCount = Math.round(clamped * SEGMENTS);

  return (
    <div className="space-y-1">
      {label && (
        <div className="flex items-center justify-between text-[11px] text-[#6C7380]">
          <span>{label}</span>
          <span className="font-mono tabular-nums">
            {muted ? 'Silenciado' : clamped < 0.01 ? '-∞ dB' : `${Math.round(20 * Math.log10(clamped))} dB`}
          </span>
        </div>
      )}
      <div
        className="flex items-center gap-[2px] h-2.5 w-full"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clamped * 100)}
      >
        {Array.from({ length: SEGMENTS }).map((_, i) => {
          const active = i < activeCount;
          const color =
            i >= SEGMENTS - 3
              ? '#E5484D'
              : i >= SEGMENTS - 7
              ? '#F5A524'
              : '#22C55E';
          return (
            <div
              key={i}
              className="flex-1 h-full rounded-[1px] transition-opacity duration-75"
              style={{
                backgroundColor: active ? color : 'rgba(255,255,255,0.08)',
                opacity: active ? 0.95 : 1,
              }}
            />
          );
        })}
      </div>
    </div>
  );
};
