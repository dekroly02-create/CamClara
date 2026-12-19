import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import { applyPalette, GIFEncoder, quantize } from 'gifenc';
import type { ExportFormat, ExportQuality, RecordingItem } from '../types/studio';

export interface ExportProgress {
  phase: 'preparing' | 'loading-engine' | 'encoding' | 'done';
  percent: number;
  message: string;
}

export interface ExportOptions {
  format: ExportFormat;
  quality: ExportQuality;
  gifFps?: 6 | 10 | 15;
  gifWidth?: 480 | 640 | 800;
  onProgress?: (progress: ExportProgress) => void;
}

export interface FormatMetadata {
  id: ExportFormat;
  label: string;
  extension: string;
  mimeType: string;
  subtitle: string;
  category: 'video' | 'animation' | 'audio';
}

export const EXPORT_FORMATS: FormatMetadata[] = [
  {
    id: 'mp4',
    label: 'MP4',
    extension: 'mp4',
    mimeType: 'video/mp4',
    subtitle: 'H.264 · Compatibilidad universal',
    category: 'video',
  },
  {
    id: 'webm',
    label: 'WebM',
    extension: 'webm',
    mimeType: 'video/webm',
    subtitle: 'VP9 · Ligero para navegador',
    category: 'video',
  },
  {
    id: 'mov',
    label: 'MOV',
    extension: 'mov',
    mimeType: 'video/quicktime',
    subtitle: 'QuickTime · Edición macOS / iOS',
    category: 'video',
  },
  {
    id: 'mkv',
    label: 'MKV',
    extension: 'mkv',
    mimeType: 'video/x-matroska',
    subtitle: 'Matroska · Archivo flexible',
    category: 'video',
  },
  {
    id: 'gif',
    label: 'GIF',
    extension: 'gif',
    mimeType: 'image/gif',
    subtitle: 'Animación sin audio para compartir',
    category: 'animation',
  },
  {
    id: 'wav',
    label: 'WAV',
    extension: 'wav',
    mimeType: 'audio/wav',
    subtitle: 'Solo audio PCM 16-bit',
    category: 'audio',
  },
];

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoaded = false;

async function ensureFFmpeg(
  onProgress?: (progress: ExportProgress) => void
): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegLoaded) {
    return ffmpegInstance;
  }

  onProgress?.({
    phase: 'loading-engine',
    percent: 12,
    message: 'Cargando motor de conversión de video…',
  });

  const ff = new FFmpeg();
  const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
  try {
    const coreURL = await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript');
    const wasmURL = await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm');
    await ff.load({ coreURL, wasmURL });
    ffmpegInstance = ff;
    ffmpegLoaded = true;
    return ff;
  } catch {
    const fallbackBase = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm';
    try {
      const coreURL = await toBlobURL(`${fallbackBase}/ffmpeg-core.js`, 'text/javascript');
      const wasmURL = await toBlobURL(`${fallbackBase}/ffmpeg-core.wasm`, 'application/wasm');
      await ff.load({ coreURL, wasmURL });
      ffmpegInstance = ff;
      ffmpegLoaded = true;
      return ff;
    } catch {
      throw new Error(
        'No se pudo cargar el motor de conversión de video en este navegador. Puedes descargar la grabación en su formato original o exportarla como GIF o WAV.'
      );
    }
  }
}

export async function generateVideoThumbnail(blob: Blob): Promise<string | undefined> {
  const url = URL.createObjectURL(blob);
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = url;

    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('timeout')), 4000);
      video.onloadeddata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('video-error'));
      };
    });

    const targetTime = Math.min(0.6, Math.max(0, (video.duration || 0) * 0.1));
    if (Number.isFinite(targetTime) && targetTime > 0) {
      await new Promise<void>((resolve) => {
        const done = () => resolve();
        video.onseeked = done;
        video.currentTime = targetTime;
        window.setTimeout(done, 800);
      });
    }

    const w = 320;
    const h = Math.max(
      120,
      Math.round((video.videoHeight || 720) * (w / Math.max(1, video.videoWidth || 1280)))
    );
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(video, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.8);
  } catch {
    return undefined;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function exportAsGif(
  recording: RecordingItem,
  options: ExportOptions
): Promise<Blob> {
  const fps = options.gifFps ?? 10;
  const targetWidth = options.gifWidth ?? 640;

  options.onProgress?.({
    phase: 'preparing',
    percent: 5,
    message: 'Preparando fotogramas para GIF…',
  });

  const url = URL.createObjectURL(recording.blob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';
  video.src = url;

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('No se pudo leer el video para convertir a GIF.'));
    });

    const rawDuration =
      Number.isFinite(video.duration) && video.duration > 0
        ? video.duration
        : Math.max(0.5, recording.durationMs / 1000);
    // Cap GIF length gracefully to keep browser responsive while notifying progress
    const duration = Math.min(rawDuration, 60);

    const srcW = video.videoWidth || recording.width || 1280;
    const srcH = video.videoHeight || recording.height || 720;
    const outW = Math.min(srcW, targetWidth);
    const outH = Math.max(64, Math.round((srcH * outW) / srcW));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('No se pudo crear el lienzo para exportar el GIF.');

    const gif = GIFEncoder();
    const totalFrames = Math.max(2, Math.floor(duration * fps));
    const delayMs = Math.round(1000 / fps);
    const maxColors = options.quality === 'high' ? 256 : options.quality === 'balanced' ? 128 : 64;

    for (let i = 0; i < totalFrames; i++) {
      const time = Math.min(duration - 0.01, i / fps);
      await new Promise<void>((resolve) => {
        const onSeek = () => {
          video.removeEventListener('seeked', onSeek);
          resolve();
        };
        video.addEventListener('seeked', onSeek);
        video.currentTime = Math.max(0, time);
        window.setTimeout(() => {
          video.removeEventListener('seeked', onSeek);
          resolve();
        }, 450);
      });

      ctx.drawImage(video, 0, 0, outW, outH);
      const { data } = ctx.getImageData(0, 0, outW, outH);
      const palette = quantize(data, maxColors);
      const index = applyPalette(data, palette);
      gif.writeFrame(index, outW, outH, { palette, delay: delayMs });

      const pct = Math.min(98, Math.round(10 + ((i + 1) / totalFrames) * 88));
      options.onProgress?.({
        phase: 'encoding',
        percent: pct,
        message: `Codificando GIF (${i + 1}/${totalFrames} fotogramas)…`,
      });
    }

    gif.finish();
    const output = gif.bytesView();
    const safeCopy = new Uint8Array(output.byteLength);
    safeCopy.set(output);
    return new Blob([safeCopy.buffer], { type: 'image/gif' });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function encodeAudioBufferToWav(audioBuffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, audioBuffer.numberOfChannels);
  const sampleRate = audioBuffer.sampleRate;
  const numSamples = audioBuffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numSamples * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk length
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 16-bit
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(audioBuffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

async function exportAsWav(
  recording: RecordingItem,
  options: ExportOptions
): Promise<Blob> {
  options.onProgress?.({
    phase: 'preparing',
    percent: 25,
    message: 'Extrayendo pista de audio…',
  });

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const arrayBuffer = await recording.blob.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    options.onProgress?.({
      phase: 'encoding',
      percent: 78,
      message: 'Empaquetando archivo WAV sin comprimir…',
    });
    return encodeAudioBufferToWav(audioBuffer);
  } catch {
    throw new Error('Esta grabación no contiene una pista de audio extraíble o el códec no es compatible.');
  } finally {
    void ctx.close();
  }
}

export async function exportRecording(
  recording: RecordingItem,
  options: ExportOptions
): Promise<{ blob: Blob; extension: string; mimeType: string; usedNative: boolean }> {
  const formatMeta = EXPORT_FORMATS.find((f) => f.id === options.format)!;

  // Fast path: exact match with native recorded container
  if (
    (options.format === 'mp4' && recording.extension === 'mp4') ||
    (options.format === 'webm' && recording.extension === 'webm')
  ) {
    options.onProgress?.({
      phase: 'done',
      percent: 100,
      message: `Listo para descargar en ${formatMeta.label}.`,
    });
    return {
      blob: recording.blob,
      extension: formatMeta.extension,
      mimeType: formatMeta.mimeType,
      usedNative: true,
    };
  }

  if (options.format === 'gif') {
    const blob = await exportAsGif(recording, options);
    options.onProgress?.({
      phase: 'done',
      percent: 100,
      message: 'GIF exportado correctamente.',
    });
    return {
      blob,
      extension: 'gif',
      mimeType: 'image/gif',
      usedNative: false,
    };
  }

  if (options.format === 'wav') {
    const blob = await exportAsWav(recording, options);
    options.onProgress?.({
      phase: 'done',
      percent: 100,
      message: 'Audio WAV exportado correctamente.',
    });
    return {
      blob,
      extension: 'wav',
      mimeType: 'audio/wav',
      usedNative: false,
    };
  }

  // Video transcoding path via FFmpeg.wasm (single-threaded ESM, no COOP/COEP needed)
  const ff = await ensureFFmpeg(options.onProgress);

  const inputName = `input_${Date.now()}.${recording.extension}`;
  const outputName = `output_${Date.now()}.${formatMeta.extension}`;

  const progressHandler = ({ progress }: { progress: number }) => {
    const pct = Math.min(99, Math.max(15, Math.round(15 + progress * 84)));
    options.onProgress?.({
      phase: 'encoding',
      percent: pct,
      message: `Convirtiendo a ${formatMeta.label} (${pct}%)…`,
    });
  };

  ff.on('progress', progressHandler);

  try {
    options.onProgress?.({
      phase: 'preparing',
      percent: 18,
      message: 'Cargando grabación en el codificador…',
    });

    await ff.writeFile(inputName, await fetchFile(recording.blob));

    const crf =
      options.quality === 'high' ? '20' : options.quality === 'balanced' ? '25' : '30';
    const preset = options.quality === 'high' ? 'fast' : 'ultrafast';

    let args: string[];
    switch (options.format) {
      case 'mp4':
        args = [
          '-i', inputName,
          '-c:v', 'libx264',
          '-preset', preset,
          '-crf', crf,
          '-pix_fmt', 'yuv420p',
          '-c:a', 'aac',
          '-b:a', '128k',
          '-movflags', '+faststart',
          outputName,
        ];
        break;
      case 'mov':
        args = [
          '-i', inputName,
          '-c:v', 'libx264',
          '-preset', preset,
          '-crf', crf,
          '-pix_fmt', 'yuv420p',
          '-c:a', 'aac',
          '-b:a', '128k',
          '-movflags', '+faststart',
          outputName,
        ];
        break;
      case 'mkv':
        args = [
          '-i', inputName,
          '-c:v', 'libx264',
          '-preset', preset,
          '-crf', crf,
          '-pix_fmt', 'yuv420p',
          '-c:a', 'aac',
          '-b:a', '128k',
          outputName,
        ];
        break;
      case 'webm':
      default:
        args = [
          '-i', inputName,
          '-c:v', 'libvpx',
          '-crf', crf,
          '-b:v', options.quality === 'high' ? '2500k' : options.quality === 'balanced' ? '1500k' : '900k',
          '-deadline', 'realtime',
          '-cpu-used', '8',
          '-c:a', 'libopus',
          '-b:a', '96k',
          outputName,
        ];
        break;
    }

    await ff.exec(args);
    const data = await ff.readFile(outputName);
    const bytes = data instanceof Uint8Array ? data : new Uint8Array();
    const outBlob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
      type: formatMeta.mimeType,
    });

    options.onProgress?.({
      phase: 'done',
      percent: 100,
      message: `Exportación a ${formatMeta.label} completada.`,
    });

    return {
      blob: outBlob,
      extension: formatMeta.extension,
      mimeType: formatMeta.mimeType,
      usedNative: false,
    };
  } finally {
    ff.off('progress', progressHandler);
    try {
      await ff.deleteFile(inputName);
    } catch {
      // ignore cleanup error
    }
    try {
      await ff.deleteFile(outputName);
    } catch {
      // ignore cleanup error
    }
  }
}
