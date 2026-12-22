//! Asset registry storing stable UUIDs, relative paths, types, SHA-256 hashes,
//! import settings, and arbitrary metadata.
//!
//! Scope note (explicit): This module provides **registry and integrity auditing**
//! only. It is NOT a full glTF/KTX2 geometry/texture importer and never silently
//! deletes or modifies source asset files on disk.

use std::collections::{BTreeMap, HashSet};
use std::fmt::Write as _;
use std::fs;
use std::path::{Component, Path, PathBuf};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::{ProjectError, write_atomic_with_backup};

pub const ASSET_REGISTRY_SCHEMA_VERSION: u32 = 1;
pub const ASSET_REGISTRY_FILE: &str = "Assets/asset_registry.json";

/// High-level asset category tracked by the registry.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum AssetType {
    Model,
    Material,
    Texture,
    Audio,
    Script,
    Scene,
    Other,
}

impl AssetType {
    pub fn label(self) -> &'static str {
        match self {
            Self::Model => "Model",
            Self::Material => "Material",
            Self::Texture => "Texture",
            Self::Audio => "Audio",
            Self::Script => "Script",
            Self::Scene => "Scene",
            Self::Other => "Other",
        }
    }
}

/// Extensible import configuration metadata stored alongside each registered asset.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct AssetImportSettings {
    pub generate_mipmaps: bool,
    pub compress_textures: bool,
    pub scale_factor: f32,
}

impl Default for AssetImportSettings {
    fn default() -> Self {
        Self {
            generate_mipmaps: true,
            compress_textures: false,
            scale_factor: 1.0,
        }
    }
}

/// Single registered asset record.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct AssetEntry {
    pub id: Uuid,
    /// Normalized slash-separated path relative to the project root.
    pub relative_path: String,
    pub asset_type: AssetType,
    /// Lowercase hex SHA-256 digest of the source file bytes at registration time.
    pub sha256: String,
    pub file_size_bytes: u64,
    #[serde(default)]
    pub import_settings: AssetImportSettings,
    #[serde(default)]
    pub metadata: BTreeMap<String, String>,
}

/// Non-destructive integrity report produced by [`AssetRegistry::verify_integrity`].
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct AssetAuditReport {
    pub total_entries: usize,
    pub missing_paths: Vec<String>,
    pub hash_mismatches: Vec<String>,
    pub duplicate_ids: Vec<Uuid>,
}

impl AssetAuditReport {
    pub fn is_clean(&self) -> bool {
        self.missing_paths.is_empty()
            && self.hash_mismatches.is_empty()
            && self.duplicate_ids.is_empty()
    }
}

/// Versioned asset registry serialized at `Assets/asset_registry.json`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct AssetRegistry {
    pub schema_version: u32,
    pub entries: Vec<AssetEntry>,
}

impl Default for AssetRegistry {
    fn default() -> Self {
        Self {
            schema_version: ASSET_REGISTRY_SCHEMA_VERSION,
            entries: Vec::new(),
        }
    }
}

impl AssetRegistry {
    pub fn new() -> Self {
        Self::default()
    }

    /// Registers an existing file inside `project_root`, computing its SHA-256 hash.
    /// Rejects absolute paths, `..` traversal, missing files, duplicate UUIDs, and
    /// duplicate normalized relative paths.
    pub fn register_file(
        &mut self,
        project_root: &Path,
        relative_path: impl AsRef<str>,
        asset_type: AssetType,
        import_settings: AssetImportSettings,
        metadata: BTreeMap<String, String>,
    ) -> Result<AssetEntry, ProjectError> {
        self.register_file_with_id(
            project_root,
            Uuid::new_v4(),
            relative_path,
            asset_type,
            import_settings,
            metadata,
        )
    }

    /// Explicit-ID variant used by migrations and deterministic tests.
    pub fn register_file_with_id(
        &mut self,
        project_root: &Path,
        id: Uuid,
        relative_path: impl AsRef<str>,
        asset_type: AssetType,
        import_settings: AssetImportSettings,
        metadata: BTreeMap<String, String>,
    ) -> Result<AssetEntry, ProjectError> {
        let normalized = normalize_relative_path(relative_path.as_ref())?;

        if self.entries.iter().any(|e| e.id == id) {
            return Err(ProjectError::DuplicateAsset {
                field: "id",
                value: id.to_string(),
            });
        }
        if self.entries.iter().any(|e| e.relative_path == normalized) {
            return Err(ProjectError::DuplicateAsset {
                field: "relative_path",
                value: normalized,
            });
        }

        let full_path = join_normalized(project_root, &normalized);
        if !full_path.is_file() {
            return Err(ProjectError::AssetMissing(full_path));
        }

        let bytes = fs::read(&full_path).map_err(|source| ProjectError::Io {
            path: full_path.clone(),
            source,
        })?;
        let sha256 = sha256_hex(&bytes);

        let entry = AssetEntry {
            id,
            relative_path: normalized,
            asset_type,
            sha256,
            file_size_bytes: bytes.len() as u64,
            import_settings,
            metadata,
        };
        self.entries.push(entry.clone());
        Ok(entry)
    }

    /// Removes only the registry entry without deleting the source asset on disk.
    pub fn unregister(&mut self, id: Uuid) -> Option<AssetEntry> {
        let pos = self.entries.iter().position(|e| e.id == id)?;
        Some(self.entries.remove(pos))
    }

    /// Audits every entry for duplicate IDs, missing files, and SHA-256 drift.
    pub fn verify_integrity(&self, project_root: &Path) -> AssetAuditReport {
        let mut report = AssetAuditReport {
            total_entries: self.entries.len(),
            ..AssetAuditReport::default()
        };
        let mut seen_ids = HashSet::new();

        for entry in &self.entries {
            if !seen_ids.insert(entry.id) {
                report.duplicate_ids.push(entry.id);
            }
            let full_path = join_normalized(project_root, &entry.relative_path);
            if !full_path.is_file() {
                report.missing_paths.push(entry.relative_path.clone());
                continue;
            }
            match fs::read(&full_path) {
                Ok(bytes) => {
                    if sha256_hex(&bytes) != entry.sha256 {
                        report.hash_mismatches.push(entry.relative_path.clone());
                    }
                }
                Err(_) => report.missing_paths.push(entry.relative_path.clone()),
            }
        }
        report
    }

    pub fn load(project_root: &Path) -> Result<Self, ProjectError> {
        let path = project_root.join(ASSET_REGISTRY_FILE);
        if !path.exists() {
            return Ok(Self::new());
        }
        let raw = fs::read_to_string(&path).map_err(|source| ProjectError::Io {
            path: path.clone(),
            source,
        })?;
        let probe: serde_json::Value =
            serde_json::from_str(&raw).map_err(|source| ProjectError::MalformedJson {
                path: path.clone(),
                source,
            })?;
        if let Some(version) = probe.get("schema_version").and_then(|v| v.as_u64())
            && version as u32 > ASSET_REGISTRY_SCHEMA_VERSION
        {
            return Err(ProjectError::UnsupportedSchemaVersion {
                kind: "asset registry",
                found: version as u32,
                supported: ASSET_REGISTRY_SCHEMA_VERSION,
            });
        }
        let registry: Self =
            serde_json::from_str(&raw).map_err(|source| ProjectError::MalformedJson {
                path,
                source,
            })?;
        Ok(registry)
    }

    pub fn save_atomic(
        &self,
        project_root: &Path,
        backups_dir: Option<&Path>,
    ) -> Result<(), ProjectError> {
        let path = project_root.join(ASSET_REGISTRY_FILE);
        let json = serde_json::to_string_pretty(self)?;
        write_atomic_with_backup(&path, &json, backups_dir)
    }
}

/// Validates and normalizes a relative path using forward slashes.
/// Rejects empty strings, absolute paths, drive prefixes, and `..` traversal.
pub fn normalize_relative_path(raw: &str) -> Result<String, ProjectError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(ProjectError::InvalidRelativePath(raw.to_string()));
    }
    let replaced = trimmed.replace('\\', "/");
    let candidate = Path::new(&replaced);
    if candidate.is_absolute() {
        return Err(ProjectError::InvalidRelativePath(raw.to_string()));
    }
    let mut parts = Vec::new();
    for component in candidate.components() {
        match component {
            Component::Normal(s) => parts.push(s.to_string_lossy().into_owned()),
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(ProjectError::InvalidRelativePath(raw.to_string()));
            }
        }
    }
    if parts.is_empty() {
        return Err(ProjectError::InvalidRelativePath(raw.to_string()));
    }
    Ok(parts.join("/"))
}

fn join_normalized(root: &Path, normalized: &str) -> PathBuf {
    let mut out = root.to_path_buf();
    for part in normalized.split('/') {
        out.push(part);
    }
    out
}

pub fn sha256_hex(bytes: &[u8]) -> String {
    let digest = Sha256::digest(bytes);
    let mut hex = String::with_capacity(64);
    for byte in digest {
        let _ = write!(&mut hex, "{byte:02x}");
    }
    hex
}
