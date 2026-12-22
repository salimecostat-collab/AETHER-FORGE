//! Versioned `.aether` project format, checksum verification, and schema migration.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use thiserror::Error;

pub const CURRENT_FORMAT_VERSION: &str = "1.0.0";
pub const PROJECT_EXTENSION: &str = "aether";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ProjectMetadata {
    pub id: String,
    pub name: String,
    pub author: String,
    pub template: String,
    pub created_utc: String,
    pub modified_utc: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct EngineSettings {
    pub default_scene: String,
    pub lighting_preset: String,
    pub target_platforms: Vec<String>,
    pub offline_mode_enabled: bool,
    pub ai_provider_mode: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct AetherProject {
    pub format: String,
    pub format_version: String,
    pub engine_version: String,
    pub metadata: ProjectMetadata,
    pub settings: EngineSettings,
    pub enabled_plugins: Vec<String>,
    pub content_checksum: String,
    pub active_scene: Value,
}

#[derive(Debug, Error)]
pub enum ProjectFormatError {
    #[error("JSON parse error: {0}")]
    Parse(#[from] serde_json::Error),
    #[error("Unsupported or missing project format: {0}")]
    UnsupportedFormat(String),
    #[error("Checksum mismatch: expected {expected}, computed {actual}")]
    ChecksumMismatch { expected: String, actual: String },
}

/// Deterministic FNV-1a 64-bit checksum for lightweight integrity verification.
pub fn fnv1a_hex(input: &[u8]) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for byte in input {
        hash ^= *byte as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("{:016x}", hash)
}

pub fn compute_scene_checksum(scene: &Value) -> String {
    let canonical = serde_json::to_vec(scene).unwrap_or_default();
    fnv1a_hex(&canonical)
}

impl AetherProject {
    pub fn new(id: String, name: String, template: String, active_scene: Value) -> Self {
        let checksum = compute_scene_checksum(&active_scene);
        Self {
            format: "aether-project".to_string(),
            format_version: CURRENT_FORMAT_VERSION.to_string(),
            engine_version: "1.0.0".to_string(),
            metadata: ProjectMetadata {
                id,
                name,
                author: "Aether Creator".to_string(),
                template,
                created_utc: "2026-01-01T00:00:00Z".to_string(),
                modified_utc: "2026-01-01T00:00:00Z".to_string(),
            },
            settings: EngineSettings {
                default_scene: "Scenes/Main.scene".to_string(),
                lighting_preset: "reactor".to_string(),
                target_platforms: vec!["windows".to_string(), "linux".to_string()],
                offline_mode_enabled: true,
                ai_provider_mode: "hybrid".to_string(),
            },
            enabled_plugins: vec!["com.aether.procedural-worlds".to_string()],
            content_checksum: checksum,
            active_scene,
        }
    }

    pub fn verify_checksum(&self) -> Result<(), ProjectFormatError> {
        let actual = compute_scene_checksum(&self.active_scene);
        if actual != self.content_checksum {
            return Err(ProjectFormatError::ChecksumMismatch {
                expected: self.content_checksum.clone(),
                actual,
            });
        }
        Ok(())
    }
}

/// Migrates legacy unversioned `scene.json` payloads or `0.x` `.aether` projects to `1.0.0`.
pub fn migrate_to_current(raw_json: &str) -> Result<AetherProject, ProjectFormatError> {
    let value: Value = serde_json::from_str(raw_json)?;

    // Already a 1.0.0 .aether project
    if value.get("format").and_then(Value::as_str) == Some("aether-project")
        && value.get("format_version").and_then(Value::as_str) == Some(CURRENT_FORMAT_VERSION)
    {
        let project: AetherProject = serde_json::from_value(value)?;
        return Ok(project);
    }

    // Legacy 0.9.x .aether project without checksum or target_platforms
    if value.get("format").and_then(Value::as_str) == Some("aether-project") {
        let name = value
            .pointer("/metadata/name")
            .and_then(Value::as_str)
            .unwrap_or("Migrated Project")
            .to_string();
        let id = value
            .pointer("/metadata/id")
            .and_then(Value::as_str)
            .unwrap_or("proj_migrated")
            .to_string();
        let scene = value.get("active_scene").cloned().unwrap_or_else(|| Value::Object(Default::default()));
        return Ok(AetherProject::new(id, name, "migrated".to_string(), scene));
    }

    // Legacy raw scene.json (has `objects` array)
    if value.get("objects").and_then(Value::as_array).is_some() {
        let name = value
            .get("name")
            .and_then(Value::as_str)
            .unwrap_or("Imported Scene")
            .to_string();
        return Ok(AetherProject::new(
            "proj_migrated_scene".to_string(),
            name,
            "legacy_scene_json".to_string(),
            value,
        ));
    }

    Err(ProjectFormatError::UnsupportedFormat(
        "Expected an .aether project file or legacy scene.json with an objects array.".to_string(),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn creates_and_verifies_checksum() {
        let scene = json!({ "name": "Test", "objects": [] });
        let proj = AetherProject::new("id1".into(), "Demo".into(), "blank".into(), scene);
        assert!(proj.verify_checksum().is_ok());
    }

    #[test]
    fn migrates_legacy_scene_json() {
        let legacy = r#"{"name":"Old Room","lightingPreset":"studio","objects":[]}"#;
        let migrated = migrate_to_current(legacy).expect("migration succeeds");
        assert_eq!(migrated.format_version, CURRENT_FORMAT_VERSION);
        assert_eq!(migrated.metadata.name, "Old Room");
        assert!(migrated.verify_checksum().is_ok());
    }
}
