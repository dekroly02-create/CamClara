import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Monitor } from 'lucide-react';
import { CompositorStage } from './components/CompositorStage';
import { InspectorSidebar } from './components/InspectorSidebar';
import { RecordingsLibraryView } from './components/RecordingsLibraryView';
import { TransportBar } from './components/TransportBar';
import type {
  AppView,
  AreaAspectPreset,
  AudioConfig,
  CameraConfig,
  CaptureMode,
  CropArea,
  DeviceOption,
  InspectorTab,
  OutputConfig,
  RecordingItem,
  RecordingState,
} from './types/studio';
import { generateVideoThumbnail } from './utils/exportEngine';
import { getBitrateBps, getTargetDimensions } from './utils/formatters';
import {
  CUSTOM_MASK_PRESETS,
  getCameraBoxPixels,
  traceCameraMaskPath,
} from './utils/maskGeometry';
import { pickRecorderFormat } from './utils/mediaCodecs';

const CAMERA_PREFS_KEY = 'toma_camera_prefs_v1';

const DEFAULT_CAMERA_CONFIG: CameraConfig = {
  enabled: false,
  deviceId: '',
  mirrored: true,
  x: 0.85,
  y: 0.78,
  size: 0.22,
  opacity: 1,
  shape: 'circle',
  cornerRadius: 18,
  aspect: '1:1',
  polygonSides: 6,
  rotation: 0,
  starPoints: 5,
  starInnerRatio: 0.5,
  customPoints: CUSTOM_MASK_PRESETS[0].points.map((p) => ({ ...p })),
  borderWidth: 3,
  borderColor: '#FFFFFF',
  shadow: true,
};

function loadSavedCameraPrefs(): CameraConfig {
  try {
    const raw = localStorage.getItem(CAMERA_PREFS_KEY);
    if (!raw) return DEFAULT_CAMERA_CONFIG;
    const parsed = JSON.parse(raw) as Partial<CameraConfig>;
    return {
      ...DEFAULT_CAMERA_CONFIG,
      ...parsed,
      // Always start camera disabled until user activates it so no unsolicited prompt fires
      enabled: false,
      customPoints:
        Array.isArray(parsed.customPoints) && parsed.customPoints.length >= 3
          ? parsed.customPoints
          : DEFAULT_CAMERA_CONFIG.customPoints,
    };
  } catch {
    return DEFAULT_CAMERA_CONFIG;
  }
}

function drawVideoCover(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  mirrored: boolean
) {
  const vw = video.videoWidth || 1280;
  const vh = video.videoHeight || 720;
  const videoRatio = vw / vh;
  const destRatio = dw / dh;

  let sx = 0;
  let sy = 0;
  let sw = vw;
  let sh = vh;

  if (videoRatio > destRatio) {
    sw = vh * destRatio;
    sx = (vw - sw) / 2;
  } else {
    sh = vw / destRatio;
    sy = (vh - sh) / 2;
  }

  ctx.save();
  if (mirrored) {
    ctx.translate(dx + dw / 2, dy + dh / 2);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
  } else {
    ctx.drawImage(video, sx, sy, sw, sh, dx, dy, dw, dh);
  }
  ctx.restore();
}

export default function App() {
  const [view, setView] = useState<AppView>('studio');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('sources');
  const [captureMode, setCaptureMode] = useState<CaptureMode>('screen');
  const [cameraConfig, setCameraConfig] = useState<CameraConfig>(loadSavedCameraPrefs);
  const [cropArea, setCropArea] = useState<CropArea>({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
  const [savedCropBeforeEdit, setSavedCropBeforeEdit] = useState<CropArea | null>(null);
  const [areaAspect, setAreaAspect] = useState<AreaAspectPreset>('free');
  const [isEditingArea, setIsEditingArea] = useState(false);

  const [audioConfig, setAudioConfig] = useState<AudioConfig>({
    micEnabled: true,
    micDeviceId: '',
    micGain: 1,
    systemEnabled: true,
    systemGain: 1,
    echoCancellation: true,
    noiseSuppression: true,
  });

  const [outputConfig, setOutputConfig] = useState<OutputConfig>({
    preferredFormat: 'auto',
    resolution: '1080p',
    fps: 30,
    bitrate: 'high',
    countdownSeconds: 3,
  });

  const [videoDevices, setVideoDevices] = useState<DeviceOption[]>([]);
  const [audioDevices, setAudioDevices] = useState<DeviceOption[]>([]);

  const [hasDisplayStream, setHasDisplayStream] = useState(false);
  const [hasSystemAudioTrack, setHasSystemAudioTrack] = useState(false);
  const [hasCameraStream, setHasCameraStream] = useState(false);
  const [hasMicStream, setHasMicStream] = useState(false);
  const [hideMirrorPreview, setHideMirrorPreview] = useState(false);
  const [sourceDimensions, setSourceDimensions] = useState({ width: 1920, height: 1080 });

  const [recordingState, setRecordingState] = useState<RecordingState>('idle');
  const [countdownValue, setCountdownValue] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [captureError, setCaptureError] = useState<{
    message: string;
    showOpenExternal?: boolean;
  } | null>(null);

  const [micLevel, setMicLevel] = useState(0);
  const [systemLevel, setSystemLevel] = useState(0);

  const [recordings, setRecordings] = useState<RecordingItem[]>([]);
  const [selectedRecordingId, setSelectedRecordingId] = useState<string | null>(null);

  // Refs for media streams, hidden video elements, canvas, and Web Audio mixer
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const displayVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);

  const displayStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const micGainRef = useRef<GainNode | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const sysSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const sysGainRef = useRef<GainNode | null>(null);
  const sysAnalyserRef = useRef<AnalyserNode | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const accumulatedMsRef = useRef(0);
  const segmentStartRef = useRef(0);
  const timerIntervalRef = useRef<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);
  const takeCounterRef = useRef(1);

  // Synced state refs for smooth 60fps canvas loop
  const cameraConfigRef = useRef(cameraConfig);
  const cropAreaRef = useRef(cropArea);
  const captureModeRef = useRef(captureMode);
  const isEditingAreaRef = useRef(isEditingArea);
  const hasDisplayRef = useRef(hasDisplayStream);
  const hasCameraRef = useRef(hasCameraStream);
  const hideMirrorPreviewRef = useRef(hideMirrorPreview);

  useEffect(() => {
    cameraConfigRef.current = cameraConfig;
    try {
      const { enabled: _ignored, ...persistable } = cameraConfig;
      localStorage.setItem(CAMERA_PREFS_KEY, JSON.stringify(persistable));
    } catch {
      // ignore storage errors
    }
  }, [cameraConfig]);

  useEffect(() => {
    cropAreaRef.current = cropArea;
  }, [cropArea]);

  useEffect(() => {
    captureModeRef.current = captureMode;
  }, [captureMode]);

  useEffect(() => {
    isEditingAreaRef.current = isEditingArea;
  }, [isEditingArea]);

  useEffect(() => {
    hasDisplayRef.current = hasDisplayStream;
  }, [hasDisplayStream]);

  useEffect(() => {
    hasCameraRef.current = hasCameraStream;
  }, [hasCameraStream]);

  useEffect(() => {
    hideMirrorPreviewRef.current = hideMirrorPreview;
  }, [hideMirrorPreview]);

  // Compute real output dimensions based on active source, crop area & resolution preset
  const outputDimensions = useMemo(() => {
    let rawW = sourceDimensions.width || 1920;
    let rawH = sourceDimensions.height || 1080;

    if (captureMode === 'area' && !isEditingArea && hasDisplayStream) {
      rawW = Math.max(320, Math.round(rawW * cropArea.w));
      rawH = Math.max(240, Math.round(rawH * cropArea.h));
    } else if (captureMode === 'camera-only' && !hasDisplayStream) {
      rawW = 1280;
      rawH = 720;
    }

    return getTargetDimensions(rawW, rawH, outputConfig.resolution);
  }, [sourceDimensions, captureMode, isEditingArea, hasDisplayStream, cropArea, outputConfig.resolution]);

  const outputDimensionsRef = useRef(outputDimensions);
  useEffect(() => {
    outputDimensionsRef.current = outputDimensions;
  }, [outputDimensions]);

  // Ensure hidden <video> elements exist
  useEffect(() => {
    const dv = document.createElement('video');
    dv.muted = true;
    dv.playsInline = true;
    dv.autoplay = true;
    displayVideoRef.current = dv;

    const cv = document.createElement('video');
    cv.muted = true;
    cv.playsInline = true;
    cv.autoplay = true;
    cameraVideoRef.current = cv;

    return () => {
      displayStreamRef.current?.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (timerIntervalRef.current) window.clearInterval(timerIntervalRef.current);
      if (countdownIntervalRef.current) window.clearInterval(countdownIntervalRef.current);
      if (audioCtxRef.current) void audioCtxRef.current.close();
    };
  }, []);

  // Ensure AudioContext & gain nodes exist
  const ensureAudioGraph = useCallback(() => {
    if (!audioCtxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const dest = ctx.createMediaStreamDestination();

      const micGain = ctx.createGain();
      const micAnalyser = ctx.createAnalyser();
      micAnalyser.fftSize = 256;
      micGain.connect(micAnalyser);
      micGain.connect(dest);

      const sysGain = ctx.createGain();
      const sysAnalyser = ctx.createAnalyser();
      sysAnalyser.fftSize = 256;
      sysGain.connect(sysAnalyser);
      sysGain.connect(dest);

      audioCtxRef.current = ctx;
      audioDestRef.current = dest;
      micGainRef.current = micGain;
      micAnalyserRef.current = micAnalyser;
      sysGainRef.current = sysGain;
      sysAnalyserRef.current = sysAnalyser;
    }

    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  }, []);

  // Sync gain node levels when user moves sliders or toggles mute
  useEffect(() => {
    if (micGainRef.current && audioCtxRef.current) {
      const val = audioConfig.micEnabled ? audioConfig.micGain : 0;
      micGainRef.current.gain.setTargetAtTime(val, audioCtxRef.current.currentTime, 0.02);
    }
    if (sysGainRef.current && audioCtxRef.current) {
      const val = audioConfig.systemEnabled ? audioConfig.systemGain : 0;
      sysGainRef.current.gain.setTargetAtTime(val, audioCtxRef.current.currentTime, 0.02);
    }
  }, [audioConfig.micEnabled, audioConfig.micGain, audioConfig.systemEnabled, audioConfig.systemGain]);

  // Real-time audio VU meter loop
  useEffect(() => {
    let rafId = 0;
    let lastUpdate = 0;
    const micData = new Uint8Array(128);
    const sysData = new Uint8Array(128);

    const computeRms = (analyser: AnalyserNode | null, buf: Uint8Array<ArrayBuffer>): number => {
      if (!analyser) return 0;
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) {
        const centered = (buf[i] - 128) / 128;
        sum += centered * centered;
      }
      const rms = Math.sqrt(sum / buf.length);
      return Math.min(1, rms * 3.2);
    };

    const tick = (now: number) => {
      if (now - lastUpdate > 65) {
        lastUpdate = now;
        if (hasMicStream) {
          setMicLevel(computeRms(micAnalyserRef.current, micData));
        } else {
          setMicLevel(0);
        }
        if (hasSystemAudioTrack) {
          setSystemLevel(computeRms(sysAnalyserRef.current, sysData));
        } else {
          setSystemLevel(0);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [hasMicStream, hasSystemAudioTrack]);

  // Enumerate cameras & microphones
  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const vids: DeviceOption[] = [];
      const auds: DeviceOption[] = [];
      let vIdx = 1;
      let aIdx = 1;

      for (const d of list) {
        if (d.kind === 'videoinput') {
          vids.push({
            deviceId: d.deviceId,
            label: d.label || `Cámara ${vIdx++}`,
          });
        } else if (d.kind === 'audioinput') {
          auds.push({
            deviceId: d.deviceId,
            label: d.label || `Micrófono ${aIdx++}`,
          });
        }
      }
      setVideoDevices(vids);
      setAudioDevices(auds);
    } catch {
      // ignore enumeration errors
    }
  }, []);

  useEffect(() => {
    void refreshDevices();
    const md = navigator.mediaDevices;
    if (md?.addEventListener) {
      md.addEventListener('devicechange', refreshDevices);
      return () => md.removeEventListener('devicechange', refreshDevices);
    }
    return undefined;
  }, [refreshDevices]);

  // Start / stop display capture
  const stopDisplayStream = useCallback(() => {
    if (sysSourceRef.current) {
      try {
        sysSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      sysSourceRef.current = null;
    }
    if (displayStreamRef.current) {
      displayStreamRef.current.getTracks().forEach((t) => t.stop());
      displayStreamRef.current = null;
    }
    if (displayVideoRef.current) {
      displayVideoRef.current.srcObject = null;
    }
    setHasDisplayStream(false);
    setHasSystemAudioTrack(false);
    setIsEditingArea(false);
    setHideMirrorPreview(false);
  }, []);

  const pickDisplayStream = useCallback(
    async (mode: CaptureMode) => {
      setCaptureError(null);
      if (!navigator.mediaDevices?.getDisplayMedia) {
        setCaptureError({
          message:
            'Este entorno no permite capturar la pantalla desde una vista incrustada. Abre Toma en una pestaña nueva del navegador para grabar pantalla, ventana o área personalizada.',
          showOpenExternal: true,
        });
        return;
      }

      // Detect if the host iframe blocks display-capture via Permissions Policy
      const permPolicy = (
        document as Document & {
          permissionsPolicy?: { allowsFeature?: (name: string) => boolean };
          featurePolicy?: { allowsFeature?: (name: string) => boolean };
        }
      ).permissionsPolicy ??
        (
          document as Document & {
            featurePolicy?: { allowsFeature?: (name: string) => boolean };
          }
        ).featurePolicy;
      if (permPolicy?.allowsFeature && !permPolicy.allowsFeature('display-capture')) {
        setCaptureError({
          message:
            'La vista previa incrustada bloquea la captura de pantalla por política de permisos del navegador (display-capture). Abre Toma en una pestaña nueva para elegir pantalla, ventana o área personalizada.',
          showOpenExternal: true,
        });
        return;
      }

      const displaySurface =
        mode === 'window' ? 'window' : mode === 'screen' ? 'monitor' : undefined;
      const wantAudio = audioConfig.systemEnabled;

      const attempts: DisplayMediaStreamOptions[] = [];

      // Attempt 1: Full hints (displaySurface + systemAudio + frameRate)
      if (displaySurface) {
        attempts.push({
          video: {
            displaySurface,
            frameRate: { ideal: outputConfig.fps },
          } as MediaTrackConstraints,
          audio: wantAudio,
          ...(wantAudio ? { systemAudio: 'include' } : {}),
          selfBrowserSurface: 'exclude',
          surfaceSwitching: 'include',
        } as DisplayMediaStreamOptions);
      } else {
        attempts.push({
          video: { frameRate: { ideal: outputConfig.fps } },
          audio: wantAudio,
          ...(wantAudio ? { systemAudio: 'include' } : {}),
          selfBrowserSurface: 'exclude',
          surfaceSwitching: 'include',
        } as DisplayMediaStreamOptions);
      }

      // Attempt 2: Standard universal constraints
      attempts.push({ video: true, audio: wantAudio });

      // Attempt 3: Video-only fallback if browser rejects audio loopback
      if (wantAudio) {
        attempts.push({ video: true, audio: false });
      }

      let stream: MediaStream | null = null;
      let lastError: unknown = null;

      for (const constraints of attempts) {
        try {
          stream = await navigator.mediaDevices.getDisplayMedia(constraints);
          break;
        } catch (err) {
          lastError = err;
          if (err instanceof DOMException) {
            const msg = (err.message || '').toLowerCase();
            // Do not retry if blocked by Permissions Policy or explicitly canceled by the user
            const isPolicyError =
              msg.includes('policy') ||
              msg.includes('disallowed') ||
              msg.includes('display-capture');
            if (isPolicyError) {
              setCaptureError({
                message:
                  'La vista previa incrustada bloquea la captura de pantalla por política de permisos (display-capture). Ábrela en una pestaña nueva del navegador para seleccionar pantalla, ventana o área.',
                showOpenExternal: true,
              });
              return;
            }
            if (err.name === 'NotAllowedError' || err.name === 'AbortError') {
              if (!displayStreamRef.current) {
                setCaptureError({
                  message:
                    'Se canceló o denegó el permiso para compartir pantalla. Vuelve a pulsar «Elegir pantalla» e inténtalo de nuevo.',
                });
              }
              return;
            }
          }
          // Otherwise continue to simpler constraint fallback
        }
      }

      if (!stream) {
        const detail =
          lastError instanceof Error && lastError.message
            ? ` (${lastError.message})`
            : '';
        setCaptureError({
          message: `No se pudo abrir el selector de pantalla o ventana${detail}. Puedes abrir Toma en una pestaña nueva o usar el modo Solo cámara.`,
          showOpenExternal: true,
        });
        return;
      }

      stopDisplayStream();
      displayStreamRef.current = stream;

      const videoTrack = stream.getVideoTracks()[0];
      let detectedSurface: string | undefined;
      if (videoTrack) {
        const settings = videoTrack.getSettings() as MediaTrackSettings & {
          displaySurface?: string;
        };
        detectedSurface = settings.displaySurface;
        if (settings.width && settings.height) {
          setSourceDimensions({ width: settings.width, height: settings.height });
        }
        videoTrack.addEventListener('ended', () => {
          stopDisplayStream();
        });
      }

      const dv = displayVideoRef.current;
      if (dv) {
        dv.srcObject = stream;
        dv.onloadedmetadata = () => {
          if (dv.videoWidth && dv.videoHeight) {
            setSourceDimensions({ width: dv.videoWidth, height: dv.videoHeight });
          }
        };
        await dv.play().catch(() => {});
      }

      // Route system audio track into Web Audio mixer
      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length > 0) {
        const ctx = ensureAudioGraph();
        const sysOnly = new MediaStream(audioTracks);
        const node = ctx.createMediaStreamSource(sysOnly);
        if (sysGainRef.current) {
          node.connect(sysGainRef.current);
          sysGainRef.current.gain.value = audioConfig.systemEnabled ? audioConfig.systemGain : 0;
        }
        sysSourceRef.current = node;
        setHasSystemAudioTrack(true);
      } else {
        setHasSystemAudioTrack(false);
      }

      setHasDisplayStream(true);
      if (mode === 'area') {
        setHideMirrorPreview(false);
        setSavedCropBeforeEdit(cropAreaRef.current);
        setIsEditingArea(true);
      } else {
        setIsEditingArea(false);
        // Automatically shield the visible screen preview when sharing the full monitor to avoid the infinite mirror tunnel
        setHideMirrorPreview(detectedSurface === 'monitor');
      }
      void refreshDevices();
    },
    [audioConfig.systemEnabled, audioConfig.systemGain, ensureAudioGraph, outputConfig.fps, refreshDevices, stopDisplayStream]
  );

  // Start / stop webcam
  const stopCameraStream = useCallback(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
    if (cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = null;
    }
    setHasCameraStream(false);
  }, []);

  const startCameraStream = useCallback(
    async (deviceId: string) => {
      setCaptureError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCaptureError({ message: 'Tu navegador no permite acceder a la cámara.' });
        return false;
      }

      try {
        const videoConstraints: MediaTrackConstraints = deviceId
          ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { width: { ideal: 1280 }, height: { ideal: 720 } };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        });

        stopCameraStream();
        cameraStreamRef.current = stream;

        const cv = cameraVideoRef.current;
        if (cv) {
          cv.srcObject = stream;
          await cv.play().catch(() => {});
        }
        setHasCameraStream(true);
        void refreshDevices();
        return true;
      } catch {
        setCaptureError({
          message:
            'No se pudo abrir la cámara seleccionada. Comprueba los permisos del navegador o elige otro dispositivo.',
        });
        setHasCameraStream(false);
        return false;
      }
    },
    [refreshDevices, stopCameraStream]
  );

  // Start / stop microphone
  const stopMicStream = useCallback(() => {
    if (micSourceRef.current) {
      try {
        micSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      micSourceRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    setHasMicStream(false);
  }, []);

  const startMicStream = useCallback(
    async (deviceId: string, echoCancellation: boolean, noiseSuppression: boolean) => {
      if (!navigator.mediaDevices?.getUserMedia) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: deviceId
            ? { deviceId: { exact: deviceId }, echoCancellation, noiseSuppression }
            : { echoCancellation, noiseSuppression },
          video: false,
        });

        stopMicStream();
        micStreamRef.current = stream;

        const ctx = ensureAudioGraph();
        const node = ctx.createMediaStreamSource(stream);
        if (micGainRef.current) {
          node.connect(micGainRef.current);
          micGainRef.current.gain.value = audioConfig.micEnabled ? audioConfig.micGain : 0;
        }
        micSourceRef.current = node;
        setHasMicStream(true);
        void refreshDevices();
      } catch {
        setHasMicStream(false);
      }
    },
    [audioConfig.micEnabled, audioConfig.micGain, ensureAudioGraph, refreshDevices, stopMicStream]
  );

  // React to camera toggle / device change
  const handleToggleCamera = useCallback(
    async (enabled: boolean) => {
      if (enabled) {
        const ok = await startCameraStream(cameraConfig.deviceId);
        if (ok) {
          setCameraConfig((prev) => ({ ...prev, enabled: true }));
        }
      } else {
        stopCameraStream();
        setCameraConfig((prev) => ({ ...prev, enabled: false }));
      }
    },
    [cameraConfig.deviceId, startCameraStream, stopCameraStream]
  );

  const handleCameraConfigChange = useCallback(
    (patch: Partial<CameraConfig>) => {
      setCameraConfig((prev) => {
        const next = { ...prev, ...patch };
        if (patch.deviceId !== undefined && patch.deviceId !== prev.deviceId && prev.enabled) {
          void startCameraStream(patch.deviceId);
        }
        return next;
      });
    },
    [startCameraStream]
  );

  const handleAudioConfigChange = useCallback(
    (patch: Partial<AudioConfig>) => {
      setAudioConfig((prev) => {
        const next = { ...prev, ...patch };
        const needsMicRestart =
          (patch.micDeviceId !== undefined && patch.micDeviceId !== prev.micDeviceId) ||
          (patch.echoCancellation !== undefined && patch.echoCancellation !== prev.echoCancellation) ||
          (patch.noiseSuppression !== undefined && patch.noiseSuppression !== prev.noiseSuppression);

        if (needsMicRestart && (hasMicStream || next.micEnabled)) {
          void startMicStream(next.micDeviceId, next.echoCancellation, next.noiseSuppression);
        } else if (patch.micEnabled === true && !hasMicStream) {
          void startMicStream(next.micDeviceId, next.echoCancellation, next.noiseSuppression);
        }
        return next;
      });
    },
    [hasMicStream, startMicStream]
  );

  const handleUseCameraOnly = useCallback(async () => {
    setCaptureMode('camera-only');
    setIsEditingArea(false);
    const ok = await startCameraStream(cameraConfig.deviceId);
    if (ok) {
      setCameraConfig((prev) => ({
        ...prev,
        enabled: true,
        x: 0.5,
        y: 0.5,
        size: 0.44,
      }));
      setInspectorTab('camera');
    }
    if (audioConfig.micEnabled && !hasMicStream) {
      void startMicStream(
        audioConfig.micDeviceId,
        audioConfig.echoCancellation,
        audioConfig.noiseSuppression
      );
    }
  }, [audioConfig, cameraConfig.deviceId, hasMicStream, startCameraStream, startMicStream]);

  const handleCaptureModeChange = useCallback(
    (mode: CaptureMode) => {
      setCaptureMode(mode);
      if (mode === 'camera-only') {
        setIsEditingArea(false);
        if (!cameraConfig.enabled) {
          void handleToggleCamera(true);
        }
        return;
      }

      if (!hasDisplayStream) {
        void pickDisplayStream(mode);
        return;
      }

      if (mode === 'area') {
        setSavedCropBeforeEdit(cropAreaRef.current);
        setIsEditingArea(true);
      } else {
        setIsEditingArea(false);
      }
    },
    [cameraConfig.enabled, handleToggleCamera, hasDisplayStream, pickDisplayStream]
  );

  // Live 60fps HTML5 Canvas Compositor Loop (WYSIWYG preview + recording source)
  useEffect(() => {
    let rafId = 0;

    const renderFrame = () => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      const { width, height } = outputDimensionsRef.current;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      // Studio dark background
      ctx.fillStyle = '#0D0F13';
      ctx.fillRect(0, 0, width, height);

      const dv = displayVideoRef.current;
      const cv = cameraVideoRef.current;
      const mode = captureModeRef.current;
      const editingArea = isEditingAreaRef.current;
      const cam = cameraConfigRef.current;
      const crop = cropAreaRef.current;

      // 1. Draw Screen / Window / Cropped Area
      if (hasDisplayRef.current && dv && dv.readyState >= 2 && mode !== 'camera-only') {
        const vw = dv.videoWidth || width;
        const vh = dv.videoHeight || height;

        if (mode === 'area' && !editingArea) {
          const sx = Math.max(0, Math.min(vw - 2, crop.x * vw));
          const sy = Math.max(0, Math.min(vh - 2, crop.y * vh));
          const sw = Math.max(2, Math.min(vw - sx, crop.w * vw));
          const sh = Math.max(2, Math.min(vh - sy, crop.h * vh));
          ctx.drawImage(dv, sx, sy, sw, sh, 0, 0, width, height);
        } else {
          // Fit full display frame preserving aspect ratio
          const srcRatio = vw / vh;
          const dstRatio = width / height;
          let dw = width;
          let dh = height;
          let dx = 0;
          let dy = 0;
          if (srcRatio > dstRatio) {
            dh = width / srcRatio;
            dy = (height - dh) / 2;
          } else {
            dw = height * srcRatio;
            dx = (width - dw) / 2;
          }
          ctx.drawImage(dv, 0, 0, vw, vh, dx, dy, dw, dh);
        }
      } else if (mode === 'camera-only') {
        // Clean studio radial backdrop for camera-only mode
        const grad = ctx.createRadialGradient(
          width * 0.5,
          height * 0.45,
          width * 0.08,
          width * 0.5,
          height * 0.5,
          width * 0.72
        );
        grad.addColorStop(0, '#1B1F27');
        grad.addColorStop(1, '#090A0D');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      // Helper to render the masked camera overlay cleanly onto any canvas context
      const renderMaskedCamera = (targetCtx: CanvasRenderingContext2D) => {
        if (!cam.enabled || !hasCameraRef.current || !cv || cv.readyState < 2) return;
        const box = getCameraBoxPixels(cam, width, height);
        const opacity = Math.max(0.1, Math.min(1, cam.opacity));

        targetCtx.save();
        targetCtx.globalAlpha = opacity;

        // Soft drop shadow behind mask silhouette
        if (cam.shadow) {
          targetCtx.save();
          targetCtx.shadowColor = 'rgba(0, 0, 0, 0.55)';
          targetCtx.shadowBlur = Math.max(12, Math.round(box.w * 0.08));
          targetCtx.shadowOffsetY = Math.max(4, Math.round(box.w * 0.025));
          traceCameraMaskPath(targetCtx, cam, box.x, box.y, box.w, box.h);
          targetCtx.fillStyle = '#000000';
          targetCtx.fill();
          targetCtx.restore();
        }

        // Clipped video frame inside mask
        targetCtx.save();
        traceCameraMaskPath(targetCtx, cam, box.x, box.y, box.w, box.h);
        targetCtx.clip();
        drawVideoCover(targetCtx, cv, box.x, box.y, box.w, box.h, cam.mirrored);
        targetCtx.restore();

        // Crisp border stroke around mask path
        if (cam.borderWidth > 0) {
          targetCtx.save();
          const scaledBorder = cam.borderWidth * (width / 1280);
          traceCameraMaskPath(targetCtx, cam, box.x, box.y, box.w, box.h);
          targetCtx.strokeStyle = cam.borderColor;
          targetCtx.lineWidth = Math.max(1, scaledBorder);
          targetCtx.lineJoin = 'round';
          targetCtx.stroke();
          targetCtx.restore();
        }

        targetCtx.restore();
      };

      // 2. Draw Masked Camera Overlay onto main recording canvas
      if (!editingArea) {
        renderMaskedCamera(ctx);
      }

      // 3. When anti-mirror shield is visible, draw ONLY the masked camera on the shield canvas
      if (hideMirrorPreviewRef.current && hasDisplayRef.current && !editingArea && mode !== 'camera-only') {
        const previewCanvas = cameraPreviewCanvasRef.current;
        if (previewCanvas) {
          if (previewCanvas.width !== width || previewCanvas.height !== height) {
            previewCanvas.width = width;
            previewCanvas.height = height;
          }
          const pCtx = previewCanvas.getContext('2d');
          if (pCtx) {
            const grad = pCtx.createRadialGradient(
              width * 0.5,
              height * 0.45,
              width * 0.08,
              width * 0.5,
              height * 0.5,
              width * 0.72
            );
            grad.addColorStop(0, '#181B22');
            grad.addColorStop(1, '#090A0D');
            pCtx.fillStyle = grad;
            pCtx.fillRect(0, 0, width, height);
            renderMaskedCamera(pCtx);
          }
        }
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Recording helpers
  const stopElapsedTimer = useCallback(() => {
    if (timerIntervalRef.current) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  }, []);

  const startElapsedTimer = useCallback(() => {
    stopElapsedTimer();
    segmentStartRef.current = performance.now();
    timerIntervalRef.current = window.setInterval(() => {
      const current = accumulatedMsRef.current + (performance.now() - segmentStartRef.current);
      setElapsedMs(current);
    }, 100);
  }, [stopElapsedTimer]);

  const beginMediaRecording = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setCaptureError(null);

    // Ensure mic is started if user enabled it
    if (audioConfig.micEnabled && !micStreamRef.current) {
      await startMicStream(
        audioConfig.micDeviceId,
        audioConfig.echoCancellation,
        audioConfig.noiseSuppression
      );
    }

    ensureAudioGraph();

    const canvasStream = canvas.captureStream(outputConfig.fps);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    // Add mixed Web Audio track if either microphone or system audio is active
    const hasAnyAudio = Boolean(micStreamRef.current || hasSystemAudioTrack);
    if (hasAnyAudio && audioDestRef.current) {
      const mixedAudioTracks = audioDestRef.current.stream.getAudioTracks();
      if (mixedAudioTracks.length > 0) {
        tracks.push(mixedAudioTracks[0]);
      }
    }

    const combined = new MediaStream(tracks);
    const formatChoice = pickRecorderFormat(outputConfig.preferredFormat);
    const videoBitsPerSecond = getBitrateBps(outputConfig.bitrate);

    let recorder: MediaRecorder;
    try {
      recorder = formatChoice.mimeType
        ? new MediaRecorder(combined, {
            mimeType: formatChoice.mimeType,
            videoBitsPerSecond,
          })
        : new MediaRecorder(combined, { videoBitsPerSecond });
    } catch {
      recorder = new MediaRecorder(combined);
    }

    chunksRef.current = [];
    accumulatedMsRef.current = 0;
    setElapsedMs(0);

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunksRef.current.push(ev.data);
      }
    };

    const recordedWidth = outputDimensionsRef.current.width;
    const recordedHeight = outputDimensionsRef.current.height;
    const finalMime = recorder.mimeType || formatChoice.mimeType || 'video/webm';
    const finalExt: 'mp4' | 'webm' = finalMime.includes('mp4') ? 'mp4' : 'webm';

    recorder.onstop = () => {
      stopElapsedTimer();
      const totalDuration = accumulatedMsRef.current;
      const blob = new Blob(chunksRef.current, { type: finalMime });
      const url = URL.createObjectURL(blob);
      const id = `rec_${Date.now()}`;
      const takeNum = takeCounterRef.current++;

      const item: RecordingItem = {
        id,
        name: `Toma ${takeNum}`,
        createdAt: Date.now(),
        durationMs: totalDuration,
        width: recordedWidth,
        height: recordedHeight,
        sizeBytes: blob.size,
        mimeType: finalMime,
        extension: finalExt,
        blob,
        url,
      };

      setRecordings((prev) => [item, ...prev]);
      setSelectedRecordingId(id);
      setRecordingState('idle');
      setView('library');

      // Extract thumbnail asynchronously
      void generateVideoThumbnail(blob).then((thumb) => {
        if (!thumb) return;
        setRecordings((prev) =>
          prev.map((r) => (r.id === id ? { ...r, thumbnailUrl: thumb } : r))
        );
      });
    };

    recorderRef.current = recorder;
    recorder.start(250);
    setRecordingState('recording');
    startElapsedTimer();
  }, [
    audioConfig.echoCancellation,
    audioConfig.micDeviceId,
    audioConfig.micEnabled,
    audioConfig.noiseSuppression,
    ensureAudioGraph,
    hasSystemAudioTrack,
    outputConfig.bitrate,
    outputConfig.fps,
    outputConfig.preferredFormat,
    startElapsedTimer,
    startMicStream,
    stopElapsedTimer,
  ]);

  const handleStartRecording = useCallback(() => {
    if (recordingState !== 'idle') return;
    if (isEditingArea) {
      setIsEditingArea(false);
    }

    if (outputConfig.countdownSeconds === 0) {
      void beginMediaRecording();
      return;
    }

    setRecordingState('countdown');
    let remaining = outputConfig.countdownSeconds;
    setCountdownValue(remaining);

    countdownIntervalRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (countdownIntervalRef.current) {
          window.clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }
        setCountdownValue(0);
        void beginMediaRecording();
      } else {
        setCountdownValue(remaining);
      }
    }, 1000);
  }, [beginMediaRecording, isEditingArea, outputConfig.countdownSeconds, recordingState]);

  const handlePauseRecording = useCallback(() => {
    const rec = recorderRef.current;
    if (!rec || rec.state !== 'recording') return;
    rec.pause();
    accumulatedMsRef.current += performance.now() - segmentStartRef.current;
    setElapsedMs(accumulatedMsRef.current);
    stopElapsedTimer();
    setRecordingState('paused');
  }, [stopElapsedTimer]);

  const handleResumeRecording = useCallback(() => {
    const rec = recorderRef.current;
    if (!rec || rec.state !== 'paused') return;
    rec.resume();
    startElapsedTimer();
    setRecordingState('recording');
  }, [startElapsedTimer]);

  const handleStopRecording = useCallback(() => {
    const rec = recorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    if (rec.state === 'recording') {
      accumulatedMsRef.current += performance.now() - segmentStartRef.current;
    }
    stopElapsedTimer();
    rec.stop();
  }, [stopElapsedTimer]);

  // Keyboard shortcut: Space pauses/resumes during recording
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isFormField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');
      if (isFormField) return;

      if (e.code === 'Space' && (recordingState === 'recording' || recordingState === 'paused')) {
        e.preventDefault();
        if (recordingState === 'recording') handlePauseRecording();
        else handleResumeRecording();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePauseRecording, handleResumeRecording, recordingState]);

  const handleRenameRecording = useCallback((id: string, name: string) => {
    setRecordings((prev) => prev.map((r) => (r.id === id ? { ...r, name } : r)));
  }, []);

  const handleDeleteRecording = useCallback((id: string) => {
    setRecordings((prev) => {
      const target = prev.find((r) => r.id === id);
      if (target) URL.revokeObjectURL(target.url);
      const next = prev.filter((r) => r.id !== id);
      if (selectedRecordingId === id) {
        setSelectedRecordingId(next[0]?.id ?? null);
      }
      return next;
    });
  }, [selectedRecordingId]);

  const canRecord = hasDisplayStream || (captureMode === 'camera-only' && hasCameraStream) || hasCameraStream;
  const isRecordingOrPaused =
    recordingState === 'recording' || recordingState === 'paused' || recordingState === 'countdown';

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0B0C0E] text-[#F4F5F7] overflow-hidden">
      {/* Top Bar — clean 3-zone studio header */}
      <header className="h-14 shrink-0 px-5 sm:px-6 flex items-center justify-between gap-8 bg-[#101216] border-b border-white/[0.08]">
        {/* Zone 1: Wordmark */}
        <button
          type="button"
          onClick={() => setView('studio')}
          className="text-lg font-semibold tracking-tight text-[#F4F5F7] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Toma
        </button>

        {/* Zone 2: Navigation Links */}
        <nav className="flex items-center gap-6 text-sm font-medium">
          <button
            type="button"
            onClick={() => setView('studio')}
            className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              view === 'studio'
                ? 'text-[#F4F5F7]'
                : 'text-[#8C93A0] hover:text-[#D1D5DB]'
            }`}
          >
            Estudio
            {view === 'studio' && (
              <span className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-[#F4F5F7]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setView('library')}
            className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              view === 'library'
                ? 'text-[#F4F5F7]'
                : 'text-[#8C93A0] hover:text-[#D1D5DB]'
            }`}
          >
            Grabaciones
            {recordings.length > 0 && (
              <span className="ml-1.5 font-mono text-xs text-[#8C93A0] tabular-nums">
                · {recordings.length}
              </span>
            )}
            {view === 'library' && (
              <span className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-[#F4F5F7]" />
            )}
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            disabled={isRecordingOrPaused}
            onClick={() => {
              setView('studio');
              void pickDisplayStream(captureMode === 'camera-only' ? 'screen' : captureMode);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#1F242E] hover:bg-[#282F3C] disabled:opacity-45 border border-white/10 text-xs font-medium text-[#F4F5F7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Monitor className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {hasDisplayStream ? 'Cambiar fuente' : 'Elegir pantalla'}
            </span>
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      {view === 'studio' ? (
        <main className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
          {/* Left/Center Live Compositor + Bottom Transport */}
          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            <CompositorStage
              canvasRef={canvasRef}
              hasDisplayStream={hasDisplayStream}
              hasCameraStream={hasCameraStream}
              cameraConfig={cameraConfig}
              onCameraConfigChange={handleCameraConfigChange}
              captureMode={captureMode}
              cropArea={cropArea}
              onCropAreaChange={setCropArea}
              isEditingArea={isEditingArea}
              onFinishEditArea={() => {
                setIsEditingArea(false);
                setSavedCropBeforeEdit(null);
              }}
              onCancelEditArea={() => {
                if (savedCropBeforeEdit) setCropArea(savedCropBeforeEdit);
                setIsEditingArea(false);
                setSavedCropBeforeEdit(null);
              }}
              areaAspect={areaAspect}
              sourceDimensions={sourceDimensions}
              outputDimensions={outputDimensions}
              recordingState={recordingState}
              countdownValue={countdownValue}
              onPickScreen={() => void pickDisplayStream(captureMode === 'camera-only' ? 'screen' : captureMode)}
              onUseCameraOnly={() => void handleUseCameraOnly()}
              captureError={captureError}
              onDismissError={() => setCaptureError(null)}
              cameraPreviewCanvasRef={cameraPreviewCanvasRef}
              hideMirrorPreview={hideMirrorPreview}
              onToggleMirrorPreview={() => setHideMirrorPreview((prev) => !prev)}
            />

            <TransportBar
              recordingState={recordingState}
              elapsedMs={elapsedMs}
              canRecord={canRecord}
              outputConfig={outputConfig}
              outputDimensions={outputDimensions}
              onStart={handleStartRecording}
              onPause={handlePauseRecording}
              onResume={handleResumeRecording}
              onStop={handleStopRecording}
            />
          </div>

          {/* Right Inspector Panel */}
          <InspectorSidebar
            activeTab={inspectorTab}
            onTabChange={setInspectorTab}
            captureMode={captureMode}
            onCaptureModeChange={handleCaptureModeChange}
            hasDisplayStream={hasDisplayStream}
            onPickDisplay={(mode) => void pickDisplayStream(mode)}
            onStopDisplay={stopDisplayStream}
            cropArea={cropArea}
            onCropAreaChange={setCropArea}
            areaAspect={areaAspect}
            onAreaAspectChange={setAreaAspect}
            isEditingArea={isEditingArea}
            onToggleEditArea={() => {
              if (!isEditingArea) {
                setSavedCropBeforeEdit(cropArea);
                setIsEditingArea(true);
              } else {
                setIsEditingArea(false);
              }
            }}
            sourceDimensions={sourceDimensions}
            videoDevices={videoDevices}
            audioDevices={audioDevices}
            onRefreshDevices={() => void refreshDevices()}
            cameraConfig={cameraConfig}
            onCameraConfigChange={handleCameraConfigChange}
            onToggleCamera={(en) => void handleToggleCamera(en)}
            hasCameraStream={hasCameraStream}
            audioConfig={audioConfig}
            onAudioConfigChange={handleAudioConfigChange}
            hasSystemAudioTrack={hasSystemAudioTrack}
            hasMicStream={hasMicStream}
            micLevel={micLevel}
            systemLevel={systemLevel}
            outputConfig={outputConfig}
            onOutputConfigChange={(patch) =>
              setOutputConfig((prev) => ({ ...prev, ...patch }))
            }
            isRecordingOrPaused={isRecordingOrPaused}
          />
        </main>
      ) : (
        <RecordingsLibraryView
          recordings={recordings}
          selectedId={selectedRecordingId}
          onSelect={setSelectedRecordingId}
          onRename={handleRenameRecording}
          onDelete={handleDeleteRecording}
          onBackToStudio={() => setView('studio')}
        />
      )}
    </div>
  );
}
