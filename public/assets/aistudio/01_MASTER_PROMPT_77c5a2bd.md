# AETHER FORGE — MILESTONES 0.5 AND 0.6

Continue the existing AETHER FORGE Rust + Bevy desktop project. Inspect all existing files and implementation results before changing code.

## Fixed architecture
- Rust desktop application; Windows and Linux.
- Bevy 0.20.1 foundation, unless a verified migration is explicitly approved.
- Preserve AETHER-owned bridge and service boundaries.
- No parallel ECS or second renderer for the same scene.
- Do not replace the native app with a web app.
- Verify crate APIs and feature names against the pinned versions.
- Do not claim builds/tests passed without real command output.

## 0.5 — Asset creation and content pipeline

### A. Asset pipeline
Implement a reliable asset import pipeline:
- support glTF 2.0 / GLB first;
- inspect file type and validate inputs;
- copy or reference assets according to explicit import policy;
- generate stable AETHER asset IDs;
- record source path, content hash, asset type, import settings and dependencies;
- report missing or unsupported resources;
- avoid modifying original source files;
- support reimport and detect changed source hashes.

Use Bevy asset loading where suitable, but expose AETHER-owned asset service APIs. Confirm compatibility with Bevy 0.20.1.

### B. Material and texture workflow
Implement a first material system:
- create and save material assets;
- base color, metallic, roughness and emissive settings where supported;
- assign material to selected scene entities;
- import common image textures;
- show texture/material references in Inspector;
- validate missing texture references;
- serialize material data in a versioned AETHER format.

Do not claim a full node-based shader graph unless it actually exists and compiles.

### C. Procedural geometry tools
Add deterministic procedural tools for:
- box, plane, sphere and cylinder;
- configurable dimensions and subdivisions where supported;
- simple stairs, walls and room layout helpers;
- mesh validation and reasonable limits.

Keep procedural mesh generation separate from AI provider code so it works offline.

### D. AI Asset Assistant
Create an AI assistant that can interpret requests such as:
"Create a low-poly sci-fi crate with blue metal panels and emissive orange details."

The agent may:
- propose a procedural recipe;
- create supported primitive arrangements;
- create material definitions;
- organize assets and names;
- request a 3D model generation provider when available.

Important distinctions:
- Text-to-3D generation requires a real model/provider integration.
- Do not claim to generate production-quality meshes if only procedural primitives are available.
- Support provider adapters and mock providers.
- Show provider name, model, cost/usage if supplied by provider, and data-sharing notice.
- Cloud upload must be opt-in.
- Never hardcode API keys.

### E. Asset provenance and licensing
For externally generated or imported assets, store:
- origin (user import, procedural, AI provider);
- provider/model identifier if applicable;
- creation/import timestamp;
- license or usage terms if supplied;
- prompt/reference metadata where user consents.

Do not invent licenses. Flag unknown licensing for review.

## 0.6 — Production and validation

### A. Play mode
- start/stop runtime from editor;
- isolate play session changes from saved authoring scene;
- show runtime errors in console;
- provide clear play-state indicator.

### B. Scene validation
- missing asset references;
- invalid transforms;
- duplicate IDs;
- missing camera or required startup scene;
- unsupported material/mesh settings;
- actionable diagnostics with entity/asset references.

### C. Profiling and diagnostics
Start with measurable, truthful metrics:
- frame time;
- FPS estimate;
- entity count;
- asset loading errors;
- memory metrics only if obtained from a real supported source.
Do not fabricate GPU metrics or performance measurements.

### D. Build/export
Create an initial build pipeline for a simple game/player:
- select target platform;
- validate project;
- stage required assets;
- build using documented Rust/Cargo process;
- produce a manifest and build log;
- report missing dependencies and failures.

Do not promise a complete cross-platform game packager until tested.

## Deliverables
1. Audit of current code and dependencies.
2. Exact implementation plan and file paths.
3. Full source code for changes.
4. Tests for asset registry, import validation, material serialization and procedural geometry.
5. Sample project containing imported or generated assets.
6. Actual build/test logs if available.
7. Feature status table separating implemented, tested, untested and planned.

## First action
Implement only 0.5A (GLB/glTF import and asset pipeline foundation). Do not begin AI 3D provider integration until import and registry tests pass.
