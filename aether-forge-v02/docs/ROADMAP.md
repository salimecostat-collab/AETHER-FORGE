# AETHER FORGE roadmap

## 0.1 — Runtime foundation
- [x] Cargo workspace
- [x] Bevy runtime bridge
- [x] First 3D scene
- [x] Foundation project descriptor
- [x] Audit 0.1 source for Bevy 0.20.1 compatibility issues
- [ ] Verify build on Windows
- [ ] Verify build on Linux

## 0.2 — Editor shell (current milestone)
- [x] AETHER dark graphite / cyan visual identity and native `bevy_egui` editor layout
- [x] Scene hierarchy with search filter, camera section, selection, and delete
- [x] Validated transform inspector (name, UUID, bounded position/rotation/scale, reset)
- [x] Separated `EditorCamera` and `GameCamera` with toolbar/`C` toggle
- [x] Orbit/pan/zoom viewport camera (`MessageReader`), viewport ray-sphere picking, live `W/E/R` dragging, and `Gizmos` selection highlight
- [x] Safe despawn handling (`prune_stale_selection` + UI fallback guard)
- [x] Local versioned scene JSON save/load with atomic `.bak.json` backup
- [x] Console and Assets bottom tabs (no placeholder Timeline tab)
- [x] 11 unit tests (6 Bevy-free in `af-foundation`, 5 headless Bevy ECS tests in `af-scene`)
- [x] GitHub Actions CI matrix (Windows + Linux)
- [ ] Verify compilation and runtime on Windows (`cargo check` / `cargo test` / `cargo run`)
- [ ] Verify compilation and runtime on Linux (`cargo check` / `cargo test` / `cargo run`)
- [ ] Commit generated `Cargo.lock`

## 0.3 — Project, scene v2, and asset registry (implemented in source — Cargo verification pending)
- [x] Versioned `.aether` JSON descriptor directly inside `<ProjectRoot>/<Name>.aether`
- [x] Full `03_PROJECT_LAYOUT.md` creation/open/validate & atomic saves with non-overwriting `Backups/`
- [x] `Config/project_settings.json` (local-first `cloud_ai_context_opt_in: false`)
- [x] Versioned `SceneDocumentV2` (`schema_version: 2`, `scene_id`, stable `AetherEntityId`s, tags, timestamps)
- [x] Automatic in-memory `v1 -> v2` scene migration (never overwrites original file on disk)
- [x] `AssetRegistry` with SHA-256 content hashes, relative path traversal guard, duplicate ID & missing-file audit
- [x] Example project at `examples/MyFirstWorld/`
- [x] 5 integration tests in `crates/af-project/tests/project_system.rs` + 1 unit test in `af-project`
- [ ] Run `cargo test --workspace` on Windows & Linux and commit `Cargo.lock`
- [ ] Full glTF / GLB and KTX2 asset importer (planned — registry only in 0.3)

## 0.4 — AI scene agent (DESIGN PREPARED — gated on 0.3 Cargo tests + approval)
- [x] Design specification & worked sci-fi room example (`docs/MILESTONE_0_4_DESIGN.md`)
- [ ] `crates/af-ai-agent` provider trait + deterministic mock provider
- [ ] Structured command parser & validator matching `02_SCENE_COMMAND_SCHEMA.json`
- [ ] Preview summary & explicit confirmation for destructive actions
- [ ] Undo/redo transaction stack & audit log
- [ ] Opt-in cloud/local provider integration (env-only API keys)

## 0.5A — GLB/glTF 2.0 import pipeline (implemented in source — Cargo verification pending)
- [x] Sidecar asset manifest matching `02_ASSET_MANIFEST_SCHEMA.json` (`asset_manifest.rs`) with provenance & unknown-license review flag
- [x] Pure-Rust GLB v2 & glTF 2.0 inspector/validator (`gltf_import.rs`) rejecting malformed files, traversal URIs, and remote URLs
- [x] Explicit `ImportPolicy` (`CopyIntoProject` / `ReferenceInPlace`), missing-dependency reporting, and source preservation
- [x] Changed-hash reimport detection preserving stable `asset_id`
- [x] Bevy 0.20.1 `WorldAssetRoot` + `GltfAssetLabel::Scene(0)` runtime loading (`features = ["3d", "gltf", "png", "jpeg"]`)
- [x] Assets tab UI import path bar + per-model `Spawn` button
- [x] 4 integration tests in `crates/af-project/tests/gltf_import.rs`
- [ ] Verify with `cargo test --workspace` and `cargo run -p aether-editor` on Windows & Linux

## 0.5B–0.6C — Planned (gated on 0.5A verification)
- [ ] 0.5B: Material assets (`03_MATERIAL_SCHEMA.json`), texture import, Inspector material assignment
- [ ] 0.5C: Deterministic procedural geometry helpers (box, plane, sphere, cylinder, stairs, walls, rooms)
- [ ] 0.5D: AI Asset Assistant & opt-in external text-to-3D adapters
- [ ] 0.6A: Isolated Play Mode session restore
- [ ] 0.6B: Scene validation diagnostics panel
- [ ] 0.6C: Truthful profiler/diagnostics & build/export pipeline

## 0.7A — Safe plugin metadata foundation (implemented in source — Cargo verification pending)
- [x] Dedicated Bevy-free `crates/af-plugin-host` crate (`semver = "1.0"`, `unsafe_code = "forbid"`)
- [x] Strict v0.7 manifest parser & validator (`deny_unknown_fields`, bounded size, plugin ID, SemVer 2.0.0, path-traversal-safe entrypoint)
- [x] Requested-vs-granted capability model & plugin-type separation (`editor`, `runtime`, `asset_importer`, `tooling`)
- [x] Deterministic `BTreeMap` `PluginRegistry` with compatibility matrix, SemVer dependency resolution, cycle detection, metadata update rollback copy, quarantine, and uninstall plan
- [x] Explicit lifecycle state machine, secret-redacting audit log, `AetherPluginHostHook` contract, and `MockPluginHost`
- [x] Integration tests (`crates/af-plugin-host/tests/plugin_host_07a.rs`) & sample manifest (`examples/plugins/sample_scene_stats/plugin.json`)
- [x] Architecture & threat model doc (`docs/PLUGIN_ARCHITECTURE_0_7.md`)
- [ ] Run `cargo fmt --check`, `cargo clippy --workspace --all-targets`, and `cargo test -p af-plugin-host` on Windows & Linux

## 0.7B–0.7D — Plugin runtime & SDK (Planned — gated on 0.7A Cargo verification)
- [ ] 0.7B: Dedicated `af-plugin-runtime` crate behind Wasmtime abstraction (fuel/memory limits, cancellation, no ambient authority, trap containment)
- [ ] 0.7C: Capability enforcement across every privileged host API boundary + immediate revocation
- [ ] 0.7D: Plugin template, real WASM example, package validation CLI, cryptographic signing, and plugin management UI

## 0.8A–0.8D — Advanced AI Agents (Planned — gated on 0.7 API stability)
- [ ] 0.8A: Provider-independent orchestration contracts, acyclic task graph validator, budgets, trace IDs, approval gates, mock agents
- [ ] 0.8B: 12 specialist agents (Director, Game Designer, World Builder, Level Designer, 3D Asset, Material, Animation, Audio, Code patch-only, QA, Optimizer, Publisher)
- [ ] 0.8C: Separate memory boundaries (project/run/retrieval/workflow) & versioned JSON export/import (no secrets, imported disabled)
- [ ] 0.8D: Local/cloud provider abstraction with OS credential storage & opt-in cloud transfer

