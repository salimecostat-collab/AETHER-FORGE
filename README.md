<div align="center">

<img src="src/assets/images/aether_forge_banner_1797966330212.jpg" alt="AETHER FORGE Hero Banner" width="100%" />

<br /><br />

<img src="src/assets/images/aether_forge_logo_1797966328375.jpg" alt="AETHER FORGE Official Logo" width="128" height="128" />

# AETHER FORGE

### *"Forge Worlds Beyond Limits — Build the World. Shape the Future."*
### *«اصنع عوالم بلا حدود — حيث تلتقي سرعة Rust الأصلية بقوة الجيل القادم من التصيير والذكاء الاصطناعي»*

**Next-Generation AI-Native 3D & 2D Game Engine Ecosystem**  
`Real-Time ACES PBR` · `CubeCamera PMREM IBL` · `Planar Reflections` · `Live GLSL/WGSL Compiler` · `22-Agent Orchestrator` · `Rust & WASM Core`

**Developed by Slimani Salim**

</div>

---

## Why AETHER FORGE? | لماذا AETHER FORGE؟

Most engines force you to juggle half a dozen disconnected tools—writing raw shaders in one window, sculpting terrain in another, fighting asset pipelines, and stitching AI scripts manually.

**AETHER FORGE collapses the entire AAA production pipeline into one cohesive, real-time, Rust-powered forge.** From a gleaming fusion reactor deck with mirror-like reflections and volumetric god rays to sweeping alpine mountain ranges with wet-shore GGX water and frosted pines—every pixel, node, blueprint, and agent command runs live before your eyes.

تم تصميم **AETHER FORGE** ليكون أكثر من مجرد محرر مشاهد؛ إنه بيئة صناعة ألعاب وعوالم ثلاثية الأبعاد متكاملة تجمع بين قوة الرسوميات الفيزيائية المتقدمة، وتوليد العوالم الإجرائي، وبرمجة العقد البصرية المترجمة مباشرة إلى لغة **Rust**، وتنسيق الذكاء الاصطناعي عبر **22 وكيلاً متخصصاً**، مع معمارية إضافات **WASM** معزولة وآمنة.

---

## Signature Rendering & Graphics Pipeline | محرك الرسوميات والمعالجة الفائقة

AETHER FORGE delivers studio-grade real-time WebGL2 / wgpu-inspired visuals calibrated for crisp material separation and cinematic atmosphere:

- **ACES Filmic Tone Mapping + Custom LUT Grading** (`UE5 Lumen`, `Teal & Amber`, `Alpine Gold`, `Aether Filmic`, `Cinema Noir`)
- **Real-Time IBL Reflection Probe (`CubeCamera` + `PMREMGenerator`)**: Captures live scene surroundings and sky lighting directly onto anisotropic titanium, chrome pistons, and iridescent containment glass—with instant one-click **Re-Bake IBL Probe**.
- **Hardware Planar Deck Reflections (`Reflector`)**: Mirror-polished steel floor aprons reflecting reactor coils, holographic beacons, and ambient glow cones in real time.
- **Post-Processing Mastery**: Hardware `OutlinePass` crisp selection silhouettes, `UnrealBloomPass` thresholded HDR glow, **Contrast Adaptive Sharpening (CAS)**, and **Anamorphic Highlight Halation**.
- **Procedural World Forge & Custom Shaders**:
  - Multi-octave **FBM Erosion Terrain** with baked concavity ambient occlusion and a custom `onBeforeCompile` wet-shore roughness & snow sparkle shader.
  - **Depth-Aware GGX Ocean & Lake Shader**: Beer-Lambert absorption, subsurface scattering (`SSS`), animated shoreline lapping foam, and seamless far-horizon mountain silhouettes.
  - **Rayleigh / Mie Atmospheric Sky Dome**: Dual-layer cirrus wisps and self-shadowed volumetric cumulus clouds driven by sun elevation and azimuth.
- **6 Pro Viewport Render Buffers**: `Lit PBR + GI`, `Lighting Only`, `Metallic / Specular`, `Clay AO`, `World Normals`, and `Wireframe` + one-click **Turntable Showcase Orbit**.

---

## All 12 Production Studios | منظومة الاستوديوهات الاثني عشر

| Studio | Core Capabilities |
| :--- | :--- |
| **1. Project Dashboard** | Project lifecycle manager, one-click production workflows, scenario launcher, health telemetry, and quick studio navigation. |
| **2. 3D / 2D Viewport Editor** | Dual 3D & 2D spatial viewport, Q/W/E/R gizmos, World/Local snapping, Post FX drawer, camera bookmarks, and `.glb`/`.gltf`/`.obj` import. |
| **3. World Forge** | Real-time terrain biomes (`Alpine`, `Canyon`, `Tundra`, `Archipelago`), erosion passes, water level, snowline, and instanced foliage. |
| **4. Material Lab** | Visual node shader graph compiling live **GLSL** and **WGSL** shaders (`Galaxy Spiral`, `Aurora Borealis`, `Plasma Reactor`, `Hexagonal Grid`, `Iridescent Alloy`). |
| **5. Visual Blueprints** | Node-based gameplay logic (`On Tick`, `Key Input`, `Apply Impulse`, `Rotate Entity`) compiling directly to clean **Rust** source code. |
| **6. Audio Studio** | Web Audio API multi-bus mixer, live FFT spectrum visualizer, reverb resonance, and procedural sound event triggers. |
| **7. HUD Studio** | Responsive Desktop 16:9 / Mobile UI canvas designer with health bars, crosshairs, quest trackers, and JSON layout export. |
| **8. Aether Core AI Studio** | **22-Agent Orchestration Matrix** generating structured, schema-validated scene proposals with explicit approval gates and undo/redo safety. |
| **9. Plugin Center (WASM)** | Sandboxed extension marketplace enforcing strict capability permissions (`scene.read`, `scene.write`, `terrain.generate`) and compatibility checks. |
| **10. Rust Core Workspace** | Direct browser editor synced to the native Rust Cargo workspace crates on disk under `aether-forge/`. |
| **11. Performance Lab & QA** | Live FPS/frame-time graphs, draw call & memory diagnostics, scene validators, and bug/feature status matrix. |
| **12. Publish Center** | Versioned `.aether` project exports, scene JSON serialization, PNG viewport capture, and build manifest history. |

---

## Ready-Made Workflows & Scenarios | مسارات العمل والسيناريوهات الجاهزة

Launch entire playable environments with a single click directly from the Dashboard or Viewport:

- **Core Facility (Sci-Fi Reactor Bay)** — Brushed titanium containment pylons, curved coolant conduits, iridescent magnetic torus, scout mech hero, and cryo chamber.
- **Alpine Valley Expedition** — Snow-capped mountain valley, dynamic freshwater basin, frosted conifer forest, boulders, grass tufts, and mist/snow weather controls.
- **Tactical Night Recon / Dusk Horizon / Neutral Studio Showcase** — Calibrated lighting rigs ready for look-dev, product turntables, and cinematics.

---

## Architecture & Repository Layout | البنية الهندسية للمشروع

```text
├── src/
│   ├── engine/
│   │   ├── atmosphereShaders.ts    # Sky dome, GGX+SSS water, wet-shore PBR hook, Deck PBR maps, CAS + Halation LUT
│   │   ├── proceduralBuilders.ts   # Sculpted PBR hero assets (reactor, mech, cryo, crystal), horizon mountains & FBM terrain
│   │   ├── presets.ts              # Default Core Facility & Alpine Valley scenes + material shader presets
│   │   ├── productionWorkflows.ts  # One-click pipelines & production scenarios
│   │   ├── shaderCompiler.ts       # Node graph -> live GLSL & WGSL compiler
│   │   ├── projectFormat.ts        # Versioned .aether manifest schema & integrity checksums
│   │   └── i18n.ts                 # EN / FR / AR (RTL) localization
│   ├── components/
│   │   ├── Viewport3D.tsx          # WebGL2 HDR composer, CubeCamera IBL, Planar Reflector, OutlinePass, gizmos
│   │   ├── DashboardWorkspace.tsx  # Brand hub, workflows, scenarios, and engine architecture directory
│   │   └── ...                     # Specialized workspace studios (World, Shaders, Blueprints, AI, WASM, Rust, QA, Publish)
│   └── assets/images/              # Official AETHER FORGE logo & hero banner assets
├── aether-forge/                   # Native Rust Cargo workspace crates
├── server.ts                       # Express + Vite runtime server & workspace API routes
└── README.md                       # Complete engine documentation & brand showcase
```

---

## Quick Start | التشغيل السريع

```bash
# 1. Install dependencies
npm install

# 2. Start the full-stack development server (port 3000)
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
