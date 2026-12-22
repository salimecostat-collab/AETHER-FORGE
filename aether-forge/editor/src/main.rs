//! AETHER FORGE native Rust bootstrap entry point.
//! Run `cargo run -p aether_forge_editor` to verify GPU init, ECS, scene graph, and terrain.

use af_core::{EngineConfig, FrameClock};
use af_ecs::World;
use af_editor::EditorState;
use af_gpu::GpuContext;
use af_physics::{BasicGravitySolver, BodyKind, PhysicsBackend, RigidBody};
use af_terrain::{sample_fbm, TerrainParams};
use glam::Vec3;

fn main() {
    env_logger::init();
    let config = EngineConfig::default();
    log::info!("Booting {} ({}x{})", config.app_name, config.width, config.height);

    let mut world = World::new();
    let root = world.spawn();
    world.insert(root, "LevelRoot");

    let editor = EditorState::default();
    log::info!(
        "Loaded scene '{}' with {} nodes and {} AI agents",
        editor.scene.name,
        editor.scene.nodes.len(),
        editor.agents.len()
    );

    // Probe terrain heightfield determinism
    let tp = TerrainParams::default();
    log::info!("Sample terrain height at (12.0, -8.0): {:.2}m", sample_fbm(12.0, -8.0, &tp));

    // Step modular physics solver prototype
    let mut physics = BasicGravitySolver::new(-9.81);
    physics.add_body(RigidBody {
        id: 1,
        kind: BodyKind::Dynamic,
        position: Vec3::new(0.0, 5.0, 0.0),
        velocity: Vec3::ZERO,
        mass: 2.0,
        restitution: 0.45,
    });
    let mut clock = FrameClock::default();
    for _ in 0..5 {
        clock.step(1.0 / 60.0);
        physics.step(clock.delta_secs);
    }

    match GpuContext::new_blocking(None) {
        Ok(gpu) => log::info!("Initialized wgpu adapter '{}' on {}", gpu.adapter_name, gpu.backend_name),
        Err(err) => log::warn!("GPU probe unavailable in headless environment: {}", err),
    }
}
