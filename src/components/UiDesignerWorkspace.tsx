import React, { useRef, useState } from 'react';
import {
  Crosshair,
  Download,
  Grid3X3,
  Layers,
  Monitor,
  Plus,
  Smartphone,
  Trash2,
} from 'lucide-react';

type WidgetKind =
  | 'health'
  | 'compass'
  | 'minimap'
  | 'crosshair'
  | 'quest'
  | 'ammo'
  | 'telemetry'
  | 'button'
  | 'dialogue';

type BackdropMode = 'dark_grid' | 'reactor' | 'alpine';

interface HudWidget {
  id: string;
  kind: WidgetKind;
  label: string;
  x: number; // %
  y: number; // %
  w: number; // px
  color: string;
  opacity: number;
}

interface HudScenario {
  id: string;
  name: string;
  backdrop: BackdropMode;
  widgets: HudWidget[];
}

const WIDGET_TEMPLATES: Array<Omit<HudWidget, 'id' | 'x' | 'y'>> = [
  { kind: 'health', label: 'Hull Integrity', w: 204, color: '#22d3ee', opacity: 0.94 },
  { kind: 'compass', label: '355 · N · 005', w: 296, color: '#cbd5e1', opacity: 0.92 },
  { kind: 'minimap', label: 'Radar Minimap', w: 108, color: '#38bdf8', opacity: 0.94 },
  { kind: 'crosshair', label: 'Precision Reticle', w: 40, color: '#e2e8f0', opacity: 0.9 },
  { kind: 'quest', label: 'Stabilize Core (0/3)', w: 212, color: '#f59e0b', opacity: 0.94 },
  { kind: 'ammo', label: '32 / 192 · ARC-9', w: 168, color: '#22d3ee', opacity: 0.94 },
  { kind: 'telemetry', label: '284 KM/H · G6', w: 164, color: '#a78bfa', opacity: 0.94 },
  { kind: 'button', label: 'Interact [E]', w: 128, color: '#06b6d4', opacity: 0.95 },
  { kind: 'dialogue', label: 'Unit 01: Core containment unstable.', w: 348, color: '#e6edf3', opacity: 0.92 },
];

const HUD_SCENARIOS: HudScenario[] = [
  {
    id: 'scifi_action',
    name: 'Sci-Fi Action',
    backdrop: 'reactor',
    widgets: [
      { id: 'sa1', kind: 'compass', label: '345 · N · 015', x: 32, y: 3, w: 296, color: '#22d3ee', opacity: 0.92 },
      { id: 'sa2', kind: 'health', label: 'Exosuit Integrity', x: 3, y: 4, w: 204, color: '#22d3ee', opacity: 0.94 },
      { id: 'sa3', kind: 'quest', label: 'Stabilize Core (1/3)', x: 71, y: 4, w: 212, color: '#f59e0b', opacity: 0.94 },
      { id: 'sa4', kind: 'crosshair', label: 'Reticle', x: 47.5, y: 45, w: 40, color: '#e2e8f0', opacity: 0.9 },
      { id: 'sa5', kind: 'minimap', label: 'Radar Minimap', x: 3, y: 69, w: 108, color: '#38bdf8', opacity: 0.94 },
      { id: 'sa6', kind: 'dialogue', label: 'Unit 01: Thermal vents approaching critical limit.', x: 28, y: 80, w: 360, color: '#e6edf3', opacity: 0.92 },
      { id: 'sa7', kind: 'ammo', label: '32 / 192 · ARC-9', x: 77, y: 78, w: 168, color: '#22d3ee', opacity: 0.95 },
    ],
  },
  {
    id: 'tactical_fps',
    name: 'Tactical FPS',
    backdrop: 'alpine',
    widgets: [
      { id: 'tf1', kind: 'compass', label: '270 · W · 285', x: 32, y: 3, w: 296, color: '#e2e8f0', opacity: 0.9 },
      { id: 'tf2', kind: 'minimap', label: 'Sector Map', x: 3, y: 4, w: 108, color: '#22d3ee', opacity: 0.94 },
      { id: 'tf3', kind: 'crosshair', label: 'Reticle', x: 47.5, y: 45, w: 40, color: '#34d399', opacity: 0.92 },
      { id: 'tf4', kind: 'health', label: 'HP / Armor', x: 3, y: 80, w: 204, color: '#10b981', opacity: 0.94 },
      { id: 'tf5', kind: 'button', label: 'Defuse [E]', x: 42, y: 66, w: 128, color: '#f59e0b', opacity: 0.95 },
      { id: 'tf6', kind: 'ammo', label: '24 / 96 · MK-14', x: 77, y: 78, w: 168, color: '#e2e8f0', opacity: 0.95 },
    ],
  },
  {
    id: 'open_world_rpg',
    name: 'Open-World RPG',
    backdrop: 'alpine',
    widgets: [
      { id: 'ow1', kind: 'compass', label: '090 · E · 110', x: 32, y: 4, w: 296, color: '#fbbf24', opacity: 0.92 },
      { id: 'ow2', kind: 'quest', label: 'Reach Alpine Observatory', x: 71, y: 5, w: 212, color: '#fbbf24', opacity: 0.94 },
      { id: 'ow3', kind: 'health', label: 'Vitality & Stamina', x: 3, y: 78, w: 216, color: '#34d399', opacity: 0.95 },
      { id: 'ow4', kind: 'minimap', label: 'World Compass', x: 83, y: 68, w: 108, color: '#fbbf24', opacity: 0.94 },
      { id: 'ow5', kind: 'dialogue', label: 'Watcher: Stormfront arrives in 4 minutes.', x: 28, y: 82, w: 356, color: '#f8fafc', opacity: 0.92 },
    ],
  },
  {
    id: 'horror_survival',
    name: 'Horror Survival',
    backdrop: 'dark_grid',
    widgets: [
      { id: 'hs1', kind: 'quest', label: 'Restore Power Breaker (0/2)', x: 3, y: 4, w: 224, color: '#fb7185', opacity: 0.85 },
      { id: 'hs2', kind: 'crosshair', label: 'Focus', x: 47.5, y: 46, w: 32, color: '#94a3b8', opacity: 0.65 },
      { id: 'hs3', kind: 'health', label: 'Pulse Monitor', x: 3, y: 81, w: 196, color: '#f43f5e', opacity: 0.88 },
      { id: 'hs4', kind: 'dialogue', label: 'Emergency Log: Do not enter Sub-Level B.', x: 28, y: 82, w: 360, color: '#fda4af', opacity: 0.9 },
    ],
  },
  {
    id: 'racing_telemetry',
    name: 'Racing Telemetry',
    backdrop: 'reactor',
    widgets: [
      { id: 'rt1', kind: 'minimap', label: 'Track Map', x: 3, y: 5, w: 108, color: '#a78bfa', opacity: 0.94 },
      { id: 'rt2', kind: 'quest', label: 'Lap 2/3 · P1 · 01:14.2', x: 70, y: 5, w: 220, color: '#22d3ee', opacity: 0.95 },
      { id: 'rt3', kind: 'health', label: 'Boost Capacitor', x: 3, y: 80, w: 204, color: '#a78bfa', opacity: 0.95 },
      { id: 'rt4', kind: 'telemetry', label: '318 KM/H · G7', x: 77, y: 74, w: 168, color: '#22d3ee', opacity: 0.95 },
    ],
  },
];

export const UiDesignerWorkspace: React.FC<{ onLog: (l: 'success', s: string, m: string) => void }> = ({ onLog }) => {
  const [activeScenarioId, setActiveScenarioId] = useState<string>(HUD_SCENARIOS[0].id);
  const [widgets, setWidgets] = useState<HudWidget[]>(HUD_SCENARIOS[0].widgets);
  const [selectedId, setSelectedId] = useState<string | null>(HUD_SCENARIOS[0].widgets[1].id);
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [backdrop, setBackdrop] = useState<BackdropMode>('reactor');
  const [showGuides, setShowGuides] = useState(true);
  const [snapGrid, setSnapGrid] = useState(true);
  const [dragId, setDragId] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const selected = widgets.find((w) => w.id === selectedId) ?? null;

  const loadScenario = (sc: HudScenario) => {
    setActiveScenarioId(sc.id);
    setBackdrop(sc.backdrop);
    setWidgets(sc.widgets.map((w) => ({ ...w })));
    setSelectedId(sc.widgets[0]?.id ?? null);
    onLog('success', 'HUD UI', `Loaded "${sc.name}" HUD preset.`);
  };

  const exportLayout = () => {
    const blob = new Blob(
      [JSON.stringify({ scenario: activeScenarioId, device, backdrop, widgets }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hud-layout-${activeScenarioId}-${device}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onLog('success', 'HUD UI', `Exported hud-layout-${activeScenarioId}-${device}.json`);
  };

  const renderBackdropLayer = () => {
    if (backdrop === 'reactor') {
      return (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 44%, rgba(6,182,212,0.22) 0%, rgba(124,58,237,0.14) 30%, rgba(7,10,16,0.98) 72%)',
          }}
        >
          <svg viewBox="0 0 800 450" className="w-full h-full opacity-40">
            <line x1="0" y1="340" x2="800" y2="340" stroke="#1e293b" strokeWidth="1" />
            <circle cx="400" cy="200" r="95" fill="none" stroke="#22d3ee" strokeWidth="1" strokeDasharray="6 8" opacity="0.5" />
            <circle cx="400" cy="200" r="140" fill="none" stroke="#7c3aed" strokeWidth="0.7" opacity="0.4" />
            <polygon points="0,340 240,260 280,340" fill="#0d1421" />
            <polygon points="800,340 560,255 510,340" fill="#0d1421" />
          </svg>
        </div>
      );
    }
    if (backdrop === 'alpine') {
      return (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, #0d1d33 0%, #1e3a5f 38%, #0f172a 75%, #070a10 100%)',
          }}
        >
          <svg viewBox="0 0 800 450" className="w-full h-full opacity-75">
            <polygon points="0,340 160,180 310,340" fill="#132238" />
            <polygon points="220,340 420,145 620,340" fill="#101d30" />
            <polygon points="490,340 670,170 800,340" fill="#0b1526" />
            <rect x="0" y="340" width="800" height="110" fill="#070a10" />
          </svg>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="flex flex-1 min-h-0 w-full bg-[#070a10] overflow-hidden">
      {/* Widget Library */}
      <aside className="w-52 shrink-0 flex flex-col bg-[#0d111a] border-r border-[#1c2638]">
        <div className="px-3 h-10 flex items-center justify-between border-b border-[#1c2638]">
          <span className="text-[12px] font-semibold text-[#eef2f8]">HUD Widgets</span>
          <span className="text-[10.5px] font-mono text-[#64748b] tabular-nums">{WIDGET_TEMPLATES.length}</span>
        </div>
        <div className="p-2 space-y-1 overflow-y-auto">
          {WIDGET_TEMPLATES.map((t) => (
            <button
              key={t.kind}
              onClick={() => {
                const id = `w_${Date.now().toString(36)}`;
                setWidgets((prev) => [...prev, { ...t, id, x: 18, y: 18 + (prev.length % 5) * 12 }]);
                setSelectedId(id);
              }}
              className="w-full flex items-center justify-between px-2.5 py-2 text-[11.5px] bg-[#111724] hover:bg-[#182235] text-[#d6deea] border border-[#1c2638] hover:border-cyan-500/40 rounded transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2 truncate capitalize">
                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                {t.kind}
              </span>
              <Plus className="w-3 h-3 text-[#64748b]" />
            </button>
          ))}
        </div>
      </aside>

      {/* Canvas Preview */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Top Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 h-10 bg-[#0d111a] border-b border-[#1c2638] shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setDevice('desktop')}
              className={`flex items-center gap-1 px-2.5 h-7 text-[11px] rounded whitespace-nowrap cursor-pointer ${
                device === 'desktop'
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40'
                  : 'text-[#8b98b2] hover:text-[#eef2f8]'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              16:9
            </button>
            <button
              onClick={() => setDevice('mobile')}
              className={`flex items-center gap-1 px-2.5 h-7 text-[11px] rounded whitespace-nowrap cursor-pointer ${
                device === 'mobile'
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40'
                  : 'text-[#8b98b2] hover:text-[#eef2f8]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              Mobile
            </button>
            <span className="mx-1 h-4 w-px bg-[#1c2638]" />
            <button
              onClick={() => setShowGuides((v) => !v)}
              title="Toggle Safe-Zone & Rule-of-Thirds"
              className={`flex items-center gap-1 px-2 h-7 text-[11px] rounded whitespace-nowrap cursor-pointer ${
                showGuides ? 'bg-[#1a2438] text-cyan-200' : 'text-[#7c8aa0]'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5" />
              Guides
            </button>
            <button
              onClick={() => setSnapGrid((v) => !v)}
              title="Snap dragging to 2% grid"
              className={`flex items-center gap-1 px-2 h-7 text-[11px] rounded whitespace-nowrap cursor-pointer ${
                snapGrid ? 'bg-[#1a2438] text-cyan-200' : 'text-[#7c8aa0]'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              Snap
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-1 bg-[#090d14] border border-[#1c2638] rounded p-0.5 text-[10.5px]">
              {([
                { id: 'dark_grid', label: 'Grid' },
                { id: 'reactor', label: 'Reactor' },
                { id: 'alpine', label: 'Alpine' },
              ] as const).map((b) => (
                <button
                  key={b.id}
                  onClick={() => setBackdrop(b.id)}
                  className={`px-2 h-6 rounded cursor-pointer whitespace-nowrap ${
                    backdrop === b.id ? 'bg-[#1e2a40] text-cyan-300' : 'text-[#7c8aa0] hover:text-[#cbd5e1]'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
            <button
              onClick={exportLayout}
              className="flex items-center gap-1.5 px-3 h-7 text-[11px] font-semibold bg-cyan-500 hover:bg-cyan-400 text-[#041016] rounded whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
          </div>
        </div>

        {/* Ready-Made HUD Scenarios Strip */}
        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[#090d14] border-b border-[#1c2638] overflow-x-auto shrink-0">
          <span className="flex items-center gap-1 text-[10.5px] text-[#64748b] uppercase tracking-wider mr-1 whitespace-nowrap shrink-0">
            <Layers className="w-3 h-3" />
            Presets
          </span>
          {HUD_SCENARIOS.map((sc) => (
            <button
              key={sc.id}
              onClick={() => loadScenario(sc)}
              className={`px-2.5 py-1 text-[11px] rounded border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeScenarioId === sc.id
                  ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200 font-medium'
                  : 'bg-[#111724] border-[#1c2638] text-[#94a3b8] hover:text-[#eef2f8]'
              }`}
            >
              {sc.name}
            </button>
          ))}
        </div>

        {/* Interactive Stage */}
        <div className="flex-1 flex items-center justify-center p-5 overflow-auto">
          <div
            ref={stageRef}
            onPointerMove={(e) => {
              if (!dragId || !stageRef.current) return;
              const r = stageRef.current.getBoundingClientRect();
              let x = Math.max(0, Math.min(92, ((e.clientX - r.left) / r.width) * 100));
              let y = Math.max(0, Math.min(92, ((e.clientY - r.top) / r.height) * 100));
              if (snapGrid) {
                x = Math.round(x / 2) * 2;
                y = Math.round(y / 2) * 2;
              }
              setWidgets((prev) => prev.map((w) => (w.id === dragId ? { ...w, x, y } : w)));
            }}
            onPointerUp={() => setDragId(null)}
            onPointerLeave={() => setDragId(null)}
            onClick={(e) => {
              if (e.target === stageRef.current) setSelectedId(null);
            }}
            className={`relative bg-[#080c13] border border-[#24324a] rounded-lg overflow-hidden shadow-2xl select-none ${
              device === 'desktop' ? 'w-full max-w-[860px] aspect-video' : 'w-[330px] h-[586px]'
            }`}
            style={{
              backgroundImage: 'radial-gradient(#1f2b40 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
          >
            {renderBackdropLayer()}

            {showGuides && (
              <div className="absolute inset-0 pointer-events-none">
                <div className="absolute inset-[5%] border border-dashed border-cyan-400/20 rounded-sm" />
                <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/[0.04]" />
                <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/[0.04]" />
                <div className="absolute top-1/3 left-0 right-0 h-px bg-white/[0.04]" />
                <div className="absolute top-2/3 left-0 right-0 h-px bg-white/[0.04]" />
              </div>
            )}

            {widgets.map((w) => {
              const isSel = w.id === selectedId;
              return (
                <div
                  key={w.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedId(w.id);
                    setDragId(w.id);
                  }}
                  style={{
                    left: `${w.x}%`,
                    top: `${w.y}%`,
                    width: w.kind === 'crosshair' ? 40 : w.kind === 'minimap' ? 108 : w.w,
                    opacity: w.opacity,
                  }}
                  className={`absolute cursor-move ${isSel ? 'ring-1 ring-cyan-400 ring-offset-1 ring-offset-transparent rounded' : ''}`}
                >
                  {w.kind === 'health' && (
                    <div className="p-2.5 bg-[#090d14]/90 border border-[#24324a] rounded">
                      <div className="flex items-center justify-between text-[10px] mb-1.5">
                        <span className="text-[#cbd5e1] uppercase tracking-wider font-medium">{w.label}</span>
                        <span className="font-mono tabular-nums text-[#eef2f8]">82%</span>
                      </div>
                      <div className="grid grid-cols-10 gap-0.5 h-2">
                        {Array.from({ length: 10 }).map((_, idx) => (
                          <div
                            key={idx}
                            className="rounded-[1px]"
                            style={{ backgroundColor: idx < 8 ? w.color : '#1b2434' }}
                          />
                        ))}
                      </div>
                      <div className="mt-1.5 h-1 rounded-full bg-[#161e2e] overflow-hidden">
                        <div className="h-full w-[64%] bg-sky-400/80" />
                      </div>
                    </div>
                  )}

                  {w.kind === 'compass' && (
                    <div className="px-3 py-1.5 bg-[#090d14]/80 border border-[#24324a]/90 rounded text-center">
                      <div className="flex items-center justify-between text-[9.5px] font-mono text-[#94a3b8] tracking-widest">
                        <span>W</span>
                        <span>·</span>
                        <span>NW</span>
                        <span className="text-[11px] font-semibold" style={{ color: w.color }}>
                          {w.label}
                        </span>
                        <span>NE</span>
                        <span>·</span>
                        <span>E</span>
                      </div>
                      <div className="mx-auto mt-1 w-1.5 h-1.5 rotate-45" style={{ backgroundColor: w.color }} />
                    </div>
                  )}

                  {w.kind === 'minimap' && (
                    <div
                      className="w-[108px] h-[108px] rounded-full bg-[#090d14]/88 border relative overflow-hidden"
                      style={{ borderColor: `${w.color}99` }}
                    >
                      <svg viewBox="0 0 100 100" className="w-full h-full">
                        <circle cx="50" cy="50" r="34" fill="none" stroke="#1e2d44" strokeWidth="1" />
                        <circle cx="50" cy="50" r="18" fill="none" stroke="#1e2d44" strokeWidth="1" />
                        <line x1="50" y1="6" x2="50" y2="94" stroke="#1a263a" strokeWidth="0.8" />
                        <line x1="6" y1="50" x2="94" y2="50" stroke="#1a263a" strokeWidth="0.8" />
                        <path d="M 50 50 L 32 14 A 40 40 0 0 1 68 14 Z" fill={w.color} fillOpacity="0.16" />
                        <circle cx="50" cy="50" r="3.2" fill="#eef2f8" />
                        <circle cx="64" cy="30" r="2.6" fill="#f59e0b" />
                        <circle cx="34" cy="40" r="2.2" fill="#f43f5e" />
                        <text x="47" y="13" fill={w.color} fontSize="8" fontFamily="monospace">N</text>
                      </svg>
                    </div>
                  )}

                  {w.kind === 'crosshair' && (
                    <svg viewBox="0 0 40 40" className="w-10 h-10">
                      <circle cx="20" cy="20" r="1.5" fill={w.color} />
                      <line x1="20" y1="5" x2="20" y2="12" stroke={w.color} strokeWidth="1.5" />
                      <line x1="20" y1="28" x2="20" y2="35" stroke={w.color} strokeWidth="1.5" />
                      <line x1="5" y1="20" x2="12" y2="20" stroke={w.color} strokeWidth="1.5" />
                      <line x1="28" y1="20" x2="35" y2="20" stroke={w.color} strokeWidth="1.5" />
                      <circle cx="20" cy="20" r="9" fill="none" stroke={w.color} strokeOpacity="0.35" strokeWidth="1" />
                    </svg>
                  )}

                  {w.kind === 'quest' && (
                    <div className="px-3 py-2 bg-[#090d14]/88 border border-[#24324a] rounded">
                      <div className="flex items-center gap-1.5 text-[9.5px] uppercase tracking-wider text-[#8b98b2]">
                        <span className="w-1.5 h-1.5 rotate-45" style={{ backgroundColor: w.color }} />
                        Active Objective
                      </div>
                      <div className="text-[12px] font-medium mt-0.5 leading-snug" style={{ color: w.color }}>
                        {w.label}
                      </div>
                    </div>
                  )}

                  {w.kind === 'ammo' && (
                    <div className="px-3 py-2 bg-[#090d14]/90 border border-[#24324a] rounded text-right">
                      <div className="font-mono text-[15px] font-bold tabular-nums leading-none" style={{ color: w.color }}>
                        {w.label.split('·')[0]?.trim() || w.label}
                      </div>
                      <div className="text-[9.5px] font-mono text-[#7c8aa0] mt-1 tracking-wider">
                        {w.label.split('·')[1]?.trim() || 'SEMI-AUTO'}
                      </div>
                    </div>
                  )}

                  {w.kind === 'telemetry' && (
                    <div className="px-3 py-2 bg-[#090d14]/90 border border-[#24324a] rounded text-right">
                      <div className="font-mono text-[16px] font-bold tabular-nums leading-none" style={{ color: w.color }}>
                        {w.label}
                      </div>
                      <div className="mt-2 flex gap-0.5 h-1.5">
                        {Array.from({ length: 12 }).map((_, i) => (
                          <div
                            key={i}
                            className="flex-1 rounded-[1px]"
                            style={{ backgroundColor: i < 9 ? (i > 7 ? '#f59e0b' : w.color) : '#1a2436' }}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {w.kind === 'button' && (
                    <div
                      className="px-3 py-1.5 rounded text-center text-[11.5px] font-semibold bg-[#090d14]/92 border"
                      style={{ borderColor: w.color, color: w.color }}
                    >
                      {w.label}
                    </div>
                  )}

                  {w.kind === 'dialogue' && (
                    <div className="px-3.5 py-2.5 rounded bg-[#090d14]/92 border border-[#24324a]">
                      <div className="flex items-center justify-between text-[9.5px] uppercase tracking-wider text-cyan-400 mb-1">
                        <span>Comms Feed</span>
                        <span className="flex items-end gap-0.5 h-2.5">
                          {[4, 8, 5, 10, 6].map((h, i) => (
                            <span key={i} className="w-0.5 bg-cyan-400/80" style={{ height: h }} />
                          ))}
                        </span>
                      </div>
                      <div className="text-[12px] leading-snug" style={{ color: w.color }}>
                        {w.label}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Widget Inspector */}
      <aside className="w-60 shrink-0 bg-[#0d111a] border-l border-[#1c2638] p-3 space-y-3.5 text-[12px] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[#1c2638] pb-2">
          <span className="font-semibold text-[#eef2f8]">Widget Inspector</span>
          {selected && (
            <button
              onClick={() => {
                setWidgets((prev) => prev.filter((w) => w.id !== selected.id));
                setSelectedId(null);
              }}
              className="text-[#64748b] hover:text-rose-400 cursor-pointer"
              title="Remove widget"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {selected ? (
          <div className="space-y-3">
            <div className="text-[11px] font-mono text-[#64748b] uppercase">
              {selected.kind} · X {Math.round(selected.x)}% · Y {Math.round(selected.y)}%
            </div>
            <label className="block space-y-1">
              <span className="text-[11px] text-[#94a3b8]">Label / Text</span>
              <input
                value={selected.label}
                onChange={(e) =>
                  setWidgets((prev) => prev.map((w) => (w.id === selected.id ? { ...w, label: e.target.value } : w)))
                }
                className="w-full h-8 px-2 bg-[#070a10] border border-[#24324a] rounded text-[#eef2f8] outline-none focus:border-cyan-500/60"
              />
            </label>
            <label className="flex items-center justify-between">
              <span className="text-[11px] text-[#94a3b8]">Accent Color</span>
              <input
                type="color"
                value={selected.color}
                onChange={(e) =>
                  setWidgets((prev) => prev.map((w) => (w.id === selected.id ? { ...w, color: e.target.value } : w)))
                }
                className="w-8 h-6 bg-transparent border-0 cursor-pointer"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] text-[#94a3b8]">
                <span>Width</span>
                <span className="font-mono tabular-nums">{selected.w}px</span>
              </div>
              <input
                type="range"
                min={40}
                max={480}
                step={4}
                value={selected.w}
                onChange={(e) =>
                  setWidgets((prev) => prev.map((w) => (w.id === selected.id ? { ...w, w: Number(e.target.value) } : w)))
                }
                className="w-full accent-cyan-400"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] text-[#94a3b8]">
                <span>Opacity</span>
                <span className="font-mono tabular-nums">{Math.round(selected.opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={1}
                step={0.02}
                value={selected.opacity}
                onChange={(e) =>
                  setWidgets((prev) =>
                    prev.map((w) => (w.id === selected.id ? { ...w, opacity: Number(e.target.value) } : w))
                  )
                }
                className="w-full accent-cyan-400"
              />
            </label>
          </div>
        ) : (
          <p className="text-[11.5px] text-[#7c8aa0] leading-relaxed">
            Select a widget on the stage or pick a HUD preset above to configure labels, color, width, and opacity.
          </p>
        )}
      </aside>
    </div>
  );
};
