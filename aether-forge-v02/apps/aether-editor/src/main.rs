use af_bevy_bridge::{AetherEditorUiPlugin, AetherRuntimePlugin};
use bevy::prelude::*;
use bevy::window::WindowResolution;

fn main() {
    App::new()
        .add_plugins(
            DefaultPlugins
                .set(WindowPlugin {
                    primary_window: Some(Window {
                        title: "AETHER FORGE 0.5A | BUILD THE WORLD. SHAPE THE FUTURE.".into(),
                        resolution: WindowResolution::new(1440, 900),
                        resizable: true,
                        ..default()
                    }),
                    ..default()
                })
                // Resolve project-relative paths (e.g. examples/MyFirstWorld/Assets/Models/*.glb)
                // directly without relocating project files.
                .set(AssetPlugin {
                    file_path: ".".to_string(),
                    ..default()
                }),
        )
        .add_plugins((AetherRuntimePlugin, AetherEditorUiPlugin))
        .run();
}
