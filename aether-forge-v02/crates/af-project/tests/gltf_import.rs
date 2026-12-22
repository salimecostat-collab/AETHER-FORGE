use std::fs;
use std::path::PathBuf;

use af_project::{
    ASSET_MANIFEST_SCHEMA_VERSION, AssetManifestV1, AssetOriginKind, AssetRegistry, GltfFormat,
    ImportPolicy, ProjectError, ProjectWorkspace, check_reimport_needed, import_model,
    inspect_glb_bytes, inspect_gltf_json, reimport_model,
};
use uuid::Uuid;

struct TempDirGuard(PathBuf);

impl TempDirGuard {
    fn new(label: &str) -> Self {
        let dir = std::env::temp_dir().join(format!("aether_gltf_test_{label}_{}", Uuid::new_v4()));
        fs::create_dir_all(&dir).expect("create temp test dir");
        Self(dir)
    }
    fn path(&self) -> &PathBuf {
        &self.0
    }
}

impl Drop for TempDirGuard {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

/// Builds a strictly valid GLB v2 binary buffer containing a JSON chunk.
fn make_valid_glb_v2(json: &str) -> Vec<u8> {
    let mut json_bytes = json.as_bytes().to_vec();
    // glTF 2.0 spec requires JSON chunk length padded to 4-byte boundary with spaces (0x20).
    while json_bytes.len() % 4 != 0 {
        json_bytes.push(b' ');
    }
    let chunk_len = json_bytes.len() as u32;
    let total_len = 12 + 8 + chunk_len;

    let mut out = Vec::with_capacity(total_len as usize);
    out.extend_from_slice(b"glTF"); // magic
    out.extend_from_slice(&2_u32.to_le_bytes()); // version 2
    out.extend_from_slice(&total_len.to_le_bytes()); // total length
    out.extend_from_slice(&chunk_len.to_le_bytes()); // JSON chunk length
    out.extend_from_slice(&0x4E4F_534A_u32.to_le_bytes()); // JSON chunk type
    out.extend_from_slice(&json_bytes);
    out
}

#[test]
fn import_valid_glb_preserves_source_writes_manifest_and_flags_unknown_license() {
    let temp = TempDirGuard::new("valid_glb");
    let ws = ProjectWorkspace::create(temp.path().join("Project"), "Project")
        .expect("create workspace");

    let ext_dir = temp.path().join("external");
    fs::create_dir_all(&ext_dir).expect("create ext dir");
    let glb_path = ext_dir.join("sci_fi_crate.glb");
    let glb_bytes = make_valid_glb_v2(
        r#"{"asset":{"version":"2.0"},"scenes":[{}],"nodes":[{}],"meshes":[{"name":"Crate"}],"materials":[{"name":"Alloy"}]}"#,
    );
    fs::write(&glb_path, &glb_bytes).expect("write valid glb");

    let outcome = import_model(&ws, &glb_path, ImportPolicy::CopyIntoProject, None, None)
        .expect("import valid glb");

    assert!(!outcome.reimported);
    assert!(outcome.missing_dependencies.is_empty());
    assert_eq!(outcome.manifest.schema_version, ASSET_MANIFEST_SCHEMA_VERSION);
    assert_eq!(outcome.manifest.origin.kind, AssetOriginKind::UserImport);
    assert_eq!(outcome.manifest.source.relative_path, "Assets/Models/sci_fi_crate.glb");
    assert!(outcome.manifest.source.content_hash.starts_with("sha256:"));
    // Unknown licenses must ALWAYS be flagged for review.
    assert_eq!(outcome.manifest.license.identifier, "unknown");
    assert!(outcome.manifest.license.review_required);

    // Original source file must remain untouched.
    assert_eq!(fs::read(&glb_path).expect("read original"), glb_bytes);

    // Sidecar manifest & registry must persist on disk.
    let loaded_manifest =
        AssetManifestV1::load_for_asset(&ws.root_dir, &outcome.manifest.source.relative_path)
            .expect("load sidecar manifest");
    assert_eq!(loaded_manifest.asset_id, outcome.manifest.asset_id);

    let registry = AssetRegistry::load(&ws.root_dir).expect("load registry");
    assert_eq!(registry.entries.len(), 1);
    assert_eq!(registry.entries[0].id, outcome.manifest.asset_id);
}

#[test]
fn import_gltf_copies_external_dependencies_and_reports_missing_resources() {
    let temp = TempDirGuard::new("gltf_deps");
    let ws = ProjectWorkspace::create(temp.path().join("Project"), "Project")
        .expect("create workspace");

    let ext_dir = temp.path().join("external");
    fs::create_dir_all(&ext_dir).expect("create ext dir");
    let gltf_path = ext_dir.join("beacon.gltf");
    let gltf_json = r#"{
        "asset": { "version": "2.0" },
        "buffers": [{ "uri": "beacon.bin", "byteLength": 4 }],
        "images": [
            { "uri": "albedo.png" },
            { "uri": "missing_normal.png" }
        ],
        "scenes": [{}]
    }"#;
    fs::write(&gltf_path, gltf_json).expect("write gltf");
    fs::write(ext_dir.join("beacon.bin"), [0_u8, 1, 2, 3]).expect("write bin");
    fs::write(ext_dir.join("albedo.png"), [137_u8, 80, 78, 71]).expect("write png stub");

    let outcome = import_model(&ws, &gltf_path, ImportPolicy::CopyIntoProject, None, None)
        .expect("import gltf with partial deps");

    assert_eq!(outcome.missing_dependencies, vec!["missing_normal.png"]);
    assert!(ws.root_dir.join("Assets/Models/beacon.bin").is_file());
    assert!(ws.root_dir.join("Assets/Models/albedo.png").is_file());
    assert_eq!(outcome.manifest.dependencies.len(), 3);
    assert_eq!(
        outcome
            .manifest
            .dependencies
            .iter()
            .filter(|d| !d.present)
            .count(),
        1
    );
}

#[test]
fn detects_changed_source_hash_and_reimports_with_same_stable_asset_id() {
    let temp = TempDirGuard::new("reimport");
    let ws = ProjectWorkspace::create(temp.path().join("Project"), "Project")
        .expect("create workspace");

    let src = temp.path().join("drone.glb");
    let v1 = make_valid_glb_v2(r#"{"asset":{"version":"2.0"},"meshes":[{"name":"V1"}]}"#);
    fs::write(&src, &v1).expect("write v1 glb");

    let first = import_model(&ws, &src, ImportPolicy::CopyIntoProject, None, None)
        .expect("initial import");

    let check_clean = check_reimport_needed(&ws, &first.manifest.source.relative_path, &src)
        .expect("check unchanged");
    assert!(!check_clean.needs_reimport);

    let v2 = make_valid_glb_v2(r#"{"asset":{"version":"2.0"},"meshes":[{"name":"V2_Updated"}]}"#);
    fs::write(&src, &v2).expect("write v2 glb");

    let check_dirty = check_reimport_needed(&ws, &first.manifest.source.relative_path, &src)
        .expect("check changed");
    assert!(check_dirty.needs_reimport);
    assert_ne!(check_dirty.recorded_hash, check_dirty.current_hash);

    let reimported = reimport_model(
        &ws,
        first.manifest.asset_id,
        &first.manifest.source.relative_path,
        &src,
        ImportPolicy::CopyIntoProject,
    )
    .expect("reimport");

    assert!(reimported.reimported);
    assert_eq!(reimported.manifest.asset_id, first.manifest.asset_id);
    assert_eq!(reimported.manifest.source.content_hash, check_dirty.current_hash);
}

#[test]
fn rejects_malformed_glb_traversal_uris_and_remote_urls() {
    // Bad magic bytes
    assert!(inspect_glb_bytes(b"NOPE0123456789012345", None).is_err());

    // Unsupported GLB version 1
    let mut bad_ver = make_valid_glb_v2(r#"{"asset":{"version":"2.0"}}"#);
    bad_ver[4..8].copy_from_slice(&1_u32.to_le_bytes());
    assert!(inspect_glb_bytes(&bad_ver, None).is_err());

    // Valid GLB inspection format tag
    let ok = make_valid_glb_v2(r#"{"asset":{"version":"2.0"},"scenes":[{}]}"#);
    let insp = inspect_glb_bytes(&ok, None).expect("valid glb inspect");
    assert_eq!(insp.format, GltfFormat::Glb);
    assert_eq!(insp.scene_count, 1);

    // Path traversal rejected
    let traversal = r#"{"asset":{"version":"2.0"},"images":[{"uri":"../../secret.png"}]}"#;
    let err = inspect_gltf_json(traversal, None).unwrap_err();
    assert!(matches!(err, ProjectError::InvalidRelativePath(_)));

    // Remote HTTP URI rejected for local safety
    let remote = r#"{"asset":{"version":"2.0"},"images":[{"uri":"https://example.com/tex.png"}]}"#;
    let err = inspect_gltf_json(remote, None).unwrap_err();
    assert!(matches!(err, ProjectError::Validation(_)));
}
