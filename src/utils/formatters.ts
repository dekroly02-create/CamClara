import type { BitratePreset, ResolutionPreset } from '../types/studio';

export function formatTimecode(ms: number): string {
  const safe = Math.max(0, ms);
  const totalSeconds = Math.floor(safe / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const tenths = Math.floor((safe % 1000) / 100);

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}.${tenths}`;
  }
  return `${mm}:${ss}.${tenths}`;
}

export function formatDurationShort(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const k = 1024;
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  const value = bytes / Math.pow(k, i);
  return `${value >= 100 ? Math.round(value) : value.toFixed(1)} ${units[i]}`;
}

export function formatRelativeDate(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getBitrateBps(preset: BitratePreset): number {
  switch (preset) {
    case 'standard':
      return 4_000_000;
    case 'high':
      return 8_000_000;
    case 'max':
      return 14_000_000;
  }
}

export function getTargetDimensions(
  sourceWidth: number,
  sourceHeight: number,
  preset: ResolutionPreset
): { width: number; height: number } {
  const safeW = Math.max(320, sourceWidth || 1920);
  const safeH = Math.max(240, sourceHeight || 1080);

  let maxHeight = safeH;
  if (preset === '720p') maxHeight = 720;
  else if (preset === '1080p') maxHeight = 1080;
  else if (preset === '1440p') maxHeight = 1440;

  let width = safeW;
  let height = safeH;
  if (preset !== 'native' && safeH > maxHeight) {
    const scale = maxHeight / safeH;
    width = Math.round(safeW * scale);
    height = Math.round(safeH * scale);
  }

  // Ensure even dimensions required by H.264 / VP9 encoders
  width = Math.max(320, Math.round(width / 2) * 2);
  height = Math.max(240, Math.round(height / 2) * 2);

  return { width, height };
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function sanitizeFilename(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9áéíóúüñ_-]+/gi, '-')
    .replace(/^-+|-+$/g, '') || 'toma-grabacion';
}
