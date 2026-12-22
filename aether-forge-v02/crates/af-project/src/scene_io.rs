//! Versioned AETHER scene serialization (v2) with legacy v1 schema migration.
//!
//! Public scene files NEVER contain raw Bevy reflection blobs or transient `Entity` IDs.
//! Every entity is keyed by its stable `AetherEntityId` (UUID v4).

use std::fs;
use std::path::Path;

use af_foundation::{AetherEntityId, ObjectKind, SceneDocument as SceneDocumentV1, TransformData};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{ProjectError, now_utc_rfc3339, write_atomic_with_backup};

pub const SCENE_SCHEMA_VERSION_V1: u32 = 1;
pub const SCENE_SCHEMA_VERSION_V2: u32 = 2;

/// Serializable entity record stored in `*.scene.json` (schema v2).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SceneEntityV2 {
    pub entity_id: AetherEntityId,
    pub name: String,
    pub kind: ObjectKind,
    pub transform: TransformData,
    #[serde(default)]
    pub color_rgba: [f32; 4],
    #[serde(default = "default_dimensions")]
    pub dimensions: [f32; 3],
    #[serde(default)]
    pub intensity: f32,
    #[serde(default)]
    pub tags: Vec<String>,
    /// Optional project-relative path for `ObjectKind::Model` (`.glb`/`.gltf`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub asset_path: Option<String>,
}

fn default_dimensions() -> [f32; 3] {
    [1.0, 1.0, 1.0]
}

impl SceneEntityV2 {
    pub fn validate(&self) -> Result<(), ProjectError> {
        // Reuse af-foundation's SceneObjectData validation logic cleanly.
        let as_v1 = af_foundation::SceneObjectData {
            id: self.entity_id,
            name: self.name.clone(),
            kind: self.kind,
            transform: self.transform,
            color_rgba: self.color_rgba,
            dimensions: self.dimensions,
            intensity: self.intensity,
            asset_path: self.asset_path.clone(),
        };
        as_v1.validate().map_err(ProjectError::Foundation)
    }
}

/// Version 2 AETHER scene document adding stable `scene_id`, timestamps, and entity tags.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SceneDocumentV2 {
    pub schema_version: u32,
    pub scene_id: Uuid,
    pub scene_name: String,
    pub created_at_utc: String,
    pub updated_at_utc: String,
    pub entities: Vec<SceneEntityV2>,
}

impl SceneDocumentV2 {
    pub fn new(scene_name: impl Into<String>, entities: Vec<SceneEntityV2>) -> Self {
        let now = now_utc_rfc3339();
        Self {
            schema_version: SCENE_SCHEMA_VERSION_V2,
            scene_id: Uuid::new_v4(),
            scene_name: scene_name.into(),
            created_at_utc: now.clone(),
            updated_at_utc: now,
            entities,
        }
    }

    pub fn validate(&self) -> Result<(), ProjectError> {
        if self.schema_version > SCENE_SCHEMA_VERSION_V2 {
            return Err(ProjectError::UnsupportedSchemaVersion {
                kind: "scene",
                found: self.schema_version,
                supported: SCENE_SCHEMA_VERSION_V2,
            });
        }
        if self.scene_name.trim().is_empty() {
            return Err(ProjectError::Validation(
                "scene_name cannot be empty".to_string(),
            ));
        }

        let mut seen = std::collections::HashSet::new();
        for entity in &self.entities {
            entity.validate()?;
            if !seen.insert(entity.entity_id) {
                return Err(ProjectError::Validation(format!(
                    "duplicate stable entity_id in scene: {}",
                    entity.entity_id
                )));
            }
        }
        Ok(())
    }

    /// Converts back to `af-foundation`'s v1 DTO when interacting with legacy callers.
    pub fn to_v1_document(&self) -> SceneDocumentV1 {
        let objects = self
            .entities
            .iter()
            .map(|e| af_foundation::SceneObjectData {
                id: e.entity_id,
                name: e.name.clone(),
                kind: e.kind,
                transform: e.transform,
                color_rgba: e.color_rgba,
                dimensions: e.dimensions,
                intensity: e.intensity,
                asset_path: e.asset_path.clone(),
            })
            .collect();
        SceneDocumentV1::new(&self.scene_name, objects)
    }
}

/// Result returned when loading a scene, reporting whether an automatic migration occurred.
#[derive(Debug, Clone)]
pub struct LoadedScene {
    pub document: SceneDocumentV2,
    pub migrated_from: Option<u32>,
}

/// Pure migration function upgrading a legacy v1 scene document (0.2 format) to v2.
/// Preserves every stable `AetherEntityId`, name, transform, color, dimensions, and intensity.
pub fn migrate_v1_to_v2(v1: SceneDocumentV1) -> Result<SceneDocumentV2, ProjectError> {
    v1.validate()?;
    let now = now_utc_rfc3339();
    let entities = v1
        .objects
        .into_iter()
        .map(|obj| SceneEntityV2 {
            entity_id: obj.id,
            name: obj.name,
            kind: obj.kind,
            transform: obj.transform,
            color_rgba: obj.color_rgba,
            dimensions: obj.dimensions,
            intensity: obj.intensity,
            tags: Vec::new(),
            asset_path: obj.asset_path,
        })
        .collect();

    let doc = SceneDocumentV2 {
        schema_version: SCENE_SCHEMA_VERSION_V2,
        scene_id: Uuid::new_v4(),
        scene_name: v1.scene_name,
        created_at_utc: now.clone(),
        updated_at_utc: now,
        entities,
    };
    doc.validate()?;
    Ok(doc)
}

/// Loads a scene JSON file, automatically migrating v1 → v2 in memory without
/// modifying the source file on disk. Rejects malformed JSON and newer schemas.
pub fn load_scene_with_migration(path: &Path) -> Result<LoadedScene, ProjectError> {
    let raw = fs::read_to_string(path).map_err(|source| ProjectError::Io {
        path: path.to_path_buf(),
        source,
    })?;

    let probe: serde_json::Value =
        serde_json::from_str(&raw).map_err(|source| ProjectError::MalformedJson {
            path: path.to_path_buf(),
            source,
        })?;

    let version = probe
        .get("schema_version")
        .or_else(|| probe.get("format_version"))
        .and_then(|v| v.as_u64())
        .map(|v| v as u32)
        .ok_or_else(|| {
            ProjectError::Validation("scene file missing schema_version/format_version".to_string())
        })?;

    match version {
        SCENE_SCHEMA_VERSION_V1 => {
            let v1: SceneDocumentV1 =
                serde_json::from_str(&raw).map_err(|source| ProjectError::MalformedJson {
                    path: path.to_path_buf(),
                    source,
                })?;
            let migrated = migrate_v1_to_v2(v1)?;
            Ok(LoadedScene {
                document: migrated,
                migrated_from: Some(SCENE_SCHEMA_VERSION_V1),
            })
        }
        SCENE_SCHEMA_VERSION_V2 => {
            let doc: SceneDocumentV2 =
                serde_json::from_str(&raw).map_err(|source| ProjectError::MalformedJson {
                    path: path.to_path_buf(),
                    source,
                })?;
            doc.validate()?;
            Ok(LoadedScene {
                document: doc,
                migrated_from: None,
            })
        }
        future => Err(ProjectError::UnsupportedSchemaVersion {
            kind: "scene",
            found: future,
            supported: SCENE_SCHEMA_VERSION_V2,
        }),
    }
}

/// Atomically writes a validated v2 scene file, preserving previous versions in `Backups/`.
pub fn save_scene_atomic(
    path: &Path,
    doc: &mut SceneDocumentV2,
    backups_dir: Option<&Path>,
) -> Result<(), ProjectError> {
    doc.updated_at_utc = now_utc_rfc3339();
    doc.validate()?;
    let json = serde_json::to_string_pretty(doc)?;
    write_atomic_with_backup(path, &json, backups_dir)
}
