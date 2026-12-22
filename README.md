<div align="center">

<img src="src/assets/images/aether_forge_banner_1797966330212.jpg" alt="AETHER FORGE Hero Banner" width="100%" />

<br /><br />

<img src="src/assets/images/aether_forge_logo_1797966328375.jpg" alt="AETHER FORGE Official Logo" width="128" height="128" />

# AETHER FORGE

### *"Forge Worlds Beyond Limits — Build the World. Shape the Future."*

**The Next-Generation AI-Native 3D & 2D Game Engine Ecosystem**  
`Real-Time ACES PBR` · `CubeCamera PMREM IBL` · `Planar Reflections` · `Live GLSL/WGSL Compiler` · `22-Agent Orchestrator` · `Full MCP Server (HTTP & Stdio)` · `Rust & WASM Core`

**Developed by Slimani Salim**

</div>

---

## Why AETHER FORGE?

Most game engines force you to juggle half a dozen disconnected tools—writing raw shaders in one window, sculpting terrain in another, fighting asset pipelines, and stitching logic manually.

**AETHER FORGE collapses the entire AAA production pipeline into one cohesive, real-time, Rust-powered forge.** From a gleaming fusion reactor bay with mirror-polished steel reflections and volumetric god rays to sweeping alpine mountain ranges with wet-shore GGX water and frosted pines—every pixel, shader node, blueprint graph, and AI orchestrator command runs live before your eyes.

Whether you are prototyping an atmospheric sci-fi thriller, sculpting an expansive open world, or compiling visual logic directly to native Rust crates, AETHER FORGE gives creators speed, visual brilliance, and full architectural transparency.

---

## Signature Rendering & Graphics Pipeline

AETHER FORGE delivers studio-grade real-time WebGL2 / wgpu-inspired visuals engineered for crisp material separation, physical lighting accuracy, and cinematic atmosphere:

- **ACES Filmic Tone Mapping + Custom LUT Color Grading**: Instant switching across calibrated looks (`UE5 Lumen`, `Teal & Amber`, `Alpine Gold`, `Aether Filmic`, and `Cinema Noir`).
- **Real-Time IBL Reflection Probe (`CubeCamera` + `PMREMGenerator`)**: Captures live surrounding geometry and atmospheric sky gradients directly onto anisotropic titanium, chrome hydraulic pistons, and iridescent containment glass—with one-click **Re-Bake IBL Probe**.
- **Hardware Planar Deck Reflections (`Reflector`)**: Mirror-polished steel floor aprons reflecting glowing plasma cores, volumetric light shafts, and sci-fi beacons in real time.
- **Cinematic Post-Processing Stack**: Hardware `OutlinePass` crisp selection silhouettes, thresholded HDR `UnrealBloomPass`, **Contrast Adaptive Sharpening (CAS)**, **Anamorphic Highlight Halation**, peripheral chromatic fringe, and film grain.
- **Procedural World Forge & Custom Shaders**:
  - Multi-octave **FBM Hydraulic Erosion Terrain** with baked concavity ambient occlusion and a custom `onBeforeCompile` wet-shore roughness & snow glint shader.
  - **Depth-Aware GGX Water Shader**: Beer-Lambert optical absorption, subsurface scattering (`SSS`), animated shoreline lapping foam, and seamless far-horizon mountain silhouettes.
  - **Rayleigh / Mie Atmospheric Sky Dome**: Dual-layer cirrus wisps and self-shadowed volumetric cumulus clouds driven dynamically by sun elevation and azimuth.
- **6 Pro Viewport Render Buffers**: `Lit PBR + GI`, `Lighting Only`, `Metallic / Specular`, `Clay AO`, `World Normals`, and `Wireframe`—paired with one-click **Turntable Showcase Orbit**.

---

## All 12 Integrated Production Studios

| Studio | Core Capabilities |
| :--- | :--- |
| **1. Project Dashboard** | Full project lifecycle management, one-click production workflows, scenario launcher, health telemetry, and engine architecture directory. |
| **2. 3D / 2D Viewport Editor** | Dual 3D & 2D spatial viewport, Q/W/E/R gizmos, World/Local snapping, real-time Post FX drawer, camera bookmarks, and `.glb`/`.gltf`/`.obj` import. |
| **3. World Forge** | Real-time terrain biomes (`Alpine`, `Canyon`, `Tundra`, `Archipelago`), erosion passes, water level, snowline, weather effects, and instanced foliage. |
| **4. Material Lab** | Visual node shader graph compiling live **GLSL** and **WGSL** shaders (`Galaxy Spiral`, `Aurora Borealis`, `Plasma Reactor`, `Hexagonal Grid`, `Iridescent Alloy`). |
| **5. Game Logic Blueprints** | Node-based event and gameplay logic (`On Tick`, `Key Input`, `Apply Impulse`, `Rotate Entity`) compiling directly to clean **Rust** source code. |
| **6. Audio Studio** | Native Web Audio API multi-bus mixer, live FFT spectrum visualizer, reverb resonance controls, and procedural sound event triggers. |
| **7. HUD Studio** | Responsive Desktop 16:9 / Mobile interface designer with health bars, crosshairs, quest trackers, minimaps, and JSON layout export. |
| **8. Aether Core AI Studio** | **22-Agent Orchestration Matrix** generating schema-validated scene proposals, material edits, and world actions with explicit approval gates and undo/redo safety. |
| **9. Plugin Center (WASM)** | Sandboxed extension marketplace enforcing strict capability permissions (`scene.read`, `scene.write`, `terrain.generate`) and version compatibility checks. |
| **10. Rust Core Workspace** | In-browser code editor synced directly with the native Rust Cargo workspace crates on disk under `aether-forge/`. |
| **11. Performance Lab & QA** | Live FPS & frame-time graphs, draw call & memory diagnostics, automated scene validators, and live feature status matrix. |
| **12. Publish Center** | Checksummed versioned `.aether` project exports, `scene.json` serialization, PNG viewport capture, and build manifest history. |

---

## Ready-Made Workflows & Playable Scenarios

Launch complete production-ready environments in a single click directly from the Dashboard or in-editor Scenarios menu:

- **Core Facility (Sci-Fi Reactor Bay)** — Brushed titanium containment pylons, curved plasma coolant conduits, iridescent magnetic torus, beveled scout mech hero, cryo chamber, and mirror hangar floor.
- **Alpine Valley Expedition** — Snow-capped mountain valley, dynamic freshwater basin, frosted conifer forest, boulders, grass tufts, horizon ridges, and snow/mist atmosphere controls.
- **Tactical Night Recon / Dusk Horizon / Neutral Studio Showcase** — Precision lighting rigs calibrated for look-dev, product turntables, and real-time cinematics.

---

## Model Context Protocol (MCP) & Multi-CLI Integration

**AETHER FORGE** ships with a dual-transport **Model Context Protocol (MCP)** server powered by `@modelcontextprotocol/sdk` (`Streamable HTTP` + `Stdio`), enabling external AI coding agents and terminal CLIs to inspect the live 3D scene, spawn PBR entities, switch atmosphere lighting, configure procedural terrain, and read/write Rust crates inside `aether-forge/` in real time.

### Supported Clients & Transports

| Client / Platform | Transport | Configuration |
| :--- | :--- | :--- |
| **Codex CLI** | Stdio / Streamable HTTP | `codex mcp add aether-forge -- npx tsx mcp/stdio-server.ts` or `~/.codex/config.toml` |
| **Claude Code & Desktop** | Stdio / HTTP / `.mcp.json` | `claude mcp add aether-forge -- npx tsx mcp/stdio-server.ts` or root `.mcp.json` |
| **Antigravity & Gemini CLI** | Streamable HTTP / Stdio | `~/.gemini/antigravity/mcp_config.json` (`serverUrl`: `/api/mcp`) or `~/.gemini/settings.json` |
| **OpenCode** | Local Stdio / Remote HTTP | `opencode.json` (`mcp.aether-forge`) |
| **OpenRouter** | Server-Side Tool Calling | `POST /api/ai/openrouter` (Claude 3.7 Sonnet, GPT-4.1, Gemini 2.5 Pro, DeepSeek V3, Qwen 2.5 Coder) |
| **Cursor, Windsurf, Cline, Zed** | Universal `mcpServers` JSON | Copy ready-to-use JSON or HTTP URL directly from **AI Studio → MCP & CLI Hub** |

### Exposed MCP Tools (10) & Resources (2)

- **Scene & Viewport**: `aether_get_scene`, `aether_spawn_object`, `aether_set_lighting`, `aether_generate_terrain`, `aether_update_material`
- **Rust Workspace**: `aether_list_workspace_files`, `aether_read_rust_file`, `aether_write_rust_file` (strictly confined inside `aether-forge/`)
- **Engine Diagnostics**: `aether_list_capabilities`, `aether_export_scene_bundle`
- **MCP Resources**: `aether://scene/active` (live scene snapshot) · `aether://architecture/crates` (Rust crate manifest)

### Quick MCP CLI Setup

```bash
# 1. Start the engine server & Streamable HTTP MCP endpoint (/api/mcp)
npm run dev

# 2. Or launch the standalone Stdio MCP bridge directly
npm run mcp:stdio

# 3. Project root auto-discovery (.mcp.json is included)
# Optional environment variables in .env / Secrets:
#   OPENROUTER_API_KEY=...   (enables OpenRouter multi-model MCP tool calling)
#   AETHER_MCP_TOKEN=...     (enforces Bearer authentication for external HTTP MCP clients)
```

---

## Linux Native Installer & Packaging (`.sh` / `.deb` / `AppImage`)

AETHER FORGE includes a complete Linux installation suite under `installers/linux/` supporting Ubuntu, Debian, Mint, Pop!_OS, Fedora, Arch, and any systemd/XDG desktop distribution:

```bash
# User-space installation (~/.local/share/aether-forge + ~/.local/bin/aether-forge, no sudo)
npm run install:linux

# System-wide installation (/opt/aether-forge + /usr/local/bin/aether-forge)
sudo bash installers/linux/install-aether-forge.sh --system

# Enable background systemd user service (optional)
bash installers/linux/install-aether-forge.sh --systemd

# Build an installable Debian/Ubuntu .deb package
npm run package:deb
sudo apt install -y ./dist-linux/aether-forge_1.0.0_amd64.deb

# Build portable AppImage stage (requires appimagetool for final .AppImage)
npm run package:appimage

# Uninstall cleanly
bash installers/linux/uninstall-aether-forge.sh
```

Once installed, launch from your desktop application menu (**Aether Forge**) or terminal (`aether-forge` / `aether-forge --mcp-stdio`). You can also download every Linux installer script directly inside **Publishing Studio** (`Publish` tab).

---

## Windows Desktop Installer Edition (`32-bit x86` & `64-bit x64`)

AETHER FORGE includes a full Windows Desktop installer suite under `installers/windows/` supporting both **Windows 64-bit (`x64`)** and **Windows 32-bit (`x86`)**, with native Edge/Chrome `--app` desktop window mode, Start Menu & Desktop shortcuts, `.aether` file association, and MCP CLI commands (`aether-forge --mcp-stdio`):

```powershell
# Double-click one-step installer (auto-detects 32-bit vs 64-bit):
.\installers\windows\install-windows.bat

# Or install via PowerShell for 64-bit (x64) or 32-bit (x86):
powershell -ExecutionPolicy Bypass -File .\installers\windows\install-aether-forge.ps1 -Arch x64
powershell -ExecutionPolicy Bypass -File .\installers\windows\install-aether-forge.ps1 -Arch x86

# Build portable Win32 & Win64 ZIPs + optional Inno Setup .exe wizard:
powershell -ExecutionPolicy Bypass -File .\installers\windows\build-windows-package.ps1 -Arch both

# Build standalone Inno Setup installers (requires Inno Setup 6):
iscc /DArch=x64 installers\windows\aether-forge.iss
iscc /DArch=x86 installers\windows\aether-forge.iss

# Cleanly uninstall Windows Desktop edition:
powershell -ExecutionPolicy Bypass -File .\installers\windows\uninstall-aether-forge.ps1
```

---

## Automated GitHub Desktop Releases (CI/CD)

The repository includes `.github/workflows/desktop-releases.yml` so pushing a release tag (e.g., `v1.0.0`) or triggering **Actions → AETHER FORGE Desktop Releases → Run workflow** on GitHub automatically compiles and attaches all desktop packages to **GitHub Releases**:

- **Linux (`ubuntu-latest`)**: `aether-forge_1.0.0_amd64.deb` + `AetherForge-Desktop-linux-x64.tar.gz`
- **Windows 64-bit (`x64`)**: `AetherForge-Desktop-1.0.0-win-x64.zip` + `AetherForge-Desktop-Setup-1.0.0-win-x64.exe`
- **Windows 32-bit (`x86`)**: `AetherForge-Desktop-1.0.0-win-x86.zip` + `AetherForge-Desktop-Setup-1.0.0-win-x86.exe`

---

## Architecture & Repository Layout

```text
├── .github/
│   └── workflows/
│       └── desktop-releases.yml        # Automated GitHub Releases for Linux (.deb) & Windows 32/64 (.zip/.exe)
├── installers/
│   ├── linux/
│   │   ├── install-aether-forge.sh     # Full Linux installer (.desktop, icon, MIME, systemd user unit)
│   │   ├── build-deb.sh                # Debian/Ubuntu .deb package builder
│   │   ├── build-appimage.sh           # Portable Linux AppImage packager
│   │   └── uninstall-aether-forge.sh   # Clean user/system uninstaller
│   └── windows/
│       ├── install-aether-forge.ps1    # Native Windows 32/64 Desktop installer (shortcuts, App mode, .aether MIME)
│       ├── install-windows.bat         # One-click auto-arch Windows installer launcher
│       ├── build-windows-package.ps1   # Win32 (x86) & Win64 (x64) ZIP / EXE packager
│       ├── aether-forge.iss            # Inno Setup wizard specification (x64 & x86)
│       └── uninstall-aether-forge.ps1  # Clean Windows Desktop uninstaller
├── mcp/
│   ├── aetherMcpTools.ts               # Shared MCP server factory, 10 Zod-validated engine tools, 2 resources & OpenRouter schema
│   └── stdio-server.ts                 # Standalone Stdio MCP bridge for Codex, Claude, Antigravity, Gemini CLI & OpenCode
├── src/
│   ├── engine/
│   │   ├── atmosphereShaders.ts        # Rayleigh/Mie sky dome, GGX+SSS water, wet-shore PBR hook, Deck PBR maps, CAS + Halation LUT
│   │   ├── proceduralBuilders.ts       # Sculpted PBR hero assets (reactor, mech, cryo, crystal), horizon mountains & FBM terrain
│   │   ├── presets.ts                  # Default Core Facility & Alpine Valley scenes + material shader presets
│   │   ├── productionWorkflows.ts      # One-click production pipelines & playable scenarios
│   │   ├── shaderCompiler.ts           # Visual node graph -> live GLSL & WGSL compiler
│   │   ├── projectFormat.ts            # Versioned .aether manifest schema & integrity checksums
│   │   └── i18n.ts                     # Multi-language localization (EN / FR / AR RTL)
│   ├── components/
│   │   ├── Viewport3D.tsx              # WebGL2 HDR composer, CubeCamera PMREM IBL, Planar Reflector, OutlinePass, gizmos
│   │   ├── DashboardWorkspace.tsx      # Brand hub, workflows, scenarios, and engine architecture showcase
│   │   ├── McpCliHubPanel.tsx          # Interactive MCP & CLI Hub + live JSON-RPC tool tester
│   │   ├── PublishWorkspace.tsx        # Build manifests, Linux (.sh/.deb/AppImage) & Windows (32/64) downloads
│   │   └── ...                         # Specialized workspaces (World, Shaders, Blueprints, Audio, HUD, AI, WASM, Rust, QA, Publish)
│   └── assets/images/                  # Official AETHER FORGE emblem logo & widescreen hero banner
├── aether-forge/                       # Native Rust Cargo workspace crates
├── .mcp.json                           # Standard project-root MCP server manifest
├── server.ts                           # Express + Vite runtime server, /api/mcp (HTTP MCP), /api/ai/openrouter & installer APIs
└── README.md                           # Complete engine, MCP, Linux & Windows packaging documentation
```

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Launch the full-stack development environment & HTTP MCP server (port 3000)
npm run dev

# 3. Launch standalone Stdio MCP server for CLI agents (optional)
npm run mcp:stdio

# 4. Install natively on Linux (desktop launcher + CLI)
npm run install:linux

# 5. Type-check and build for production
npm run lint
npm run build
```

---

<div align="center">

<img src="src/assets/images/aether_forge_logo_1797966328375.jpg" alt="AETHER FORGE Emblem" width="64" height="64" />

**AETHER FORGE** — *Build the World. Shape the Future.*  
**Developed by Slimani Salim**

</div>
