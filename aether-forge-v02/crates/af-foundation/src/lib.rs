//! AETHER-owned foundational types, versioned serialization, and validation.
//!
//! This crate is intentionally independent of Bevy so project manifests,
//! scene documents, stable identifiers, and validated commands can be shared
//! across runtime, editor, CLI tooling, and tests without GPU dependencies.

use std::fmt;
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use thiserror::Error;
use uuid::Uuid;

pub const AETHER_PRODUCT_NAME: &str = "AETHER FORGE";
pub const AETHER_SLOGAN: &str = "BUILD THE WORLD. SHAPE THE FUTURE.";
pub const AETHER_VERSION: &str = env!("CARGO_PKG_VERSION");

/// Current supported format version for project manifests.
pub const PROJECT_FORMAT_VERSION: u32 = 1;
/// Current supported format version for serialized scene documents.
pub const SCENE_FORMAT_VERSION: u32 = 1;
/// Maximum allowed absolute coordinate for validated scene transforms (meters).
pub const MAX_WORLD_COORDINATE: f32 = 10_000.0;
/// Minimum allowed absolute scale component for validated transforms.
pub const MIN_OBJECT_SCALE: f32 = 0.01;
/// Maximum allowed absolute scale component for validated transforms.
pub const MAX_OBJECT_SCALE: f32 = 500.0;
/// Maximum length for entity/object names to prevent malformed payloads.
pub const MAX_OBJECT_NAME_LEN: usize = 128;

/// Errors returned by foundation serialization, storage, and validation helpers.
#[derive(Debug, Error)]
pub enum AetherError {
    #[error("unsupported {kind} format version {found} (maximum supported: {supported})")]
    UnsupportedFormatVersion {
        kind: &'static str,
        found: u32,
        supported: u32,
    },

    #[error("validation failed: {0}")]
    Validation(String),

    #[error("JSON serialization error: {0}")]
    Json(#[from] serde_json::Error),

    #[error("I/O error at {path}: {source}")]
    Io {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
}

/// Stable identifier for AETHER scene objects, independent of Bevy's transient `Entity`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct AetherEntityId(pub Uuid);

impl AetherEntityId {
    pub fn new() -> Self {
        Self(Uuid::new_v4())
    }

    pub fn from_uuid(uuid: Uuid) -> Self {
        Self(uuid)
    }

    pub fn short(&self) -> String {
        let full = self.0.to_string();
        full[..8].to_string()
    }
}

impl Default for AetherEntityId {
    fn default() -> Self {
        Self::new()
    }
}

impl fmt::Display for AetherEntityId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.0)
    }
}

/// Versioned project manifest descriptor.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ProjectDescriptor {
    pub name: String,
    pub format_version: u32,
    #[serde(default = "default_active_scene")]
    pub active_scene: String,
}

fn default_active_scene() -> String {
    "scenes/main.aether.json".to_string()
}

impl ProjectDescriptor {
    pub fn new(name: impl Into<String>) -> Self {
        Self {
            name: name.into(),
            format_version: PROJECT_FORMAT_VERSION,
            active_scene: default_active_scene(),
        }
    }

    pub fn validate(&self) -> Result<(), AetherError> {
        if self.format_version > PROJECT_FORMAT_VERSION {
            return Err(AetherError::UnsupportedFormatVersion {
                kind: "project",
                found: self.format_version,
                supported: PROJECT_FORMAT_VERSION,
            });
        }
        if self.name.trim().is_empty() {
            return Err(AetherError::Validation(
                "project name cannot be empty".to_string(),
            ));
        }
        Ok(())
    }

    pub fn from_json_str(raw: &str) -> Result<Self, AetherError> {
        let descriptor: Self = serde_json::from_str(raw)?;
        descriptor.validate()?;
        Ok(descriptor)
    }

    pub fn to_json_pretty(&self) -> Result<String, AetherError> {
        self.validate()?;
        Ok(serde_json::to_string_pretty(self)?)
    }
}

/// Serializable TRS transform (Euler angles stored in degrees for human readability).
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub struct TransformData {
    pub position: [f32; 3],
    pub rotation_deg: [f32; 3],
    pub scale: [f32; 3],
}

impl Default for TransformData {
    fn default() -> Self {
        Self {
            position: [0.0, 0.0, 0.0],
            rotation_deg: [0.0, 0.0, 0.0],
            scale: [1.0, 1.0, 1.0],
        }
    }
}

impl TransformData {
    pub fn from_position(x: f32, y: f32, z: f32) -> Self {
        Self {
            position: [x, y, z],
            ..default_transform()
        }
    }

    pub fn validate(&self) -> Result<(), AetherError> {
        for &v in self
            .position
            .iter()
            .chain(self.rotation_deg.iter())
            .chain(self.scale.iter())
        {
            if !v.is_finite() {
                return Err(AetherError::Validation(
                    "transform contains non-finite float value (NaN/Inf)".to_string(),
                ));
            }
        }
        for &p in &self.position {
            if p.abs() > MAX_WORLD_COORDINATE {
                return Err(AetherError::Validation(format!(
                    "position component {p} exceeds bounds [-{MAX_WORLD_COORDINATE}, {MAX_WORLD_COORDINATE}]"
                )));
            }
        }
        for &s in &self.scale {
            if s.abs() < MIN_OBJECT_SCALE || s.abs() > MAX_OBJECT_SCALE {
                return Err(AetherError::Validation(format!(
                    "scale component {s} outside safe bounds [{MIN_OBJECT_SCALE}, {MAX_OBJECT_SCALE}]"
                )));
            }
        }
        Ok(())
    }
}

fn default_transform() -> TransformData {
    TransformData::default()
}

/// Built-in object categories supported in AETHER FORGE 0.2.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ObjectKind {
    Ground,
    DemoCube,
    Cube,
    Sphere,
    Cylinder,
    Block,
    DirectionalLight,
    PointLight,
    Model,
}

impl ObjectKind {
    pub fn label(self) -> &'static str {
        match self {
            Self::Ground => "Ground",
            Self::DemoCube => "Demo Cube",
            Self::Cube => "Cube",
            Self::Sphere => "Sphere",
            Self::Cylinder => "Cylinder",
            Self::Block => "Block",
            Self::DirectionalLight => "Directional Light",
            Self::PointLight => "Point Light",
            Self::Model => "Model (glTF/GLB)",
        }
    }

    pub fn is_light(self) -> bool {
        matches!(self, Self::DirectionalLight | Self::PointLight)
    }
}

/// Serializable representation of one scene object.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SceneObjectData {
    pub id: AetherEntityId,
    pub name: String,
    pub kind: ObjectKind,
    pub transform: TransformData,
    /// Optional RGBA color override in sRGB `[0.0, 1.0]`.
    #[serde(default)]
    pub color_rgba: [f32; 4],
    /// Optional dimensions `[x, y, z]` for procedural boxes or radius in `[0]`.
    #[serde(default = "default_dimensions")]
    pub dimensions: [f32; 3],
    /// Light intensity (lux for directional lights, lumens for point lights).
    #[serde(default)]
    pub intensity: f32,
    /// Optional project-relative model path for `ObjectKind::Model` (`.glb`/`.gltf`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub asset_path: Option<String>,
}

fn default_dimensions() -> [f32; 3] {
    [1.0, 1.0, 1.0]
}

impl SceneObjectData {
    pub fn validate(&self) -> Result<(), AetherError> {
        let trimmed = self.name.trim();
        if trimmed.is_empty() {
            return Err(AetherError::Validation(
                "object name cannot be empty".to_string(),
            ));
        }
        if trimmed.len() > MAX_OBJECT_NAME_LEN {
            return Err(AetherError::Validation(format!(
                "object name exceeds {MAX_OBJECT_NAME_LEN} bytes"
            )));
        }
        self.transform.validate()?;
        for &c in &self.color_rgba {
            if !c.is_finite() || !(0.0..=1.0).contains(&c) {
                return Err(AetherError::Validation(
                    "color channels must be finite values in [0.0, 1.0]".to_string(),
                ));
            }
        }
        for &d in &self.dimensions {
            if !d.is_finite() || d <= 0.0 || d > MAX_WORLD_COORDINATE {
                return Err(AetherError::Validation(
                    "object dimensions must be positive finite values".to_string(),
                ));
            }
        }
        if !self.intensity.is_finite() || self.intensity < 0.0 {
            return Err(AetherError::Validation(
                "light intensity must be non-negative and finite".to_string(),
            ));
        }
        Ok(())
    }
}

/// Versioned scene document stored locally as JSON (`scenes/main.aether.json`).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SceneDocument {
    pub format_version: u32,
    pub scene_name: String,
    pub objects: Vec<SceneObjectData>,
}

impl SceneDocument {
    pub fn new(scene_name: impl Into<String>, objects: Vec<SceneObjectData>) -> Self {
        Self {
            format_version: SCENE_FORMAT_VERSION,
            scene_name: scene_name.into(),
            objects,
        }
    }

    pub fn validate(&self) -> Result<(), AetherError> {
        if self.format_version > SCENE_FORMAT_VERSION {
            return Err(AetherError::UnsupportedFormatVersion {
                kind: "scene",
                found: self.format_version,
                supported: SCENE_FORMAT_VERSION,
            });
        }
        if self.scene_name.trim().is_empty() {
            return Err(AetherError::Validation(
                "scene_name cannot be empty".to_string(),
            ));
        }
        for obj in &self.objects {
            obj.validate()?;
        }
        Ok(())
    }

    pub fn from_json_str(raw: &str) -> Result<Self, AetherError> {
        let doc: Self = serde_json::from_str(raw)?;
        doc.validate()?;
        Ok(doc)
    }

    pub fn to_json_pretty(&self) -> Result<String, AetherError> {
        self.validate()?;
        Ok(serde_json::to_string_pretty(self)?)
    }

    /// Saves a validated scene document locally, rotating the previous file to
    /// `.bak.json` when it exists and writing via a temporary file rename so
    /// crashes never truncate the user's scene.
    pub fn save_atomic(&self, path: &Path) -> Result<(), AetherError> {
        let payload = self.to_json_pretty()?;
        if let Some(parent) = path.parent()
            && !parent.as_os_str().is_empty()
        {
            fs::create_dir_all(parent).map_err(|source| AetherError::Io {
                path: parent.to_path_buf(),
                source,
            })?;
        }

        if path.exists() {
            let backup_path = backup_path_for(path);
            fs::copy(path, &backup_path).map_err(|source| AetherError::Io {
                path: backup_path,
                source,
            })?;
        }

        let tmp_path = temp_path_for(path);
        fs::write(&tmp_path, payload).map_err(|source| AetherError::Io {
            path: tmp_path.clone(),
            source,
        })?;
        fs::rename(&tmp_path, path).map_err(|source| AetherError::Io {
            path: path.to_path_buf(),
            source,
        })?;
        Ok(())
    }

    /// Loads and validates a scene document without mutating the file on disk.
    pub fn load_from_path(path: &Path) -> Result<Self, AetherError> {
        let raw = fs::read_to_string(path).map_err(|source| AetherError::Io {
            path: path.to_path_buf(),
            source,
        })?;
        Self::from_json_str(&raw)
    }
}

fn backup_path_for(path: &Path) -> PathBuf {
    let mut name = path
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| "scene.json".to_string());
    if let Some(stripped) = name.strip_suffix(".json") {
        name = format!("{stripped}.bak.json");
    } else {
        name.push_str(".bak");
    }
    path.with_file_name(name)
}

fn temp_path_for(path: &Path) -> PathBuf {
    let name = path
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| "scene.json".to_string());
    path.with_file_name(format!("{name}.tmp"))
}

/// Active viewport manipulation tool mode.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum EditorTool {
    #[default]
    Select,
    Move,
    Rotate,
    Scale,
}

impl EditorTool {
    pub fn label(self) -> &'static str {
        match self {
            Self::Select => "Select",
            Self::Move => "Move",
            Self::Rotate => "Rotate",
            Self::Scale => "Scale",
        }
    }

    pub fn shortcut(self) -> &'static str {
        match self {
            Self::Select => "Q",
            Self::Move => "W",
            Self::Rotate => "E",
            Self::Scale => "R",
        }
    }
}

/// Severity level for the editor console buffer.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LogLevel {
    Info,
    Warn,
    Error,
}

/// Single log line displayed inside the editor Console tab.
#[derive(Debug, Clone)]
pub struct ConsoleEntry {
    pub level: LogLevel,
    pub source: &'static str,
    pub message: String,
}

impl ConsoleEntry {
    pub fn info(source: &'static str, message: impl Into<String>) -> Self {
        Self {
            level: LogLevel::Info,
            source,
            message: message.into(),
        }
    }

    pub fn warn(source: &'static str, message: impl Into<String>) -> Self {
        Self {
            level: LogLevel::Warn,
            source,
            message: message.into(),
        }
    }

    pub fn error(source: &'static str, message: impl Into<String>) -> Self {
        Self {
            level: LogLevel::Error,
            source,
            message: message.into(),
        }
    }
}

/// Structured command schema reserved for future undo/redo and validated AI agents (0.4).
///
/// Every externally produced command MUST pass [`SceneCommand::validate`] before
/// any scene system executes it.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum SceneCommand {
    SpawnObject {
        name: String,
        kind: ObjectKind,
        transform: TransformData,
    },
    SetTransform {
        id: AetherEntityId,
        transform: TransformData,
    },
    DeleteObject {
        id: AetherEntityId,
    },
}

impl SceneCommand {
    pub fn validate(&self) -> Result<(), AetherError> {
        match self {
            Self::SpawnObject {
                name, transform, ..
            } => {
                let trimmed = name.trim();
                if trimmed.is_empty() || trimmed.len() > MAX_OBJECT_NAME_LEN {
                    return Err(AetherError::Validation(
                        "spawn object name is empty or exceeds max length".to_string(),
                    ));
                }
                transform.validate()
            }
            Self::SetTransform { transform, .. } => transform.validate(),
            Self::DeleteObject { .. } => Ok(()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn project_descriptor_round_trips_and_starts_at_format_one() {
        let project = ProjectDescriptor::new("My First World");
        assert_eq!(project.name, "My First World");
        assert_eq!(project.format_version, PROJECT_FORMAT_VERSION);

        let json = project.to_json_pretty().expect("serialize project");
        let parsed = ProjectDescriptor::from_json_str(&json).expect("deserialize project");
        assert_eq!(project, parsed);
    }

    #[test]
    fn project_descriptor_rejects_newer_format_version() {
        let raw = r#"{"name":"Future Project","format_version":99}"#;
        let err = ProjectDescriptor::from_json_str(raw).unwrap_err();
        assert!(matches!(
            err,
            AetherError::UnsupportedFormatVersion {
                kind: "project",
                found: 99,
                supported: 1
            }
        ));
    }

    #[test]
    fn scene_document_round_trips_json() {
        let obj = SceneObjectData {
            id: AetherEntityId::new(),
            name: "Core Monolith".to_string(),
            kind: ObjectKind::Cube,
            transform: TransformData::from_position(0.0, 1.0, 0.0),
            color_rgba: [0.12, 0.72, 0.92, 1.0],
            dimensions: [1.8, 1.8, 1.8],
            intensity: 0.0,
            asset_path: None,
        };
        let scene = SceneDocument::new("Main Scene", vec![obj]);
        let json = scene.to_json_pretty().expect("serialize scene");
        let parsed = SceneDocument::from_json_str(&json).expect("parse scene");
        assert_eq!(scene, parsed);
    }

    #[test]
    fn scene_document_rejects_malformed_json_and_future_versions() {
        assert!(SceneDocument::from_json_str("{not json").is_err());

        let future = r#"{"format_version":42,"scene_name":"Future","objects":[]}"#;
        let err = SceneDocument::from_json_str(future).unwrap_err();
        assert!(matches!(
            err,
            AetherError::UnsupportedFormatVersion {
                kind: "scene",
                found: 42,
                supported: 1
            }
        ));
    }

    #[test]
    fn transform_validation_rejects_nan_and_out_of_bounds() {
        let mut t = TransformData::default();
        t.position[0] = f32::NAN;
        assert!(t.validate().is_err());

        let mut huge = TransformData::default();
        huge.position[1] = MAX_WORLD_COORDINATE + 10.0;
        assert!(huge.validate().is_err());

        let mut zero_scale = TransformData::default();
        zero_scale.scale[2] = 0.0;
        assert!(zero_scale.validate().is_err());
    }

    #[test]
    fn scene_command_validates_spawn_bounds() {
        let ok_cmd = SceneCommand::SpawnObject {
            name: "Beacon".to_string(),
            kind: ObjectKind::Sphere,
            transform: TransformData::from_position(1.0, 2.0, 3.0),
        };
        assert!(ok_cmd.validate().is_ok());

        let bad_cmd = SceneCommand::SpawnObject {
            name: "   ".to_string(),
            kind: ObjectKind::Sphere,
            transform: TransformData::default(),
        };
        assert!(bad_cmd.validate().is_err());
    }
}
