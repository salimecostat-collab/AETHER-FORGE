# AETHER FORGE 0.2

**BUILD THE WORLD. SHAPE THE FUTURE.**

AETHER FORGE 0.2 builds on the 0.1 Rust + Bevy 0.20.1 desktop prototype to introduce a real native editor shell, separated Editor/Game cameras, interactive 3D viewport picking & transform manipulation, Scene Hierarchy, validated Inspector, live Console & Assets tabs, and versioned local JSON scene persistence.

> **Honest status note:** `cargo` and `rustc` are **not** installed in this sandbox environment, so this workspace has **not** been compiled or executed here. Run the commands below on your Windows or Linux machine to verify compilation and tests.

## What Is Included in 0.2

- **Exact 0.1 crate layout preserved**: `apps/aether-editor`, `crates/af-foundation`, `crates/af-scene`, `crates/af-bevy-bridge`.
- **Fixed Bevy 0.20.1 compile blocker from 0.1**: `DirectionalLight::shadows_enabled` → `shadow_maps_enabled`.
- **Target-scoped Linux backends**: `x11` and `wayland` moved to `[target.'cfg(target_os = "linux")'.dependencies]` in `apps/aether-editor/Cargo.toml`.
- **No second renderer / no parallel ECS**: single Bevy 0.20.1 world; `bevy_egui` renders chrome framing the open central viewport.
- **UI integration choice (`bevy_egui = "0.43.2"`)**: Compatible with Bevy 0.20.x on Windows and Linux; re-exports `egui ^0.36` with unified `egui::Panel::{top, bottom, left, right}` and `EguiPrimaryContextPass`. Encapsulated solely inside `crates/af-bevy-bridge`.
- **Separated cameras**: `EditorCamera` (authoring orbit/pan/zoom/focus, never conflated with gameplay) and `GameCamera` (distinct scene entity visualized with a violet frustum marker in Editor view, toggleable via toolbar or `C`).
- **Real controls (no fake/stub buttons)**:
  - `Select [Q]`: left-click ray-sphere picking via `Camera::viewport_to_world`.
  - `Move [W]`, `Rotate [E]`, `Scale [R]`: left-drag transforms the selected entity directly in the Bevy world (clamped to `af-foundation` bounds).
  - `Play / Pause` + live simulation readout (`0.0s`), `Grid`, `+ Spawn`, `Save`, `Load`, `Reset Scene`.
  - Left **Scene Hierarchy** (filter, object count, cameras section, double-click focus, `Delete`).
  - Right **Inspector** (validated name rejecting empty/overlong input, UUID readout, bounded position/rotation/scale applying live to Bevy `Transform`, `Reset Transform`, `Focus`).
  - Bottom **Console** and **Assets** (spawnable primitives) tabs only — stub Timeline removed.
- **Safe despawn handling**: `prune_stale_selection` in `af-scene` + defensive check in `af-bevy-bridge` guarantee despawned entities never leave stale Inspector state.
- **11 unit tests** (6 Bevy-free in `af-foundation`, 5 headless Bevy ECS tests in `af-scene`).

## Pinned Dependencies & Justifications

| Crate | Pinned Version | Rationale |
| --- | --- | --- |
| `bevy` | `0.20.1` | Core 3D runtime, ECS, rendering, windowing, input, gizmos (`default-features = false`, `features = ["3d"]`, Linux `x11`/`wayland` target-scoped). |
| `bevy_egui` | `0.43.2` | Native Windows/Linux immediate-mode editor UI compatible with Bevy 0.20 (re-exports `egui ^0.36`). |
| `serde` / `serde_json` | `1` | Already declared in 0.1; powers versioned project/scene JSON IO. |
| `thiserror` | `2` | Already declared in 0.1; structured `AetherError` enum. |
| `uuid` | `1` (`v4`, `serde`) | Stable `AetherEntityId` decoupled from Bevy's transient `Entity` IDs. |

## Build & Verify

### Linux (Ubuntu / Debian)

```bash
sudo apt-get update
sudo apt-get install -y --no-install-recommends \
  pkg-config libx11-dev libxkbcommon-dev libwayland-dev libudev-dev
```

### Windows 10/11

- Install Rust via `rustup` (`rust-toolchain.toml` selects `1.97.1` with `rustfmt` and `clippy`).
- Install **Visual Studio Build Tools** with **Desktop development with C++**.
- Ensure up-to-date GPU drivers supporting Vulkan or DirectX 12.

### Commands (from `aether-forge-v02/`)

```bash
cargo fmt --all --check
cargo check --workspace
cargo test -p af-foundation
cargo test --workspace
cargo clippy --workspace --all-targets
cargo run -p aether-editor
```

Commit the generated `Cargo.lock` after the first successful resolution for reproducible builds.

## Controls

- **Left-click** (`Select [Q]`): Pick object in 3D viewport
- **Left-drag** (`Move [W]` / `Rotate [E]` / `Scale [R]`): Manipulate selected object live
- **Right-drag**: Orbit `EditorCamera`
- **Middle-drag** or **Shift + Right-drag**: Pan `EditorCamera`
- **Mouse wheel**: Zoom `EditorCamera`
- **C**: Toggle `Editor Camera` / `Game Camera`
- **F** (or double-click hierarchy row): Focus selected object (switches back to `Editor Camera`)
- **Space**: Play / Pause simulation
- **Delete**: Despawn selected object
- **Save / Load**: Atomic local JSON write (`scenes/main.aether.json`) with `.bak.json` backup
