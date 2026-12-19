import React from 'react';
import { Circle, Pause, Play, Square } from 'lucide-react';
import type { OutputConfig, RecordingState } from '../types/studio';
import { formatTimecode } from '../utils/formatters';

interface TransportBarProps {
  recordingState: RecordingState;
  elapsedMs: number;
  canRecord: boolean;
  outputConfig: OutputConfig;
  outputDimensions: { width: number; height: number };
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
}

export const TransportBar: React.FC<TransportBarProps> = ({
  recordingState,
  elapsedMs,
  canRecord,
  outputConfig,
  outputDimensions,
  onStart,
  onPause,
  onResume,
  onStop,
}) => {
  const stateLabel =
    recordingState === 'recording'
      ? 'Grabando'
      : recordingState === 'paused'
      ? 'Pausado'
      : recordingState === 'countdown'
      ? 'Preparando'
      : 'Listo';

  return (
    <div className="h-[68px] shrink-0 px-4 sm:px-6 bg-[#101216] border-t border-white/[0.08] flex items-center justify-between gap-4">
      {/* Left: Timecode & State */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2">
          {recordingState === 'recording' && (
            <span className="w-2.5 h-2.5 rounded-full bg-[#E5484D] shrink-0" />
          )}
          {recordingState === 'paused' && (
            <span className="w-2.5 h-2.5 rounded-full bg-[#F5A524] shrink-0" />
          )}
          <span
            className={`font-mono text-lg sm:text-xl font-semibold tabular-nums tracking-tight ${
              recordingState === 'recording'
                ? 'text-[#F4F5F7]'
                : recordingState === 'paused'
                ? 'text-[#F5A524]'
                : 'text-[#D1D5DB]'
            }`}
          >
            {formatTimecode(elapsedMs)}
          </span>
        </div>
        <span className="hidden sm:inline text-xs text-[#8C93A0] whitespace-nowrap">
          {stateLabel}
        </span>
      </div>

      {/* Center: Hardware-inspired transport controls */}
      <div className="flex items-center gap-2.5 shrink-0">
        {(recordingState === 'idle' || recordingState === 'countdown') && (
          <button
            type="button"
            disabled={!canRecord || recordingState === 'countdown'}
            onClick={onStart}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#E5484D] hover:bg-[#F05257] disabled:bg-[#2A2D35] disabled:text-[#6C7380] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            <Circle className="w-3.5 h-3.5 fill-current" />
            {recordingState === 'countdown' ? 'Iniciando…' : 'Grabar'}
          </button>
        )}

        {recordingState === 'recording' && (
          <>
            <button
              type="button"
              onClick={onPause}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1F232B] hover:bg-[#282D38] border border-white/10 text-[#F4F5F7] text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Pause className="w-4 h-4" />
              Pausar
            </button>
            <button
              type="button"
              onClick={onStop}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#E5484D] hover:bg-[#F05257] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Detener
            </button>
          </>
        )}

        {recordingState === 'paused' && (
          <>
            <button
              type="button"
              onClick={onResume}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#F5A524] hover:bg-[#F7B23F] text-[#111318] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Reanudar
            </button>
            <button
              type="button"
              onClick={onStop}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#E5484D] hover:bg-[#F05257] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Detener
            </button>
          </>
        )}
      </div>

      {/* Right: Quiet technical summary */}
      <div className="hidden md:flex items-center gap-2 text-xs text-[#6C7380] font-mono tabular-nums whitespace-nowrap">
        <span>
          {outputDimensions.width}×{outputDimensions.height}
        </span>
        <span aria-hidden="true">·</span>
        <span>{outputConfig.fps} fps</span>
      </div>
    </div>
  );
};
