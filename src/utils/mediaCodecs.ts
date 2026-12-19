import type { PreferredCaptureFormat } from '../types/studio';

export interface SelectedRecorderFormat {
  mimeType: string;
  extension: 'mp4' | 'webm';
  label: string;
}

const MP4_CANDIDATES = [
  { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', label: 'MP4 (H.264 + AAC)' },
  { mime: 'video/mp4;codecs=avc1,mp4a.40.2', label: 'MP4 (H.264)' },
  { mime: 'video/mp4;codecs=avc1.42E01E,opus', label: 'MP4 (H.264 + Opus)' },
  { mime: 'video/mp4', label: 'MP4 (Nativo)' },
];

const WEBM_CANDIDATES = [
  { mime: 'video/webm;codecs=vp9,opus', label: 'WebM (VP9 + Opus)' },
  { mime: 'video/webm;codecs=vp8,opus', label: 'WebM (VP8 + Opus)' },
  { mime: 'video/webm;codecs=h264,opus', label: 'WebM (H.264 + Opus)' },
  { mime: 'video/webm', label: 'WebM (Nativo)' },
];

export function supportsNativeMime(mimeType: string): boolean {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) {
    return false;
  }
  try {
    return MediaRecorder.isTypeSupported(mimeType);
  } catch {
    return false;
  }
}

export function getNativeFormatSupport(): {
  mp4: SelectedRecorderFormat | null;
  webm: SelectedRecorderFormat | null;
} {
  let mp4: SelectedRecorderFormat | null = null;
  for (const c of MP4_CANDIDATES) {
    if (supportsNativeMime(c.mime)) {
      mp4 = { mimeType: c.mime, extension: 'mp4', label: c.label };
      break;
    }
  }

  let webm: SelectedRecorderFormat | null = null;
  for (const c of WEBM_CANDIDATES) {
    if (supportsNativeMime(c.mime)) {
      webm = { mimeType: c.mime, extension: 'webm', label: c.label };
      break;
    }
  }

  return { mp4, webm };
}

export function pickRecorderFormat(
  preferred: PreferredCaptureFormat
): SelectedRecorderFormat {
  const { mp4, webm } = getNativeFormatSupport();

  if (preferred === 'mp4' && mp4) return mp4;
  if (preferred === 'webm' && webm) return webm;

  // Auto: prefer WebM VP9 for rock-solid pause/resume & high quality, or MP4 if WebM missing
  if (webm) return webm;
  if (mp4) return mp4;

  return {
    mimeType: '',
    extension: 'webm',
    label: 'WebM (Predeterminado)',
  };
}
