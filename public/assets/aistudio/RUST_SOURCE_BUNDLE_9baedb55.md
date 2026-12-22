# Existing Rust source files (AETHER FORGE 0.1)


## `.gitignore`

```text
/target
/dist
*.log
.DS_Store
.idea/
.vscode/
```


## `Cargo.toml`

```text
[workspace]
resolver = "3"
members = [
    "apps/aether-editor",
    "crates/af-foundation",
    "crates/af-scene",
    "crates/af-bevy-bridge",
]

[workspace.package]
version = "0.1.0"
edition = "2024"
license = "Apache-2.0"
rust-version = "1.97.1"

[workspace.dependencies]
bevy = { version = "0.20.1", default-features = false, features = ["3d", "x11", "wayland"] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
thiserror = "2"
```


## `LICENSE`

```text
Copyright 2026 AETHER FORGE contributors

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
```


## `README.md`

```text
# AETHER FORGE 0.1

**BUILD THE WORLD. SHAPE THE FUTURE.**

A first executable foundation for the AETHER FORGE project. This repository is a prototype, not a production-ready game engine.

## Included in 0.1

- Rust Cargo workspace.
- Bevy 0.20.1 integration, pinned by the workspace dependency declaration.
- A desktop window with a simple 3D scene.
- AETHER scene plugin separated from the editor application.
- Foundation types for project metadata.
- A Bevy bridge crate to keep engine integration behind an AETHER-owned boundary.

## Requirements

- Rust 1.97.1 or newer (stable).
- Cargo.
- A graphics driver supporting the graphics backend selected by Bevy.
- On Linux, install the platform development/runtime dependencies required by Bevy for your distribution (X11/Wayland, udev and related system libraries).

## Run

From the repository root:

```bash
cargo run -p aether-editor
```

Check formatting and code:

```bash
cargo fmt --all --check
cargo clippy --workspace --all-targets
cargo test --workspace
```

## Current prototype controls

- The demo cube rotates automatically.
- Close the application window to exit.

## Architecture

```text
apps/aether-editor
       |
       v
crates/af-bevy-bridge ----> Bevy
       |
       v
crates/af-scene
       |
       v
crates/af-foundation
```

The bridge is the boundary for future AETHER-owned scene, asset, editor and AI APIs. Other AETHER crates should depend on these APIs rather than spreading direct Bevy-specific code throughout the project.

## Planned next increments

1. Custom editor shell and dockable panels.
2. Scene hierarchy and transform inspector.
3. Project creation/open/save and versioned scene serialization.
4. Asset registry with stable IDs and import metadata.
5. AI scene agent using validated commands and undoable transactions.
6. Windows/Linux CI and packaged builds.

## Important status

This initial archive has not been compiled on your machine. Bevy builds can require substantial downloads and platform libraries. Treat the first `cargo check` / `cargo run` on your target OS as the integration verification step. Do not describe unimplemented editor, project, AI, physics or plugin functionality as complete.
```


## `apps/aether-editor/Cargo.toml`

```text
[package]
name = "aether-editor"
version.workspace = true
edition.workspace = true
license.workspace = true
rust-version.workspace = true

[dependencies]
bevy.workspace = true
af-bevy-bridge = { path = "../../crates/af-bevy-bridge" }
```


## `apps/aether-editor/src/main.rs`

```text
use bevy::prelude::*;
use af_bevy_bridge::AetherRuntimePlugin;

fn main() {
    App::new()
        .add_plugins(DefaultPlugins.set(WindowPlugin {
            primary_window: Some(Window {
                title: "AETHER FORGE 0.1 | BUILD THE WORLD. SHAPE THE FUTURE.".into(),
                resolution: (1440, 900).into(),
                resizable: true,
                ..default()
            }),
            ..default()
        }))
        .add_plugins(AetherRuntimePlugin)
        .run();
}
```


## `crates/af-bevy-bridge/Cargo.toml`

```text
[package]
name = "af-bevy-bridge"
version.workspace = true
edition.workspace = true
license.workspace = true
rust-version.workspace = true

[dependencies]
bevy.workspace = true
af-scene = { path = "../af-scene" }
```


## `crates/af-bevy-bridge/src/lib.rs`

```text
//! The single integration boundary between AETHER runtime services and Bevy.

use bevy::prelude::*;
use af_scene::AetherScenePlugin;

pub struct AetherRuntimePlugin;

impl Plugin for AetherRuntimePlugin {
    fn build(&self, app: &mut App) {
        app.add_plugins(AetherScenePlugin);
    }
}
```


## `crates/af-foundation/Cargo.toml`

```text
[package]
name = "af-foundation"
version.workspace = true
edition.workspace = true
license.workspace = true
rust-version.workspace = true

[dependencies]
serde.workspace = true
```


## `crates/af-foundation/src/lib.rs`

```text
//! AETHER-owned foundational types. Keep these independent of Bevy internals.

use serde::{Deserialize, Serialize};

pub const AETHER_PRODUCT_NAME: &str = "AETHER FORGE";
pub const AETHER_VERSION: &str = env!("CARGO_PKG_VERSION");

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ProjectDescriptor {
    pub name: String,
    pub format_version: u32,
}

impl ProjectDescriptor {
    pub fn new(name: impl Into<String>) -> Self {
        Self {
            name: name.into(),
            format_version: 1,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn project_descriptor_starts_at_format_one() {
        let project = ProjectDescriptor::new("My First World");
        assert_eq!(project.name, "My First World");
        assert_eq!(project.format_version, 1);
    }
}
```


## `crates/af-scene/Cargo.toml`

```text
[package]
name = "af-scene"
version.workspace = true
edition.workspace = true
license.workspace = true
rust-version.workspace = true

[dependencies]
bevy.workspace = true
```


## `crates/af-scene/src/lib.rs`

```text
//! First AETHER sample scene, implemented on top of Bevy.

use bevy::prelude::*;

pub struct AetherScenePlugin;

#[derive(Component)]
struct DemoCube;

impl Plugin for AetherScenePlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Startup, build_first_world)
            .add_systems(Update, rotate_demo_cube);
    }
}

fn build_first_world(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    // Ground slab
    commands.spawn((
        Mesh3d(meshes.add(Cuboid::new(24.0, 0.2, 24.0))),
        MeshMaterial3d(materials.add(Color::srgb(0.055, 0.075, 0.11))),
        Transform::from_xyz(0.0, -0.15, 0.0),
    ));

    // Central demo object
    commands.spawn((
        DemoCube,
        Mesh3d(meshes.add(Cuboid::new(1.8, 1.8, 1.8))),
        MeshMaterial3d(materials.add(Color::srgb(0.12, 0.72, 0.92))),
        Transform::from_xyz(0.0, 1.0, 0.0),
    ));

    // A few architectural blocks to make the first scene readable.
    let block_material = materials.add(Color::srgb(0.24, 0.29, 0.39));
    for (x, z, height) in [
        (-4.0, -2.0, 2.5),
        (4.0, -2.0, 3.5),
        (-4.0, 3.0, 3.0),
        (4.0, 3.0, 2.0),
    ] {
        commands.spawn((
            Mesh3d(meshes.add(Cuboid::new(1.8, height, 1.8))),
            MeshMaterial3d(block_material.clone()),
            Transform::from_xyz(x, height / 2.0, z),
        ));
    }

    commands.spawn((
        DirectionalLight {
            illuminance: 12_000.0,
            shadows_enabled: true,
            ..default()
        },
        Transform::from_xyz(5.0, 9.0, 5.0).looking_at(Vec3::ZERO, Vec3::Y),
    ));

    commands.spawn((
        Camera3d::default(),
        Transform::from_xyz(10.0, 8.0, 13.0).looking_at(Vec3::new(0.0, 0.7, 0.0), Vec3::Y),
    ));
}

fn rotate_demo_cube(
    time: Res<Time>,
    mut cubes: Query<&mut Transform, With<DemoCube>>,
) {
    for mut transform in &mut cubes {
        transform.rotate_y(time.delta_secs() * 0.45);
        transform.rotate_x(time.delta_secs() * 0.12);
    }
}
```


## `docs/ROADMAP.md`

```text
# AETHER FORGE prototype roadmap

## 0.1 — Runtime foundation
- [x] Cargo workspace
- [x] Bevy runtime bridge
- [x] First 3D scene
- [x] Foundation project descriptor
- [ ] Verify build on Windows
- [ ] Verify build on Linux

## 0.2 — Editor shell
- [ ] AETHER visual identity and custom editor layout
- [ ] Scene hierarchy
- [ ] Transform inspector
- [ ] Viewport navigation and selection

## 0.3 — Project and assets
- [ ] Create/open project
- [ ] Versioned project manifest
- [ ] Asset registry, UUIDs and metadata
- [ ] Save/load scenes

## 0.4 — AI scene agent
- [ ] Provider abstraction (local/cloud)
- [ ] Structured scene command schema
- [ ] Validation and permission checks
- [ ] Apply commands through AETHER scene API
- [ ] Undo/redo transactions and audit log
```


## `rust-toolchain.toml`

```text
[toolchain]
channel = "1.97.1"
components = ["rustfmt", "clippy"]
profile = "minimal"
```
