export type AppView = 'studio' | 'library';

export type InspectorTab = 'sources' | 'camera' | 'audio' | 'output';

export type CaptureMode = 'screen' | 'window' | 'area' | 'camera-only';

export type RecordingState = 'idle' | 'countdown' | 'recording' | 'paused';

export type MaskShapeType = 'circle' | 'rounded-square' | 'polygon' | 'star' | 'custom';

export type AspectPreset = '1:1' | '4:3' | '16:9';

export type AreaAspectPreset = 'free' | '16:9' | '4:3' | '1:1' | '9:16';

export type ResolutionPreset = 'native' | '1440p' | '1080p' | '720p';

export type BitratePreset = 'standard' | 'high' | 'max';

export type PreferredCaptureFormat = 'auto' | 'mp4' | 'webm';

export type ExportFormat = 'mp4' | 'webm' | 'mov' | 'mkv' | 'gif' | 'wav';

export type ExportQuality = 'high' | 'balanced' | 'compact';

export interface Point {
  x: number; // Normalized 0..1 inside camera overlay bounding box
  y: number; // Normalized 0..1 inside camera overlay bounding box
}

export interface CameraConfig {
  enabled: boolean;
  deviceId: string;
  mirrored: boolean;
  /** Center X normalized (0..1) relative to output canvas width */
  x: number;
  /** Center Y normalized (0..1) relative to output canvas height */
  y: number;
  /** Width normalized (0..1) relative to output canvas width */
  size: number;
  /** Opacity (0.1..1) */
  opacity: number;
  shape: MaskShapeType;
  /** Corner roundness 0..50 (%) for rounded-square */
  cornerRadius: number;
  aspect: AspectPreset;
  /** Sides 3..12 for regular polygon */
  polygonSides: number;
  /** Rotation in degrees 0..360 for polygon / star */
  rotation: number;
  /** Star points 4..12 */
  starPoints: number;
  /** Star inner depth ratio 0.2..0.8 */
  starInnerRatio: number;
  /** Custom polygon vertices (normalized 0..1) */
  customPoints: Point[];
  borderWidth: number;
  borderColor: string;
  shadow: boolean;
}

export interface CropArea {
  /** Normalized 0..1 relative to raw display video */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AudioConfig {
  micEnabled: boolean;
  micDeviceId: string;
  micGain: number; // 0..1.5
  systemEnabled: boolean;
  systemGain: number; // 0..1.5
  echoCancellation: boolean;
  noiseSuppression: boolean;
}

export interface OutputConfig {
  preferredFormat: PreferredCaptureFormat;
  resolution: ResolutionPreset;
  fps: 30 | 60;
  bitrate: BitratePreset;
  countdownSeconds: 0 | 3 | 5;
}

export interface RecordingItem {
  id: string;
  name: string;
  createdAt: number;
  durationMs: number;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: string;
  extension: 'webm' | 'mp4';
  blob: Blob;
  url: string;
  thumbnailUrl?: string;
}

export interface DeviceOption {
  deviceId: string;
  label: string;
}
