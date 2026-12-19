import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Film,
  Loader2,
  Trash2,
} from 'lucide-react';
import type { ExportFormat, ExportQuality, RecordingItem } from '../types/studio';
import {
  EXPORT_FORMATS,
  exportRecording,
  type ExportProgress,
} from '../utils/exportEngine';
import {
  formatBytes,
  formatDurationShort,
  formatRelativeDate,
  sanitizeFilename,
  triggerBlobDownload,
} from '../utils/formatters';

interface RecordingsLibraryViewProps {
  recordings: RecordingItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onBackToStudio: () => void;
}

export const RecordingsLibraryView: React.FC<RecordingsLibraryViewProps> = ({
  recordings,
  selectedId,
  onSelect,
  onRename,
  onDelete,
  onBackToStudio,
}) => {
  const selected =
    recordings.find((r) => r.id === selectedId) ?? recordings[0] ?? null;

  const [format, setFormat] = useState<ExportFormat>('mp4');
  const [quality, setQuality] = useState<ExportQuality>('high');
  const [gifFps, setGifFps] = useState<6 | 10 | 15>(10);
  const [gifWidth, setGifWidth] = useState<480 | 640 | 800>(640);
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [lastExportResult, setLastExportResult] = useState<{
    filename: string;
    sizeBytes: number;
    blob: Blob;
    formatLabel: string;
  } | null>(null);

  useEffect(() => {
    setProgress(null);
    setExportError(null);
    setLastExportResult(null);
  }, [selected?.id, format]);

  if (recordings.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center bg-[#0B0C0E]">
        <div className="w-12 h-12 rounded-xl bg-[#14171D] border border-white/[0.08] flex items-center justify-center text-[#6C7380] mb-4">
          <Film className="w-6 h-6" strokeWidth={1.6} />
        </div>
        <h2 className="text-lg font-semibold text-[#F4F5F7] mb-2">
          Aún no hay grabaciones en esta sesión
        </h2>
        <p className="text-sm text-[#9BA1AD] max-w-md mb-6 leading-relaxed">
          Cuando detengas una toma aparecerá aquí lista para previsualizar, renombrar y exportar a MP4, WebM, MOV, MKV, GIF o WAV.
        </p>
        <button
          type="button"
          onClick={onBackToStudio}
          className="px-4 py-2.5 rounded-lg bg-[#E5484D] hover:bg-[#F05257] text-white text-sm font-medium transition-colors cursor-pointer"
        >
          Volver al estudio
        </button>
      </div>
    );
  }

  const handleExport = async () => {
    if (!selected || isExporting) return;
    setIsExporting(true);
    setExportError(null);
    setLastExportResult(null);
    setProgress({
      phase: 'preparing',
      percent: 5,
      message: 'Iniciando exportación…',
    });

    try {
      const result = await exportRecording(selected, {
        format,
        quality,
        gifFps,
        gifWidth,
        onProgress: setProgress,
      });

      const formatMeta = EXPORT_FORMATS.find((f) => f.id === format)!;
      const filename = `${sanitizeFilename(selected.name)}.${result.extension}`;
      triggerBlobDownload(result.blob, filename);

      setLastExportResult({
        filename,
        sizeBytes: result.blob.size,
        blob: result.blob,
        formatLabel: formatMeta.label,
      });
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : 'Ocurrió un error al exportar la grabación.'
      );
      setProgress(null);
    } finally {
      setIsExporting(false);
    }
  };

  const selectedMeta = EXPORT_FORMATS.find((f) => f.id === format)!;
  const isInstantNative =
    selected &&
    ((format === 'mp4' && selected.extension === 'mp4') ||
      (format === 'webm' && selected.extension === 'webm'));

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 bg-[#0B0C0E] overflow-hidden">
      {/* Left list of recordings */}
      <div className="w-full lg:w-[300px] shrink-0 border-b lg:border-b-0 lg:border-r border-white/[0.08] bg-[#101216] overflow-y-auto studio-scroll max-h-[220px] lg:max-h-none">
        <div className="px-4 py-3 border-b border-white/[0.07] text-xs font-semibold text-[#9BA1AD]">
          Tomas de la sesión ({recordings.length})
        </div>
        <div className="divide-y divide-white/[0.06]">
          {recordings.map((item) => {
            const active = selected?.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
                className={`w-full text-left p-3 flex items-start gap-3 transition-colors cursor-pointer ${
                  active ? 'bg-[#191D26]' : 'hover:bg-[#151820]'
                }`}
              >
                <div className="w-20 h-12 rounded bg-[#07080A] border border-white/[0.08] overflow-hidden shrink-0 flex items-center justify-center">
                  {item.thumbnailUrl ? (
                    <img
                      src={item.thumbnailUrl}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Film className="w-4 h-4 text-[#6C7380]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-[#F4F5F7] truncate">
                    {item.name}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#8C93A0] font-mono tabular-nums">
                    <span>{formatDurationShort(item.durationMs)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(item.sizeBytes)}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#6C7380] font-mono">
                    {item.extension.toUpperCase()} · {formatRelativeDate(item.createdAt)}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Preview + Export Studio */}
      {selected && (
        <div className="flex-1 overflow-y-auto studio-scroll p-5 lg:p-8">
          <div className="max-w-4xl mx-auto space-y-6">
            {/* Header with editable title */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex-1 min-w-[220px]">
                <input
                  type="text"
                  value={selected.name}
                  onChange={(e) => onRename(selected.id, e.target.value)}
                  aria-label="Nombre de la grabación"
                  className="w-full bg-transparent text-xl font-semibold text-[#F4F5F7] border-b border-transparent hover:border-white/15 focus:border-[#3B82F6] focus:outline-none pb-1 transition-colors"
                />
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#8C93A0] font-mono tabular-nums">
                  <span>
                    {selected.width} × {selected.height}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDurationShort(selected.durationMs)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatBytes(selected.sizeBytes)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Original {selected.extension.toUpperCase()}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    triggerBlobDownload(
                      selected.blob,
                      `${sanitizeFilename(selected.name)}.${selected.extension}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1A1D24] hover:bg-[#232731] border border-white/10 text-xs font-medium text-[#F4F5F7] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Original ({selected.extension.toUpperCase()})
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(selected.id)}
                  aria-label="Eliminar grabación"
                  className="p-2 rounded-lg bg-[#1A1D24] hover:bg-[#E5484D]/20 border border-white/10 text-[#9BA1AD] hover:text-[#E5484D] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Video Player */}
            <div className="rounded-lg overflow-hidden bg-black border border-white/[0.08] aspect-video flex items-center justify-center">
              <video
                key={selected.url}
                src={selected.url}
                controls
                playsInline
                className="w-full h-full max-h-[55vh] object-contain"
              />
            </div>

            {/* Multi-format Export Section */}
            <div className="pt-4 border-t border-white/[0.08] space-y-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#F4F5F7]">
                  Exportar video
                </h3>
                <span className="text-xs text-[#6C7380]">
                  Conversión directa en tu navegador
                </span>
              </div>

              {/* Format grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                {EXPORT_FORMATS.map((f) => {
                  const active = format === f.id;
                  const nativeMatch =
                    (f.id === 'mp4' && selected.extension === 'mp4') ||
                    (f.id === 'webm' && selected.extension === 'webm');
                  return (
                    <button
                      key={f.id}
                      type="button"
                      disabled={isExporting}
                      onClick={() => setFormat(f.id)}
                      className={`text-left p-3 rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
                        active
                          ? 'bg-[#1B2230] border-[#3B82F6] text-white'
                          : 'bg-[#121418] border-white/[0.08] text-[#D1D5DB] hover:bg-[#181B22]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-sm font-semibold font-mono">{f.label}</span>
                        {nativeMatch && (
                          <span className="text-[10px] text-[#86EFAC]">Directo</span>
                        )}
                      </div>
                      <div className="mt-1 text-[10px] leading-snug text-[#8C93A0]">
                        {f.subtitle.split('·')[0].trim()}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Contextual Export Options */}
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4">
                  {format !== 'wav' && (
                    <div className="space-y-1.5">
                      <span className="block text-[11px] text-[#9BA1AD]">Calidad</span>
                      <div className="flex items-center gap-1 p-1 rounded-lg bg-[#121418] border border-white/[0.07]">
                        {[
                          { id: 'high' as ExportQuality, label: 'Alta' },
                          { id: 'balanced' as ExportQuality, label: 'Equilibrada' },
                          { id: 'compact' as ExportQuality, label: 'Ligera' },
                        ].map((q) => (
                          <button
                            key={q.id}
                            type="button"
                            disabled={isExporting}
                            onClick={() => setQuality(q.id)}
                            className={`px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                              quality === q.id
                                ? 'bg-[#232833] text-white'
                                : 'text-[#8C93A0] hover:text-white'
                            }`}
                          >
                            {q.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {format === 'gif' && (
                    <>
                      <div className="space-y-1.5">
                        <span className="block text-[11px] text-[#9BA1AD]">FPS</span>
                        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#121418] border border-white/[0.07]">
                          {([6, 10, 15] as const).map((fps) => (
                            <button
                              key={fps}
                              type="button"
                              disabled={isExporting}
                              onClick={() => setGifFps(fps)}
                              className={`px-2.5 py-1 rounded text-xs font-mono transition-colors cursor-pointer ${
                                gifFps === fps
                                  ? 'bg-[#232833] text-white'
                                  : 'text-[#8C93A0] hover:text-white'
                              }`}
                            >
                              {fps}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <span className="block text-[11px] text-[#9BA1AD]">Ancho</span>
                        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#121418] border border-white/[0.07]">
                          {([480, 640, 800] as const).map((w) => (
                            <button
                              key={w}
                              type="button"
                              disabled={isExporting}
                              onClick={() => setGifWidth(w)}
                              className={`px-2.5 py-1 rounded text-xs font-mono transition-colors cursor-pointer ${
                                gifWidth === w
                                  ? 'bg-[#232833] text-white'
                                  : 'text-[#8C93A0] hover:text-white'
                              }`}
                            >
                              {w}px
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isExporting}
                  onClick={handleExport}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#3B82F6] hover:bg-[#4F8FF9] disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isExporting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Exportando…
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      {isInstantNative
                        ? `Descargar ${selectedMeta.label}`
                        : `Exportar a ${selectedMeta.label}`}
                    </>
                  )}
                </button>
              </div>

              {/* Format description */}
              <p className="text-xs text-[#6C7380]">
                {selectedMeta.subtitle}
                {format === 'gif' && ' · Máximo recomendado: 60 s.'}
              </p>

              {/* Progress bar */}
              {progress && isExporting && (
                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#D1D5DB]">{progress.message}</span>
                    <span className="font-mono tabular-nums text-[#9BA1AD]">
                      {progress.percent}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full bg-[#3B82F6] transition-all duration-150"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Success state */}
              {lastExportResult && !isExporting && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg bg-[#101C16] border border-[#22C55E]/30 text-xs text-[#D1FAE5]">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
                    <span>
                      Archivo listo: <strong className="font-mono">{lastExportResult.filename}</strong> ({formatBytes(lastExportResult.sizeBytes)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      triggerBlobDownload(lastExportResult.blob, lastExportResult.filename)
                    }
                    className="font-medium text-[#86EFAC] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Descargar de nuevo
                  </button>
                </div>
              )}

              {/* Error state */}
              {exportError && (
                <div className="px-4 py-3 rounded-lg bg-[#1A1315] border border-[#E5484D]/40 text-xs text-[#FECACA] leading-relaxed">
                  {exportError}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
