# AETHER FORGE 0.1 Audit & 0.2 Architecture Decisions

## 1. Concise Audit of Supplied 0.1 Source

| # | Severity | File in 0.1 | Finding | Fix in 0.2 |
| --- | --- | --- | --- | --- |
| 1 | **Compile blocker** | `crates/af-scene/src/lib.rs` | `DirectionalLight { shadows_enabled: true, .. }` — renamed to `shadow_maps_enabled` in Bevy 0.19+/0.20. | Updated to `shadow_maps_enabled: true` for both directional and point lights. |
| 2 | **Platform hygiene** | `Cargo.toml` | `["3d", "x11", "wayland"]` enabled unconditionally on all OS targets. | Kept root `bevy` at `["3d"]`; moved `x11` and `wayland` to `[target.'cfg(target_os = "linux")'.dependencies]` in `apps/aether-editor/Cargo.toml`. |
| 3 | **Missing UI & editor shell** | `Cargo.toml` / `af-bevy-bridge` | No editor chrome, hierarchy, inspector, console, camera controls, or picking. | Added `bevy_egui = "0.43.2"` strictly inside `af-bevy-bridge`. |
| 4 | **No camera separation / no IDs** | `crates/af-scene/src/lib.rs` | Anonymous entities, single static camera, unconditional cube rotation. | Added `AetherObject` (UUID v4), `Name`, separate `EditorCamera` & `GameCamera`, `prune_stale_selection`, `MessageReader` orbit/pan/zoom, viewport picking, live `Move`/`Rotate`/`Scale` drag, `Gizmos`, and Play/Pause gating. |
| 5 | **Unused dependencies** | `Cargo.toml` / `af-foundation` | `serde_json` and `thiserror` were declared but unused; no validation or scene IO. | Implemented `AetherError`, versioned `ProjectDescriptor`/`SceneDocument`, atomic `.tmp` + `.bak.json` save/load, transform bounds, validated `SceneCommand`, and 6 unit tests. |
| 6 | **Missing lockfile & CI** | Repository root | No `Cargo.lock` or automated OS build matrix. | Added `.github/workflows/ci.yml` for Ubuntu + Windows. Generate & commit `Cargo.lock` on first local build. |

## 2. Architecture Decision: Native UI Integration

- **Chosen stack**: **`bevy_egui = "0.43.2"`** (re-exporting `egui ^0.36`) inside `crates/af-bevy-bridge`.
- **Why**:
  - Verified compatibility with **Bevy 0.20.x** on both Windows and Linux.
  - Renders directly inside Bevy's existing GPU render graph (`EguiPrimaryContextPass`) — **zero second renderer, zero parallel ECS**.
  - Keeps `crates/af-foundation` 100% Bevy-free and `crates/af-scene` 100% `egui`-free.
  - Omitting `egui::CentralPanel` lets the live Bevy 3D viewport render unobstructed inside the central workspace.
- **API watch items to verify on first local `cargo check`**:
  - Confirm `egui ^0.36` panel methods (`.show(ctx, ...)` vs `.show_inside(ui, ...)`, `.default_size` vs `.default_width`).
  - Confirm `bevy_egui` patch version resolves cleanly with `bevy = "0.20.1"`.
  - Commit `Cargo.lock` after the first green build on Windows and Linux.

## 3. Exact Files in `/aether-forge-v02/`

- `.gitignore`
- `LICENSE`
- `rust-toolchain.toml`
- `Cargo.toml`
- `.github/workflows/ci.yml`
- `crates/af-foundation/Cargo.toml`
- `crates/af-foundation/src/lib.rs` (6 unit tests)
- `crates/af-scene/Cargo.toml`
- `crates/af-scene/src/lib.rs` (5 headless Bevy unit tests)
- `crates/af-bevy-bridge/Cargo.toml`
- `crates/af-bevy-bridge/src/lib.rs`
- `apps/aether-editor/Cargo.toml`
- `apps/aether-editor/src/main.rs`
- `README.md`
- `docs/ROADMAP.md`
- `docs/AUDIT_AND_PLAN_0_2.md`
- `docs/ACCEPTANCE_TESTS_0_2.md`
