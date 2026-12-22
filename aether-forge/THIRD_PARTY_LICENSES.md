# Third-Party License Inventory — AETHER FORGE 1.0

This inventory documents the planned and active open-source dependencies across both the native Rust Cargo workspace and the interactive web studio.

## Native Rust Workspace (`aether-forge/Cargo.toml`)

| Crate | Purpose | Typical License | Status |
|---|---|---|---|
| `wgpu` | Cross-platform GPU API (Vulkan / DX12 / Metal / WebGPU) | MIT OR Apache-2.0 | Referenced in workspace |
| `winit` | Window creation & input handling | Apache-2.0 | Referenced in workspace |
| `egui` / `egui-wgpu` / `egui-winit` | Immediate-mode native editor UI | MIT OR Apache-2.0 | Referenced in workspace |
| `glam` | SIMD math & transforms | MIT OR Apache-2.0 | Referenced in workspace |
| `serde` / `serde_json` | Project/scene serialization | MIT OR Apache-2.0 | Referenced in workspace |
| `thiserror` / `anyhow` | Structured error handling | MIT OR Apache-2.0 | Referenced in workspace |
| `tokio` | Async runtime & networking | MIT | Referenced in workspace |
| `gltf` | glTF / GLB 3D asset interchange | MIT OR Apache-2.0 | Referenced in workspace |
| `bytemuck` | GPU uniform casting | Zlib OR Apache-2.0 OR MIT | Referenced in workspace |
| `uuid` | Persistent asset/entity IDs | Apache-2.0 OR MIT | Referenced in workspace |
| `bevy` (modular: `bevy_ecs`, `bevy_app`, `bevy_asset`, `bevy_scene`, `bevy_render`, `bevy_pbr`, `bevy_animation`, `bevy_audio`, `bevy_window`) | Primary Hybrid Engine Foundation (`default-features = false`) | MIT OR Apache-2.0 | Approved architecture (pinned before release) |
| `rapier3d` | Rigid-body physics via `AetherPhysicsAdapter` | Apache-2.0 | Planned adapter |
| `rhai` | Embedded gameplay scripting | MIT OR Apache-2.0 | Planned dependency |
| `wasmtime` | Sandboxed WASM plugin host | Apache-2.0 WITH LLVM-exception | Planned dependency |

## Interactive Web Studio (`package.json`)

| Package | Purpose | License |
|---|---|---|
| `react` / `react-dom` | Web UI framework | MIT |
| `three` | WebGL2 PBR 3D viewport | MIT |
| `lucide-react` | Iconography | ISC |
| `tailwindcss` | Utility styling | MIT |
| `express` | Backend proxy & workspace file API | MIT |
| `@google/genai` | Server-side Gemini API SDK | Apache-2.0 |
| `vite` | Build tool & dev server | MIT |
| `typescript` | Static type checking | Apache-2.0 |

> Always run `cargo deny check licenses` and `cargo audit` prior to public binary releases.
