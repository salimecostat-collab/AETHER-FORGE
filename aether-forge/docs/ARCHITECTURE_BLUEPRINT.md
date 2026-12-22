# AETHER FORGE 1.0 — Architecture Blueprint & Dependency Rules

## 1. Approved Decisions
- **Product**: AETHER FORGE 1.0 — *BUILD THE WORLD. SHAPE THE FUTURE.*
- **Primary Language**: Rust (stable)
- **Target OS**: Windows 10/11 + Linux desktop
- **UI Direction**: Dark Futuristic (Graphite Black, Electric Cyan, Deep Violet)
- **AI Mode**: Hybrid Local + Cloud, provider-independent, offline-capable core
- **License Model**: Open Core (Apache-2.0 core, separate trademark & commercial extensions)

## 2. Layered Dependency Architecture

```text
+----------------------------------------------------------------------+
|                         AETHER EDITOR (UI)                           |
|  Dashboard · 3D/2D Viewport · Hierarchy · Inspector · Labs · Plugins |
+----------------------------------------------------------------------+
|                      APPLICATION SERVICES                            |
|     Commands · Undo/Redo · Project Manager · Localization (EN/FR/AR) |
+-------------+-------------+--------------+-------------+-------------+
| AETHER      | AETHER      | AETHER       | AETHER      | AETHER      |
| ENGINE      | INTELLIGENCE| EXTENSIONS   | STUDIO      | FORMATS     |
| ecs/scene   | director    | af_plugins   | qa/profiler | af_project  |
| gpu/render  | providers   | WASM policy  | build/ci    | _format     |
| physics     | memory      | manifests    | registry    | migrations  |
+-------------+-------------+--------------+-------------+-------------+
|                         AETHER FOUNDATION                            |
|      af_core · OS/winit · GPU/wgpu · Serde · Security · Storage      |
+----------------------------------------------------------------------+
```

### Dependency Rules
1. `foundation` (`af_core`) never depends on editor UI or AI crates.
2. `engine` crates (`af_ecs`, `af_scene`, `af_gpu`, `af_render`, `af_physics`, `af_terrain`) stay independent of editor UI.
3. `intelligence` (`af_ai`) mutates engine state strictly via validated `ToolCallProposal` contracts and permission gates.
4. `extensions` (`af_plugins`) reject non-WASM runtimes and check capabilities before authorizing host calls.
5. `formats` (`af_project_format`) version every `.aether` file with FNV-1a integrity checksums and legacy migrations.

## 3. Project Structure (`.aether`)
- `*.aether`: Versioned JSON project manifest (`format: "aether-project"`, `format_version: "1.0.0"`, `content_checksum`, `settings`, `enabled_plugins`, `active_scene`).
- Migration path automatically upgrades legacy unversioned `scene.json` payloads to `1.0.0`.

## 4. Phase 0–8 Roadmap & Honest Scope
| Phase | Focus | Gate |
|---|---|---|
| Phase 0 | Cargo workspace, `.aether` format, CI/CD, licensing | Builds cleanly on Windows & Linux |
| Phase 1 | Desktop editor, dashboard, 3D/2D viewport, transforms, save/load | Create, transform, save & reopen project |
| Phase 2 | Standalone Bevy ECS, Rapier3D physics, glTF/KTX2 asset pipeline | Interactive runtime inside & outside editor |
| Phase 3 | Animation, terrain, VFX, audio, blueprints, templates | Playable sample game without mock UI |
| Phase 4 | AETHER CORE Director, Ollama/llama.cpp local adapters, cloud router | Real tool execution with approval & audit |
| Phase 5 | Wasmtime WASI host execution, SDK, compatibility validator | Install, isolate, run, remove WASM plugin |
| Phase 6 | Profiling, QA automation, Git, backups, publishing | Packaged standalone game build |
| Phase 7 | Security audit, migration tests, installer validation | Zero critical issues |
| Phase 8 | AETHER FORGE 1.0 release | Signed Windows & Linux installers |

## 5. Explicitly Deferred Post-1.0 Claims
- AAA Unreal-scale Nanite/Lumen equivalents
- Full hardware Ray Tracing on all GPUs
- One-click full AAA game generation
- Training foundation LLM weights inside the engine
