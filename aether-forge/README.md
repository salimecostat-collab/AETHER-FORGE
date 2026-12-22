# AETHER FORGE 1.0

**BUILD THE WORLD. SHAPE THE FUTURE.**

AI-native, open-core 3D game development ecosystem written primarily in **Rust** (`wgpu`, modular ECS, `winit`, `egui`, `serde`, `tokio`, `glTF`), designed for **Windows 10/11** and **Linux desktop**.

## Quick Start (Local Rust Build)

Ensure **Rust stable** is installed via `rustup`. On Linux (Debian/Ubuntu), install system dependencies first:

```bash
sudo apt-get update && sudo apt-get install -y \
  libxcb-render0-dev libxcb-shape0-dev libxcb-xfixes0-dev \
  libxkbcommon-dev libssl-dev libasound2-dev pkg-config
```

Build and test the workspace:

```bash
cd aether-forge
cargo fmt --all -- --check
cargo clippy --workspace --all-targets
cargo test --workspace
cargo run -p aether_forge_editor
```

## Packaging Scripts
- **Linux**: `./installers/build_linux.sh`
- **Windows (PowerShell)**: `.\installers\build_windows.ps1`

## Key Directories
- `crates/` — Modular foundation, engine, AI director (`af_ai`), WASM plugin policy (`af_plugins`), and versioned `.aether` format (`af_project_format`).
- `plugins/` — Sample official WASM plugin manifests.
- `templates/` — Starter `.aether` projects.
- `schemas/feature_registry.json` — Machine-readable honest feature registry.
- `docs/ARCHITECTURE_BLUEPRINT.md` — Dependency rules, architecture diagram, and Phase 0–8 roadmap.
- `.github/workflows/ci.yml` — Automated Windows & Linux CI pipeline.

## License
Open Core: Apache-2.0 for the core workspace (see `LICENSE` and `THIRD_PARTY_LICENSES.md`).
