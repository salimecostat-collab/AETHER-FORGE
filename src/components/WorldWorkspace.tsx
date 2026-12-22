import React from 'react';
import { Mountain, RefreshCw, Sun } from 'lucide-react';
import type { BiomePreset, TerrainConfig, WeatherMode } from '../types/engine';

interface WorldWorkspaceProps {
  terrain: TerrainConfig;
  onChange: (patch: Partial<TerrainConfig>) => void;
  onLoadAlpinePreset: () => void;
  onLoadFacilityPreset: () => void;
  viewportSlot: React.ReactNode;
}

export const WorldWorkspace: React.FC<WorldWorkspaceProps> = ({
  terrain,
  onChange,
  onLoadAlpinePreset,
  onLoadFacilityPreset,
  viewportSlot,
}) => {
  return (
    <div className="flex flex-1 min-h-0 w-full bg-[#0b0e14] overflow-hidden">
      <aside className="w-72 shrink-0 flex flex-col bg-[#111620] border-r border-[#222a3a] min-h-0">
        <div className="flex items-center justify-between px-3 h-10 border-b border-[#222a3a] shrink-0">
          <span className="flex items-center gap-1.5 text-[12px] font-semibold text-[#e6edf3]">
            <Mountain className="w-3.5 h-3.5 text-emerald-400" />
            Procedural World Generator
          </span>
          <button
            onClick={() => onChange({ seed: Math.floor(Math.random() * 9999) + 1, enabled: true })}
            title="Randomize Seed"
            className="flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Seed
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-4 text-[12px]">
          {/* Enable / Quick Scene Switch */}
          <div className="space-y-2 pb-3 border-b border-[#1c2331]">
            <label className="flex items-center justify-between text-[#d6deea] font-medium cursor-pointer">
              <span>Enable Procedural Terrain</span>
              <input
                type="checkbox"
                checked={terrain.enabled}
                onChange={(e) => onChange({ enabled: e.target.checked })}
                className="accent-emerald-500"
              />
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={onLoadAlpinePreset}
                className="px-2 py-1.5 text-[11px] font-medium bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 rounded cursor-pointer"
              >
                Alpine Valley
              </button>
              <button
                onClick={onLoadFacilityPreset}
                className="px-2 py-1.5 text-[11px] font-medium bg-[#181f2c] hover:bg-[#232d40] text-[#cbd5e1] border border-[#283244] rounded cursor-pointer"
              >
                Core Facility
              </button>
            </div>
          </div>

          {/* Biome & Weather */}
          <div className="space-y-2.5 pb-3 border-b border-[#1c2331]">
            <label className="block space-y-1">
              <span className="text-[11px] text-[#9aa5b6]">Biome Preset</span>
              <select
                value={terrain.biome}
                onChange={(e) => onChange({ biome: e.target.value as BiomePreset, enabled: true })}
                className="w-full h-8 px-2 bg-[#0c1018] border border-[#222a3a] rounded text-[#e2e8f0] outline-none"
              >
                <option value="alpine">Alpine Mountains & Pines</option>
                <option value="canyon">Terraced Crimson Canyon</option>
                <option value="tundra">Arctic Tundra</option>
                <option value="archipelago">Coastal Archipelago</option>
              </select>
            </label>

            <div className="space-y-1">
              <span className="text-[11px] text-[#9aa5b6]">Dynamic Weather</span>
              <div className="grid grid-cols-3 gap-1">
                {(['clear', 'mist', 'snow'] as WeatherMode[]).map((w) => (
                  <button
                    key={w}
                    onClick={() => onChange({ weather: w })}
                    className={`py-1 text-[11px] rounded capitalize border cursor-pointer ${
                      terrain.weather === w
                        ? 'bg-[#223047] border-emerald-500/45 text-white'
                        : 'bg-[#0c1018] border-[#222a3a] text-[#8b949e]'
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Heightfield & Erosion */}
          <div className="space-y-2.5 pb-3 border-b border-[#1c2331]">
            <h3 className="text-[12px] font-semibold text-[#d6deea]">Terrain Sculpt & Erosion</h3>
            {[
              { label: 'Seed', key: 'seed' as const, min: 1, max: 9999, step: 1 },
              { label: 'Peak Amplitude (m)', key: 'amplitude' as const, min: 4, max: 30, step: 0.5 },
              { label: 'Noise Frequency', key: 'frequency' as const, min: 0.015, max: 0.065, step: 0.002 },
              { label: 'FBM Octaves', key: 'octaves' as const, min: 2, max: 6, step: 1 },
              { label: 'Erosion Smoothing Passes', key: 'erosionPasses' as const, min: 0, max: 6, step: 1 },
              { label: 'Water Level (m)', key: 'waterLevel' as const, min: -2, max: 8, step: 0.2 },
              { label: 'Snow Line (m)', key: 'snowLine' as const, min: 4, max: 22, step: 0.2 },
              { label: 'Conifer Forest Density', key: 'treeDensity' as const, min: 0, max: 180, step: 5 },
            ].map((s) => (
              <div key={s.key} className="space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[#9aa5b6]">{s.label}</span>
                  <span className="font-mono tabular-nums text-[#e2e8f0]">
                    {s.key === 'frequency' ? terrain[s.key].toFixed(3) : terrain[s.key]}
                  </span>
                </div>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  value={terrain[s.key]}
                  onChange={(e) => onChange({ [s.key]: Number(e.target.value), enabled: true })}
                  className="w-full"
                />
              </div>
            ))}
          </div>

          {/* Sun / Atmosphere */}
          <div className="space-y-2.5">
            <h3 className="flex items-center gap-1.5 text-[12px] font-semibold text-[#d6deea]">
              <Sun className="w-3.5 h-3.5 text-amber-400" />
              Atmosphere & Sun Angle
            </h3>
            <div className="space-y-0.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#9aa5b6]">Sun Elevation</span>
                <span className="font-mono tabular-nums text-[#e2e8f0]">{terrain.sunElevation}°</span>
              </div>
              <input
                type="range"
                min={6}
                max={78}
                step={1}
                value={terrain.sunElevation}
                onChange={(e) => onChange({ sunElevation: Number(e.target.value) })}
                className="w-full"
              />
            </div>
            <div className="space-y-0.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#9aa5b6]">Sun Azimuth</span>
                <span className="font-mono tabular-nums text-[#e2e8f0]">{terrain.sunAzimuth}°</span>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                step={2}
                value={terrain.sunAzimuth}
                onChange={(e) => onChange({ sunAzimuth: Number(e.target.value) })}
                className="w-full"
              />
            </div>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 min-h-0">{viewportSlot}</div>
    </div>
  );
};
