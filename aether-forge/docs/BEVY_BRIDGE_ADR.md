# ADR-002: Hybrid Engine Architecture (AETHER FORGE + Bevy Ecosystem)

## Status
Accepted — Supersedes earlier plan to maintain a separate custom ECS and competing raw `wgpu` renderer.

## Context
Building ECS scheduling, asset loading, PBR rendering, animation, audio, windowing, and input completely from scratch delays shipping original AETHER FORGE innovations (custom editor workflows, AETHER CORE multi-agent AI, visual scripting, Material Studio, World Forge, WASM plugin ecosystem, and `.aether` publishing pipeline).

## Decision
Adopt a **3-Layer Hybrid Engine Architecture**:

1. **Foundation Layer (Open Ecosystem)**
   - Modular **Bevy** crates (`bevy_ecs`, `bevy_app`, `bevy_asset`, `bevy_scene`, `bevy_render`, `bevy_pbr`, `bevy_animation`, `bevy_audio`, `bevy_window`, reflection) pinned to an exact compatible release with `default-features = false`.
   - **Rapier3D** integrated strictly through `AetherPhysicsAdapter`.
   - **Wasmtime / WASI** for isolated third-party extensions.
2. **AETHER Core Bridge Layer (`crates/af_bevy_bridge`)**
   - Internal service traits: `AetherSceneService`, `AetherAssetService`, `AetherRenderService`, `AetherPhysicsAdapter`.
   - Maps persistent project-level `AetherEntityId` (UUID) separately from transient Bevy ECS `Entity` handles.
   - Prevents direct coupling between Bevy internals and AETHER Editor, AI tools, or plugins.
3. **AETHER Experience Layer (Original Products)**
   - AETHER Editor (distinct dark futuristic UX, 3D/2D viewport, dockable workspace).
   - AETHER CORE Director & 22 Specialist Agents (operating strictly through the Engine Tool API).
   - AETHER Material Studio, World Forge, Visual Scripting, Plugin Marketplace, Project Manager (`.aether`), Build & Publishing pipeline.

## Hard Architectural Rules
1. **Single Renderer**: Use Bevy rendering as the primary graphics foundation. Do not maintain a second competing renderer for the same viewport.
2. **Single ECS**: Use Bevy ECS as the primary runtime ECS. Retain `af_ecs` strictly as an educational/legacy prototype until native Bevy backend compilation is switched on.
3. **Player Build Hygiene**: Never enable `bevy_dev_tools` or editor crates inside `aether-player` release binaries.
4. **Plugin Isolation**: Third-party WASM extensions access only capability-gated AETHER APIs, never raw Bevy `World` internals.
5. **Version Pinning & Migration**: Pin exact Bevy releases in `Cargo.toml` / `Cargo.lock` (never track `main`). Every Bevy upgrade must pass compatibility, `.aether` migration, and performance regression tests.

## Note on Current Prototype vs. Native Backend
- The live web studio uses Three.js WebGL2 for browser preview while the Rust workspace (`aether-forge/crates/af_bevy_bridge`) defines the exact service traits, stable UUID mapping, and headless tests ready to bind to pinned Bevy crates on local Windows/Linux workstations or CI runners (`cargo` is not present in the web container).
