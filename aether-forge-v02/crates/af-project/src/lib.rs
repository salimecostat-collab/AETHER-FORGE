//! AETHER FORGE 0.3 — Project Management, Versioned Scene Serialization, and Asset Registry.
//!
//! Design boundaries:
//! - Completely independent of Bevy and UI crates.
//! - Uses a clearly documented `.aether` JSON descriptor file located directly
//!   inside the project root directory (e.g. `MyFirstWorld/MyFirstWorld.aether`).
//! - Never serializes raw Bevy internals as the public format.
//! - Writes files atomically (write `.tmp` then rename) and creates unique,
//!   non-overwriting backup snapshots inside `Backups/`.
//! - Asset registry tracks metadata and SHA-256 content hashes only; it does not
//!   claim to be a full mesh/texture importer and never deletes source assets.

pub mod asset_manifest;
pub mod asset_registry;
pub mod gltf_import;
pub mod manifest;
pub mod scene_io;

use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use thiserror::Error;

pub use asset_manifest::{
    ASSET_MANIFEST_SCHEMA_VERSION, AssetDependency, AssetLicense, AssetManifestImportSettings,
    AssetManifestV1, AssetOrigin, AssetOriginKind, AssetSource,
};
pub use asset_registry::{
    ASSET_REGISTRY_FILE, ASSET_REGISTRY_SCHEMA_VERSION, AssetAuditReport, AssetEntry,
    AssetImportSettings, AssetRegistry, AssetType,
};
pub use gltf_import::{
    GltfFormat, GltfInspection, ImportOutcome, ImportPolicy, ReimportCheck, check_reimport_needed,
    import_model, inspect_glb_bytes, inspect_gltf_json, inspect_model_file, reimport_model,
};
pub use manifest::{
    AetherProjectManifest, EngineCompatibility, PROJECT_MANIFEST_SCHEMA_VERSION, ProjectSettings,
    ProjectWorkspace,
};
pub use scene_io::{
    LoadedScene, SCENE_SCHEMA_VERSION_V1, SCENE_SCHEMA_VERSION_V2, SceneDocumentV2, SceneEntityV2,
    load_scene_with_migration, migrate_v1_to_v2, save_scene_atomic,
};

/// Errors produced by project manifest, scene IO, migration, and asset registry APIs.
#[derive(Debug, Error)]
pub enum ProjectError {
    #[error("unsupported {kind} schema version {found} (maximum supported: {supported})")]
    UnsupportedSchemaVersion {
        kind: &'static str,
        found: u32,
        supported: u32,
    },

    #[error("project validation failed: {0}")]
    Validation(String),

    #[error("duplicate asset entry ({field}): {value}")]
    DuplicateAsset { field: &'static str, value: String },

    #[error("invalid relative asset path '{0}': must stay inside project root")]
    InvalidRelativePath(String),

    #[error("asset file not found: {0}")]
    AssetMissing(PathBuf),

    #[error("malformed JSON in {path}: {source}")]
    MalformedJson {
        path: PathBuf,
        #[source]
        source: serde_json::Error,
    },

    #[error("JSON serialization error: {0}")]
    Json(#[from] serde_json::Error),

    #[error("foundation error: {0}")]
    Foundation(#[from] af_foundation::AetherError),

    #[error("I/O error at {path}: {source}")]
    Io {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
}

/// Returns the current UTC timestamp formatted as RFC-3339 (`YYYY-MM-DDTHH:MM:SSZ`)
/// using only `std::time::SystemTime` (zero extra date crate dependencies).
pub fn now_utc_rfc3339() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format_unix_utc(secs)
}

fn format_unix_utc(unix_secs: u64) -> String {
    let days = (unix_secs / 86_400) as i64;
    let rem = unix_secs % 86_400;
    let hour = rem / 3_600;
    let minute = (rem % 3_600) / 60;
    let second = rem % 60;

    // Howard Hinnant's civil_from_days algorithm (proleptic Gregorian calendar).
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = y + if m <= 2 { 1 } else { 0 };

    format!("{year:04}-{m:02}-{d:02}T{hour:02}:{minute:02}:{second:02}Z")
}

/// Writes `content` to `target` atomically via a sibling `.tmp` file rename.
/// If `target` already exists and `backups_dir` is provided, copies the previous
/// file into `backups_dir` using a unique filename so existing backups are never
/// silently overwritten.
pub fn write_atomic_with_backup(
    target: &Path,
    content: &str,
    backups_dir: Option<&Path>,
) -> Result<(), ProjectError> {
    if let Some(parent) = target.parent()
        && !parent.as_os_str().is_empty()
    {
        fs::create_dir_all(parent).map_err(|source| ProjectError::Io {
            path: parent.to_path_buf(),
            source,
        })?;
    }

    if target.exists()
        && let Some(bdir) = backups_dir
    {
        fs::create_dir_all(bdir).map_err(|source| ProjectError::Io {
            path: bdir.to_path_buf(),
            source,
        })?;
        let backup_path = next_unique_backup_path(bdir, target);
        fs::copy(target, &backup_path).map_err(|source| ProjectError::Io {
            path: backup_path,
            source,
        })?;
    }

    let file_name = target
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| "file.json".to_string());
    let tmp_path = target.with_file_name(format!("{file_name}.tmp"));

    fs::write(&tmp_path, content).map_err(|source| ProjectError::Io {
        path: tmp_path.clone(),
        source,
    })?;

    // On Windows `fs::rename` may fail if destination exists on older filesystems;
    // remove only after `.tmp` is fully written and backup copy has succeeded.
    #[cfg(windows)]
    if target.exists() {
        fs::remove_file(target).map_err(|source| ProjectError::Io {
            path: target.to_path_buf(),
            source,
        })?;
    }

    fs::rename(&tmp_path, target).map_err(|source| ProjectError::Io {
        path: target.to_path_buf(),
        source,
    })?;

    Ok(())
}

fn next_unique_backup_path(backups_dir: &Path, target: &Path) -> PathBuf {
    let base = target
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| "backup".to_string());
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);

    for seq in 0..10_000_u32 {
        let candidate = if seq == 0 {
            backups_dir.join(format!("{base}.{stamp}.bak"))
        } else {
            backups_dir.join(format!("{base}.{stamp}.{seq}.bak"))
        };
        if !candidate.exists() {
            return candidate;
        }
    }
    backups_dir.join(format!("{base}.{}.bak", uuid::Uuid::new_v4()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unix_utc_formatter_matches_known_epoch() {
        assert_eq!(format_unix_utc(0), "1970-01-01T00:00:00Z");
        assert_eq!(format_unix_utc(1_767_225_600), "2026-01-01T00:00:00Z");
    }
}
