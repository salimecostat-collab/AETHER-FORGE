import React, { useState } from 'react';
import { Camera, Download, FileJson, Package } from 'lucide-react';
import type { EngineSceneData } from '../types/engine';

interface PublishWorkspaceProps {
  sceneData: EngineSceneData;
  onExportSceneJson: () => void;
  onCapturePng: () => void;
  onLog: (level: 'info' | 'success' | 'warn', source: string, msg: string) => void;
}

const TARGETS = [
  { id: 'linux', label: 'Linux (x86_64)', triple: 'x86_64-unknown-linux-gnu', backend: 'Vulkan' },
  { id: 'windows', label: 'Windows (x64)', triple: 'x86_64-pc-windows-msvc', backend: 'DirectX 12 / Vulkan' },
  { id: 'macos', label: 'macOS (Apple Silicon)', triple: 'aarch64-apple-darwin', backend: 'Metal' },
  { id: 'wasm', label: 'WebAssembly / WebGPU', triple: 'wasm32-unknown-unknown', backend: 'WebGPU' },
  { id: 'android', label: 'Android (ARM64)', triple: 'aarch64-linux-android', backend: 'Vulkan' },
  { id: 'ios', label: 'iOS (ARM64)', triple: 'aarch64-apple-ios', backend: 'Metal' },
];

export const PublishWorkspace: React.FC<PublishWorkspaceProps> = ({
  sceneData,
  onExportSceneJson,
  onCapturePng,
  onLog,
}) => {
  const [target, setTarget] = useState('linux');
  const [profile, setProfile] = useState<'debug' | 'release' | 'distribution'>('release');
  const [appTitle, setAppTitle] = useState(sceneData.name || 'Aether Project');
  const [appVersion, setAppVersion] = useState('0.1.0');

  const selectedTarget = TARGETS.find((t) => t.id === target) ?? TARGETS[0];

  const downloadBuildManifest = () => {
    const manifest = {
      name: appTitle,
      version: appVersion,
      scene: sceneData.name,
      target: selectedTarget.triple,
      graphicsBackend: selectedTarget.backend,
      profile,
      command:
        profile === 'debug'
          ? `cargo build -p aether_forge_editor --target ${selectedTarget.triple}`
          : `cargo build -p aether_forge_editor --release --target ${selectedTarget.triple}`,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aether-build-${selectedTarget.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onLog('success', 'Publish', `Exported build manifest for ${selectedTarget.label}`);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0b0e14] p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#222a3a] pb-4">
          <div>
            <h1 className="text-[22px] font-semibold text-[#e6edf3]">Publishing Studio</h1>
            <p className="text-[13px] text-[#8b949e] mt-1">
              Export portable scene JSON, live viewport captures, and Cargo build target manifests. Native binary compilation runs locally via Rust toolchain.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onCapturePng}
              className="flex items-center gap-1.5 px-3 py-2 text-[12px] font-medium bg-[#181f2c] hover:bg-[#232d40] text-[#e2e8f0] border border-[#283244] rounded cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              Capture Viewport PNG
            </button>
            <button
              onClick={onExportSceneJson}
              className="flex items-center gap-1.5 px-3 py-2 text-[12px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded cursor-pointer"
            >
              <FileJson className="w-3.5 h-3.5" />
              Export scene.json
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Targets */}
          <div className="md:col-span-2 space-y-3">
            <h2 className="text-[13px] font-semibold text-[#d6deea]">Target Platform</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {TARGETS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTarget(t.id)}
                  className={`p-3.5 rounded border text-left transition-colors cursor-pointer ${
                    target === t.id
                      ? 'bg-[#162229] border-emerald-500/50 text-white'
                      : 'bg-[#121722] border-[#222a3a] hover:border-[#334155] text-[#cbd5e1]'
                  }`}
                >
                  <div className="text-[13px] font-semibold">{t.label}</div>
                  <div className="text-[11px] font-mono text-[#7c8aa0] mt-1">{t.triple}</div>
                  <div className="text-[11px] text-[#9aa5b6] mt-0.5">Backend: {t.backend}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Profile */}
          <div className="space-y-4 bg-[#111620] border border-[#222a3a] rounded-lg p-4 h-fit">
            <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-[#d6deea]">
              <Package className="w-4 h-4 text-amber-400" />
              Build Profile
            </h2>
            <label className="block space-y-1 text-[12px]">
              <span className="text-[#9aa5b6]">Application Title</span>
              <input
                value={appTitle}
                onChange={(e) => setAppTitle(e.target.value)}
                className="w-full h-8 px-2.5 bg-[#0b0e14] border border-[#283244] rounded text-[#e6edf3] outline-none"
              />
            </label>
            <label className="block space-y-1 text-[12px]">
              <span className="text-[#9aa5b6]">Version</span>
              <input
                value={appVersion}
                onChange={(e) => setAppVersion(e.target.value)}
                className="w-full h-8 px-2.5 font-mono bg-[#0b0e14] border border-[#283244] rounded text-[#e6edf3] outline-none"
              />
            </label>
            <div className="space-y-1">
              <span className="text-[12px] text-[#9aa5b6]">Optimization Profile</span>
              <div className="grid grid-cols-3 gap-1">
                {(['debug', 'release', 'distribution'] as const).map((p) => (
                  <button
                    key={p}
                    onClick={() => setProfile(p)}
                    className={`py-1.5 text-[11px] rounded capitalize border cursor-pointer ${
                      profile === p
                        ? 'bg-[#223047] border-emerald-500/45 text-white'
                        : 'bg-[#0b0e14] border-[#222a3a] text-[#8b949e]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-2.5 rounded bg-[#0a0d13] border border-[#222a3a] font-mono text-[11px] text-emerald-300 break-all">
              cargo build -p aether_forge_editor {profile !== 'debug' ? '--release ' : ''}--target {selectedTarget.triple}
            </div>

            <button
              onClick={downloadBuildManifest}
              className="w-full flex items-center justify-center gap-1.5 h-9 text-[12px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download Build Manifest
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
