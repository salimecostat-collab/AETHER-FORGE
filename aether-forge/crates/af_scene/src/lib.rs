//! Serializable scene graph supporting save/load JSON compatible with the web editor.

use af_core::{EngineError, EngineResult, Transform};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PbrMaterial {
    pub color: String,
    pub roughness: f32,
    pub metalness: f32,
    pub emissive: String,
    pub emissive_intensity: f32,
    pub wireframe: bool,
}

impl Default for PbrMaterial {
    fn default() -> Self {
        Self {
            color: "#8b98ad".into(),
            roughness: 0.45,
            metalness: 0.35,
            emissive: "#000000".into(),
            emissive_intensity: 0.0,
            wireframe: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SceneNode {
    pub id: Uuid,
    pub name: String,
    pub kind: String,
    pub parent: Option<Uuid>,
    pub visible: bool,
    pub transform: Transform,
    pub material: PbrMaterial,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Scene {
    pub version: String,
    pub name: String,
    pub nodes: Vec<SceneNode>,
}

impl Scene {
    pub fn new(name: impl Into<String>) -> Self {
        Self {
            version: "0.1.0".into(),
            name: name.into(),
            nodes: Vec::new(),
        }
    }

    pub fn add_node(&mut self, name: impl Into<String>, kind: impl Into<String>) -> Uuid {
        let id = Uuid::new_v4();
        self.nodes.push(SceneNode {
            id,
            name: name.into(),
            kind: kind.into(),
            parent: None,
            visible: true,
            transform: Transform::default(),
            material: PbrMaterial::default(),
        });
        id
    }

    pub fn save_json(&self, path: impl AsRef<Path>) -> EngineResult<()> {
        let raw = serde_json::to_string_pretty(self)
            .map_err(|e| EngineError::Serialization(e.to_string()))?;
        fs::write(path, raw).map_err(|e| EngineError::Serialization(e.to_string()))
    }

    pub fn load_json(path: impl AsRef<Path>) -> EngineResult<Self> {
        let raw = fs::read_to_string(path).map_err(|e| EngineError::Serialization(e.to_string()))?;
        serde_json::from_str(&raw).map_err(|e| EngineError::Serialization(e.to_string()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scene_json_roundtrip() {
        let mut s = Scene::new("Core Facility");
        s.add_node("Reactor Core", "reactor_core");
        let serialized = serde_json::to_string(&s).unwrap();
        let parsed: Scene = serde_json::from_str(&serialized).unwrap();
        assert_eq!(parsed.name, "Core Facility");
        assert_eq!(parsed.nodes.len(), 1);
    }
}
