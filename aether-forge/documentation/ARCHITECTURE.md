# AETHER FORGE — Architecture & Status Matrix

## Build Instructions (Native Rust Workspace)

```bash
cd aether-forge
cargo test --workspace
cargo run -p aether_forge_editor
```

Requirements: Rust 1.80+, Vulkan / DirectX 12 / Metal GPU driver (for `wgpu`).

## Implementation Status (Honest Matrix)

| Subsystem | Web Studio Preview | Native Rust Workspace |
| --- | --- | --- |
| 3D PBR Viewport (ACES, shadows, env map) | Implemented (Three.js WebGL2) | Prototype (`af_gpu`, `af_render`, `pbr.wgsl`) |
| Scene Graph & JSON Save/Load | Implemented | Implemented (`af_scene`) |
| ECS Core | Synced state model | Implemented (`af_ecs`, unit tested) |
| Procedural Terrain & Biomes | Implemented (FBM, erosion, trees, water) | Prototype (`af_terrain`, unit tested) |
| Node Material / Shader Graph | Implemented (live GLSL preview + apply) | Planned (WGSL node compiler) |
| glTF / GLB / OBJ Import | Implemented | Metadata inspector (`af_importer`) |
| Physics Rigid-Body Drop | Implemented (basic gravity/bounce) | Prototype (`af_physics` trait) |
| AI Studio (10 Agents) | Implemented via server-side Gemini API | Config & agent registry (`af_ai`) |
| Ray Tracing / DLSS / FSR / Nanite | Not implemented in WebGL | Planned (hardware-gated future phases) |
| Multiplayer / Networking | Not implemented | Planned |
| Audio Engine / DSP Zones | Not implemented | Planned |
| Plugin Marketplace & SDK | Not implemented | Planned |
