# AETHER FORGE 1.0 — Draft Release Notes & Verification Status

## Honest Environment Note
This web studio runs a live full-stack preview (React/Vite + Three.js WebGL2 + Express + server-side Gemini API). The container does **not** include `rustc` / `cargo`, so the Rust Cargo workspace (`aether-forge/`) has not been compiled inside this sandbox and must be verified locally on Windows/Linux or via the included GitHub Actions workflow (`.github/workflows/ci.yml`).

## Delivered in Current Milestone
- **AETHER FORGE 1.0 Visual Identity**: Graphite Black, Electric Cyan, Deep Violet tokens with EN/FR/AR (RTL + IBM Plex Sans Arabic).
- **Interactive Web Studio**:
  - Project Dashboard (recent projects, starter templates, build history, health, `.aether` export/import).
  - Aether Editor with live **3D WebGL2 PBR Viewport** and **2D Top-Down Layout Viewport** synced to Undo/Redo.
  - World Forge (procedural terrain/biomes), Material Lab (node graph -> GLSL/WGSL), Game Logic (Blueprints -> Rust), Web Audio 4-bus mixer & synth, HUD Designer.
  - **AETHER CORE Director** (`POST /api/ai/director`) with permission-gated Engine Tool API plans, approval gates, rollback, and audit log, plus 22 specialized agents with JSON import/export and retrieval memory notes.
  - **AETHER EXTENSIONS Plugin Center** with WASM manifest validation, capability inspector, install/enable/update/remove, and workspace JSON export.
  - **Performance Lab & QA**: Automated scene checks, bug tracker, machine-readable Feature Registry JSON viewer/export, and 13-item Acceptance Test tracker.
- **Rust Cargo Workspace Foundation (`aether-forge/`)**:
  - 12 modular crates including `af_project_format` (versioned `.aether` + migration + unit tests), `af_plugins` (WASM manifest validation + capability gate), and `af_ai::director` (tool approval gates).
  - Apache-2.0 `LICENSE`, `THIRD_PARTY_LICENSES.md`, `rust-toolchain.toml`, `schemas/feature_registry.json`, `.github/workflows/ci.yml`, and starter Windows/Linux packaging scripts.

## Required Before Tagging Final Native 1.0.0
- Run `cargo fmt`, `cargo clippy`, `cargo test --workspace`, and `cargo build --release` on clean Windows 10/11 and Linux machines.
- Integrate standalone `bevy_ecs`, `rapier3d`, `rhai`, and `wasmtime` WASI execution host.
- Complete code signing, installer tests (`.aether` file association), and `cargo audit` / `cargo deny`.
