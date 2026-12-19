import type { CameraConfig, Point } from '../types/studio';

export interface CustomMaskPreset {
  id: string;
  label: string;
  points: Point[];
}

export const CUSTOM_MASK_PRESETS: CustomMaskPreset[] = [
  {
    id: 'diamond',
    label: 'Diamante',
    points: [
      { x: 0.5, y: 0.04 },
      { x: 0.94, y: 0.5 },
      { x: 0.5, y: 0.96 },
      { x: 0.06, y: 0.5 },
    ],
  },
  {
    id: 'shield',
    label: 'Escudo',
    points: [
      { x: 0.5, y: 0.04 },
      { x: 0.9, y: 0.16 },
      { x: 0.88, y: 0.56 },
      { x: 0.72, y: 0.82 },
      { x: 0.5, y: 0.96 },
      { x: 0.28, y: 0.82 },
      { x: 0.12, y: 0.56 },
      { x: 0.1, y: 0.16 },
    ],
  },
  {
    id: 'arch',
    label: 'Arco',
    points: [
      { x: 0.12, y: 0.96 },
      { x: 0.12, y: 0.42 },
      { x: 0.18, y: 0.24 },
      { x: 0.32, y: 0.1 },
      { x: 0.5, y: 0.04 },
      { x: 0.68, y: 0.1 },
      { x: 0.82, y: 0.24 },
      { x: 0.88, y: 0.42 },
      { x: 0.88, y: 0.96 },
    ],
  },
  {
    id: 'hexagon-cut',
    label: 'Cápsula',
    points: [
      { x: 0.24, y: 0.08 },
      { x: 0.76, y: 0.08 },
      { x: 0.96, y: 0.32 },
      { x: 0.96, y: 0.68 },
      { x: 0.76, y: 0.92 },
      { x: 0.24, y: 0.92 },
      { x: 0.04, y: 0.68 },
      { x: 0.04, y: 0.32 },
    ],
  },
  {
    id: 'heart',
    label: 'Corazón',
    points: [
      { x: 0.5, y: 0.94 },
      { x: 0.22, y: 0.68 },
      { x: 0.07, y: 0.44 },
      { x: 0.1, y: 0.22 },
      { x: 0.26, y: 0.1 },
      { x: 0.42, y: 0.14 },
      { x: 0.5, y: 0.26 },
      { x: 0.58, y: 0.14 },
      { x: 0.74, y: 0.1 },
      { x: 0.9, y: 0.22 },
      { x: 0.93, y: 0.44 },
      { x: 0.78, y: 0.68 },
    ],
  },
  {
    id: 'ticket',
    label: 'Biselado',
    points: [
      { x: 0.18, y: 0.06 },
      { x: 0.94, y: 0.06 },
      { x: 0.94, y: 0.78 },
      { x: 0.78, y: 0.94 },
      { x: 0.06, y: 0.94 },
      { x: 0.06, y: 0.22 },
    ],
  },
];

export const BORDER_COLOR_SWATCHES = [
  '#FFFFFF',
  '#E5484D',
  '#3B82F6',
  '#22C55E',
  '#F5A524',
  '#111318',
];

export function getCameraBoxPixels(
  config: CameraConfig,
  canvasWidth: number,
  canvasHeight: number
): { x: number; y: number; w: number; h: number } {
  const w = Math.max(48, canvasWidth * config.size);
  let aspectRatio = 1;
  if (config.shape === 'rounded-square') {
    if (config.aspect === '4:3') aspectRatio = 4 / 3;
    else if (config.aspect === '16:9') aspectRatio = 16 / 9;
    else aspectRatio = 1;
  }
  const h = w / aspectRatio;
  const cx = config.x * canvasWidth;
  const cy = config.y * canvasHeight;
  return {
    x: cx - w / 2,
    y: cy - h / 2,
    w,
    h,
  };
}

function buildRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radiusPx: number
) {
  const r = Math.max(0, Math.min(radiusPx, Math.min(w, h) / 2));
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function buildRegularPolygonPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  sides: number,
  rotationDeg: number
) {
  const count = Math.max(3, Math.min(12, Math.round(sides)));
  const startRad = ((rotationDeg - 90) * Math.PI) / 180;
  for (let i = 0; i < count; i++) {
    const angle = startRad + (i * 2 * Math.PI) / count;
    const px = cx + Math.cos(angle) * rx;
    const py = cy + Math.sin(angle) * ry;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function buildStarPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  points: number,
  innerRatio: number,
  rotationDeg: number
) {
  const count = Math.max(4, Math.min(12, Math.round(points)));
  const totalVertices = count * 2;
  const startRad = ((rotationDeg - 90) * Math.PI) / 180;
  for (let i = 0; i < totalVertices; i++) {
    const rScale = i % 2 === 0 ? 1 : Math.max(0.18, Math.min(0.88, innerRatio));
    const angle = startRad + (i * Math.PI) / count;
    const px = cx + Math.cos(angle) * rx * rScale;
    const py = cy + Math.sin(angle) * ry * rScale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function traceCameraMaskPath(
  ctx: CanvasRenderingContext2D,
  config: CameraConfig,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w / 2;
  const ry = h / 2;

  ctx.beginPath();
  switch (config.shape) {
    case 'circle':
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.closePath();
      break;
    case 'rounded-square': {
      const radiusPx = (config.cornerRadius / 100) * Math.min(w, h);
      buildRoundedRectPath(ctx, x, y, w, h, radiusPx);
      break;
    }
    case 'polygon':
      buildRegularPolygonPath(ctx, cx, cy, rx, ry, config.polygonSides, config.rotation);
      break;
    case 'star':
      buildStarPath(
        ctx,
        cx,
        cy,
        rx,
        ry,
        config.starPoints,
        config.starInnerRatio,
        config.rotation
      );
      break;
    case 'custom': {
      const pts = config.customPoints.length >= 3 ? config.customPoints : CUSTOM_MASK_PRESETS[0].points;
      pts.forEach((pt, idx) => {
        const px = x + pt.x * w;
        const py = y + pt.y * h;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      break;
    }
  }
}

export function getShapeDisplayName(shape: CameraConfig['shape']): string {
  switch (shape) {
    case 'circle':
      return 'Círculo';
    case 'rounded-square':
      return 'Cuadrado';
    case 'polygon':
      return 'Polígono';
    case 'star':
      return 'Estrella';
    case 'custom':
      return 'Libre';
  }
}
