import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Grid3X3, LocateFixed, Magnet, ZoomIn, ZoomOut } from 'lucide-react';
import type { EngineSceneData, SceneObjectData } from '../types/engine';

interface Viewport2DProps {
  sceneData: EngineSceneData;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onMoveObject: (id: string, x: number, z: number) => void;
  onToggleGrid: () => void;
}

const DEFAULT_SCALE = 22; // pixels per world meter

function getObjectColor(obj: SceneObjectData): string {
  if (obj.type.endsWith('_light')) return obj.light?.color || '#38bdf8';
  if (obj.type === 'reactor_core') return '#22d3ee';
  if (obj.type === 'scout_mech') return '#a78bfa';
  if (obj.type === 'pine_tree') return '#34d399';
  return obj.material.color || '#64748b';
}

function getObjectRadiusPx(obj: SceneObjectData, zoom: number): number {
  const base =
    obj.type === 'platform'
      ? 2.2
      : obj.type === 'reactor_core'
        ? 1.8
        : obj.type === 'cryo_tower'
          ? 1.15
          : obj.type === 'scout_mech'
            ? 0.9
            : obj.type === 'plane'
              ? 3
              : 0.75;
  const maxScale = Math.max(Math.abs(obj.scale.x), Math.abs(obj.scale.z), 0.35);
  return Math.max(8, base * maxScale * zoom);
}

export const Viewport2D: React.FC<Viewport2DProps> = ({
  sceneData,
  selectedId,
  onSelect,
  onMoveObject,
  onToggleGrid,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(DEFAULT_SCALE);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [snap, setSnap] = useState(true);
  const [cursorWorld, setCursorWorld] = useState({ x: 0, z: 0 });

  const dragRef = useRef<
    | { mode: 'none' }
    | { mode: 'pan'; startX: number; startY: number; origPanX: number; origPanY: number }
    | { mode: 'object'; id: string; offsetX: number; offsetZ: number }
  >({ mode: 'none' });

  const screenToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, z: 0 };
      const sx = clientX - rect.left - rect.width / 2 - pan.x;
      const sy = clientY - rect.top - rect.height / 2 - pan.y;
      return { x: sx / zoom, z: sy / zoom };
    },
    [pan, zoom]
  );

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width === 0 || height === 0) return;

    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#07090f';
    ctx.fillRect(0, 0, width, height);

    const cx = width / 2 + pan.x;
    const cy = height / 2 + pan.y;

    // Subtle world bounds / terrain footprint
    if (sceneData.terrain.enabled) {
      const half = (sceneData.terrain.size / 2) * zoom;
      ctx.fillStyle = 'rgba(34, 211, 238, 0.04)';
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
      ctx.lineWidth = 1;
      ctx.fillRect(cx - half, cy - half, half * 2, half * 2);
      ctx.strokeRect(cx - half, cy - half, half * 2, half * 2);
    }

    // Grid
    if (sceneData.showGrid) {
      const stepWorld = zoom < 10 ? 5 : 1;
      const stepPx = stepWorld * zoom;
      const startX = ((cx % stepPx) + stepPx) % stepPx;
      const startY = ((cy % stepPx) + stepPx) % stepPx;

      ctx.strokeStyle = 'rgba(30, 39, 58, 0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = startX; x < width; x += stepPx) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = startY; y < height; y += stepPx) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      // Major axes
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
      ctx.beginPath();
      ctx.moveTo(0, cy);
      ctx.lineTo(width, cy);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, height);
      ctx.stroke();
    }

    // Draw objects top-down (X, Z)
    for (const obj of sceneData.objects) {
      if (!obj.visible) continue;
      const px = cx + obj.position.x * zoom;
      const py = cy + obj.position.z * zoom;
      const r = getObjectRadiusPx(obj, zoom);
      const color = getObjectColor(obj);
      const isSelected = obj.id === selectedId;

      if (obj.type.endsWith('_light')) {
        const range = Math.min(200, (obj.light?.distance || 12) * zoom * 0.4);
        ctx.beginPath();
        ctx.arc(px, py, Math.max(r + 6, range), 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate((obj.rotation.y * Math.PI) / 180);

      if (obj.type === 'platform' || obj.type === 'crate' || obj.type === 'cube' || obj.type === 'plane') {
        const w = r * 1.8;
        const h = r * 1.8;
        ctx.fillStyle = isSelected ? 'rgba(34, 211, 238, 0.22)' : `${color}33`;
        ctx.strokeStyle = isSelected ? '#22d3ee' : color;
        ctx.lineWidth = isSelected ? 2 : 1.25;
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.strokeRect(-w / 2, -h / 2, w, h);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fillStyle = isSelected ? 'rgba(34, 211, 238, 0.24)' : `${color}33`;
        ctx.fill();
        ctx.strokeStyle = isSelected ? '#22d3ee' : color;
        ctx.lineWidth = isSelected ? 2 : 1.25;
        ctx.stroke();
      }

      // Forward heading marker
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r - 4);
      ctx.strokeStyle = isSelected ? '#e0f2fe' : 'rgba(238, 242, 248, 0.45)';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.restore();

      // Label
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = isSelected ? '#67e8f9' : '#94a3b8';
      ctx.fillText(obj.name, px, py + r + 13);
    }
  }, [sceneData, selectedId, zoom, pan]);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    const observer = new ResizeObserver(() => draw());
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [draw]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const world = screenToWorld(e.clientX, e.clientY);
    if (e.button === 1 || e.button === 2 || e.shiftKey) {
      dragRef.current = { mode: 'pan', startX: e.clientX, startY: e.clientY, origPanX: pan.x, origPanY: pan.y };
      return;
    }

    // Hit test objects in reverse draw order
    for (let i = sceneData.objects.length - 1; i >= 0; i -= 1) {
      const obj = sceneData.objects[i];
      if (!obj.visible) continue;
      const dist = Math.hypot(world.x - obj.position.x, world.z - obj.position.z);
      const hitWorld = Math.max(0.7, getObjectRadiusPx(obj, zoom) / zoom);
      if (dist <= hitWorld) {
        onSelect(obj.id);
        if (!obj.locked) {
          dragRef.current = {
            mode: 'object',
            id: obj.id,
            offsetX: world.x - obj.position.x,
            offsetZ: world.z - obj.position.z,
          };
        }
        return;
      }
    }

    onSelect(null);
    dragRef.current = { mode: 'pan', startX: e.clientX, startY: e.clientY, origPanX: pan.x, origPanY: pan.y };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const world = screenToWorld(e.clientX, e.clientY);
    setCursorWorld({ x: world.x, z: world.z });
    const drag = dragRef.current;
    if (drag.mode === 'pan') {
      setPan({ x: drag.origPanX + (e.clientX - drag.startX), y: drag.origPanY + (e.clientY - drag.startY) });
    } else if (drag.mode === 'object') {
      let nx = world.x - drag.offsetX;
      let nz = world.z - drag.offsetZ;
      if (snap) {
        nx = Math.round(nx * 2) / 2;
        nz = Math.round(nz * 2) / 2;
      }
      onMoveObject(drag.id, Number(nx.toFixed(2)), Number(nz.toFixed(2)));
    }
  };

  const handlePointerUp = () => {
    dragRef.current = { mode: 'none' };
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => Math.max(5, Math.min(80, z * factor)));
  };

  return (
    <div ref={containerRef} className="relative w-full h-full bg-[#07090f] overflow-hidden select-none">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onWheel={handleWheel}
        onContextMenu={(e) => e.preventDefault()}
        className="w-full h-full block cursor-crosshair"
      />

      <div className="absolute top-3 left-3 flex items-center gap-1.5 bg-[#0d111a] border border-[#1e273a] rounded-md px-2 h-8">
        <span className="text-[11px] font-medium text-cyan-300">2D Top-Down Layout (X / Z)</span>
        <span className="text-[#2b3854]">|</span>
        <button
          onClick={() => setSnap((s) => !s)}
          title="Snap to 0.5m Grid"
          className={`flex items-center gap-1 px-1.5 h-5 text-[10.5px] rounded cursor-pointer ${
            snap ? 'bg-cyan-500/20 text-cyan-300' : 'text-[#8b98b2] hover:text-white'
          }`}
        >
          <Magnet className="w-3 h-3" />
          Snap
        </button>
        <button
          onClick={onToggleGrid}
          title="Toggle Grid"
          className={`flex items-center gap-1 px-1.5 h-5 text-[10.5px] rounded cursor-pointer ${
            sceneData.showGrid ? 'bg-violet-500/20 text-violet-300' : 'text-[#8b98b2] hover:text-white'
          }`}
        >
          <Grid3X3 className="w-3 h-3" />
          Grid
        </button>
        <button
          onClick={() => setZoom((z) => Math.min(80, z * 1.2))}
          title="Zoom In"
          className="p-1 text-[#8b98b2] hover:text-white cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => setZoom((z) => Math.max(5, z / 1.2))}
          title="Zoom Out"
          className="p-1 text-[#8b98b2] hover:text-white cursor-pointer"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => {
            setPan({ x: 0, y: 0 });
            setZoom(DEFAULT_SCALE);
          }}
          title="Reset View"
          className="p-1 text-[#8b98b2] hover:text-white cursor-pointer"
        >
          <LocateFixed className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="absolute bottom-3 left-3 flex items-center gap-3 bg-[#0d111a] border border-[#1e273a] rounded-md px-2.5 h-7 text-[11px] font-mono text-[#8b98b2] tabular-nums">
        <span>X: {cursorWorld.x.toFixed(1)}m</span>
        <span>Z: {cursorWorld.z.toFixed(1)}m</span>
        <span>Scale: {zoom.toFixed(0)} px/m</span>
        <span className="text-[#64748b]">Drag object to move · Drag canvas to pan</span>
      </div>
    </div>
  );
};
