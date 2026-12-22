//! Milestone 0.5A — Pure-Rust GLB/glTF 2.0 inspection, validation, and import pipeline.
//!
//! Responsibilities:
//! - Inspect binary GLB v2 headers/JSON chunks and glTF 2.0 JSON strictly (never trusts
//!   file extensions alone).
//! - Reject malformed headers, unsupported versions, remote URLs, and path-traversal URIs.
//! - Report external `.bin` buffers, textures, and any missing dependencies cleanly.
//! - Copy or reference files according to explicit [`ImportPolicy`] without ever
//!   modifying original source files.
//! - Persist `<asset>.aether.asset.json` (provenance + license review flag) and update
//!   `Assets/asset_registry.json` with stable AETHER asset UUIDs.
//! - Detect changed source SHA-256 hashes and support stable-ID reimport.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Component, Path, PathBuf};

use uuid::Uuid;

use crate::asset_manifest::{
    ASSET_MANIFEST_SCHEMA_VERSION, AssetDependency, AssetLicense, AssetManifestImportSettings,
    AssetManifestV1, AssetOrigin, AssetSource,
};
use crate::asset_registry::{
    AssetImportSettings, AssetRegistry, AssetType, normalize_relative_path, sha256_hex,
};
use crate::manifest::ProjectWorkspace;
use crate::ProjectError;

const GLB_MAGIC: &[u8; 4] = b"glTF";
const GLB_CHUNK_TYPE_JSON: u32 = 0x4E4F_534A; // "JSON" little-endian
const MAX_GLTF_JSON_BYTES: usize = 64 * 1024 * 1024;
const IMPORTER_NAME: &str = "aether_gltf";
const IMPORTER_VERSION: &str = "0.5.0-alpha.1";

/// Detected glTF container format.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum GltfFormat {
    Glb,
    Gltf,
}

impl GltfFormat {
    pub fn extension(self) -> &'static str {
        match self {
            Self::Glb => "glb",
            Self::Gltf => "gltf",
        }
    }
}

/// Explicit policy controlling whether imported files are copied into the project.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ImportPolicy {
    /// Copy model and local relative dependencies into `Assets/Models/`.
    CopyIntoProject,
    /// Reference a file already located inside the project root without copying.
    ReferenceInPlace,
}

/// Structured inspection summary returned before/during import.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GltfInspection {
    pub format: GltfFormat,
    pub spec_version: String,
    pub scene_count: usize,
    pub node_count: usize,
    pub mesh_count: usize,
    pub material_count: usize,
    /// Validated relative external URIs (e.g. `.bin`, `.png`, `.jpg`).
    pub external_uris: Vec<String>,
    /// Embedded `data:` URIs count (informational; no disk copy required).
    pub embedded_data_uri_count: usize,
    /// Missing external files relative to the inspected source directory.
    pub missing_dependencies: Vec<String>,
    /// Non-fatal warnings (e.g. embedded data URIs or unsupported extensions).
    pub warnings: Vec<String>,
}

/// Result of importing or reimporting a GLB/glTF asset.
#[derive(Debug, Clone)]
pub struct ImportOutcome {
    pub manifest: AssetManifestV1,
    pub manifest_path: PathBuf,
    pub missing_dependencies: Vec<String>,
    pub warnings: Vec<String>,
    pub reimported: bool,
}

/// Result of checking whether an imported asset's source file changed on disk.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReimportCheck {
    pub asset_id: Uuid,
    pub recorded_hash: String,
    pub current_hash: String,
    pub needs_reimport: bool,
}

/// Inspects a GLB/glTF file on disk without modifying it.
pub fn inspect_model_file(path: &Path) -> Result<GltfInspection, ProjectError> {
    if !path.is_file() {
        return Err(ProjectError::AssetMissing(path.to_path_buf()));
    }
    let bytes = fs::read(path).map_err(|source| ProjectError::Io {
        path: path.to_path_buf(),
        source,
    })?;
    let base_dir = path.parent().unwrap_or_else(|| Path::new("."));

    // Sniff magic bytes first rather than trusting file extension alone.
    if bytes.len() >= 4 && &bytes[0..4] == GLB_MAGIC {
        inspect_glb_bytes(&bytes, Some(base_dir))
    } else {
        let ext = path
            .extension()
            .and_then(|s| s.to_str())
            .map(|s| s.to_ascii_lowercase())
            .unwrap_or_default();
        if ext == "glb" {
            return Err(ProjectError::Validation(
                "file has .glb extension but is missing the binary 'glTF' magic header".to_string(),
            ));
        }
        if ext != "gltf" {
            return Err(ProjectError::Validation(format!(
                "unsupported model extension '.{ext}' (expected .glb or .gltf)"
            )));
        }
        let raw = std::str::from_utf8(&bytes).map_err(|e| {
            ProjectError::Validation(format!("glTF file is not valid UTF-8: {e}"))
        })?;
        inspect_gltf_json(raw, Some(base_dir))
    }
}

/// Validates binary GLB v2 header, JSON chunk framing, and embedded glTF 2.0 JSON.
pub fn inspect_glb_bytes(
    bytes: &[u8],
    base_dir: Option<&Path>,
) -> Result<GltfInspection, ProjectError> {
    if bytes.len() < 20 {
        return Err(ProjectError::Validation(
            "GLB file is truncated (smaller than 12-byte header + 8-byte JSON chunk header)"
                .to_string(),
        ));
    }
    if &bytes[0..4] != GLB_MAGIC {
        return Err(ProjectError::Validation(
            "invalid GLB magic bytes (expected ASCII 'glTF')".to_string(),
        ));
    }

    let version = read_u32_le(bytes, 4)?;
    if version != 2 {
        return Err(ProjectError::Validation(format!(
            "unsupported GLB version {version} (only glTF/GLB 2.0 is supported)"
        )));
    }

    let declared_length = read_u32_le(bytes, 8)? as usize;
    if declared_length > bytes.len() {
        return Err(ProjectError::Validation(format!(
            "GLB declared length ({declared_length} bytes) exceeds actual file size ({} bytes)",
            bytes.len()
        )));
    }

    let chunk_length = read_u32_le(bytes, 12)? as usize;
    let chunk_type = read_u32_le(bytes, 16)?;
    if chunk_type != GLB_CHUNK_TYPE_JSON {
        return Err(ProjectError::Validation(
            "first GLB chunk is not JSON (expected chunk type 0x4E4F534A)".to_string(),
        ));
    }
    if chunk_length > MAX_GLTF_JSON_BYTES {
        return Err(ProjectError::Validation(format!(
            "GLB JSON chunk ({chunk_length} bytes) exceeds safety limit"
        )));
    }
    let chunk_end = 20_usize
        .checked_add(chunk_length)
        .ok_or_else(|| ProjectError::Validation("GLB chunk length overflow".to_string()))?;
    if chunk_end > declared_length {
        return Err(ProjectError::Validation(
            "GLB JSON chunk extends past declared file length".to_string(),
        ));
    }

    let json_slice = &bytes[20..chunk_end];
    let json_str = std::str::from_utf8(json_slice).map_err(|e| {
        ProjectError::Validation(format!("GLB JSON chunk is not valid UTF-8: {e}"))
    })?;
    let trimmed = json_str.trim_end_matches(|c: char| c == ' ' || c == '\0');
    let mut inspection = inspect_gltf_json(trimmed, base_dir)?;
    inspection.format = GltfFormat::Glb;
    Ok(inspection)
}

/// Validates glTF 2.0 JSON structure and inspects external `buffers`/`images` URIs.
pub fn inspect_gltf_json(
    raw_json: &str,
    base_dir: Option<&Path>,
) -> Result<GltfInspection, ProjectError> {
    if raw_json.len() > MAX_GLTF_JSON_BYTES {
        return Err(ProjectError::Validation(
            "glTF JSON exceeds safety size limit".to_string(),
        ));
    }

    let value: serde_json::Value =
        serde_json::from_str(raw_json).map_err(|source| ProjectError::MalformedJson {
            path: PathBuf::from("<gltf-json>"),
            source,
        })?;

    let spec_version = value
        .get("asset")
        .and_then(|a| a.get("version"))
        .and_then(|v| v.as_str())
        .ok_or_else(|| {
            ProjectError::Validation("glTF JSON missing required 'asset.version' field".to_string())
        })?
        .to_string();

    if !spec_version.starts_with("2.") {
        return Err(ProjectError::Validation(format!(
            "unsupported glTF specification version '{spec_version}' (expected 2.x)"
        )));
    }

    let scene_count = array_len(&value, "scenes");
    let node_count = array_len(&value, "nodes");
    let mesh_count = array_len(&value, "meshes");
    let material_count = array_len(&value, "materials");

    let mut external_uris = Vec::new();
    let mut embedded_data_uri_count = 0_usize;
    let mut missing_dependencies = Vec::new();
    let mut warnings = Vec::new();

    for section in ["buffers", "images"] {
        if let Some(items) = value.get(section).and_then(|v| v.as_array()) {
            for item in items {
                let Some(uri) = item.get("uri").and_then(|u| u.as_str()) else {
                    continue;
                };
                if uri.starts_with("data:") {
                    embedded_data_uri_count += 1;
                    continue;
                }
                let lower = uri.to_ascii_lowercase();
                if lower.starts_with("http://") || lower.starts_with("https://") {
                    return Err(ProjectError::Validation(format!(
                        "remote URI '{uri}' in glTF '{section}' is rejected for local safety"
                    )));
                }
                let normalized = validate_local_uri(uri)?;
                if !external_uris.contains(&normalized) {
                    external_uris.push(normalized.clone());
                    if let Some(dir) = base_dir {
                        let dep_path = join_slash_path(dir, &normalized);
                        if !dep_path.is_file() {
                            missing_dependencies.push(normalized);
                        }
                    }
                }
            }
        }
    }

    if embedded_data_uri_count > 0 {
        warnings.push(format!(
            "Contains {embedded_data_uri_count} embedded data: URI resource(s)."
        ));
    }
    if let Some(exts) = value.get("extensionsRequired").and_then(|v| v.as_array())
        && !exts.is_empty()
    {
        let names: Vec<String> = exts
            .iter()
            .filter_map(|v| v.as_str().map(str::to_string))
            .collect();
        warnings.push(format!(
            "Model declares extensionsRequired (verify Bevy 0.20 support): {}",
            names.join(", ")
        ));
    }

    Ok(GltfInspection {
        format: GltfFormat::Gltf,
        spec_version,
        scene_count,
        node_count,
        mesh_count,
        material_count,
        external_uris,
        embedded_data_uri_count,
        missing_dependencies,
        warnings,
    })
}

/// Imports a GLB/glTF file into a `ProjectWorkspace`, preserving the original source file,
/// creating a sidecar `AssetManifestV1`, and updating `Assets/asset_registry.json`.
pub fn import_model(
    workspace: &ProjectWorkspace,
    source_path: &Path,
    policy: ImportPolicy,
    display_name: Option<String>,
    license_override: Option<AssetLicense>,
) -> Result<ImportOutcome, ProjectError> {
    let existing_id = None;
    execute_import(
        workspace,
        source_path,
        policy,
        display_name,
        license_override,
        existing_id,
    )
}

/// Checks if the external source file's SHA-256 hash differs from the registered manifest hash.
pub fn check_reimport_needed(
    workspace: &ProjectWorkspace,
    relative_path: &str,
    external_source_path: &Path,
) -> Result<ReimportCheck, ProjectError> {
    let manifest = AssetManifestV1::load_for_asset(&workspace.root_dir, relative_path)?;
    if !external_source_path.is_file() {
        return Err(ProjectError::AssetMissing(
            external_source_path.to_path_buf(),
        ));
    }
    let bytes = fs::read(external_source_path).map_err(|source| ProjectError::Io {
        path: external_source_path.to_path_buf(),
        source,
    })?;
    let current_hash = format!("sha256:{}", sha256_hex(&bytes));
    let needs_reimport = current_hash != manifest.source.content_hash;
    Ok(ReimportCheck {
        asset_id: manifest.asset_id,
        recorded_hash: manifest.source.content_hash,
        current_hash,
        needs_reimport,
    })
}

/// Reimports a modified GLB/glTF file while preserving its stable `asset_id`.
pub fn reimport_model(
    workspace: &ProjectWorkspace,
    asset_id: Uuid,
    relative_path: &str,
    source_path: &Path,
    policy: ImportPolicy,
) -> Result<ImportOutcome, ProjectError> {
    let prev = AssetManifestV1::load_for_asset(&workspace.root_dir, relative_path)?;
    if prev.asset_id != asset_id {
        return Err(ProjectError::Validation(format!(
            "asset_id mismatch for '{relative_path}': expected {asset_id}, found {}",
            prev.asset_id
        )));
    }
    execute_import(
        workspace,
        source_path,
        policy,
        Some(prev.display_name),
        Some(prev.license),
        Some(asset_id),
    )
}

fn execute_import(
    workspace: &ProjectWorkspace,
    source_path: &Path,
    policy: ImportPolicy,
    display_name: Option<String>,
    license_override: Option<AssetLicense>,
    preserve_asset_id: Option<Uuid>,
) -> Result<ImportOutcome, ProjectError> {
    let inspection = inspect_model_file(source_path)?;
    let source_bytes = fs::read(source_path).map_err(|source| ProjectError::Io {
        path: source_path.to_path_buf(),
        source,
    })?;
    let source_hash_hex = sha256_hex(&source_bytes);
    let source_dir = source_path.parent().unwrap_or_else(|| Path::new("."));
    let file_name = source_path
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .ok_or_else(|| ProjectError::Validation("source path missing filename".to_string()))?;

    let target_rel = match policy {
        ImportPolicy::CopyIntoProject => {
            let rel = normalize_relative_path(&format!("Assets/Models/{file_name}"))?;
            let dest = workspace.root_dir.join(&rel);
            let backups = workspace.backups_dir();
            if source_path != dest {
                write_bytes_atomic_with_backup(&dest, &source_bytes, Some(&backups))?;
            }
            rel
        }
        ImportPolicy::ReferenceInPlace => {
            let canonical_root = workspace
                .root_dir
                .canonicalize()
                .map_err(|source| ProjectError::Io {
                    path: workspace.root_dir.clone(),
                    source,
                })?;
            let canonical_source =
                source_path
                    .canonicalize()
                    .map_err(|source| ProjectError::Io {
                        path: source_path.to_path_buf(),
                        source,
                    })?;
            let stripped = canonical_source
                .strip_prefix(&canonical_root)
                .map_err(|_| {
                    ProjectError::InvalidRelativePath(format!(
                        "{} is outside project root {}",
                        source_path.display(),
                        workspace.root_dir.display()
                    ))
                })?;
            normalize_relative_path(&stripped.to_string_lossy())?
        }
    };

    let target_parent_rel = Path::new(&target_rel)
        .parent()
        .map(|p| p.to_string_lossy().replace('\\', "/"))
        .unwrap_or_else(|| "Assets/Models".to_string());

    let mut dependencies = Vec::new();
    for uri in &inspection.external_uris {
        let src_dep = join_slash_path(source_dir, uri);
        let dep_rel = normalize_relative_path(&format!("{target_parent_rel}/{uri}"))?;
        if src_dep.is_file() {
            let dep_bytes = fs::read(&src_dep).map_err(|source| ProjectError::Io {
                path: src_dep.clone(),
                source,
            })?;
            let dep_hash = format!("sha256:{}", sha256_hex(&dep_bytes));
            if policy == ImportPolicy::CopyIntoProject {
                let dest_dep = workspace.root_dir.join(&dep_rel);
                if src_dep != dest_dep {
                    write_bytes_atomic_with_backup(
                        &dest_dep,
                        &dep_bytes,
                        Some(&workspace.backups_dir()),
                    )?;
                }
            }
            dependencies.push(AssetDependency {
                relative_path: dep_rel,
                kind: dependency_kind_for(uri),
                present: true,
                content_hash: Some(dep_hash),
            });
        } else {
            dependencies.push(AssetDependency {
                relative_path: dep_rel,
                kind: dependency_kind_for(uri),
                present: false,
                content_hash: None,
            });
        }
    }

    let asset_id = preserve_asset_id.unwrap_or_else(Uuid::new_v4);
    let label = display_name.unwrap_or_else(|| {
        source_path
            .file_stem()
            .map(|s| s.to_string_lossy().replace('_', " "))
            .unwrap_or_else(|| "Imported Model".to_string())
    });

    let mut metadata = BTreeMap::new();
    metadata.insert("format".to_string(), inspection.format.extension().to_string());
    metadata.insert("spec_version".to_string(), inspection.spec_version.clone());
    metadata.insert("scene_count".to_string(), inspection.scene_count.to_string());
    metadata.insert("node_count".to_string(), inspection.node_count.to_string());
    metadata.insert("mesh_count".to_string(), inspection.mesh_count.to_string());
    metadata.insert(
        "material_count".to_string(),
        inspection.material_count.to_string(),
    );

    let manifest = AssetManifestV1 {
        schema_version: ASSET_MANIFEST_SCHEMA_VERSION.to_string(),
        asset_id,
        display_name: label,
        asset_type: "model".to_string(),
        origin: AssetOrigin::user_import(Some(source_path.display().to_string())),
        source: AssetSource {
            relative_path: target_rel.clone(),
            content_hash: format!("sha256:{source_hash_hex}"),
            importer: IMPORTER_NAME.to_string(),
            importer_version: IMPORTER_VERSION.to_string(),
        },
        import_settings: AssetManifestImportSettings::default(),
        dependencies,
        // Never invent a license when none was explicitly provided.
        license: license_override.unwrap_or_default(),
        metadata: metadata.clone(),
    };

    let manifest_path = manifest.save_atomic(&workspace.root_dir, Some(&workspace.backups_dir()))?;

    // Sync Assets/asset_registry.json preserving the stable asset_id.
    let mut registry = AssetRegistry::load(&workspace.root_dir)?;
    registry.unregister(asset_id);
    if let Some(pos) = registry
        .entries
        .iter()
        .position(|e| e.relative_path == target_rel)
    {
        registry.entries.remove(pos);
    }
    registry.register_file_with_id(
        &workspace.root_dir,
        asset_id,
        &target_rel,
        AssetType::Model,
        AssetImportSettings::default(),
        metadata,
    )?;
    registry.save_atomic(&workspace.root_dir, Some(&workspace.backups_dir()))?;

    Ok(ImportOutcome {
        manifest,
        manifest_path,
        missing_dependencies: inspection.missing_dependencies,
        warnings: inspection.warnings,
        reimported: preserve_asset_id.is_some(),
    })
}

fn read_u32_le(bytes: &[u8], offset: usize) -> Result<u32, ProjectError> {
    let slice = bytes
        .get(offset..offset + 4)
        .ok_or_else(|| ProjectError::Validation("unexpected EOF reading GLB header".to_string()))?;
    Ok(u32::from_le_bytes([slice[0], slice[1], slice[2], slice[3]]))
}

fn array_len(value: &serde_json::Value, key: &str) -> usize {
    value
        .get(key)
        .and_then(|v| v.as_array())
        .map(|a| a.len())
        .unwrap_or(0)
}

fn validate_local_uri(uri: &str) -> Result<String, ProjectError> {
    let replaced = uri.replace('\\', "/");
    let path = Path::new(&replaced);
    if path.is_absolute() {
        return Err(ProjectError::InvalidRelativePath(uri.to_string()));
    }
    let mut parts = Vec::new();
    for component in path.components() {
        match component {
            Component::Normal(s) => parts.push(s.to_string_lossy().into_owned()),
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(ProjectError::InvalidRelativePath(uri.to_string()));
            }
        }
    }
    if parts.is_empty() {
        return Err(ProjectError::InvalidRelativePath(uri.to_string()));
    }
    Ok(parts.join("/"))
}

fn join_slash_path(base: &Path, rel: &str) -> PathBuf {
    let mut out = base.to_path_buf();
    for part in rel.split('/') {
        out.push(part);
    }
    out
}

fn dependency_kind_for(uri: &str) -> String {
    let ext = Path::new(uri)
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();
    match ext.as_str() {
        "bin" => "buffer".to_string(),
        "png" | "jpg" | "jpeg" | "ktx2" | "webp" => "texture".to_string(),
        _ => "resource".to_string(),
    }
}

fn write_bytes_atomic_with_backup(
    target: &Path,
    bytes: &[u8],
    backups_dir: Option<&Path>,
) -> Result<(), ProjectError> {
    // Reuse text writer for JSON? For binary GLB/PNG buffers we write raw bytes directly.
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
        let name = target
            .file_name()
            .map(|s| s.to_string_lossy().into_owned())
            .unwrap_or_else(|| "asset.bin".to_string());
        let backup = bdir.join(format!("{name}.{}.bak", Uuid::new_v4()));
        fs::copy(target, &backup).map_err(|source| ProjectError::Io {
            path: backup,
            source,
        })?;
    }
    let tmp_name = target
        .file_name()
        .map(|s| format!("{}.tmp", s.to_string_lossy()))
        .unwrap_or_else(|| "asset.tmp".to_string());
    let tmp = target.with_file_name(tmp_name);
    fs::write(&tmp, bytes).map_err(|source| ProjectError::Io {
        path: tmp.clone(),
        source,
    })?;
    #[cfg(windows)]
    if target.exists() {
        fs::remove_file(target).map_err(|source| ProjectError::Io {
            path: target.to_path_buf(),
            source,
        })?;
    }
    fs::rename(&tmp, target).map_err(|source| ProjectError::Io {
        path: target.to_path_buf(),
        source,
    })?;
    Ok(())
}
