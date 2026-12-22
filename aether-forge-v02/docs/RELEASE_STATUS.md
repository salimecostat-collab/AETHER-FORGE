# AETHER FORGE — Release Status

Release: 0.5A / 0.7A (0.7B–0.8D gated)
Date: 2026-12-22
Commit: <pending local git commit>

Statuses allowed: `Planned` / `In Development` / `Implemented` / `Tested` / `Production Ready`.
No feature is marked `Tested` or `Production Ready` because `cargo`/`rustc` are not installed in this sandbox environment.

## Feature status

| Feature | Status | Evidence |
| --- | --- | --- |
| GLB import (0.5A) | Implemented | `crates/af-project/src/gltf_import.rs` + `tests/gltf_import.rs` (Cargo pending) |
| glTF import (0.5A) | Implemented | `crates/af-project/src/gltf_import.rs` + `examples/MyFirstWorld/Assets/Models/sample_triangle.gltf` (JSON/base64 checked via Node; Cargo pending) |
| Asset registry & manifest (0.3 / 0.5A) | Implemented | `crates/af-project/src/{asset_registry.rs, asset_manifest.rs}` + `tests/project_system.rs` (Cargo pending) |
| Material editor (0.5B) | Planned | Not started — gated on local Cargo verification |
| Procedural geometry (0.5C) | Planned | Not started |
| Play mode (0.6A) | Planned | Basic Play/Pause toggle exists from 0.2; isolated session restore planned |
| Scene validation (0.6B) | Planned | Foundation transform/manifest validation exists; full diagnostics panel planned |
| Profiling & build/export (0.6C) | Planned | CI matrix exists at `.github/workflows/ci.yml`; in-editor exporter not started |
| Plugin manifest validation (0.7A) | Implemented | `crates/af-plugin-host/src/manifest.rs` + `examples/plugins/sample_scene_stats/plugin.json` (Cargo pending) |
| Plugin registry & deps (0.7A) | Implemented | `crates/af-plugin-host/src/registry.rs` + `tests/plugin_host_07a.rs` (Cargo pending) |
| Lifecycle state machine (0.7A) | Implemented | `crates/af-plugin-host/src/lifecycle.rs` + `tests/plugin_host_07a.rs` (Cargo pending) |
| Permission model (0.7A foundation) | Implemented | `crates/af-plugin-host/src/permissions.rs` (host-side WASM enforcement deferred to 0.7C) |
| WASM runtime isolation (0.7B) | Planned | Not started — gated on 0.7A Cargo tests |
| Capability enforcement at WASM ABI (0.7C) | Planned | Not started — gated on 0.7B |
| Plugin SDK example & signing (0.7D) | Planned | Not started — gated on 0.7C |
| Agent orchestration (0.8A) | Planned | Not started — gated on 0.7 plugin API stabilization |
| Mock specialist agents (0.8B) | Planned | Not started |
| Agent JSON export/import & memory (0.8C) | Planned | Not started |
| Provider abstraction (0.8D) | Planned | Not started |

## Verification

| Command | Platform | Result | Notes |
| --- | --- | --- | --- |
| `cargo fmt --check` | Sandbox (Linux) | Not run | `cargo` / `rustc` not installed |
| `cargo clippy --workspace --all-targets` | Sandbox (Linux) | Not run | `cargo` / `rustc` not installed |
| `cargo test --workspace` | Sandbox (Linux) | Not run | `cargo` / `rustc` not installed |
| `cargo build --workspace` | Sandbox (Linux) | Not run | `cargo` / `rustc` not installed |
| `node` JSON/base64 fixture validation | Sandbox (Linux) | Passed | Validated `examples/MyFirstWorld` and `examples/plugins/sample_scene_stats/plugin.json` |

## Known limitations
- No `Cargo.lock` has been generated yet (requires local Rust `1.97.1` toolchain).
- Zero third-party WASM or native plugin code executes in 0.7A; `MockPluginHost` is test-only.
- Cryptographic signature verification and managed on-disk plugin package extraction are deferred to 0.7D.
- UI panels for Plugin Management (0.7) and AI Agent Workspace (0.8) are not wired yet.

## Security review
- Threat model: Documented in `docs/PLUGIN_ARCHITECTURE_0_7.md`.
- Unresolved risks: Real WASM sandboxing, fuel/memory/wall-clock limits, symlink-safe canonicalized file copy, and Ed25519 signature verification remain pending for 0.7B–0.7D.
- Permission review: Effective access enforces strict intersection (`host_supported ∩ manifest_requested ∩ user_granted ∩ allowed_for_plugin_type`); enabling requires `permission_reviewed == true`.
- Dependency audit: Only pure-Rust `semver = "1.0"` added in 0.7A; `cargo audit` not run here.

## Next step
- Run `cargo fmt --check`, `cargo clippy --workspace --all-targets`, and `cargo test -p af-plugin-host` locally on Windows/Linux, verify results, then proceed to **0.7B (Wasmtime isolation in `af-plugin-runtime`)**.
