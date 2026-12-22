import React, { useState } from 'react';
import { Camera, Check, Copy, Download, FileJson, Package, Terminal } from 'lucide-react';
import type { EngineSceneData } from '../types/engine';

interface PublishWorkspaceProps {
  sceneData: EngineSceneData;
  onExportSceneJson: () => void;
  onCapturePng: () => void;
  onLog: (level: 'info' | 'success' | 'warn', source: string, msg: string) => void;
}

const TARGETS = [
  { id: 'linux', label: 'Linux (x86_64)', triple: 'x86_64-unknown-linux-gnu', backend: 'Vulkan' },
  { id: 'windows', label: 'Windows (64-bit x64)', triple: 'x86_64-pc-windows-msvc', backend: 'DirectX 12 / Vulkan' },
  { id: 'windows32', label: 'Windows (32-bit x86)', triple: 'i686-pc-windows-msvc', backend: 'DirectX 11 / Vulkan' },
  { id: 'macos', label: 'macOS (Apple Silicon)', triple: 'aarch64-apple-darwin', backend: 'Metal' },
  { id: 'wasm', label: 'WebAssembly / WebGPU', triple: 'wasm32-unknown-unknown', backend: 'WebGPU' },
  { id: 'android', label: 'Android (ARM64)', triple: 'aarch64-linux-android', backend: 'Vulkan' },
  { id: 'ios', label: 'iOS (ARM64)', triple: 'aarch64-apple-ios', backend: 'Metal' },
];

const LINUX_INSTALLER_SCRIPTS = [
  {
    file: 'install-aether-forge.sh',
    title: 'Linux Desktop & CLI Installer',
    desc: 'Installs ~/.local or /opt, creates aether-forge launcher, .desktop entry, MIME icon & optional systemd service.',
  },
  {
    file: 'build-deb.sh',
    title: 'Debian / Ubuntu (.deb) Builder',
    desc: 'Packages AETHER FORGE into dist-linux/aether-forge_1.0.0_amd64.deb via dpkg-deb.',
  },
  {
    file: 'build-appimage.sh',
    title: 'Portable AppImage Builder',
    desc: 'Stages AppDir + AppRun + desktop metadata for portable cross-distro AppImage builds.',
  },
  {
    file: 'uninstall-aether-forge.sh',
    title: 'Clean Linux Uninstaller',
    desc: 'Cleanly removes binaries, systemd user service, .desktop entry, and MIME registration.',
  },
];

const WINDOWS_INSTALLER_SCRIPTS = [
  {
    file: 'install-aether-forge.ps1',
    title: 'Windows 32/64 Desktop Installer',
    desc: 'Installs x64/x86 desktop app mode (Edge/Chrome --app), Start Menu & Desktop icons, PATH & .aether files.',
  },
  {
    file: 'install-windows.bat',
    title: 'One-Click Batch Wrapper (.bat)',
    desc: 'Auto-detects 32-bit vs 64-bit Windows and launches the desktop installer on double-click.',
  },
  {
    file: 'build-windows-package.ps1',
    title: 'Win32 & Win64 ZIP / EXE Builder',
    desc: 'Stages portable x86 & x64 desktop ZIPs and invokes Inno Setup when available.',
  },
  {
    file: 'aether-forge.iss',
    title: 'Inno Setup Installer Spec (.iss)',
    desc: 'Compiles AetherForge-Desktop-Setup-1.0.0-win-x64.exe or win-x86.exe wizard.',
  },
  {
    file: 'uninstall-aether-forge.ps1',
    title: 'Clean Windows Uninstaller',
    desc: 'Cleanly removes AppData / Program Files install, Desktop/Start Menu shortcuts & registry keys.',
  },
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
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const selectedTarget = TARGETS.find((t) => t.id === target) ?? TARGETS[0];

  const copyCommand = async (key: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(key);
      setTimeout(() => setCopiedCmd(null), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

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
              Export portable scene JSON, live viewport captures, Linux desktop installers (.sh / .deb / AppImage), and Cargo build manifests.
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

        {/* Linux Installer Suite Section */}
        <div className="rounded-lg border border-[#22304a] bg-[#0e1420] overflow-hidden">
          <div className="px-4 py-3 bg-[#131b2b] border-b border-[#22304a] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-cyan-400" />
              <h2 className="text-[13.5px] font-semibold text-[#eef2f8]">
                Linux Native Installer Edition (.sh / .deb / AppImage)
              </h2>
            </div>
            <span className="text-[11px] font-mono text-cyan-300">
              installers/linux/ · Ubuntu / Debian / Fedora / Arch
            </span>
          </div>

          <div className="p-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded border border-[#202c42] bg-[#090d14] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-semibold text-[#d6e2f0]">One-Step Linux Install</span>
                  <button
                    onClick={() => copyCommand('install', 'chmod +x installers/linux/install-aether-forge.sh && ./installers/linux/install-aether-forge.sh')}
                    className="flex items-center gap-1 px-2 py-0.5 text-[10.5px] rounded bg-[#182235] hover:bg-[#22304a] text-[#cbd5e1] cursor-pointer"
                  >
                    {copiedCmd === 'install' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    {copiedCmd === 'install' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="text-[11px] font-mono text-emerald-300 overflow-x-auto">
                  {`# User install (~/.local/bin/aether-forge)\nnpm run install:linux\n# System install (/opt/aether-forge):\nsudo ./installers/linux/install-aether-forge.sh --system`}
                </pre>
              </div>

              <div className="rounded border border-[#202c42] bg-[#090d14] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-semibold text-[#d6e2f0]">Build .deb / AppImage Packages</span>
                  <button
                    onClick={() => copyCommand('deb', 'npm run package:deb && sudo apt install -y ./dist-linux/aether-forge_1.0.0_amd64.deb')}
                    className="flex items-center gap-1 px-2 py-0.5 text-[10.5px] rounded bg-[#182235] hover:bg-[#22304a] text-[#cbd5e1] cursor-pointer"
                  >
                    {copiedCmd === 'deb' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    {copiedCmd === 'deb' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="text-[11px] font-mono text-cyan-300 overflow-x-auto">
                  {`# Debian / Ubuntu .deb package\nnpm run package:deb\n# Portable Linux AppImage staging\nnpm run package:appimage`}
                </pre>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {LINUX_INSTALLER_SCRIPTS.map((script) => (
                <div
                  key={script.file}
                  className="p-3 rounded border border-[#1f293d] bg-[#111724] flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <div className="text-[12px] font-semibold text-[#e6edf3]">{script.title}</div>
                    <div className="text-[10.5px] font-mono text-cyan-300 mt-0.5">{script.file}</div>
                    <p className="text-[11px] text-[#8b98b2] mt-1 leading-relaxed">{script.desc}</p>
                  </div>
                  <a
                    href={`/api/installers/linux/${script.file}`}
                    download={script.file}
                    onClick={() => onLog('info', 'Publish', `Downloading Linux script: ${script.file}`)}
                    className="flex items-center justify-center gap-1.5 h-8 text-[11px] font-semibold rounded bg-[#1a263b] hover:bg-[#253654] text-[#e2e8f0] border border-[#2d3e5e]"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-400" />
                    Download
                  </a>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Windows 32-bit & 64-bit Desktop Installer Suite */}
        <div className="rounded-lg border border-[#22304a] bg-[#0e1420] overflow-hidden">
          <div className="px-4 py-3 bg-[#131b2b] border-b border-[#22304a] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-sky-400" />
              <h2 className="text-[13.5px] font-semibold text-[#eef2f8]">
                Windows Desktop Installer Edition (32-bit x86 &amp; 64-bit x64)
              </h2>
            </div>
            <span className="text-[11px] font-mono text-sky-300">
              installers/windows/ · Windows 10 / 11 (x86 &amp; x64)
            </span>
          </div>

          <div className="p-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded border border-[#202c42] bg-[#090d14] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-semibold text-[#d6e2f0]">Install Windows 64-bit (x64) &amp; 32-bit (x86)</span>
                  <button
                    onClick={() =>
                      copyCommand(
                        'win-install',
                        'powershell -ExecutionPolicy Bypass -File .\\installers\\windows\\install-aether-forge.ps1 -Arch auto'
                      )
                    }
                    className="flex items-center gap-1 px-2 py-0.5 text-[10.5px] rounded bg-[#182235] hover:bg-[#22304a] text-[#cbd5e1] cursor-pointer"
                  >
                    {copiedCmd === 'win-install' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    {copiedCmd === 'win-install' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="text-[11px] font-mono text-emerald-300 overflow-x-auto">
                  {`# Windows 64-bit Desktop\npowershell -ExecutionPolicy Bypass -File .\\installers\\windows\\install-aether-forge.ps1 -Arch x64\n# Windows 32-bit (x86) Desktop\npowershell -ExecutionPolicy Bypass -File .\\installers\\windows\\install-aether-forge.ps1 -Arch x86`}
                </pre>
              </div>

              <div className="rounded border border-[#202c42] bg-[#090d14] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-semibold text-[#d6e2f0]">Package Portable ZIPs &amp; Setup .exe</span>
                  <button
                    onClick={() =>
                      copyCommand(
                        'win-pkg',
                        'powershell -ExecutionPolicy Bypass -File .\\installers\\windows\\build-windows-package.ps1 -Arch both'
                      )
                    }
                    className="flex items-center gap-1 px-2 py-0.5 text-[10.5px] rounded bg-[#182235] hover:bg-[#22304a] text-[#cbd5e1] cursor-pointer"
                  >
                    {copiedCmd === 'win-pkg' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    {copiedCmd === 'win-pkg' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="text-[11px] font-mono text-sky-300 overflow-x-auto">
                  {`# Build both 32-bit (win-x86) & 64-bit (win-x64) desktop ZIPs\npowershell -ExecutionPolicy Bypass -File .\\installers\\windows\\build-windows-package.ps1 -Arch both\n# Compile Inno Setup .exe wizard\niscc /DArch=x64 installers\\windows\\aether-forge.iss\niscc /DArch=x86 installers\\windows\\aether-forge.iss`}
                </pre>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {WINDOWS_INSTALLER_SCRIPTS.map((script) => (
                <div
                  key={script.file}
                  className="p-3 rounded border border-[#1f293d] bg-[#111724] flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <div className="text-[12px] font-semibold text-[#e6edf3]">{script.title}</div>
                    <div className="text-[10.5px] font-mono text-sky-300 mt-0.5 break-all">{script.file}</div>
                    <p className="text-[11px] text-[#8b98b2] mt-1 leading-relaxed">{script.desc}</p>
                  </div>
                  <a
                    href={`/api/installers/windows/${script.file}`}
                    download={script.file}
                    onClick={() => onLog('info', 'Publish', `Downloading Windows script: ${script.file}`)}
                    className="flex items-center justify-center gap-1.5 h-8 text-[11px] font-semibold rounded bg-[#1a263b] hover:bg-[#253654] text-[#e2e8f0] border border-[#2d3e5e]"
                  >
                    <Download className="w-3.5 h-3.5 text-sky-400" />
                    Download
                  </a>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
