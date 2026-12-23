import React from 'react';
import { GitBranch, SlidersHorizontal } from 'lucide-react';

export interface PcgGraphNodeView {
  id: string;
  title: string;
  subtitle: string;
  category: 'input' | 'filter' | 'geometry' | 'exclusion' | 'spawner';
  x: number;
  y: number;
  active: boolean;
}

export interface PcgGraphEdgeView {
  from: string;
  to: string;
}

export interface PcgGraphParamsView {
  smallDistrictSize: number;
  mediumDistrictSize: number;
  forestDensity: number;
  excludeCityAndHighway: boolean;
}

interface PcgNodeGraphPanelProps {
  graphAsset: string;
  stage: string;
  params: PcgGraphParamsView;
  nodes: PcgGraphNodeView[];
  edges: PcgGraphEdgeView[];
  onUpdateParams: (next: Partial<PcgGraphParamsView>) => void;
  onSelectStage?: (stage: string) => void;
}

const NODE_W = 136;
const NODE_H = 44;

const HEADER_COLORS: Record<PcgGraphNodeView['category'], string> = {
  input: 'bg-[#7f1d1d] text-[#fecaca]',
  geometry: 'bg-[#78350f] text-[#fde68a]',
  filter: 'bg-[#065f46] text-[#a7f3d0]',
  exclusion: 'bg-[#881337] text-[#fecdd3]',
  spawner: 'bg-[#312e81] text-[#c7d2fe]',
};

const NODE_STAGE_MAP: Record<string, string> = {
  n_shape: 'districts',
  n_subdiv: 'districts',
  n_filter: 'districts',
  n_lots: 'lots',
  n_extrude: 'extrude',
  n_highway: 'highways',
  n_grammar: 'buildings',
  n_exclude: 'forest_excluded',
  n_forest: 'forest_all',
};

export const PcgNodeGraphPanel: React.FC<PcgNodeGraphPanelProps> = ({
  graphAsset,
  stage,
  params,
  nodes,
  edges,
  onUpdateParams,
  onSelectStage,
}) => {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  return (
    <div className="flex flex-col border-t border-[#1e273a] bg-[#0a0d12] min-h-[240px] max-h-[320px] shrink-0">
      {/* PCG Graph Header & Exposed Parameters */}
      <div className="px-3 py-1.5 bg-[#101521] border-b border-[#1e273a] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <GitBranch className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="text-[11px] font-semibold text-[#e2e8f0] truncate">
            {graphAsset.split('/').pop()}
          </span>
          <span className="text-[10px] font-mono text-[#7c8aa0]">({stage})</span>
        </div>

        <div className="flex items-center gap-3 text-[10px] font-mono text-[#cbd5e1] tabular-nums">
          <label className="flex items-center gap-1">
            <SlidersHorizontal className="w-3 h-3 text-emerald-400" />
            <span>S&lt;{params.smallDistrictSize}</span>
            <input
              type="range"
              min={14}
              max={54}
              value={params.smallDistrictSize}
              onChange={(e) => onUpdateParams({ smallDistrictSize: Number(e.target.value) })}
              className="w-12 accent-rose-500 cursor-pointer"
            />
          </label>
          <label className="flex items-center gap-1">
            <span>M&lt;{params.mediumDistrictSize}</span>
            <input
              type="range"
              min={44}
              max={88}
              value={params.mediumDistrictSize}
              onChange={(e) => onUpdateParams({ mediumDistrictSize: Number(e.target.value) })}
              className="w-12 accent-emerald-500 cursor-pointer"
            />
          </label>
          <label className="flex items-center gap-1">
            <span>Trees:{params.forestDensity.toFixed(1)}x</span>
            <input
              type="range"
              min={0.4}
              max={1.8}
              step={0.2}
              value={params.forestDensity}
              onChange={(e) => onUpdateParams({ forestDensity: Number(e.target.value) })}
              className="w-12 accent-amber-400 cursor-pointer"
            />
          </label>
        </div>
      </div>

      {/* Node Graph Dotted Canvas */}
      <div
        className="relative flex-1 overflow-auto bg-[#12141a]"
        style={{
          backgroundImage: 'radial-gradient(rgba(148,163,184,0.16) 1px, transparent 1px)',
          backgroundSize: '14px 14px',
        }}
      >
        <div className="relative min-w-[650px] min-h-[265px]">
          <svg className="absolute inset-0 w-full h-full pointer-events-none">
            {edges.map((edge) => {
              const from = nodeMap.get(edge.from);
              const to = nodeMap.get(edge.to);
              if (!from || !to) return null;
              const x1 = from.x + NODE_W;
              const y1 = from.y + NODE_H / 2;
              const x2 = to.x;
              const y2 = to.y + NODE_H / 2;
              const dx = Math.max(32, Math.abs(x2 - x1) * 0.45);
              const activeWire = from.active && to.active;
              return (
                <path
                  key={`${edge.from}_${edge.to}`}
                  d={`M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke={activeWire ? '#f59e0b' : '#475569'}
                  strokeWidth={activeWire ? 2 : 1.2}
                  strokeOpacity={activeWire ? 0.9 : 0.45}
                />
              );
            })}
          </svg>

          {nodes.map((node) => {
            const targetStage = NODE_STAGE_MAP[node.id];
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => targetStage && onSelectStage?.(targetStage)}
                title={`Click to run PCG stage: ${targetStage}`}
                style={{ left: node.x, top: node.y, width: NODE_W, height: NODE_H }}
                className={`absolute text-left rounded overflow-hidden border transition-all cursor-pointer ${
                  node.active
                    ? 'bg-[#1a1f29] border-amber-400/70 shadow-md'
                    : 'bg-[#151820]/85 border-[#2c3444] opacity-65 hover:opacity-100'
                }`}
              >
                <div className={`px-2 py-0.5 text-[9.5px] font-semibold truncate ${HEADER_COLORS[node.category]}`}>
                  {node.title}
                </div>
                <div className="px-2 py-1 text-[9px] font-mono text-[#cbd5e1] truncate flex items-center justify-between">
                  <span className="truncate">{node.subtitle}</span>
                  <span className={node.active ? 'text-emerald-400' : 'text-[#64748b]'}>●</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
