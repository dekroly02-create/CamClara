import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, Copy, Crop, ExternalLink, Eye, EyeOff, Monitor, RotateCcw } from 'lucide-react';
import type {
  AreaAspectPreset,
  CameraConfig,
  CaptureMode,
  CropArea,
  RecordingState,
} from '../types/studio';
import { getCameraBoxPixels } from '../utils/maskGeometry';

interface CompositorStageProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  hasDisplayStream: boolean;
  hasCameraStream: boolean;
  cameraConfig: CameraConfig;
  onCameraConfigChange: (patch: Partial<CameraConfig>) => void;
  captureMode: CaptureMode;
  cropArea: CropArea;
  onCropAreaChange: (area: CropArea) => void;
  isEditingArea: boolean;
  onFinishEditArea: () => void;
  onCancelEditArea: () => void;
  areaAspect: AreaAspectPreset;
  sourceDimensions: { width: number; height: number };
  outputDimensions: { width: number; height: number };
  recordingState: RecordingState;
  countdownValue: number;
  onPickScreen: () => void;
  onUseCameraOnly: () => void;
  captureError: { message: string; showOpenExternal?: boolean } | null;
  onDismissError: () => void;
  cameraPreviewCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  hideMirrorPreview: boolean;
  onToggleMirrorPreview: () => void;
}

type DragMode =
  | { kind: 'camera-move'; startX: number; startY: number; origX: number; origY: number }
  | { kind: 'camera-resize'; corner: string; startX: number; startY: number; origSize: number; origX: number; origY: number }
  | { kind: 'crop-move'; startX: number; startY: number; orig: CropArea }
  | { kind: 'crop-resize'; handle: string; startX: number; startY: number; orig: CropArea };

const ASPECT_RATIO_MAP: Record<AreaAspectPreset, number | null> = {
  free: null,
  '16:9': 16 / 9,
  '4:3': 4 / 3,
  '1:1': 1,
  '9:16': 9 / 16,
};

export const CompositorStage: React.FC<CompositorStageProps> = ({
  canvasRef,
  hasDisplayStream,
  hasCameraStream,
  cameraConfig,
  onCameraConfigChange,
  captureMode,
  cropArea,
  onCropAreaChange,
  isEditingArea,
  onFinishEditArea,
  onCancelEditArea,
  areaAspect,
  sourceDimensions,
  outputDimensions,
  recordingState,
  countdownValue,
  onPickScreen,
  onUseCameraOnly,
  captureError,
  onDismissError,
  cameraPreviewCanvasRef,
  hideMirrorPreview,
  onToggleMirrorPreview,
}) => {
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasBoxRef = useRef<HTMLDivElement | null>(null);
  const [boxSize, setBoxSize] = useState<{ w: number; h: number }>({ w: 960, h: 540 });
  const [dragMode, setDragMode] = useState<DragMode | null>(null);
  const [hoverCamera, setHoverCamera] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const displayAspect =
    outputDimensions.width > 0 && outputDimensions.height > 0
      ? outputDimensions.width / outputDimensions.height
      : 16 / 9;

  // Compute exact fitted container dimensions preserving aspect ratio
  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      const availW = Math.max(240, rect.width - 32);
      const availH = Math.max(180, rect.height - 32);

      let w = availW;
      let h = w / displayAspect;
      if (h > availH) {
        h = availH;
        w = h * displayAspect;
      }
      setBoxSize({ w: Math.round(w), h: Math.round(h) });
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [displayAspect]);

  // Global pointer listeners while dragging camera or crop marquee
  useEffect(() => {
    if (!dragMode) return;

    const handleMove = (e: PointerEvent) => {
      const rect = canvasBoxRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;

      const dxNorm = (e.clientX - dragMode.startX) / rect.width;
      const dyNorm = (e.clientY - dragMode.startY) / rect.height;

      if (dragMode.kind === 'camera-move') {
        const nextX = Math.max(0.05, Math.min(0.95, dragMode.origX + dxNorm));
        const nextY = Math.max(0.05, Math.min(0.95, dragMode.origY + dyNorm));
        onCameraConfigChange({ x: nextX, y: nextY });
      } else if (dragMode.kind === 'camera-resize') {
        const dirX = dragMode.corner.includes('e') ? 1 : -1;
        const dirY = dragMode.corner.includes('s') ? 1 : -1;
        const delta = (dxNorm * dirX + dyNorm * dirY) * 0.9;
        const nextSize = Math.max(0.08, Math.min(0.75, dragMode.origSize + delta));
        onCameraConfigChange({ size: nextSize });
      } else if (dragMode.kind === 'crop-move') {
        const nextX = Math.max(0, Math.min(1 - dragMode.orig.w, dragMode.orig.x + dxNorm));
        const nextY = Math.max(0, Math.min(1 - dragMode.orig.h, dragMode.orig.y + dyNorm));
        onCropAreaChange({ ...dragMode.orig, x: nextX, y: nextY });
      } else if (dragMode.kind === 'crop-resize') {
        const minSize = 0.1;
        let { x, y, w, h } = dragMode.orig;

        if (dragMode.handle.includes('w')) {
          const newX = Math.max(0, Math.min(x + w - minSize, x + dxNorm));
          w = w + (x - newX);
          x = newX;
        }
        if (dragMode.handle.includes('e')) {
          w = Math.max(minSize, Math.min(1 - x, w + dxNorm));
        }
        if (dragMode.handle.includes('n')) {
          const newY = Math.max(0, Math.min(y + h - minSize, y + dyNorm));
          h = h + (y - newY);
          y = newY;
        }
        if (dragMode.handle.includes('s')) {
          h = Math.max(minSize, Math.min(1 - y, h + dyNorm));
        }

        const ratio = ASPECT_RATIO_MAP[areaAspect];
        if (ratio && sourceDimensions.width > 0 && sourceDimensions.height > 0) {
          const srcRatio = sourceDimensions.width / sourceDimensions.height;
          const targetNormH = (w * srcRatio) / ratio;
          if (y + targetNormH <= 1 && targetNormH >= minSize) {
            h = targetNormH;
          } else {
            const clampedH = Math.min(1 - y, Math.max(minSize, targetNormH));
            h = clampedH;
            w = Math.min(1 - x, (h * ratio) / srcRatio);
          }
        }

        onCropAreaChange({ x, y, w, h });
      }
    };

    const handleUp = () => {
      setDragMode(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [dragMode, onCameraConfigChange, onCropAreaChange, areaAspect, sourceDimensions]);

  const showStage = hasDisplayStream || hasCameraStream;
  const shieldActive =
    hideMirrorPreview &&
    hasDisplayStream &&
    !isEditingArea &&
    captureMode !== 'camera-only';
  const cameraBox = getCameraBoxPixels(cameraConfig, boxSize.w, boxSize.h);
  const showCameraOverlayHandles =
    showStage &&
    !isEditingArea &&
    cameraConfig.enabled &&
    hasCameraStream &&
    (hoverCamera || dragMode?.kind === 'camera-move' || dragMode?.kind === 'camera-resize');

  const cropPx = {
    x: Math.round(cropArea.x * sourceDimensions.width),
    y: Math.round(cropArea.y * sourceDimensions.height),
    w: Math.round(cropArea.w * sourceDimensions.width),
    h: Math.round(cropArea.h * sourceDimensions.height),
  };

  return (
    <div
      ref={stageContainerRef}
      className="relative flex-1 flex items-center justify-center bg-[#060708] overflow-hidden select-none min-h-[320px]"
    >
      {/* Inline capture error banner */}
      {captureError && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 max-w-xl w-[calc(100%-2rem)] px-4 py-3 rounded-lg bg-[#1A1315] border border-[#E5484D]/45 text-xs text-[#F4F5F7] shadow-xl space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <span className="leading-relaxed">{captureError.message}</span>
            <button
              type="button"
              onClick={onDismissError}
              className="text-[#9BA1AD] hover:text-white whitespace-nowrap shrink-0 font-medium cursor-pointer"
            >
              Cerrar
            </button>
          </div>
          {captureError.showOpenExternal && (
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/10">
              <a
                href={typeof window !== 'undefined' ? window.location.href : '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#E5484D] hover:bg-[#F05257] text-white font-medium transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Abrir en pestaña nueva
              </a>
              <button
                type="button"
                onClick={() => {
                  if (navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(window.location.href).then(() => {
                      setCopiedUrl(true);
                      window.setTimeout(() => setCopiedUrl(false), 2000);
                    });
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-white/10 hover:bg-white/15 text-[#F4F5F7] font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                {copiedUrl ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#86EFAC]" />
                    Enlace copiado
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copiar enlace
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main fitted compositor box */}
      <div
        ref={canvasBoxRef}
        className={`relative rounded-lg overflow-hidden bg-[#0D0F13] shadow-2xl ${
          showStage ? 'ring-1 ring-white/10' : 'ring-1 ring-white/[0.06]'
        }`}
        style={{
          width: boxSize.w,
          height: boxSize.h,
        }}
      >
        {/* Always mounted HTML5 compositor canvas so MediaRecorder stream stays valid */}
        <canvas
          ref={canvasRef}
          className={`block w-full h-full object-contain ${showStage ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        />

        {/* Anti-mirror shield: covers live screen mirror while keeping camera mask visible and main canvas recording */}
        <div
          className={`absolute inset-0 z-[5] bg-[#0B0C0E] transition-opacity duration-150 ${
            shieldActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
          aria-hidden={!shieldActive}
        >
          <canvas
            ref={cameraPreviewCanvasRef}
            className="block w-full h-full object-contain"
          />
          <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 flex flex-col items-center text-center px-6">
            <p className="text-sm font-medium text-[#F4F5F7]">
              Vista previa de pantalla oculta para evitar el efecto espejo
            </p>
            <p className="mt-1.5 text-xs text-[#9BA1AD] max-w-md leading-relaxed">
              Tu pantalla completa y tu cámara siguen grabándose normalmente en segundo plano.
            </p>
            <button
              type="button"
              onClick={onToggleMirrorPreview}
              className="pointer-events-auto mt-4 inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#1A1D24] hover:bg-[#232732] border border-white/15 text-xs font-medium text-[#F4F5F7] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              Mostrar vista previa
            </button>
          </div>
        </div>

        {/* Quick toggle to hide screen preview when not already shielded */}
        {hasDisplayStream && !isEditingArea && captureMode !== 'camera-only' && !shieldActive && (
          <button
            type="button"
            onClick={onToggleMirrorPreview}
            className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#0B0C0E]/80 hover:bg-[#161920] border border-white/15 text-[11px] font-medium text-[#F4F5F7] backdrop-blur-sm transition-colors whitespace-nowrap cursor-pointer"
            title="Ocultar vista previa para evitar el efecto espejo"
          >
            <EyeOff className="w-3.5 h-3.5" />
            Ocultar vista previa
          </button>
        )}

        {/* Subtle recording border cue (strictly functional, live recording state) */}
        {recordingState === 'recording' && (
          <div className="pointer-events-none absolute inset-0 z-[15] ring-2 ring-inset ring-[#E5484D]/75 rounded-lg" />
        )}
        {recordingState === 'paused' && (
          <div className="pointer-events-none absolute inset-0 z-[15] ring-2 ring-inset ring-[#F5A524]/70 rounded-lg" />
        )}

        {/* Empty state when no display or camera source is active yet */}
        {!showStage && (
          <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
            <div className="w-12 h-12 rounded-xl bg-[#161920] border border-white/[0.08] flex items-center justify-center mb-5 text-[#9BA1AD]">
              <Monitor className="w-6 h-6" strokeWidth={1.6} />
            </div>
            <h2 className="text-lg font-semibold text-[#F4F5F7] tracking-tight mb-2">
              Listo para grabar tu próxima toma
            </h2>
            <p className="text-sm text-[#9BA1AD] max-w-md leading-relaxed mb-6">
              Elige una pantalla, una ventana o un área personalizada. También puedes activar la cámara con máscaras personalizables y mezclar tu micrófono con el audio del equipo.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onPickScreen}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#E5484D] hover:bg-[#F05257] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Monitor className="w-4 h-4" />
                Elegir pantalla o ventana
              </button>
              <button
                type="button"
                onClick={onUseCameraOnly}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1A1D24] hover:bg-[#22262F] text-[#F4F5F7] border border-white/10 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                Usar solo cámara
              </button>
            </div>
          </div>
        )}

        {/* Interactive drag/resize overlay for camera mask */}
        {showStage && !isEditingArea && cameraConfig.enabled && hasCameraStream && (
          <div
            className="absolute touch-none cursor-grab active:cursor-grabbing z-10"
            style={{
              left: cameraBox.x,
              top: cameraBox.y,
              width: cameraBox.w,
              height: cameraBox.h,
            }}
            onMouseEnter={() => setHoverCamera(true)}
            onMouseLeave={() => setHoverCamera(false)}
            onPointerDown={(e) => {
              e.stopPropagation();
              setDragMode({
                kind: 'camera-move',
                startX: e.clientX,
                startY: e.clientY,
                origX: cameraConfig.x,
                origY: cameraConfig.y,
              });
            }}
          >
            {/* Selection frame shown on hover or drag */}
            <div
              className={`absolute inset-0 rounded-sm transition-opacity duration-150 ${
                showCameraOverlayHandles
                  ? 'opacity-100 border border-dashed border-[#3B82F6]'
                  : 'opacity-0'
              }`}
            />

            {/* Corner resize handles */}
            {showCameraOverlayHandles &&
              (['nw', 'ne', 'sw', 'se'] as const).map((corner) => {
                const posClass =
                  corner === 'nw'
                    ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                    : corner === 'ne'
                    ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                    : corner === 'sw'
                    ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                    : '-bottom-1.5 -right-1.5 cursor-nwse-resize';

                return (
                  <button
                    key={corner}
                    type="button"
                    aria-label="Redimensionar cámara"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setDragMode({
                        kind: 'camera-resize',
                        corner,
                        startX: e.clientX,
                        startY: e.clientY,
                        origSize: cameraConfig.size,
                        origX: cameraConfig.x,
                        origY: cameraConfig.y,
                      });
                    }}
                    className={`absolute w-3.5 h-3.5 rounded-full bg-white border-2 border-[#3B82F6] shadow-md ${posClass}`}
                  />
                );
              })}

            {/* Live dimension readout while resizing/moving */}
            {(dragMode?.kind === 'camera-move' || dragMode?.kind === 'camera-resize') && (
              <div className="absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-[#0B0C0E]/90 border border-white/15 font-mono text-[10px] text-[#F4F5F7] tabular-nums whitespace-nowrap pointer-events-none">
                {Math.round(cameraConfig.size * 100)}% · Opacidad {Math.round(cameraConfig.opacity * 100)}%
              </div>
            )}
          </div>
        )}

        {/* Interactive Custom Area Crop Marquee */}
        {hasDisplayStream && isEditingArea && (
          <div className="absolute inset-0 z-20">
            {/* Darkened outer scrim using 4 rects so the crop cutout stays crystal clear */}
            <div
              className="absolute inset-x-0 top-0 bg-black/65 pointer-events-none"
              style={{ height: `${cropArea.y * 100}%` }}
            />
            <div
              className="absolute inset-x-0 bottom-0 bg-black/65 pointer-events-none"
              style={{ height: `${(1 - cropArea.y - cropArea.h) * 100}%` }}
            />
            <div
              className="absolute left-0 bg-black/65 pointer-events-none"
              style={{
                top: `${cropArea.y * 100}%`,
                height: `${cropArea.h * 100}%`,
                width: `${cropArea.x * 100}%`,
              }}
            />
            <div
              className="absolute right-0 bg-black/65 pointer-events-none"
              style={{
                top: `${cropArea.y * 100}%`,
                height: `${cropArea.h * 100}%`,
                width: `${(1 - cropArea.x - cropArea.w) * 100}%`,
              }}
            />

            {/* Draggable crop window */}
            <div
              className="absolute ring-2 ring-[#3B82F6] cursor-move touch-none"
              style={{
                left: `${cropArea.x * 100}%`,
                top: `${cropArea.y * 100}%`,
                width: `${cropArea.w * 100}%`,
                height: `${cropArea.h * 100}%`,
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                setDragMode({
                  kind: 'crop-move',
                  startX: e.clientX,
                  startY: e.clientY,
                  orig: cropArea,
                });
              }}
            >
              {/* Rule-of-thirds subtle guides */}
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                {Array.from({ length: 9 }).map((_, i) => (
                  <div key={i} className="border border-white/15" />
                ))}
              </div>

              {/* 8 resize handles */}
              {(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const).map((handle) => {
                const styleMap: Record<string, string> = {
                  nw: '-top-1.5 -left-1.5 cursor-nwse-resize',
                  n: '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize',
                  ne: '-top-1.5 -right-1.5 cursor-nesw-resize',
                  e: 'top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize',
                  se: '-bottom-1.5 -right-1.5 cursor-nwse-resize',
                  s: '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize',
                  sw: '-bottom-1.5 -left-1.5 cursor-nesw-resize',
                  w: 'top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize',
                };
                return (
                  <button
                    key={handle}
                    type="button"
                    aria-label={`Ajustar borde ${handle}`}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setDragMode({
                        kind: 'crop-resize',
                        handle,
                        startX: e.clientX,
                        startY: e.clientY,
                        orig: cropArea,
                      });
                    }}
                    className={`absolute w-3.5 h-3.5 rounded-sm bg-white border-2 border-[#3B82F6] shadow ${styleMap[handle]}`}
                  />
                );
              })}

              {/* Pixel dimensions readout */}
              <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#0B0C0E]/85 font-mono text-[11px] text-[#F4F5F7] tabular-nums pointer-events-none">
                {cropPx.w} × {cropPx.h} px
              </div>
            </div>

            {/* Inline action bar to apply or reset custom crop */}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-2 rounded-lg bg-[#121418]/95 border border-white/15 shadow-xl">
              <span className="inline-flex items-center gap-1.5 text-xs text-[#9BA1AD] pr-2 border-r border-white/10 whitespace-nowrap">
                <Crop className="w-3.5 h-3.5 text-[#3B82F6]" />
                Área de grabación
              </span>
              <button
                type="button"
                onClick={() => onCropAreaChange({ x: 0, y: 0, w: 1, h: 1 })}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs text-[#D1D5DB] hover:bg-white/10 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                Todo
              </button>
              <button
                type="button"
                onClick={onCancelEditArea}
                className="px-2.5 py-1.5 rounded text-xs text-[#9BA1AD] hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={onFinishEditArea}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#3B82F6] hover:bg-[#4F8FF9] text-white text-xs font-medium transition-colors whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                Aplicar área
              </button>
            </div>
          </div>
        )}

        {/* Countdown overlay */}
        {recordingState === 'countdown' && countdownValue > 0 && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 backdrop-blur-[2px]">
            <div className="text-[112px] font-semibold font-mono text-white leading-none tabular-nums drop-shadow-2xl">
              {countdownValue}
            </div>
          </div>
        )}
      </div>

      {/* Quiet bottom-left mode indicator on stage when active */}
      {showStage && !isEditingArea && (
        <div className="pointer-events-none absolute bottom-3 left-4 flex items-center gap-2 text-[11px] text-[#9BA1AD]/85 font-mono tabular-nums">
          <span>
            {captureMode === 'camera-only'
              ? 'Solo cámara'
              : captureMode === 'area'
              ? 'Área personalizada'
              : captureMode === 'window'
              ? 'Ventana'
              : 'Pantalla'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {outputDimensions.width} × {outputDimensions.height}
          </span>
          {cameraConfig.enabled && hasCameraStream && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-sans">Arrastra o redimensiona la cámara</span>
            </>
          )}
        </div>
      )}
    </div>
  );
};
