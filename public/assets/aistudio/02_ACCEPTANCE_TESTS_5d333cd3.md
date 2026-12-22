# AETHER EDITOR 0.2 — Acceptance tests

## Startup
- [ ] `cargo check --workspace` succeeds.
- [ ] `cargo test --workspace` succeeds.
- [ ] `cargo run -p aether-editor` opens the native desktop app.

## Editor layout
- [ ] Hierarchy is visible.
- [ ] 3D viewport is visible.
- [ ] Inspector is visible.
- [ ] Console/Assets region is visible.
- [ ] Panels do not overlap at the default window size.

## Entity editing
- [ ] Existing demo entities appear in hierarchy.
- [ ] Selecting the demo cube highlights or identifies it.
- [ ] Inspector displays translation, rotation and scale.
- [ ] Editing a transform updates the 3D object.
- [ ] Despawned entities do not leave stale inspector state.

## Platform
- [ ] Windows build verified.
- [ ] Linux build verified.
- [ ] Dependency versions are pinned and documented.
