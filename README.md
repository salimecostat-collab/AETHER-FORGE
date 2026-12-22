<div align="center">

<img src="src/assets/images/aether_forge_banner_1797966330212.jpg" alt="AETHER FORGE Hero Banner" width="100%" />

<br /><br />

<img src="src/assets/images/aether_forge_logo_1797966328375.jpg" alt="AETHER FORGE Official Logo" width="128" height="128" />

# AETHER FORGE

### *"Forge Worlds Beyond Limits — Build the World. Shape the Future."*

**The Next-Generation AI-Native 3D & 2D Game Engine Ecosystem**  
`Real-Time ACES PBR` · `CubeCamera PMREM IBL` · `Planar Reflections` · `Live GLSL/WGSL Compiler` · `22-Agent Orchestrator` · `Rust & WASM Core`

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

## Architecture & Repository Layout

```text
├── src/
│   ├── engine/
│   │   ├── atmosphereShaders.ts    # Rayleigh/Mie sky dome, GGX+SSS water, wet-shore PBR hook, Deck PBR maps, CAS + Halation LUT
│   │   ├── proceduralBuilders.ts   # Sculpted PBR hero assets (reactor, mech, cryo, crystal), horizon mountains & FBM terrain
│   │   ├── presets.ts              # Default Core Facility & Alpine Valley scenes + material shader presets
│   │   ├── productionWorkflows.ts  # One-click production pipelines & playable scenarios
│   │   ├── shaderCompiler.ts       # Visual node graph -> live GLSL & WGSL compiler
│   │   ├── projectFormat.ts        # Versioned .aether manifest schema & integrity checksums
│   │   └── i18n.ts                 # Multi-language localization (EN / FR / AR RTL)
│   ├── components/
│   │   ├── Viewport3D.tsx          # WebGL2 HDR composer, CubeCamera PMREM IBL, Planar Reflector, OutlinePass, gizmos
│   │   ├── DashboardWorkspace.tsx  # Brand hub, workflows, scenarios, and engine architecture showcase
│   │   └── ...                     # Specialized workspaces (World, Shaders, Blueprints, Audio, HUD, AI, WASM, Rust, QA, Publish)
│   └── assets/images/              # Official AETHER FORGE emblem logo & widescreen hero banner
├── aether-forge/                   # Native Rust Cargo workspace crates
├── server.ts                       # Express + Vite runtime server & workspace API routes
└── README.md                       # Complete engine documentation
```

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Launch the full-stack development environment (port 3000)
npm run dev

# 3. Type-check and build for production
npm run lint
npm run build
```

---

<div align="center">

<img src="src/assets/images/aether_forge_logo_1797966328375.jpg" alt="AETHER FORGE Emblem" width="64" height="64" />

**AETHER FORGE** — *Build the World. Shape the Future.*  
**Developed by Slimani Salim**

</div>
