# AETHER EDITOR 0.2 — Acceptance Tests & Feature Status

> **Important:** `cargo`/`rustc` are not installed in this sandbox environment. All build, test, and OS verification checkboxes remain unchecked until executed on real Windows/Linux machines.

## Startup (untested locally — requires Cargo)
- [ ] `cargo check --workspace` succeeds.
- [ ] `cargo test --workspace` succeeds (6 `af-foundation` tests + 5 `af-scene` headless tests).
- [ ] `cargo run -p aether-editor` opens the native desktop app.

## Editor layout (implemented in source, untested at runtime)
- [ ] Hierarchy panel is visible and filterable.
- [ ] 3D viewport is visible and unobstructed in the center (no `CentralPanel` occlusion).
- [ ] Inspector panel is visible.
- [ ] Console and Assets tabs are visible (no placeholder Timeline tab).
- [ ] Panels do not overlap at default `1440×900` window size.
- [ ] Project name and explicit `Saved` / `Unsaved *` indicator appear in the top toolbar.

## Entity editing & cameras (implemented in source, untested at runtime)
- [ ] Existing demo entities (`Ground Slab`, `Demo Cube`, 4 monoliths, `Key Directional Light`) appear in hierarchy.
- [ ] Selecting the demo cube via hierarchy or viewport click highlights it with a cyan wireframe box & axes.
- [ ] Inspector displays and validates Name, UUID, Position, Rotation, and Scale.
- [ ] Editing a transform (via Inspector or `Move [W]` / `Rotate [E]` / `Scale [R]` viewport drag) updates the live Bevy `Transform`.
- [ ] Despawned entities do not leave stale Inspector state (`prune_stale_selection` + UI fallback guard).
- [ ] `Editor Camera` and `Game Camera` are separate entities toggled cleanly via toolbar or `C`.

## Platform
- [ ] Windows build verified.
- [ ] Linux build verified.
- [x] Dependency versions pinned and documented (`bevy = "0.20.1"`, `bevy_egui = "0.43.2"`, `serde = "1"`, `serde_json = "1"`, `thiserror = "2"`, `uuid = "1"`).

## Planned (NOT implemented in 0.2)
- Full undo/redo transaction stack.
- Interactive 3D arrow/ring/cube axis handles (current 0.2 uses camera-aligned viewport dragging on `W`/`E`/`R`).
- glTF / GLB and KTX2 asset import & file browser.
- Keyframe animation sequencer.
- AI scene agent provider execution (only validated `SceneCommand` schema exists in `af-foundation`).
- Signed Windows/Linux installers.
