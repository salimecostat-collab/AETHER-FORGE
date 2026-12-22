import React, { useMemo, useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Lightbulb,
  Mountain,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AssetItem,
  EngineStats,
  LogEntry,
  PrimitiveType,
  SceneObjectData,
  Vec3,
} from '../types/engine';
import { ASSET_LIBRARY } from '../engine/presets';

interface LeftDockProps {
  objects: SceneObjectData[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAddObject: (type: PrimitiveType, name?: string) => void;
  onToggleVisibility: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  importedAssets: AssetItem[];
  onSpawnAsset: (asset: AssetItem) => void;
  onImportClick: () => void;
}

export const LeftDock: React.FC<LeftDockProps> = ({
  objects,
  selectedId,
  onSelect,
  onAddObject,
  onToggleVisibility,
  onDuplicate,
  onDelete,
  importedAssets,
  onSpawnAsset,
  onImportClick,
}) => {
  const [hierarchyFilter, setHierarchyFilter] = useState('');
  const [assetFilter, setAssetFilter] = useState('');
  const [assetCat, setAssetCat] = useState<'all' | 'prefab' | 'primitive' | 'light' | 'imported'>('all');
  const [addMenuOpen, setAddMenuOpen] = useState(false);

  const filteredObjects = useMemo(
    () =>
      objects.filter(
        (o) =>
          o.name.toLowerCase().includes(hierarchyFilter.toLowerCase()) ||
          o.type.toLowerCase().includes(hierarchyFilter.toLowerCase())
      ),
    [objects, hierarchyFilter]
  );

  const allAssets = useMemo(() => [...importedAssets, ...ASSET_LIBRARY], [importedAssets]);
  const filteredAssets = useMemo(
    () =>
      allAssets.filter((a) => {
        const matchCat = assetCat === 'all' || a.category === assetCat;
        const matchText =
          a.name.toLowerCase().includes(assetFilter.toLowerCase()) ||
          a.format.toLowerCase().includes(assetFilter.toLowerCase());
        return matchCat && matchText;
      }),
    [allAssets, assetCat, assetFilter]
  );

  return (
    <aside className="w-64 xl:w-72 shrink-0 flex flex-col bg-[#111620] border-r border-[#222a3a] h-full min-h-0">
      {/* Scene Hierarchy */}
      <div className="flex flex-col flex-1 min-h-0 border-b border-[#222a3a]">
        <div className="flex items-center justify-between px-3 h-9 border-b border-[#1c2331] shrink-0">
          <span className="text-[12px] font-semibold tracking-wide text-[#d6deea]">Scene Hierarchy</span>
          <div className="relative">
            <button
              onClick={() => setAddMenuOpen((v) => !v)}
              className="flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 rounded cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Add
            </button>
            {addMenuOpen && (
              <div className="absolute right-0 top-7 z-40 w-44 bg-[#161c28] border border-[#2a3548] rounded-md shadow-xl py-1 max-h-72 overflow-y-auto">
                {[
                  { label: 'Reactor Core', type: 'reactor_core' as PrimitiveType },
                  { label: 'Scout Mech', type: 'scout_mech' as PrimitiveType },
                  { label: 'Cryo Tower', type: 'cryo_tower' as PrimitiveType },
                  { label: 'Crystal Cluster', type: 'crystal' as PrimitiveType },
                  { label: 'Alpine Pine', type: 'pine_tree' as PrimitiveType },
                  { label: 'Supply Crate', type: 'crate' as PrimitiveType },
                  { label: 'Pillar', type: 'pillar' as PrimitiveType },
                  { label: 'Platform', type: 'platform' as PrimitiveType },
                  { label: 'Cube', type: 'cube' as PrimitiveType },
                  { label: 'Sphere', type: 'sphere' as PrimitiveType },
                  { label: 'Torus', type: 'torus' as PrimitiveType },
                  { label: 'Point Light', type: 'point_light' as PrimitiveType },
                  { label: 'Spot Light', type: 'spot_light' as PrimitiveType },
                ].map((item) => (
                  <button
                    key={item.type}
                    onClick={() => {
                      onAddObject(item.type, item.label);
                      setAddMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-1.5 text-[12px] text-[#cbd5e1] hover:bg-[#232d40] hover:text-white cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="px-2.5 py-2 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748b] absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              value={hierarchyFilter}
              onChange={(e) => setHierarchyFilter(e.target.value)}
              placeholder="Filter entities..."
              className="w-full h-7 pl-7 pr-2 text-[12px] bg-[#0c1018] border border-[#222a3a] rounded text-[#d6deea] placeholder:text-[#556070] focus:border-emerald-500/60 outline-none"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-1.5 pb-2 space-y-0.5">
          {filteredObjects.map((obj) => {
            const selected = obj.id === selectedId;
            const isLight = obj.type.includes('light');
            return (
              <div
                key={obj.id}
                onClick={() => onSelect(obj.id)}
                className={`group flex items-center justify-between gap-1 px-2 py-1.5 rounded text-[12px] cursor-pointer transition-colors ${
                  selected
                    ? 'bg-emerald-500/18 text-emerald-200 border border-emerald-500/35'
                    : 'text-[#b8c4d4] hover:bg-[#192130] border border-transparent'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {isLight ? (
                    <Lightbulb className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  ) : (
                    <Box className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  )}
                  <span className="truncate font-medium">{obj.name}</span>
                </div>
                <div className="flex items-center gap-0.5 shrink-0 opacity-75 group-hover:opacity-100">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleVisibility(obj.id);
                    }}
                    title={obj.visible ? 'Hide' : 'Show'}
                    className="p-0.5 hover:text-white cursor-pointer"
                  >
                    {obj.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-[#64748b]" />}
                  </button>
                  {selected && (
                    <>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDuplicate(obj.id);
                        }}
                        title="Duplicate"
                        className="p-0.5 hover:text-white cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete(obj.id);
                        }}
                        title="Delete"
                        className="p-0.5 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
          {filteredObjects.length === 0 && (
            <p className="text-[11px] text-[#64748b] text-center py-6">No matching objects</p>
          )}
        </div>
      </div>

      {/* Asset Browser */}
      <div className="flex flex-col h-[44%] min-h-[180px]">
        <div className="flex items-center justify-between px-3 h-9 border-b border-[#1c2331] shrink-0">
          <span className="text-[12px] font-semibold tracking-wide text-[#d6deea]">Asset Browser</span>
          <button
            onClick={onImportClick}
            className="text-[11px] text-sky-400 hover:text-sky-300 font-medium cursor-pointer"
          >
            Import File
          </button>
        </div>

        <div className="px-2.5 pt-2 pb-1.5 space-y-1.5 shrink-0">
          <input
            value={assetFilter}
            onChange={(e) => setAssetFilter(e.target.value)}
            placeholder="Search assets..."
            className="w-full h-7 px-2.5 text-[12px] bg-[#0c1018] border border-[#222a3a] rounded text-[#d6deea] placeholder:text-[#556070] focus:border-emerald-500/60 outline-none"
          />
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {(['all', 'prefab', 'primitive', 'light', 'imported'] as const).map((cat) => (
              <button
                key={cat}
                onClick={() => setAssetCat(cat)}
                className={`px-2 py-0.5 text-[11px] rounded capitalize whitespace-nowrap shrink-0 cursor-pointer ${
                  assetCat === cat
                    ? 'bg-[#253147] text-white'
                    : 'text-[#8b949e] hover:text-[#d6deea]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-2 pb-2 grid grid-cols-2 gap-1.5 content-start">
          {filteredAssets.map((asset) => (
            <button
              key={asset.id}
              onClick={() => onSpawnAsset(asset)}
              title={`${asset.description} — Click to spawn`}
              className="flex flex-col items-start p-2 rounded bg-[#161c28] hover:bg-[#1e2738] border border-[#222a3a] hover:border-emerald-500/40 text-left transition-colors cursor-pointer"
            >
              <span className="text-[11px] font-medium text-[#e2e8f0] truncate w-full">{asset.name}</span>
              <span className="text-[10px] text-[#7c8aa0] mt-0.5">{asset.format}</span>
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
};

interface RightInspectorProps {
  selectedObject: SceneObjectData | null;
  onUpdate: (id: string, patch: Partial<SceneObjectData>) => void;
  onOpenShaderGraph: () => void;
  onDelete: (id: string) => void;
  availableShaderIds: Array<{ id: string; name: string }>;
}

const Vec3Input: React.FC<{
  label: string;
  value: Vec3;
  step?: number;
  onChange: (next: Vec3) => void;
  onReset: () => void;
}> = ({ label, value, step = 0.25, onChange, onReset }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between">
      <span className="text-[11px] text-[#9aa5b6]">{label}</span>
      <button onClick={onReset} title={`Reset ${label}`} className="text-[#64748b] hover:text-[#d6deea] cursor-pointer">
        <RotateCcw className="w-3 h-3" />
      </button>
    </div>
    <div className="grid grid-cols-3 gap-1">
      {(['x', 'y', 'z'] as const).map((axis) => (
        <label key={axis} className="flex items-center bg-[#0c1018] border border-[#222a3a] rounded overflow-hidden">
          <span
            className={`px-1.5 text-[10px] font-mono font-semibold ${
              axis === 'x' ? 'text-rose-400' : axis === 'y' ? 'text-emerald-400' : 'text-sky-400'
            }`}
          >
            {axis.toUpperCase()}
          </span>
          <input
            type="number"
            step={step}
            value={Number(value[axis].toFixed(2))}
            onChange={(e) => {
              const n = parseFloat(e.target.value);
              onChange({ ...value, [axis]: Number.isFinite(n) ? n : 0 });
            }}
            className="w-full h-6 pr-1 text-[11px] font-mono tabular-nums bg-transparent text-[#e6edf3] outline-none"
          />
        </label>
      ))}
    </div>
  </div>
);

export const RightInspector: React.FC<RightInspectorProps> = ({
  selectedObject,
  onUpdate,
  onOpenShaderGraph,
  onDelete,
  availableShaderIds,
}) => {
  if (!selectedObject) {
    return (
      <aside className="w-72 xl:w-80 shrink-0 flex flex-col bg-[#111620] border-l border-[#222a3a] h-full p-4 justify-center items-center text-center">
        <Box className="w-8 h-8 text-[#364155] mb-2" />
        <p className="text-[13px] font-medium text-[#cbd5e1]">No Object Selected</p>
        <p className="text-[12px] text-[#7c8aa0] mt-1 max-w-[200px]">
          Click an entity in the 3D viewport or Scene Hierarchy to inspect transforms, PBR materials, and physics.
        </p>
      </aside>
    );
  }

  const isLight = Boolean(selectedObject.light);

  return (
    <aside className="w-72 xl:w-80 shrink-0 flex flex-col bg-[#111620] border-l border-[#222a3a] h-full min-h-0">
      <div className="flex items-center justify-between px-3 h-9 border-b border-[#222a3a] shrink-0">
        <span className="text-[12px] font-semibold tracking-wide text-[#d6deea]">Inspector</span>
        <button
          onClick={() => onDelete(selectedObject.id)}
          title="Delete selected object"
          className="text-[#7c8aa0] hover:text-rose-400 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* Identity */}
        <div className="space-y-2 pb-3 border-b border-[#1c2331]">
          <input
            value={selectedObject.name}
            onChange={(e) => onUpdate(selectedObject.id, { name: e.target.value })}
            className="w-full h-8 px-2.5 text-[13px] font-medium bg-[#0c1018] border border-[#222a3a] focus:border-emerald-500/60 rounded text-[#e6edf3] outline-none"
          />
          <div className="flex items-center justify-between text-[11px] text-[#7c8aa0]">
            <span>{selectedObject.type.replace(/_/g, ' ')}</span>
            <label className="flex items-center gap-1.5 cursor-pointer text-[#b8c4d4]">
              <input
                type="checkbox"
                checked={selectedObject.visible}
                onChange={(e) => onUpdate(selectedObject.id, { visible: e.target.checked })}
                className="accent-emerald-500"
              />
              Visible
            </label>
          </div>
        </div>

        {/* Transform */}
        <section className="space-y-2.5 pb-3 border-b border-[#1c2331]">
          <h3 className="text-[12px] font-semibold text-[#d6deea]">Transform</h3>
          <Vec3Input
            label="Position (m)"
            value={selectedObject.position}
            step={0.25}
            onChange={(position) => onUpdate(selectedObject.id, { position })}
            onReset={() => onUpdate(selectedObject.id, { position: { x: 0, y: 0, z: 0 } })}
          />
          <Vec3Input
            label="Rotation (deg)"
            value={selectedObject.rotation}
            step={5}
            onChange={(rotation) => onUpdate(selectedObject.id, { rotation })}
            onReset={() => onUpdate(selectedObject.id, { rotation: { x: 0, y: 0, z: 0 } })}
          />
          <Vec3Input
            label="Scale"
            value={selectedObject.scale}
            step={0.1}
            onChange={(scale) => onUpdate(selectedObject.id, { scale })}
            onReset={() => onUpdate(selectedObject.id, { scale: { x: 1, y: 1, z: 1 } })}
          />
        </section>

        {/* Light Settings */}
        {isLight && selectedObject.light && (
          <section className="space-y-2.5 pb-3 border-b border-[#1c2331]">
            <h3 className="text-[12px] font-semibold text-[#d6deea]">Light Source</h3>
            <label className="flex items-center justify-between text-[12px] text-[#9aa5b6]">
              <span>Color</span>
              <input
                type="color"
                value={selectedObject.light.color}
                onChange={(e) =>
                  onUpdate(selectedObject.id, {
                    light: { ...selectedObject.light!, color: e.target.value },
                  })
                }
                className="w-9 h-6 bg-transparent border border-[#283244] rounded cursor-pointer"
              />
            </label>
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#9aa5b6]">Intensity</span>
                <span className="font-mono tabular-nums text-[#e2e8f0]">{selectedObject.light.intensity.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={80}
                step={0.5}
                value={selectedObject.light.intensity}
                onChange={(e) =>
                  onUpdate(selectedObject.id, {
                    light: { ...selectedObject.light!, intensity: Number(e.target.value) },
                  })
                }
                className="w-full"
              />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#9aa5b6]">Range (m)</span>
                <span className="font-mono tabular-nums text-[#e2e8f0]">{selectedObject.light.distance.toFixed(0)}</span>
              </div>
              <input
                type="range"
                min={2}
                max={120}
                step={1}
                value={selectedObject.light.distance}
                onChange={(e) =>
                  onUpdate(selectedObject.id, {
                    light: { ...selectedObject.light!, distance: Number(e.target.value) },
                  })
                }
                className="w-full"
              />
            </div>
          </section>
        )}

        {/* PBR Material */}
        {!isLight && (
          <section className="space-y-2.5 pb-3 border-b border-[#1c2331]">
            <div className="flex items-center justify-between">
              <h3 className="text-[12px] font-semibold text-[#d6deea]">PBR Material</h3>
              <button
                onClick={onOpenShaderGraph}
                className="flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                Node Graph
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between text-[11px] text-[#9aa5b6] bg-[#0c1018] px-2 py-1 rounded border border-[#222a3a]">
                <span>Albedo</span>
                <input
                  type="color"
                  value={selectedObject.material.color}
                  onChange={(e) =>
                    onUpdate(selectedObject.id, {
                      material: { ...selectedObject.material, color: e.target.value, shaderId: undefined },
                    })
                  }
                  className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between text-[11px] text-[#9aa5b6] bg-[#0c1018] px-2 py-1 rounded border border-[#222a3a]">
                <span>Emissive</span>
                <input
                  type="color"
                  value={selectedObject.material.emissive}
                  onChange={(e) =>
                    onUpdate(selectedObject.id, {
                      material: { ...selectedObject.material, emissive: e.target.value },
                    })
                  }
                  className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                />
              </label>
            </div>

            {[
              { label: 'Roughness', key: 'roughness' as const, min: 0, max: 1, step: 0.02 },
              { label: 'Metalness', key: 'metalness' as const, min: 0, max: 1, step: 0.02 },
              { label: 'Clearcoat', key: 'clearcoat' as const, min: 0, max: 1, step: 0.02 },
              { label: 'Emissive Intensity', key: 'emissiveIntensity' as const, min: 0, max: 4, step: 0.1 },
              { label: 'Opacity', key: 'opacity' as const, min: 0.1, max: 1, step: 0.02 },
            ].map((ctrl) => (
              <div key={ctrl.key} className="space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[#9aa5b6]">{ctrl.label}</span>
                  <span className="font-mono tabular-nums text-[#e2e8f0]">
                    {selectedObject.material[ctrl.key].toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={ctrl.min}
                  max={ctrl.max}
                  step={ctrl.step}
                  value={selectedObject.material[ctrl.key]}
                  onChange={(e) =>
                    onUpdate(selectedObject.id, {
                      material: { ...selectedObject.material, [ctrl.key]: Number(e.target.value) },
                    })
                  }
                  className="w-full"
                />
              </div>
            ))}

            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-1.5 text-[11px] text-[#b8c4d4] cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedObject.material.wireframe}
                  onChange={(e) =>
                    onUpdate(selectedObject.id, {
                      material: { ...selectedObject.material, wireframe: e.target.checked },
                    })
                  }
                  className="accent-emerald-500"
                />
                Wireframe
              </label>
              <select
                value={selectedObject.material.shaderId ?? ''}
                onChange={(e) =>
                  onUpdate(selectedObject.id, {
                    material: { ...selectedObject.material, shaderId: e.target.value || undefined },
                  })
                }
                className="h-6 px-2 text-[11px] bg-[#0c1018] border border-[#222a3a] rounded text-[#cbd5e1] outline-none"
              >
                <option value="">Standard PBR</option>
                {availableShaderIds.map((sh) => (
                  <option key={sh.id} value={sh.id}>
                    {sh.name}
                  </option>
                ))}
              </select>
            </div>
          </section>
        )}

        {/* Physics */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-[12px] font-semibold text-[#d6deea]">Rigid Body Physics</h3>
            <input
              type="checkbox"
              checked={selectedObject.physics.enabled}
              onChange={(e) =>
                onUpdate(selectedObject.id, {
                  physics: { ...selectedObject.physics, enabled: e.target.checked },
                })
              }
              className="accent-emerald-500 cursor-pointer"
            />
          </div>
          {selectedObject.physics.enabled && (
            <div className="space-y-2">
              <select
                value={selectedObject.physics.bodyType}
                onChange={(e) =>
                  onUpdate(selectedObject.id, {
                    physics: { ...selectedObject.physics, bodyType: e.target.value as 'static' | 'dynamic' },
                  })
                }
                className="w-full h-7 px-2 text-[12px] bg-[#0c1018] border border-[#222a3a] rounded text-[#d6deea] outline-none"
              >
                <option value="static">Static Collider</option>
                <option value="dynamic">Dynamic Body (Gravity on Play)</option>
              </select>
              <div className="space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[#9aa5b6]">Bounce (Restitution)</span>
                  <span className="font-mono tabular-nums text-[#e2e8f0]">
                    {selectedObject.physics.restitution.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.95}
                  step={0.05}
                  value={selectedObject.physics.restitution}
                  onChange={(e) =>
                    onUpdate(selectedObject.id, {
                      physics: { ...selectedObject.physics, restitution: Number(e.target.value) },
                    })
                  }
                  className="w-full"
                />
              </div>
            </div>
          )}
        </section>
      </div>
    </aside>
  );
};

interface BottomDrawerProps {
  open: boolean;
  onToggleOpen: () => void;
  logs: LogEntry[];
  onClearLogs: () => void;
  stats: EngineStats;
  fpsHistory: number[];
  timelineTime: number;
  onTimelineChange: (t: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  selectedObject: SceneObjectData | null;
  onAddKeyframe: () => void;
}

export const BottomDrawer: React.FC<BottomDrawerProps> = ({
  open,
  onToggleOpen,
  logs,
  onClearLogs,
  stats,
  fpsHistory,
  timelineTime,
  onTimelineChange,
  isPlaying,
  onTogglePlay,
  selectedObject,
  onAddKeyframe,
}) => {
  const [tab, setTab] = useState<'console' | 'profiler' | 'animation'>('console');

  return (
    <div
      className={`shrink-0 flex flex-col bg-[#0e121a] border-t border-[#222a3a] transition-[height] duration-150 ${
        open ? 'h-44' : 'h-8'
      }`}
    >
      <div className="flex items-center justify-between px-3 h-8 border-b border-[#1a2230] shrink-0">
        <div className="flex items-center gap-1">
          <button
            onClick={onToggleOpen}
            className="text-[#8b949e] hover:text-white mr-1 cursor-pointer"
            title={open ? 'Collapse Drawer' : 'Expand Drawer'}
          >
            {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>
          {(
            [
              { id: 'console', label: `Console (${logs.length})` },
              { id: 'profiler', label: 'Profiler' },
              { id: 'animation', label: 'Animation Timeline' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setTab(t.id);
                if (!open) onToggleOpen();
              }}
              className={`px-2.5 h-6 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                tab === t.id && open
                  ? 'bg-[#1f293b] text-emerald-300'
                  : 'text-[#8b949e] hover:text-[#e2e8f0]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-[#8b949e]">
          <span>{stats.fps} fps</span>
          <span>·</span>
          <span>{stats.drawCalls} calls</span>
          <span>·</span>
          <span>{stats.triangles.toLocaleString()} tris</span>
          {tab === 'console' && open && (
            <button onClick={onClearLogs} className="font-sans text-[#7c8aa0] hover:text-white ml-2 cursor-pointer">
              Clear
            </button>
          )}
        </div>
      </div>

      {open && tab === 'console' && (
        <div className="flex-1 overflow-y-auto px-3 py-1.5 font-mono text-[11px] space-y-0.5">
          {logs.map((entry) => (
            <div key={entry.id} className="flex items-start gap-2.5 leading-5">
              <span className="text-[#566376] tabular-nums shrink-0">{entry.timestamp}</span>
              <span
                className={`shrink-0 w-12 ${
                  entry.level === 'error'
                    ? 'text-rose-400'
                    : entry.level === 'warn'
                      ? 'text-amber-400'
                      : entry.level === 'success'
                        ? 'text-emerald-400'
                        : 'text-sky-400'
                }`}
              >
                {entry.level.toUpperCase()}
              </span>
              <span className="text-[#7c8aa0] shrink-0">[{entry.source}]</span>
              <span className="text-[#d6deea]">{entry.message}</span>
            </div>
          ))}
        </div>
      )}

      {open && tab === 'profiler' && (
        <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-4 px-4 py-2.5 overflow-hidden">
          <div className="md:col-span-2 flex flex-col justify-between bg-[#121824] border border-[#222a3a] rounded p-2.5">
            <div className="flex items-center justify-between text-[11px] text-[#9aa5b6]">
              <span>Frame Rate History</span>
              <span className="font-mono tabular-nums text-emerald-400">
                {stats.fps} fps · {stats.frameTimeMs} ms
              </span>
            </div>
            <svg viewBox="0 0 300 60" className="w-full h-16 mt-1" preserveAspectRatio="none">
              <polyline
                fill="none"
                stroke="#10b981"
                strokeWidth="2"
                points={fpsHistory
                  .map((v, i) => {
                    const x = (i / Math.max(1, fpsHistory.length - 1)) * 300;
                    const y = 58 - Math.min(56, (v / 120) * 56);
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />
            </svg>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[11px] content-center">
            <div>
              <p className="text-[#7c8aa0]">Draw Calls</p>
              <p className="font-mono tabular-nums text-[14px] font-semibold text-[#e6edf3]">{stats.drawCalls}</p>
            </div>
            <div>
              <p className="text-[#7c8aa0]">Triangles</p>
              <p className="font-mono tabular-nums text-[14px] font-semibold text-[#e6edf3]">{stats.triangles.toLocaleString()}</p>
            </div>
            <div>
              <p className="text-[#7c8aa0]">Geometries</p>
              <p className="font-mono tabular-nums text-[14px] font-semibold text-[#e6edf3]">{stats.geometries}</p>
            </div>
            <div>
              <p className="text-[#7c8aa0]">Scene Entities</p>
              <p className="font-mono tabular-nums text-[14px] font-semibold text-[#e6edf3]">{stats.objectCount}</p>
            </div>
            <div className="col-span-2 truncate text-[10px] text-[#64748b] pt-1">
              <Mountain className="w-3 h-3 inline mr-1" />
              {stats.rendererLabel}
            </div>
          </div>
        </div>
      )}

      {open && tab === 'animation' && (
        <div className="flex-1 flex flex-col justify-center px-4 py-2 gap-2.5">
          <div className="flex items-center justify-between text-[12px]">
            <div className="flex items-center gap-3">
              <button
                onClick={onTogglePlay}
                className="px-3 py-1 text-[11px] font-medium bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 rounded cursor-pointer"
              >
                {isPlaying ? 'Pause' : 'Play'}
              </button>
              <span className="font-mono tabular-nums text-[#d6deea]">{timelineTime.toFixed(2)}s / 10.00s</span>
              <span className="text-[#7c8aa0]">
                Target: <span className="text-[#cbd5e1]">{selectedObject?.name ?? 'None'}</span>
              </span>
            </div>
            <button
              onClick={onAddKeyframe}
              disabled={!selectedObject}
              className="px-2.5 py-1 text-[11px] font-medium bg-[#1b2434] hover:bg-[#263248] disabled:opacity-40 text-[#d6deea] border border-[#2d3a52] rounded cursor-pointer"
            >
              Add Keyframe
            </button>
          </div>
          <div className="relative flex flex-col gap-1">
            <input
              type="range"
              min={0}
              max={10}
              step={0.05}
              value={timelineTime}
              onChange={(e) => onTimelineChange(Number(e.target.value))}
              className="w-full"
            />
            <div className="relative h-5 bg-[#121824] border border-[#222a3a] rounded overflow-hidden">
              {(selectedObject?.keyframes ?? []).map((kf, idx) => (
                <div
                  key={idx}
                  title={`Keyframe @ ${kf.time.toFixed(1)}s`}
                  style={{ left: `${(kf.time / 10) * 100}%` }}
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rotate-45 bg-amber-400 border border-[#0b0e14]"
                />
              ))}
              {(!selectedObject?.keyframes || selectedObject.keyframes.length === 0) && (
                <span className="text-[10px] text-[#64748b] pl-2 leading-5">
                  Select an object and click Add Keyframe to record position and rotation along the timeline.
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
