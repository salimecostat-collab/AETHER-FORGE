import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Download,
  FileJson,
  Puzzle,
  RefreshCw,
  Search,
  Shield,
  Trash2,
} from 'lucide-react';
import type { InstalledPluginRecord, LogEntry, PluginManifest } from '../types/engine';

interface PluginCenterWorkspaceProps {
  installed: InstalledPluginRecord[];
  onChangeInstalled: (next: InstalledPluginRecord[]) => void;
  onLog: (level: LogEntry['level'], source: string, message: string) => void;
}

const CATALOG_PLUGINS: PluginManifest[] = [
  {
    id: 'com.aether.procedural-worlds',
    name: 'Procedural Worlds',
    version: '1.0.0',
    latestVersion: '1.1.0',
    engine: 'aether-forge',
    minimum_engine_version: '1.0.0',
    runtime: 'wasm',
    capabilities: ['scene.read', 'scene.write', 'assets.read', 'terrain.generate'],
    entrypoint: 'plugin.wasm',
    category: 'World',
    author: 'Aether Official',
    description: 'FBM terrain sculpting, biome rules, erosion passes, and instanced foliage hooks.',
    source: 'official',
    signatureStatus: 'verified',
  },
  {
    id: 'com.aether.voxel-terrain',
    name: 'Voxel Terrain Kit',
    version: '0.9.4',
    engine: 'aether-forge',
    minimum_engine_version: '1.0.0',
    runtime: 'wasm',
    capabilities: ['scene.write', 'terrain.generate', 'physics.read'],
    entrypoint: 'voxel_terrain.wasm',
    category: 'World',
    author: 'Aether Community',
    description: 'Destructible chunked voxel volumes with greedy meshing guidelines.',
    source: 'community',
    signatureStatus: 'unsigned',
  },
  {
    id: 'com.aether.pbr-materials',
    name: 'PBR Material Pack',
    version: '1.0.2',
    engine: 'aether-forge',
    minimum_engine_version: '1.0.0',
    runtime: 'wasm',
    capabilities: ['assets.read', 'materials.write'],
    entrypoint: 'pbr_pack.wasm',
    category: 'Rendering',
    author: 'Aether Official',
    description: 'Preset metal, carbon, slate, brushed aluminum, and emissive reactor surface definitions.',
    source: 'official',
    signatureStatus: 'verified',
  },
  {
    id: 'com.aether.dialogue-graph',
    name: 'Dialogue Graph Nodes',
    version: '1.0.0',
    engine: 'aether-forge',
    minimum_engine_version: '1.0.0',
    runtime: 'wasm',
    capabilities: ['scene.read', 'ui.write', 'narrative.read'],
    entrypoint: 'dialogue.wasm',
    category: 'Gameplay',
    author: 'Aether Official',
    description: 'Branching NPC conversation schemas, localization keys, and quest triggers.',
    source: 'official',
    signatureStatus: 'verified',
  },
  {
    id: 'com.aether.audio-reverb',
    name: 'Spatial Reverb Zones',
    version: '1.0.0',
    engine: 'aether-forge',
    minimum_engine_version: '1.0.0',
    runtime: 'wasm',
    capabilities: ['scene.read', 'audio.route'],
    entrypoint: 'reverb_zones.wasm',
    category: 'Audio',
    author: 'Aether Official',
    description: 'Room-size impulse presets and occlusion zones for Web Audio and Rust audio buses.',
    source: 'official',
    signatureStatus: 'verified',
  },
  {
    id: 'com.aether.network-sync',
    name: 'Multiplayer Sync Spec',
    version: '0.5.0',
    engine: 'aether-forge',
    minimum_engine_version: '1.0.0',
    runtime: 'wasm',
    capabilities: ['scene.read', 'network.connect'],
    entrypoint: 'net_sync.wasm',
    category: 'Networking',
    author: 'Aether Labs',
    description: 'Manifest spec for Tokio-based state replication (native crate planned in Milestone 7).',
    source: 'official',
    signatureStatus: 'verified',
  },
  {
    id: 'com.aether.theme-obsidian',
    name: 'Obsidian Cyan Theme',
    version: '1.0.0',
    engine: 'aether-forge',
    minimum_engine_version: '1.0.0',
    runtime: 'wasm',
    capabilities: ['ui.theme'],
    entrypoint: 'theme_tokens.wasm',
    category: 'UI',
    author: 'Aether Official',
    description: 'Official graphite black, electric cyan, and deep violet editor token preset.',
    source: 'official',
    signatureStatus: 'verified',
  },
  {
    id: 'com.aether.analytics-hud',
    name: 'Frame Profiler HUD',
    version: '1.0.0',
    engine: 'aether-forge',
    minimum_engine_version: '1.0.0',
    runtime: 'wasm',
    capabilities: ['profiler.read', 'ui.write'],
    entrypoint: 'profiler_hud.wasm',
    category: 'Tools',
    author: 'Aether Community',
    description: 'Draws lightweight draw-call, triangle, and frame-budget diagnostics.',
    source: 'community',
    signatureStatus: 'unsigned',
  },
];

const SAMPLE_MANIFEST = JSON.stringify(
  {
    id: 'com.studio.custom-helper',
    name: 'Custom Studio Helper',
    version: '1.0.0',
    engine: 'aether-forge',
    minimum_engine_version: '1.0.0',
    runtime: 'wasm',
    capabilities: ['scene.read', 'assets.read'],
    entrypoint: 'plugin.wasm',
    category: 'Tools',
    author: 'Local Developer',
    description: 'Custom sandboxed extension validated against the AETHER FORGE 1.0 manifest schema.',
  },
  null,
  2
);

function validateManifest(raw: string): { manifest?: PluginManifest; error?: string } {
  try {
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== 'object') return { error: 'Manifest must be a JSON object.' };
    if (typeof obj.id !== 'string' || !obj.id.includes('.')) return { error: 'Field "id" must be reverse-DNS (e.g. com.author.plugin).' };
    if (typeof obj.name !== 'string' || !obj.name.trim()) return { error: 'Field "name" is required.' };
    if (typeof obj.version !== 'string' || !obj.version.trim()) return { error: 'Field "version" is required.' };
    if (obj.engine !== 'aether-forge') return { error: 'Field "engine" must equal "aether-forge".' };
    if (obj.runtime !== 'wasm') return { error: 'Security policy requires runtime: "wasm" (no untrusted native Rust plugins).' };
    if (!Array.isArray(obj.capabilities) || obj.capabilities.length === 0) {
      return { error: 'Field "capabilities" must be a non-empty array of permission strings.' };
    }
    if (typeof obj.entrypoint !== 'string' || !obj.entrypoint.endsWith('.wasm')) {
      return { error: 'Field "entrypoint" must point to a .wasm binary.' };
    }
    return {
      manifest: {
        id: obj.id,
        name: obj.name,
        version: obj.version,
        engine: obj.engine,
        minimum_engine_version: String(obj.minimum_engine_version || '1.0.0'),
        runtime: 'wasm',
        capabilities: obj.capabilities.map(String),
        entrypoint: obj.entrypoint,
        category: obj.category || 'Tools',
        author: obj.author || 'Local Developer',
        description: obj.description || 'Custom WASM extension manifest.',
        source: 'local',
        signatureStatus: 'unsigned',
      },
    };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Invalid JSON.' };
  }
}

export const PluginCenterWorkspace: React.FC<PluginCenterWorkspaceProps> = ({
  installed,
  onChangeInstalled,
  onLog,
}) => {
  const [tab, setTab] = useState<'marketplace' | 'installed' | 'manifest' | 'sdk'>('marketplace');
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'official' | 'community'>('all');
  const [customJson, setCustomJson] = useState(SAMPLE_MANIFEST);
  const [customError, setCustomError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);

  const installedIds = useMemo(() => new Set(installed.map((i) => i.manifest.id)), [installed]);

  const filteredCatalog = useMemo(
    () =>
      CATALOG_PLUGINS.filter((p) => {
        if (sourceFilter !== 'all' && p.source !== sourceFilter) return false;
        const q = query.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
        );
      }),
    [query, sourceFilter]
  );

  const installPlugin = (manifest: PluginManifest) => {
    if (installedIds.has(manifest.id)) return;
    const record: InstalledPluginRecord = {
      manifest,
      enabled: true,
      installedAt: new Date().toLocaleDateString(),
    };
    onChangeInstalled([record, ...installed]);
    onLog('success', 'Plugins', `Installed manifest "${manifest.name}" v${manifest.version} (runtime: wasm).`);
  };

  const togglePlugin = (id: string) => {
    onChangeInstalled(installed.map((i) => (i.manifest.id === id ? { ...i, enabled: !i.enabled } : i)));
  };

  const updatePlugin = (id: string) => {
    onChangeInstalled(
      installed.map((i) =>
        i.manifest.id === id && i.manifest.latestVersion
          ? {
              ...i,
              manifest: {
                ...i.manifest,
                version: i.manifest.latestVersion,
                latestVersion: undefined,
              },
            }
          : i
      )
    );
    onLog('info', 'Plugins', `Updated extension manifest ${id} to latest version.`);
  };

  const uninstallPlugin = (id: string) => {
    onChangeInstalled(installed.filter((i) => i.manifest.id !== id));
    onLog('warn', 'Plugins', `Removed extension ${id}.`);
  };

  const exportManifestToWorkspace = async (manifest: PluginManifest) => {
    const slug = manifest.id.split('.').pop() || 'plugin';
    const relPath = `plugins/${slug}/manifest.json`;
    try {
      const res = await fetch('/api/workspace/file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: relPath, content: JSON.stringify(manifest, null, 2) }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setSaveStatus(`Saved to aether-forge/${relPath}`);
      onLog('success', 'Plugins', `Exported manifest to aether-forge/${relPath}`);
      setTimeout(() => setSaveStatus(null), 3000);
    } catch (err: unknown) {
      onLog('error', 'Plugins', err instanceof Error ? err.message : 'Failed to export manifest.');
    }
  };

  const handleInstallCustom = () => {
    const result = validateManifest(customJson);
    if (result.error || !result.manifest) {
      setCustomError(result.error || 'Invalid manifest.');
      return;
    }
    setCustomError(null);
    installPlugin(result.manifest);
    setTab('installed');
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#07090f] overflow-hidden">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 bg-[#0d111a] border-b border-[#1e273a] shrink-0">
        <div>
          <h1 className="font-display text-[15px] font-semibold text-[#eef2f8] flex items-center gap-2">
            <Puzzle className="w-4 h-4 text-cyan-400" />
            AETHER EXTENSIONS — Plugin Center
          </h1>
          <p className="text-[11.5px] text-[#8b98b2]">
            Capability-gated WASM/WASI plugin manifest registry. External extensions never run untrusted native Rust inside the host process.
          </p>
        </div>

        <div className="flex items-center gap-1 p-0.5 bg-[#07090f] border border-[#1e273a] rounded-md">
          {(
            [
              ['marketplace', 'Catalog'],
              ['installed', `Installed (${installed.length})`],
              ['manifest', 'Install JSON'],
              ['sdk', 'SDK & Spec'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-3 py-1 text-[11.5px] font-medium rounded whitespace-nowrap cursor-pointer ${
                tab === id ? 'bg-cyan-500/20 text-cyan-200' : 'text-[#8b98b2] hover:text-[#eef2f8]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {saveStatus && (
        <div className="px-6 py-1.5 bg-cyan-500/10 border-b border-cyan-500/30 text-[11.5px] text-cyan-200">
          {saveStatus}
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto p-6">
        <div className="max-w-[1320px] mx-auto space-y-5">
          {tab === 'marketplace' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px] max-w-md">
                  <Search className="w-3.5 h-3.5 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search extensions..."
                    className="w-full h-9 pl-9 pr-3 text-[12.5px] bg-[#0d111a] border border-[#1e273a] rounded-md text-[#eef2f8]"
                  />
                </div>
                <div className="flex items-center gap-1 p-0.5 bg-[#0d111a] border border-[#1e273a] rounded-md">
                  {(['all', 'official', 'community'] as const).map((src) => (
                    <button
                      key={src}
                      onClick={() => setSourceFilter(src)}
                      className={`px-3 py-1 text-[11.5px] capitalize rounded cursor-pointer ${
                        sourceFilter === src ? 'bg-[#1c263b] text-white' : 'text-[#8b98b2] hover:text-white'
                      }`}
                    >
                      {src}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredCatalog.map((plugin) => {
                  const isInstalled = installedIds.has(plugin.id);
                  return (
                    <div
                      key={plugin.id}
                      className="bg-[#0d111a] border border-[#1e273a] rounded-xl p-4 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-[13.5px] font-semibold text-[#eef2f8]">{plugin.name}</h3>
                            <div className="text-[11px] text-[#8b98b2] font-mono tabular-nums">
                              v{plugin.version} · {plugin.category} · {plugin.runtime}
                            </div>
                          </div>
                          <span className="text-[10.5px] text-cyan-300 shrink-0">
                            {plugin.signatureStatus === 'verified' ? 'Verified' : 'Unsigned'}
                          </span>
                        </div>
                        <p className="text-[12px] text-[#94a3b8] leading-relaxed">{plugin.description}</p>
                        <div className="text-[10.5px] font-mono text-violet-300">
                          {plugin.capabilities.join(' · ')}
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-[#1e273a]">
                        <span className="text-[11px] text-[#64748b]">{plugin.author}</span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => exportManifestToWorkspace(plugin)}
                            title="Save manifest.json to aether-forge/plugins/"
                            className="p-1.5 text-[#8b98b2] hover:text-cyan-300 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            disabled={isInstalled}
                            onClick={() => installPlugin(plugin)}
                            className={`px-3 py-1 text-[11.5px] font-medium rounded cursor-pointer ${
                              isInstalled
                                ? 'bg-[#141c2c] text-emerald-400 border border-emerald-500/30 cursor-default'
                                : 'bg-cyan-500 text-[#041016] hover:bg-cyan-400'
                            }`}
                          >
                            {isInstalled ? 'Installed' : 'Install'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'installed' && (
            <div className="space-y-3">
              {installed.length === 0 ? (
                <div className="p-10 text-center bg-[#0d111a] border border-dashed border-[#1e273a] rounded-xl space-y-2">
                  <p className="text-[13px] text-[#94a3b8]">No extensions installed yet.</p>
                  <button
                    onClick={() => setTab('marketplace')}
                    className="px-3 py-1.5 text-[12px] bg-cyan-500 text-[#041016] rounded-md font-medium cursor-pointer"
                  >
                    Browse Catalog
                  </button>
                </div>
              ) : (
                installed.map(({ manifest, enabled, installedAt }) => (
                  <div
                    key={manifest.id}
                    className="bg-[#0d111a] border border-[#1e273a] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[13.5px] font-semibold text-[#eef2f8]">{manifest.name}</span>
                        <span className="text-[11px] font-mono text-[#8b98b2]">v{manifest.version}</span>
                        <span className={`text-[11px] ${enabled ? 'text-emerald-400' : 'text-[#64748b]'}`}>
                          {enabled ? 'Enabled' : 'Disabled'}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-[#64748b]">
                        {manifest.id} · {manifest.entrypoint} · Installed {installedAt}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10.5px] font-mono text-violet-300">
                        <Shield className="w-3 h-3" />
                        {manifest.capabilities.join(' · ')}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {manifest.latestVersion && (
                        <button
                          onClick={() => updatePlugin(manifest.id)}
                          className="flex items-center gap-1 px-2.5 py-1 text-[11.5px] bg-sky-500/15 text-sky-300 border border-sky-500/35 rounded cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Update to {manifest.latestVersion}
                        </button>
                      )}
                      <button
                        onClick={() => exportManifestToWorkspace(manifest)}
                        className="px-2.5 py-1 text-[11.5px] bg-[#141c2c] text-[#cbd5e1] border border-[#2b3854] rounded cursor-pointer"
                      >
                        Write JSON
                      </button>
                      <button
                        onClick={() => togglePlugin(manifest.id)}
                        className="px-2.5 py-1 text-[11.5px] bg-[#141c2c] hover:bg-[#1e293b] text-cyan-300 border border-[#2b3854] rounded cursor-pointer"
                      >
                        {enabled ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        onClick={() => uninstallPlugin(manifest.id)}
                        title="Uninstall Plugin"
                        className="p-1.5 text-[#64748b] hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'manifest' && (
            <div className="bg-[#0d111a] border border-[#1e273a] rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#eef2f8]">
                <FileJson className="w-4 h-4 text-cyan-400" />
                Validate & Install Custom Plugin Manifest (JSON)
              </div>
              <p className="text-[12px] text-[#8b98b2]">
                Enforces reverse-DNS ID, <code className="text-cyan-300">engine: "aether-forge"</code>,{' '}
                <code className="text-cyan-300">runtime: "wasm"</code>, explicit capability permissions, and a{' '}
                <code className="text-cyan-300">.wasm</code> entrypoint.
              </p>
              <textarea
                value={customJson}
                onChange={(e) => setCustomJson(e.target.value)}
                rows={14}
                className="w-full p-3 bg-[#07090f] border border-[#2b3854] rounded-md font-mono text-[12px] text-cyan-100 outline-none"
              />
              {customError && <p className="text-[12px] text-rose-400">{customError}</p>}
              <div className="flex justify-end">
                <button
                  onClick={handleInstallCustom}
                  className="flex items-center gap-1.5 px-4 py-2 text-[12px] font-semibold bg-cyan-500 text-[#041016] hover:bg-cyan-400 rounded-md cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Validate & Install Manifest
                </button>
              </div>
            </div>
          )}

          {tab === 'sdk' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-[#0d111a] border border-[#1e273a] rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#eef2f8]">
                  <Code2 className="w-4 h-4 text-violet-400" />
                  Plugin Runtime Architecture (af_plugins)
                </div>
                <p className="text-[12.5px] text-[#94a3b8] leading-relaxed">
                  The Rust crate <code className="text-cyan-300">aether-forge/crates/af_plugins</code> defines{' '}
                  <code className="text-cyan-300">PluginManifest</code>, version compatibility checks, and capability-gated permission checks. External plugins compile to WebAssembly (WASI) so untrusted binaries never run directly inside the engine host process.
                </p>
                <pre className="p-3 bg-[#07090f] border border-[#1e273a] rounded text-[11px] font-mono text-cyan-200 overflow-x-auto">
{`// Check capability before invoking host API
pub fn authorize(manifest: &PluginManifest, cap: &str) -> Result<(), PluginError> {
    if manifest.runtime != "wasm" {
        return Err(PluginError::UnsupportedRuntime(manifest.runtime.clone()));
    }
    if manifest.capabilities.iter().any(|c| c == cap) {
        Ok(())
    } else {
        Err(PluginError::MissingCapability(cap.to_string()))
    }
}`}
                </pre>
              </div>

              <div className="bg-[#0d111a] border border-[#1e273a] rounded-xl p-5 space-y-3">
                <h3 className="text-[13.5px] font-semibold text-[#eef2f8]">Runtime Honesty Note</h3>
                <ul className="space-y-2 text-[12px] text-[#94a3b8] leading-relaxed">
                  <li>• <strong className="text-[#eef2f8]">Implemented now:</strong> Manifest validation, capability inspection, install/enable/update/uninstall state, and saving real <code className="text-cyan-300">manifest.json</code> files to <code className="text-cyan-300">aether-forge/plugins/</code>.</li>
                  <li>• <strong className="text-[#eef2f8]">In Rust Workspace:</strong> <code className="text-cyan-300">af_plugins</code> crate with schema deserialization, compatibility checks, and unit tests.</li>
                  <li>• <strong className="text-[#eef2f8]">Planned:</strong> Live Wasmtime/WASI sandbox execution host and remote signed marketplace backend.</li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
