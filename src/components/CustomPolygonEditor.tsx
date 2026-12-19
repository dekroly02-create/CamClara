import React, { useRef, useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import type { Point } from '../types/studio';
import { CUSTOM_MASK_PRESETS } from '../utils/maskGeometry';

interface CustomPolygonEditorProps {
  points: Point[];
  onChange: (points: Point[]) => void;
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export const CustomPolygonEditor: React.FC<CustomPolygonEditorProps> = ({
  points,
  onChange,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);

  const getNormalizedPoint = (e: React.PointerEvent<Element>): Point => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0.5, y: 0.5 };
    const x = Math.max(0.02, Math.min(0.98, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0.02, Math.min(0.98, (e.clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as Element).getAttribute('data-vertex') === 'true') return;
    const pt = getNormalizedPoint(e);

    // Insert the new vertex on the closest existing edge
    let insertAt = points.length;
    let bestDist = Infinity;
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const d = distToSegment(pt.x, pt.y, a.x, a.y, b.x, b.y);
      if (d < bestDist) {
        bestDist = d;
        insertAt = i + 1;
      }
    }

    const next = [...points];
    next.splice(insertAt, 0, pt);
    onChange(next);
    setSelectedIndex(insertAt);
  };

  const handleVertexPointerDown = (
    index: number,
    e: React.PointerEvent<SVGCircleElement>
  ) => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setSelectedIndex(index);
    setDraggingIndex(index);
  };

  const handleVertexPointerMove = (
    index: number,
    e: React.PointerEvent<SVGCircleElement>
  ) => {
    if (draggingIndex !== index) return;
    const pt = getNormalizedPoint(e);
    const next = points.map((p, i) => (i === index ? pt : p));
    onChange(next);
  };

  const handleVertexPointerUp = (e: React.PointerEvent<SVGCircleElement>) => {
    if ((e.currentTarget as Element).hasPointerCapture(e.pointerId)) {
      (e.currentTarget as Element).releasePointerCapture(e.pointerId);
    }
    setDraggingIndex(null);
  };

  const handleRemoveVertex = (index: number) => {
    if (points.length <= 3) return;
    const next = points.filter((_, i) => i !== index);
    onChange(next);
    setSelectedIndex(null);
  };

  const polygonPointsAttr = points
    .map((p) => `${(p.x * 100).toFixed(2)},${(p.y * 100).toFixed(2)}`)
    .join(' ');

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-[#9BA1AD]">
        <span>Editor de vértices ({points.length} puntos)</span>
        <div className="flex items-center gap-1.5">
          {selectedIndex !== null && points.length > 3 && (
            <button
              type="button"
              onClick={() => handleRemoveVertex(selectedIndex)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[#E5484D] hover:bg-[#E5484D]/15 transition-colors whitespace-nowrap"
              title="Eliminar punto seleccionado"
            >
              <Trash2 className="w-3 h-3" />
              Quitar
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onChange(CUSTOM_MASK_PRESETS[0].points.map((p) => ({ ...p })));
              setSelectedIndex(null);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[#9BA1AD] hover:text-[#F4F5F7] hover:bg-white/5 transition-colors whitespace-nowrap"
            title="Restablecer polígono"
          >
            <RotateCcw className="w-3 h-3" />
            Reiniciar
          </button>
        </div>
      </div>

      <div className="relative rounded-lg overflow-hidden border border-white/10 bg-[#0A0B0E] aspect-square max-h-[210px] mx-auto w-full select-none">
        <svg
          ref={svgRef}
          viewBox="0 0 100 100"
          className="w-full h-full cursor-crosshair touch-none"
          onPointerDown={handleSvgPointerDown}
        >
          {/* Subtle grid lines */}
          {[25, 50, 75].map((pos) => (
            <React.Fragment key={pos}>
              <line
                x1={pos}
                y1={0}
                x2={pos}
                y2={100}
                stroke="rgba(255,255,255,0.06)"
                strokeWidth="0.4"
              />
              <line
                x1={0}
                y1={pos}
                x2={100}
                y2={pos}
                stroke="rgba(255,255,255,0.06)"
                strokeWidth="0.4"
              />
            </React.Fragment>
          ))}

          {/* Active mask preview polygon */}
          <polygon
            points={polygonPointsAttr}
            fill="rgba(59, 130, 246, 0.22)"
            stroke="#3B82F6"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />

          {/* Interactive vertices */}
          {points.map((pt, idx) => {
            const isSelected = selectedIndex === idx;
            return (
              <circle
                key={idx}
                data-vertex="true"
                cx={pt.x * 100}
                cy={pt.y * 100}
                r={isSelected ? 4.2 : 3.2}
                fill={isSelected ? '#FFFFFF' : '#3B82F6'}
                stroke="#0B0C0E"
                strokeWidth="1.1"
                className="cursor-grab active:cursor-grabbing"
                onPointerDown={(e) => handleVertexPointerDown(idx, e)}
                onPointerMove={(e) => handleVertexPointerMove(idx, e)}
                onPointerUp={handleVertexPointerUp}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  handleRemoveVertex(idx);
                }}
              />
            );
          })}
        </svg>
      </div>

      <p className="text-[11px] leading-relaxed text-[#6C7380]">
        Haz clic dentro del lienzo para añadir vértices. Arrastra cualquier punto para dar forma o haz doble clic para eliminarlo.
      </p>

      {/* Preset custom shapes */}
      <div className="space-y-1.5">
        <span className="text-[11px] text-[#9BA1AD]">Plantillas rápidas</span>
        <div className="grid grid-cols-3 gap-1.5">
          {CUSTOM_MASK_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                onChange(preset.points.map((p) => ({ ...p })));
                setSelectedIndex(null);
              }}
              className="flex flex-col items-center gap-1 py-2 px-1.5 rounded-md bg-[#1A1D24] hover:bg-[#22262F] border border-white/[0.06] text-[11px] text-[#D1D5DB] hover:text-white transition-colors whitespace-nowrap"
            >
              <svg viewBox="0 0 100 100" className="w-5 h-5">
                <polygon
                  points={preset.points
                    .map((p) => `${p.x * 100},${p.y * 100}`)
                    .join(' ')}
                  fill="currentColor"
                  fillOpacity="0.28"
                  stroke="currentColor"
                  strokeWidth="6"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="truncate max-w-full">{preset.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
