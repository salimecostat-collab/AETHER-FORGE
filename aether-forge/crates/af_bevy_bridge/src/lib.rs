//! `af_bevy_bridge` — Internal abstraction layer between AETHER FORGE original systems
//! (Editor, AETHER CORE AI, Visual Scripting, Plugin Host, Project Manager) and the
//! pinned Bevy ecosystem foundation (`bevy_ecs`, `bevy_app`, `bevy_asset`, `bevy_scene`,
//! `bevy_render`, `bevy_pbr`, `bevy_animation`, `bevy_audio`, `bevy_window`) + Rapier adapter.
//!
//! Architectural rules:
//! 1. Single primary renderer (Bevy Render foundation + AETHER render extensions).
//! 2. Single primary ECS (Bevy ECS) with stable project-level `AetherEntityId` UUIDs.
//! 3. Plugins and AI Director never touch Bevy internals directly—only these traits.

use anyhow::Result;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use uuid::Uuid;

/// Stable, persistent entity identifier stored in `.aether` project files,
/// strictly decoupled from transient Bevy ECS `Entity` handles.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct AetherEntityId(pub Uuid);

impl AetherEntityId {
    pub fn new() -> Self {
        Self(Uuid::new_v4())
    }
}

impl Default for AetherEntityId {
    fn default() -> Self {
        Self::new()
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum RenderQuality {
    Low,
    Balanced,
    High,
    Cinematic,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BridgeEntityRecord {
    pub id: AetherEntityId,
    pub name: String,
    pub transform: [f32; 3],
    pub visible: bool,
}

/// Service contract for scene authoring, persistence, and prefab orchestration.
pub trait AetherSceneService {
    fn create_scene(&mut self, name: &str) -> Result<()>;
    fn save_scene(&self, path: &str) -> Result<String>;
    fn load_scene(&mut self, serialized: &str) -> Result<()>;
    fn spawn_entity(&mut self, name: &str, position: [f32; 3]) -> AetherEntityId;
    fn entity_count(&self) -> usize;
}

/// Service contract for asset metadata, dependency tracking, and import workflows.
pub trait AetherAssetService {
    fn import_asset(&mut self, source_path: &str, format: &str) -> Result<String>;
    fn registered_assets(&self) -> usize;
}

/// Service contract for Bevy Rendering extensions & quality presets.
pub trait AetherRenderService {
    fn set_quality(&mut self, quality: RenderQuality);
    fn quality(&self) -> RenderQuality;
}

/// Independent gameplay physics adapter contract (backed by Rapier3D in Phase 2).
pub trait AetherPhysicsAdapter {
    fn set_gravity(&mut self, gravity: [f32; 3]);
    fn step(&mut self, dt_seconds: f32);
    fn body_count(&self) -> usize;
}

/// Reference in-memory bridge used for unit tests, headless validation, and AI tool dry-runs
/// without requiring a GPU or active Bevy window.
#[derive(Debug, Clone)]
pub struct HeadlessBridge {
    pub scene_name: String,
    pub entities: HashMap<AetherEntityId, BridgeEntityRecord>,
    pub assets: HashMap<String, String>,
    pub quality: RenderQuality,
    pub gravity: [f32; 3],
    pub sim_time: f32,
}

impl Default for HeadlessBridge {
    fn default() -> Self {
        Self {
            scene_name: "Untitled".to_string(),
            entities: HashMap::new(),
            assets: HashMap::new(),
            quality: RenderQuality::High,
            gravity: [0.0, -9.81, 0.0],
            sim_time: 0.0,
        }
    }
}

impl AetherSceneService for HeadlessBridge {
    fn create_scene(&mut self, name: &str) -> Result<()> {
        self.scene_name = name.to_string();
        self.entities.clear();
        Ok(())
    }

    fn save_scene(&self, _path: &str) -> Result<String> {
        Ok(serde_json::to_string_pretty(&self.entities)?)
    }

    fn load_scene(&mut self, serialized: &str) -> Result<()> {
        let parsed: HashMap<AetherEntityId, BridgeEntityRecord> = serde_json::from_str(serialized)?;
        self.entities = parsed;
        Ok(())
    }

    fn spawn_entity(&mut self, name: &str, position: [f32; 3]) -> AetherEntityId {
        let id = AetherEntityId::new();
        self.entities.insert(
            id,
            BridgeEntityRecord {
                id,
                name: name.to_string(),
                transform: position,
                visible: true,
            },
        );
        id
    }

    fn entity_count(&self) -> usize {
        self.entities.len()
    }
}

impl AetherAssetService for HeadlessBridge {
    fn import_asset(&mut self, source_path: &str, format: &str) -> Result<String> {
        let asset_id = format!("asset_{}", Uuid::new_v4().simple());
        self.assets
            .insert(asset_id.clone(), format!("{source_path} ({format})"));
        Ok(asset_id)
    }

    fn registered_assets(&self) -> usize {
        self.assets.len()
    }
}

impl AetherRenderService for HeadlessBridge {
    fn set_quality(&mut self, quality: RenderQuality) {
        self.quality = quality;
    }

    fn quality(&self) -> RenderQuality {
        self.quality
    }
}

impl AetherPhysicsAdapter for HeadlessBridge {
    fn set_gravity(&mut self, gravity: [f32; 3]) {
        self.gravity = gravity;
    }

    fn step(&mut self, dt_seconds: f32) {
        if dt_seconds > 0.0 {
            self.sim_time += dt_seconds;
        }
    }

    fn body_count(&self) -> usize {
        self.entities.len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bridge_preserves_stable_entity_ids_across_save_and_load() {
        let mut bridge = HeadlessBridge::default();
        bridge.create_scene("Outpost").unwrap();
        let id = bridge.spawn_entity("Scout Mech", [2.0, 0.0, -3.0]);
        let json = bridge.save_scene("outpost.scene").unwrap();

        let mut restored = HeadlessBridge::default();
        restored.load_scene(&json).unwrap();
        assert_eq!(restored.entity_count(), 1);
        assert!(restored.entities.contains_key(&id));
    }

    #[test]
    fn asset_render_and_physics_adapters_operate_independently() {
        let mut bridge = HeadlessBridge::default();
        let asset_id = bridge.import_asset("models/mech.glb", "glb").unwrap();
        assert!(!asset_id.is_empty());
        assert_eq!(bridge.registered_assets(), 1);

        bridge.set_quality(RenderQuality::Cinematic);
        assert_eq!(bridge.quality(), RenderQuality::Cinematic);

        bridge.set_gravity([0.0, -3.7, 0.0]);
        bridge.step(0.016);
        assert!(bridge.sim_time > 0.0);
    }
}
