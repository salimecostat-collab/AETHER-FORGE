//! Versioned asset manifest schema (`02_ASSET_MANIFEST_SCHEMA.json`) with
//! provenance and licensing metadata.
//!
//! Safety rule: Never invent licenses or commercial usage rights. Unknown
//! licenses are explicitly flagged with `review_required: true`.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{ProjectError, now_utc_rfc3339, write_atomic_with_backup};

pub const ASSET_MANIFEST_SCHEMA_VERSION: &str = "1.0";

/// Provenance category recorded for every imported, procedural, or AI asset.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AssetOriginKind {
    UserImport,
    Procedural,
    AiGenerated,
}

/// Origin/provenance metadata attached to an asset manifest.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct AssetOrigin {
    pub kind: AssetOriginKind,
    pub provider: Option<String>,
    pub model: Option<String>,
    pub created_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub external_source_path: Option<String>,
}

impl AssetOrigin {
    pub fn user_import(external_source_path: Option<String>) -> Self {
        Self {
            kind: AssetOriginKind::UserImport,
            provider: None,
            model: None,
            created_at: now_utc_rfc3339(),
            external_source_path,
        }
    }
}

/// Source file identity and importer provenance.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct AssetSource {
    pub relative_path: String,
    /// Prefixed SHA-256 digest (`sha256:<64 hex chars>`).
    pub content_hash: String,
    pub importer: String,
    pub importer_version: String,
}

/// Per-asset import configuration matching `02_ASSET_MANIFEST_SCHEMA.json`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct AssetManifestImportSettings {
    pub scale_factor: f32,
    pub generate_colliders: bool,
    pub generate_lods: bool,
}

impl Default for AssetManifestImportSettings {
    fn default() -> Self {
        Self {
            scale_factor: 1.0,
            generate_colliders: false,
            generate_lods: false,
        }
    }
}

/// Dependency referenced by a model or material asset (e.g., `.bin` buffer or texture).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct AssetDependency {
    pub relative_path: String,
    pub kind: String,
    pub present: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub content_hash: Option<String>,
}

/// License/rights metadata. Defaults to `"unknown"` with `review_required: true`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct AssetLicense {
    pub identifier: String,
    pub terms_url: Option<String>,
    pub review_required: bool,
}

impl Default for AssetLicense {
    fn default() -> Self {
        Self {
            identifier: "unknown".to_string(),
            terms_url: None,
            review_required: true,
        }
    }
}

/// Sidecar manifest written atomically at `<asset_path>.aether.asset.json`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct AssetManifestV1 {
    pub schema_version: String,
    pub asset_id: Uuid,
    pub display_name: String,
    pub asset_type: String,
    pub origin: AssetOrigin,
    pub source: AssetSource,
    #[serde(default)]
    pub import_settings: AssetManifestImportSettings,
    #[serde(default)]
    pub dependencies: Vec<AssetDependency>,
    #[serde(default)]
    pub license: AssetLicense,
    #[serde(default)]
    pub metadata: BTreeMap<String, String>,
}

impl AssetManifestV1 {
    pub fn sidecar_path_for(asset_path: &Path) -> PathBuf {
        let mut s = asset_path.as_os_str().to_os_string();
        s.push(".aether.asset.json");
        PathBuf::from(s)
    }

    pub fn validate(&self) -> Result<(), ProjectError> {
        if self.schema_version != ASSET_MANIFEST_SCHEMA_VERSION {
            return Err(ProjectError::Validation(format!(
                "unsupported asset manifest schema_version '{}' (expected '{ASSET_MANIFEST_SCHEMA_VERSION}')",
                self.schema_version
            )));
        }
        if self.display_name.trim().is_empty() {
            return Err(ProjectError::Validation(
                "asset display_name cannot be empty".to_string(),
            ));
        }
        if !self.import_settings.scale_factor.is_finite()
            || self.import_settings.scale_factor <= 0.0
        {
            return Err(ProjectError::Validation(
                "asset import scale_factor must be positive and finite".to_string(),
            ));
        }
        Ok(())
    }

    pub fn save_atomic(
        &self,
        project_root: &Path,
        backups_dir: Option<&Path>,
    ) -> Result<PathBuf, ProjectError> {
        self.validate()?;
        let asset_full = project_root.join(&self.source.relative_path);
        let sidecar = Self::sidecar_path_for(&asset_full);
        let json = serde_json::to_string_pretty(self)?;
        write_atomic_with_backup(&sidecar, &json, backups_dir)?;
        Ok(sidecar)
    }

    pub fn load_for_asset(project_root: &Path, relative_path: &str) -> Result<Self, ProjectError> {
        let sidecar = Self::sidecar_path_for(&project_root.join(relative_path));
        let raw = fs::read_to_string(&sidecar).map_err(|source| ProjectError::Io {
            path: sidecar.clone(),
            source,
        })?;
        let manifest: Self =
            serde_json::from_str(&raw).map_err(|source| ProjectError::MalformedJson {
                path: sidecar,
                source,
            })?;
        manifest.validate()?;
        Ok(manifest)
    }
}
