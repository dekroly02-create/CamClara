import React from 'react';
import {
  Camera,
  Circle,
  Crop,
  FlipHorizontal2,
  Hexagon,
  Mic,
  MicOff,
  Monitor,
  PenTool,
  RefreshCw,
  SlidersHorizontal,
  Square,
  Star,
  Volume2,
  VolumeX,
  AppWindow,
} from 'lucide-react';
import type {
  AreaAspectPreset,
  AspectPreset,
  AudioConfig,
  BitratePreset,
  CameraConfig,
  CaptureMode,
  CropArea,
  DeviceOption,
  InspectorTab,
  MaskShapeType,
  OutputConfig,
  PreferredCaptureFormat,
  ResolutionPreset,
} from '../types/studio';
import { BORDER_COLOR_SWATCHES } from '../utils/maskGeometry';
import { getNativeFormatSupport } from '../utils/mediaCodecs';
import { AudioMeterBar } from './AudioMeterBar';
import { CustomPolygonEditor } from './CustomPolygonEditor';

interface InspectorSidebarProps {
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  captureMode: CaptureMode;
  onCaptureModeChange: (mode: CaptureMode) => void;
  hasDisplayStream: boolean;
  onPickDisplay: (mode: CaptureMode) => void;
  onStopDisplay: () => void;
  cropArea: CropArea;
  onCropAreaChange: (area: CropArea) => void;
  areaAspect: AreaAspectPreset;
  onAreaAspectChange: (aspect: AreaAspectPreset) => void;
  isEditingArea: boolean;
  onToggleEditArea: () => void;
  sourceDimensions: { width: number; height: number };
  videoDevices: DeviceOption[];
  audioDevices: DeviceOption[];
  onRefreshDevices: () => void;
  cameraConfig: CameraConfig;
  onCameraConfigChange: (patch: Partial<CameraConfig>) => void;
  onToggleCamera: (enabled: boolean) => void;
  hasCameraStream: boolean;
  audioConfig: AudioConfig;
  onAudioConfigChange: (patch: Partial<AudioConfig>) => void;
  hasSystemAudioTrack: boolean;
  hasMicStream: boolean;
  micLevel: number;
  systemLevel: number;
  outputConfig: OutputConfig;
  onOutputConfigChange: (patch: Partial<OutputConfig>) => void;
  isRecordingOrPaused: boolean;
}

const SHAPE_OPTIONS: { id: MaskShapeType; label: string; icon: React.ReactNode }[] = [
  { id: 'circle', label: 'Círculo', icon: <Circle className="w-4 h-4" /> },
  { id: 'rounded-square', label: 'Cuadrado', icon: <Square className="w-4 h-4" /> },
  { id: 'polygon', label: 'Polígono', icon: <Hexagon className="w-4 h-4" /> },
  { id: 'star', label: 'Estrella', icon: <Star className="w-4 h-4" /> },
  { id: 'custom', label: 'Libre', icon: <PenTool className="w-4 h-4" /> },
];

const SNAP_POSITIONS = [
  { label: 'Sup. izq.', arrow: '↖', x: 0.14, y: 0.2 },
  { label: 'Sup. der.', arrow: '↗', x: 0.86, y: 0.2 },
  { label: 'Centro', arrow: '·', x: 0.5, y: 0.5 },
  { label: 'Inf. izq.', arrow: '↙', x: 0.14, y: 0.8 },
  { label: 'Inf. der.', arrow: '↘', x: 0.86, y: 0.8 },
];

export const InspectorSidebar: React.FC<InspectorSidebarProps> = ({
  activeTab,
  onTabChange,
  captureMode,
  onCaptureModeChange,
  hasDisplayStream,
  onPickDisplay,
  onStopDisplay,
  cropArea,
  onCropAreaChange,
  areaAspect,
  onAreaAspectChange,
  isEditingArea,
  onToggleEditArea,
  sourceDimensions,
  videoDevices,
  audioDevices,
  onRefreshDevices,
  cameraConfig,
  onCameraConfigChange,
  onToggleCamera,
  hasCameraStream,
  audioConfig,
  onAudioConfigChange,
  hasSystemAudioTrack,
  hasMicStream,
  micLevel,
  systemLevel,
  outputConfig,
  onOutputConfigChange,
  isRecordingOrPaused,
}) => {
  const nativeSupport = React.useMemo(() => getNativeFormatSupport(), []);

  const tabs: { id: InspectorTab; label: string }[] = [
    { id: 'sources', label: 'Fuentes' },
    { id: 'camera', label: 'Cámara' },
    { id: 'audio', label: 'Audio' },
    { id: 'output', label: 'Salida' },
  ];

  const handleApplyAreaAspect = (aspect: AreaAspectPreset) => {
    onAreaAspectChange(aspect);
    const ratios: Record<AreaAspectPreset, number | null> = {
      free: null,
      '16:9': 16 / 9,
      '4:3': 4 / 3,
      '1:1': 1,
      '9:16': 9 / 16,
    };
    const r = ratios[aspect];
    if (!r || sourceDimensions.width <= 0 || sourceDimensions.height <= 0) return;

    const srcRatio = sourceDimensions.width / sourceDimensions.height;
    let nextW = cropArea.w;
    let nextH = (nextW * srcRatio) / r;
    if (nextH > 1) {
      nextH = 0.8;
      nextW = Math.min(1, (nextH * r) / srcRatio);
    }
    const nextX = Math.max(0, Math.min(1 - nextW, cropArea.x + (cropArea.w - nextW) / 2));
    const nextY = Math.max(0, Math.min(1 - nextH, cropArea.y + (cropArea.h - nextH) / 2));
    onCropAreaChange({ x: nextX, y: nextY, w: nextW, h: nextH });
  };

  return (
    <aside className="w-full lg:w-[340px] shrink-0 bg-[#121418] border-t lg:border-t-0 lg:border-l border-white/[0.08] flex flex-col max-h-[50vh] lg:max-h-none overflow-hidden">
      {/* Segmented Inspector Tabs */}
      <div className="px-3 pt-3 pb-2.5 border-b border-white/[0.08] shrink-0">
        <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#0B0C0E]">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`py-1.5 px-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                  active
                    ? 'bg-[#1F232B] text-[#F4F5F7]'
                    : 'text-[#8C93A0] hover:text-[#D1D5DB]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-6">
        {/* ======================== FUENTES ======================== */}
        {activeTab === 'sources' && (
          <>
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#F4F5F7]">Modo de captura</h3>
                {hasDisplayStream && (
                  <button
                    type="button"
                    disabled={isRecordingOrPaused}
                    onClick={onStopDisplay}
                    className="text-[11px] text-[#9BA1AD] hover:text-[#E5484D] disabled:opacity-40 transition-colors"
                  >
                    Desconectar
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'screen' as CaptureMode, label: 'Pantalla', icon: <Monitor className="w-4 h-4" /> },
                  { id: 'window' as CaptureMode, label: 'Ventana', icon: <AppWindow className="w-4 h-4" /> },
                  { id: 'area' as CaptureMode, label: 'Área', icon: <Crop className="w-4 h-4" /> },
                  { id: 'camera-only' as CaptureMode, label: 'Solo cámara', icon: <Camera className="w-4 h-4" /> },
                ].map((opt) => {
                  const active = captureMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isRecordingOrPaused}
                      onClick={() => onCaptureModeChange(opt.id)}
                      className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer ${
                        active
                          ? 'bg-[#1D222B] border-[#3B82F6]/60 text-white'
                          : 'bg-[#161920] border-white/[0.06] text-[#9BA1AD] hover:text-[#F4F5F7] hover:bg-[#1C2028]'
                      }`}
                    >
                      {opt.icon}
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {captureMode !== 'camera-only' && (
                <button
                  type="button"
                  disabled={isRecordingOrPaused}
                  onClick={() => onPickDisplay(captureMode)}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-[#1F242E] hover:bg-[#272D3A] border border-white/10 text-xs font-medium text-[#F4F5F7] disabled:opacity-45 transition-colors cursor-pointer"
                >
                  {captureMode === 'area' ? (
                    <Crop className="w-3.5 h-3.5" />
                  ) : captureMode === 'window' ? (
                    <AppWindow className="w-3.5 h-3.5" />
                  ) : (
                    <Monitor className="w-3.5 h-3.5" />
                  )}
                  {hasDisplayStream
                    ? captureMode === 'window'
                      ? 'Cambiar ventana'
                      : captureMode === 'area'
                      ? 'Cambiar fuente de recorte'
                      : 'Cambiar pantalla'
                    : captureMode === 'window'
                    ? 'Elegir ventana'
                    : captureMode === 'area'
                    ? 'Elegir pantalla para recortar'
                    : 'Elegir pantalla o ventana'}
                </button>
              )}

              {/* Custom area crop settings */}
              {captureMode === 'area' && (
                <div className="pt-3 border-t border-white/[0.07] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#D1D5DB]">Recorte de área</span>
                    <button
                      type="button"
                      disabled={!hasDisplayStream || isRecordingOrPaused}
                      onClick={onToggleEditArea}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap disabled:opacity-40 cursor-pointer ${
                        isEditingArea
                          ? 'bg-[#3B82F6] text-white'
                          : 'bg-[#1A1D24] text-[#D1D5DB] hover:bg-[#242833] border border-white/[0.08]'
                      }`}
                    >
                      {isEditingArea ? 'Editando…' : 'Ajustar en vista'}
                    </button>
                  </div>

                  {!hasDisplayStream ? (
                    <p className="text-[11px] text-[#6C7380] leading-relaxed">
                      Primero selecciona una pantalla o ventana para dibujar el rectángulo exacto que deseas grabar.
                    </p>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        <span className="text-[11px] text-[#6C7380]">Proporción del recorte</span>
                        <div className="grid grid-cols-5 gap-1">
                          {(['free', '16:9', '4:3', '1:1', '9:16'] as AreaAspectPreset[]).map((a) => (
                            <button
                              key={a}
                              type="button"
                              onClick={() => handleApplyAreaAspect(a)}
                              className={`py-1 rounded text-[11px] font-mono transition-colors cursor-pointer ${
                                areaAspect === a
                                  ? 'bg-[#3B82F6]/20 text-[#93C5FD] border border-[#3B82F6]/50'
                                  : 'bg-[#181B22] text-[#9BA1AD] border border-white/[0.06] hover:text-white'
                              }`}
                            >
                              {a === 'free' ? 'Libre' : a}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                        <div className="px-2.5 py-1.5 rounded bg-[#0D0F13] border border-white/[0.06] flex justify-between text-[#9BA1AD]">
                          <span>X</span>
                          <span className="text-[#F4F5F7] tabular-nums">
                            {Math.round(cropArea.x * sourceDimensions.width)} px
                          </span>
                        </div>
                        <div className="px-2.5 py-1.5 rounded bg-[#0D0F13] border border-white/[0.06] flex justify-between text-[#9BA1AD]">
                          <span>Y</span>
                          <span className="text-[#F4F5F7] tabular-nums">
                            {Math.round(cropArea.y * sourceDimensions.height)} px
                          </span>
                        </div>
                        <div className="px-2.5 py-1.5 rounded bg-[#0D0F13] border border-white/[0.06] flex justify-between text-[#9BA1AD]">
                          <span>Ancho</span>
                          <span className="text-[#F4F5F7] tabular-nums">
                            {Math.round(cropArea.w * sourceDimensions.width)} px
                          </span>
                        </div>
                        <div className="px-2.5 py-1.5 rounded bg-[#0D0F13] border border-white/[0.06] flex justify-between text-[#9BA1AD]">
                          <span>Alto</span>
                          <span className="text-[#F4F5F7] tabular-nums">
                            {Math.round(cropArea.h * sourceDimensions.height)} px
                          </span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </section>

            {/* Hardware Devices */}
            <section className="pt-5 border-t border-white/[0.07] space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#F4F5F7]">Dispositivos del equipo</h3>
                <button
                  type="button"
                  onClick={onRefreshDevices}
                  className="inline-flex items-center gap-1 text-[11px] text-[#9BA1AD] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                  title="Actualizar lista de cámaras y micrófonos"
                >
                  <RefreshCw className="w-3 h-3" />
                  Actualizar
                </button>
              </div>

              {/* Camera selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="camera-select" className="text-xs text-[#D1D5DB]">
                    Cámara
                  </label>
                  <button
                    type="button"
                    onClick={() => onToggleCamera(!cameraConfig.enabled)}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                      cameraConfig.enabled
                        ? 'bg-[#3B82F6]/20 text-[#93C5FD]'
                        : 'bg-white/[0.06] text-[#9BA1AD]'
                    }`}
                  >
                    {cameraConfig.enabled ? 'Activa' : 'Desactivada'}
                  </button>
                </div>
                <select
                  id="camera-select"
                  value={cameraConfig.deviceId}
                  onChange={(e) => onCameraConfigChange({ deviceId: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#0D0F13] border border-white/10 text-xs text-[#F4F5F7] focus:outline-none focus:border-[#3B82F6]"
                >
                  <option value="">Cámara predeterminada</option>
                  {videoDevices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Microphone selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="mic-select" className="text-xs text-[#D1D5DB]">
                    Micrófono
                  </label>
                  <button
                    type="button"
                    onClick={() => onAudioConfigChange({ micEnabled: !audioConfig.micEnabled })}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                      audioConfig.micEnabled
                        ? 'bg-[#22C55E]/20 text-[#86EFAC]'
                        : 'bg-white/[0.06] text-[#9BA1AD]'
                    }`}
                  >
                    {audioConfig.micEnabled ? 'Activo' : 'Silenciado'}
                  </button>
                </div>
                <select
                  id="mic-select"
                  value={audioConfig.micDeviceId}
                  onChange={(e) => onAudioConfigChange({ micDeviceId: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#0D0F13] border border-white/10 text-xs text-[#F4F5F7] focus:outline-none focus:border-[#3B82F6]"
                >
                  <option value="">Micrófono predeterminado</option>
                  {audioDevices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* System audio toggle */}
              <div className="flex items-center justify-between pt-1">
                <div>
                  <div className="text-xs text-[#D1D5DB]">Audio del equipo</div>
                  <div className="text-[11px] text-[#6C7380]">
                    {hasDisplayStream
                      ? hasSystemAudioTrack
                        ? 'Pista del sistema capturada'
                        : 'Sin pista (actívalo al compartir)'
                      : 'Se solicita al compartir pantalla'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onAudioConfigChange({ systemEnabled: !audioConfig.systemEnabled })}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    audioConfig.systemEnabled
                      ? 'bg-[#22C55E]/20 text-[#86EFAC]'
                      : 'bg-white/[0.06] text-[#9BA1AD]'
                  }`}
                >
                  {audioConfig.systemEnabled ? 'Incluido' : 'Omitido'}
                </button>
              </div>
            </section>
          </>
        )}

        {/* ======================== CÁMARA ======================== */}
        {activeTab === 'camera' && (
          <>
            {/* Enable & Mirror controls */}
            <section className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onToggleCamera(!cameraConfig.enabled)}
                className={`flex-1 inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                  cameraConfig.enabled
                    ? 'bg-[#1D222B] border-[#3B82F6]/60 text-white'
                    : 'bg-[#161920] border-white/[0.08] text-[#9BA1AD] hover:text-white'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                {cameraConfig.enabled ? 'Cámara activa' : 'Activar cámara'}
              </button>
              <button
                type="button"
                onClick={() => onCameraConfigChange({ mirrored: !cameraConfig.mirrored })}
                className={`inline-flex items-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                  cameraConfig.mirrored
                    ? 'bg-[#1D222B] border-white/20 text-white'
                    : 'bg-[#161920] border-white/[0.08] text-[#9BA1AD] hover:text-white'
                }`}
                title="Voltear horizontalmente"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                Espejo
              </button>
            </section>

            {/* Mask shape picker */}
            <section className="space-y-2.5 pt-4 border-t border-white/[0.07]">
              <h3 className="text-xs font-semibold text-[#F4F5F7]">Forma de la máscara</h3>
              <div className="grid grid-cols-5 gap-1">
                {SHAPE_OPTIONS.map((opt) => {
                  const active = cameraConfig.shape === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onCameraConfigChange({ shape: opt.id })}
                      className={`flex flex-col items-center gap-1 py-2 px-1 rounded-lg border text-[10px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1F2530] border-[#3B82F6]/70 text-white'
                          : 'bg-[#161920] border-white/[0.06] text-[#8C93A0] hover:text-[#F4F5F7]'
                      }`}
                    >
                      {opt.icon}
                      <span className="truncate max-w-full">{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Shape-specific parameters */}
              {cameraConfig.shape === 'rounded-square' && (
                <div className="space-y-3 pt-2">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#9BA1AD]">Redondez de esquinas</span>
                      <span className="font-mono tabular-nums text-[#F4F5F7]">
                        {cameraConfig.cornerRadius}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={50}
                      step={1}
                      value={cameraConfig.cornerRadius}
                      onChange={(e) =>
                        onCameraConfigChange({ cornerRadius: Number(e.target.value) })
                      }
                      className="studio-slider"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs text-[#9BA1AD]">Proporción</span>
                    <div className="grid grid-cols-3 gap-1">
                      {(['1:1', '4:3', '16:9'] as AspectPreset[]).map((a) => (
                        <button
                          key={a}
                          type="button"
                          onClick={() => onCameraConfigChange({ aspect: a })}
                          className={`py-1.5 rounded text-xs font-mono transition-colors cursor-pointer ${
                            cameraConfig.aspect === a
                              ? 'bg-[#3B82F6]/20 text-[#93C5FD] border border-[#3B82F6]/50'
                              : 'bg-[#181B22] text-[#9BA1AD] border border-white/[0.06] hover:text-white'
                          }`}
                        >
                          {a}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {cameraConfig.shape === 'polygon' && (
                <div className="space-y-3 pt-2">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#9BA1AD]">Número de lados</span>
                      <span className="font-mono tabular-nums text-[#F4F5F7]">
                        {cameraConfig.polygonSides}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={12}
                      step={1}
                      value={cameraConfig.polygonSides}
                      onChange={(e) =>
                        onCameraConfigChange({ polygonSides: Number(e.target.value) })
                      }
                      className="studio-slider"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#9BA1AD]">Rotación</span>
                      <span className="font-mono tabular-nums text-[#F4F5F7]">
                        {cameraConfig.rotation}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={1}
                      value={cameraConfig.rotation}
                      onChange={(e) =>
                        onCameraConfigChange({ rotation: Number(e.target.value) })
                      }
                      className="studio-slider"
                    />
                  </div>
                </div>
              )}

              {cameraConfig.shape === 'star' && (
                <div className="space-y-3 pt-2">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#9BA1AD]">Puntas</span>
                      <span className="font-mono tabular-nums text-[#F4F5F7]">
                        {cameraConfig.starPoints}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={12}
                      step={1}
                      value={cameraConfig.starPoints}
                      onChange={(e) =>
                        onCameraConfigChange({ starPoints: Number(e.target.value) })
                      }
                      className="studio-slider"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#9BA1AD]">Profundidad interior</span>
                      <span className="font-mono tabular-nums text-[#F4F5F7]">
                        {Math.round(cameraConfig.starInnerRatio * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={80}
                      step={1}
                      value={Math.round(cameraConfig.starInnerRatio * 100)}
                      onChange={(e) =>
                        onCameraConfigChange({
                          starInnerRatio: Number(e.target.value) / 100,
                        })
                      }
                      className="studio-slider"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#9BA1AD]">Rotación</span>
                      <span className="font-mono tabular-nums text-[#F4F5F7]">
                        {cameraConfig.rotation}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={1}
                      value={cameraConfig.rotation}
                      onChange={(e) =>
                        onCameraConfigChange({ rotation: Number(e.target.value) })
                      }
                      className="studio-slider"
                    />
                  </div>
                </div>
              )}

              {cameraConfig.shape === 'custom' && (
                <div className="pt-2">
                  <CustomPolygonEditor
                    points={cameraConfig.customPoints}
                    onChange={(customPoints) => onCameraConfigChange({ customPoints })}
                  />
                </div>
              )}
            </section>

            {/* Size, Opacity & Quick Position */}
            <section className="space-y-4 pt-4 border-t border-white/[0.07]">
              <h3 className="text-xs font-semibold text-[#F4F5F7]">Tamaño, opacidad y posición</h3>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#9BA1AD]">Tamaño</span>
                  <span className="font-mono tabular-nums text-[#F4F5F7]">
                    {Math.round(cameraConfig.size * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={70}
                  step={1}
                  value={Math.round(cameraConfig.size * 100)}
                  onChange={(e) =>
                    onCameraConfigChange({ size: Number(e.target.value) / 100 })
                  }
                  className="studio-slider"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#9BA1AD]">Opacidad</span>
                  <span className="font-mono tabular-nums text-[#F4F5F7]">
                    {Math.round(cameraConfig.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={1}
                  value={Math.round(cameraConfig.opacity * 100)}
                  onChange={(e) =>
                    onCameraConfigChange({ opacity: Number(e.target.value) / 100 })
                  }
                  className="studio-slider"
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-xs text-[#9BA1AD]">Ajuste rápido</span>
                <div className="grid grid-cols-5 gap-1">
                  {SNAP_POSITIONS.map((pos) => (
                    <button
                      key={pos.label}
                      type="button"
                      onClick={() => onCameraConfigChange({ x: pos.x, y: pos.y })}
                      title={pos.label}
                      className="py-1.5 rounded bg-[#181B22] hover:bg-[#222630] border border-white/[0.06] text-xs text-[#D1D5DB] hover:text-white transition-colors cursor-pointer"
                    >
                      {pos.arrow}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Border & Shadow */}
            <section className="space-y-3 pt-4 border-t border-white/[0.07]">
              <h3 className="text-xs font-semibold text-[#F4F5F7]">Borde y sombra</h3>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#9BA1AD]">Grosor del borde</span>
                  <span className="font-mono tabular-nums text-[#F4F5F7]">
                    {cameraConfig.borderWidth} px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={12}
                  step={1}
                  value={cameraConfig.borderWidth}
                  onChange={(e) =>
                    onCameraConfigChange({ borderWidth: Number(e.target.value) })
                  }
                  className="studio-slider"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[#9BA1AD]">Color</span>
                <div className="flex items-center gap-1.5">
                  {BORDER_COLOR_SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      aria-label={`Color ${swatch}`}
                      onClick={() => onCameraConfigChange({ borderColor: swatch })}
                      className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
                        cameraConfig.borderColor.toLowerCase() === swatch.toLowerCase()
                          ? 'scale-110 ring-2 ring-[#3B82F6] border-transparent'
                          : 'border-white/25'
                      }`}
                      style={{ backgroundColor: swatch }}
                    />
                  ))}
                  <input
                    type="color"
                    aria-label="Color personalizado del borde"
                    value={cameraConfig.borderColor}
                    onChange={(e) =>
                      onCameraConfigChange({ borderColor: e.target.value })
                    }
                    className="w-6 h-6 rounded cursor-pointer bg-transparent border-0 p-0"
                  />
                </div>
              </div>

              <label className="flex items-center justify-between cursor-pointer pt-1">
                <span className="text-xs text-[#D1D5DB]">Sombra suave</span>
                <input
                  type="checkbox"
                  checked={cameraConfig.shadow}
                  onChange={(e) => onCameraConfigChange({ shadow: e.target.checked })}
                  className="w-4 h-4 accent-[#3B82F6] rounded cursor-pointer"
                />
              </label>
            </section>

            {!hasCameraStream && (
              <p className="text-[11px] text-[#6C7380] leading-relaxed">
                Activa la cámara para previsualizar esta máscara en vivo sobre el escenario.
              </p>
            )}
          </>
        )}

        {/* ======================== AUDIO ======================== */}
        {activeTab === 'audio' && (
          <>
            {/* Microphone Channel */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {audioConfig.micEnabled ? (
                    <Mic className="w-4 h-4 text-[#22C55E]" />
                  ) : (
                    <MicOff className="w-4 h-4 text-[#6C7380]" />
                  )}
                  <h3 className="text-xs font-semibold text-[#F4F5F7]">Micrófono</h3>
                </div>
                <button
                  type="button"
                  onClick={() => onAudioConfigChange({ micEnabled: !audioConfig.micEnabled })}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                    audioConfig.micEnabled
                      ? 'bg-[#22C55E]/20 text-[#86EFAC]'
                      : 'bg-white/[0.06] text-[#9BA1AD]'
                  }`}
                >
                  {audioConfig.micEnabled ? 'Activo' : 'Silenciado'}
                </button>
              </div>

              <AudioMeterBar
                level={hasMicStream ? micLevel : 0}
                muted={!audioConfig.micEnabled}
                label="Nivel de entrada"
              />

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#9BA1AD]">Ganancia</span>
                  <span className="font-mono tabular-nums text-[#F4F5F7]">
                    {Math.round(audioConfig.micGain * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={150}
                  step={5}
                  value={Math.round(audioConfig.micGain * 100)}
                  onChange={(e) =>
                    onAudioConfigChange({ micGain: Number(e.target.value) / 100 })
                  }
                  className="studio-slider"
                />
              </div>

              <select
                value={audioConfig.micDeviceId}
                onChange={(e) => onAudioConfigChange({ micDeviceId: e.target.value })}
                className="w-full px-2.5 py-2 rounded-lg bg-[#0D0F13] border border-white/10 text-xs text-[#F4F5F7] focus:outline-none focus:border-[#3B82F6]"
              >
                <option value="">Micrófono predeterminado</option>
                {audioDevices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label}
                  </option>
                ))}
              </select>
            </section>

            {/* System Audio Channel */}
            <section className="space-y-3 pt-5 border-t border-white/[0.07]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {audioConfig.systemEnabled ? (
                    <Volume2 className="w-4 h-4 text-[#3B82F6]" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-[#6C7380]" />
                  )}
                  <h3 className="text-xs font-semibold text-[#F4F5F7]">Audio del equipo</h3>
                </div>
                <button
                  type="button"
                  onClick={() => onAudioConfigChange({ systemEnabled: !audioConfig.systemEnabled })}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                    audioConfig.systemEnabled
                      ? 'bg-[#3B82F6]/20 text-[#93C5FD]'
                      : 'bg-white/[0.06] text-[#9BA1AD]'
                  }`}
                >
                  {audioConfig.systemEnabled ? 'Incluido' : 'Silenciado'}
                </button>
              </div>

              <AudioMeterBar
                level={hasSystemAudioTrack ? systemLevel : 0}
                muted={!audioConfig.systemEnabled || !hasSystemAudioTrack}
                label={
                  hasSystemAudioTrack
                    ? 'Nivel del sistema'
                    : 'Sin pista de audio del equipo'
                }
              />

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#9BA1AD]">Volumen</span>
                  <span className="font-mono tabular-nums text-[#F4F5F7]">
                    {Math.round(audioConfig.systemGain * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={150}
                  step={5}
                  value={Math.round(audioConfig.systemGain * 100)}
                  onChange={(e) =>
                    onAudioConfigChange({ systemGain: Number(e.target.value) / 100 })
                  }
                  className="studio-slider"
                />
              </div>

              {!hasSystemAudioTrack && (
                <p className="text-[11px] text-[#6C7380] leading-relaxed">
                  Al elegir pantalla o pestaña en el navegador, marca la casilla “Compartir también audio” para mezclar el sonido del equipo.
                </p>
              )}
            </section>

            {/* Voice processing */}
            <section className="space-y-3 pt-5 border-t border-white/[0.07]">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#F4F5F7]">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#9BA1AD]" />
                Procesamiento de voz
              </div>

              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-xs text-[#D1D5DB]">Supresión de ruido</span>
                <input
                  type="checkbox"
                  checked={audioConfig.noiseSuppression}
                  onChange={(e) =>
                    onAudioConfigChange({ noiseSuppression: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#3B82F6] rounded cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-xs text-[#D1D5DB]">Cancelación de eco</span>
                <input
                  type="checkbox"
                  checked={audioConfig.echoCancellation}
                  onChange={(e) =>
                    onAudioConfigChange({ echoCancellation: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#3B82F6] rounded cursor-pointer"
                />
              </label>
            </section>
          </>
        )}

        {/* ======================== SALIDA ======================== */}
        {activeTab === 'output' && (
          <>
            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-[#F4F5F7]">Formato de captura directa</h3>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'auto' as PreferredCaptureFormat, label: 'Auto' },
                  { id: 'mp4' as PreferredCaptureFormat, label: 'MP4' },
                  { id: 'webm' as PreferredCaptureFormat, label: 'WebM' },
                ].map((opt) => {
                  const unavailable =
                    (opt.id === 'mp4' && !nativeSupport.mp4) ||
                    (opt.id === 'webm' && !nativeSupport.webm);
                  const active = outputConfig.preferredFormat === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isRecordingOrPaused || unavailable}
                      onClick={() => onOutputConfigChange({ preferredFormat: opt.id })}
                      className={`py-2 px-2 rounded-lg border text-xs font-medium transition-colors disabled:opacity-40 cursor-pointer ${
                        active
                          ? 'bg-[#1D222B] border-[#3B82F6]/60 text-white'
                          : 'bg-[#161920] border-white/[0.06] text-[#9BA1AD] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#6C7380] leading-relaxed">
                Soporte nativo de este navegador:{' '}
                <span className="text-[#D1D5DB]">
                  {[
                    nativeSupport.mp4 ? 'MP4' : null,
                    nativeSupport.webm ? 'WebM' : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Estándar'}
                </span>
                . Tras detener la grabación podrás exportarla también a MOV, MKV, GIF o WAV.
              </p>
            </section>

            <section className="space-y-4 pt-5 border-t border-white/[0.07]">
              <h3 className="text-xs font-semibold text-[#F4F5F7]">Resolución y fluidez</h3>

              <div className="space-y-1.5">
                <span className="text-xs text-[#9BA1AD]">Resolución</span>
                <div className="grid grid-cols-4 gap-1">
                  {(['native', '1440p', '1080p', '720p'] as ResolutionPreset[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      disabled={isRecordingOrPaused}
                      onClick={() => onOutputConfigChange({ resolution: r })}
                      className={`py-1.5 rounded text-[11px] font-mono transition-colors disabled:opacity-45 cursor-pointer ${
                        outputConfig.resolution === r
                          ? 'bg-[#3B82F6]/20 text-[#93C5FD] border border-[#3B82F6]/50'
                          : 'bg-[#181B22] text-[#9BA1AD] border border-white/[0.06] hover:text-white'
                      }`}
                    >
                      {r === 'native' ? 'Nativa' : r}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs text-[#9BA1AD]">Fotogramas por segundo</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {([30, 60] as const).map((fps) => (
                    <button
                      key={fps}
                      type="button"
                      disabled={isRecordingOrPaused}
                      onClick={() => onOutputConfigChange({ fps })}
                      className={`py-1.5 rounded text-xs font-mono transition-colors disabled:opacity-45 cursor-pointer ${
                        outputConfig.fps === fps
                          ? 'bg-[#3B82F6]/20 text-[#93C5FD] border border-[#3B82F6]/50'
                          : 'bg-[#181B22] text-[#9BA1AD] border border-white/[0.06] hover:text-white'
                      }`}
                    >
                      {fps} fps
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs text-[#9BA1AD]">Calidad (bitrate)</span>
                <div className="grid grid-cols-3 gap-1">
                  {[
                    { id: 'standard' as BitratePreset, label: 'Estándar' },
                    { id: 'high' as BitratePreset, label: 'Alta' },
                    { id: 'max' as BitratePreset, label: 'Máxima' },
                  ].map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      disabled={isRecordingOrPaused}
                      onClick={() => onOutputConfigChange({ bitrate: b.id })}
                      className={`py-1.5 rounded text-xs transition-colors disabled:opacity-45 cursor-pointer ${
                        outputConfig.bitrate === b.id
                          ? 'bg-[#3B82F6]/20 text-[#93C5FD] border border-[#3B82F6]/50'
                          : 'bg-[#181B22] text-[#9BA1AD] border border-white/[0.06] hover:text-white'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section className="space-y-2.5 pt-5 border-t border-white/[0.07]">
              <h3 className="text-xs font-semibold text-[#F4F5F7]">Cuenta atrás antes de grabar</h3>
              <div className="grid grid-cols-3 gap-1.5">
                {([0, 3, 5] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    disabled={isRecordingOrPaused}
                    onClick={() => onOutputConfigChange({ countdownSeconds: sec })}
                    className={`py-1.5 rounded text-xs font-mono transition-colors disabled:opacity-45 cursor-pointer ${
                      outputConfig.countdownSeconds === sec
                        ? 'bg-[#3B82F6]/20 text-[#93C5FD] border border-[#3B82F6]/50'
                        : 'bg-[#181B22] text-[#9BA1AD] border border-white/[0.06] hover:text-white'
                    }`}
                  >
                    {sec === 0 ? 'Directo' : `${sec} s`}
                  </button>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </aside>
  );
};
