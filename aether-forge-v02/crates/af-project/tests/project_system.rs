use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;

use af_foundation::{AetherEntityId, ObjectKind, SceneDocument as SceneDocumentV1, SceneObjectData, TransformData};
use af_project::{
    AssetImportSettings, AssetRegistry, AssetType, PROJECT_MANIFEST_SCHEMA_VERSION, ProjectError,
    ProjectWorkspace, SCENE_SCHEMA_VERSION_V1, SCENE_SCHEMA_VERSION_V2, SceneDocumentV2,
    SceneEntityV2, load_scene_with_migration, save_scene_atomic,
};
use uuid::Uuid;

struct TempDirGuard(PathBuf);

impl TempDirGuard {
    fn new(label: &str) -> Self {
        let dir = std::env::temp_dir().join(format!("aether_forge_test_{label}_{}", Uuid::new_v4()));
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

#[test]
fn create_open_and_verify_project_layout_and_metadata() {
    let temp = TempDirGuard::new("create_open");
    let proj_dir = temp.path().join("MyFirstWorld");

    let mut ws = ProjectWorkspace::create(&proj_dir, "MyFirstWorld").expect("create project");
    assert!(ws.manifest_path.is_file());
    assert!(proj_dir.join("Config/project_settings.json").is_file());
    assert!(proj_dir.join("Scenes").is_dir());
    assert!(proj_dir.join("Assets/Models").is_dir());
    assert!(proj_dir.join("Assets/Materials").is_dir());
    assert!(proj_dir.join("Assets/Textures").is_dir());
    assert!(proj_dir.join("Assets/Audio").is_dir());
    assert!(proj_dir.join("Backups").is_dir());

    ws.manifest.settings.target_fps = 120;
    ws.save_settings_atomic().expect("save settings");
    ws.touch_and_save_manifest().expect("save manifest");

    let reopened = ProjectWorkspace::open(&proj_dir).expect("reopen project by dir");
    assert_eq!(reopened.manifest.project_id, ws.manifest.project_id);
    assert_eq!(reopened.manifest.name, "MyFirstWorld");
    assert_eq!(reopened.manifest.schema_version, PROJECT_MANIFEST_SCHEMA_VERSION);
    assert_eq!(reopened.manifest.settings.target_fps, 120);
    assert!(!reopened.manifest.settings.cloud_ai_context_opt_in);

    // Atomic saves must create non-overwriting backup snapshots in Backups/.
    let backup_count = fs::read_dir(proj_dir.join("Backups"))
        .expect("read backups")
        .count();
    assert!(backup_count >= 2, "expected backups for settings and manifest");
}

#[test]
fn reject_malformed_and_future_version_project_manifest() {
    let temp = TempDirGuard::new("bad_manifest");
    let bad_path = temp.path().join("Broken.aether");
    fs::write(&bad_path, "{ not valid json").expect("write broken json");

    let err = ProjectWorkspace::open(&bad_path).unwrap_err();
    assert!(matches!(err, ProjectError::MalformedJson { .. }));

    let future_path = temp.path().join("Future.aether");
    fs::write(
        &future_path,
        r#"{
            "project_id": "00000000-0000-0000-0000-000000000001",
            "name": "Future World",
            "schema_version": 99
        }"#,
    )
    .expect("write future manifest");

    let err = ProjectWorkspace::open(&future_path).unwrap_err();
    assert!(matches!(
        err,
        ProjectError::UnsupportedSchemaVersion {
            kind: "project manifest",
            found: 99,
            supported: 1
        }
    ));
}

#[test]
fn scene_v2_round_trips_stable_ids_and_rejects_future_schema() {
    let temp = TempDirGuard::new("scene_v2");
    let scene_path = temp.path().join("Scenes/Main.scene.json");
    let backups_dir = temp.path().join("Backups");
    let stable_id = AetherEntityId::new();

    let mut doc = SceneDocumentV2::new(
        "Main Scene",
        vec![SceneEntityV2 {
            entity_id: stable_id,
            name: "Central Cube".to_string(),
            kind: ObjectKind::Cube,
            transform: TransformData {
                position: [1.5, 2.0, -3.5],
                rotation_deg: [0.0, 45.0, 0.0],
                scale: [1.2, 1.2, 1.2],
            },
            color_rgba: [0.13, 0.83, 0.93, 1.0],
            dimensions: [1.8, 1.8, 1.8],
            intensity: 0.0,
            tags: vec!["hero".to_string()],
            asset_path: None,
        }],
    );
    save_scene_atomic(&scene_path, &mut doc, Some(&backups_dir)).expect("save scene");

    let loaded = load_scene_with_migration(&scene_path).expect("reload scene");
    assert_eq!(loaded.migrated_from, None);
    assert_eq!(loaded.document.schema_version, SCENE_SCHEMA_VERSION_V2);
    assert_eq!(loaded.document.scene_id, doc.scene_id);
    assert_eq!(loaded.document.entities[0].entity_id, stable_id);
    assert_eq!(loaded.document.entities[0].name, "Central Cube");
    assert_eq!(
        loaded.document.entities[0].transform.position,
        [1.5, 2.0, -3.5]
    );

    // Unsupported future scene version rejected safely.
    let future_scene = temp.path().join("Scenes/Future.scene.json");
    fs::write(
        &future_scene,
        r#"{"schema_version": 42, "scene_name": "Future"}"#,
    )
    .expect("write future scene");
    let err = load_scene_with_migration(&future_scene).unwrap_err();
    assert!(matches!(
        err,
        ProjectError::UnsupportedSchemaVersion {
            kind: "scene",
            found: 42,
            supported: 2
        }
    ));
}

#[test]
fn migrates_legacy_v1_scene_to_v2_without_losing_entity_ids_or_overwriting_source() {
    let temp = TempDirGuard::new("migrate_v1");
    let legacy_path = temp.path().join("Legacy.scene.json");
    let stable_id = AetherEntityId::new();

    let v1 = SceneDocumentV1::new(
        "Legacy Room",
        vec![SceneObjectData {
            id: stable_id,
            name: "Legacy Monolith".to_string(),
            kind: ObjectKind::Block,
            transform: TransformData::from_position(-2.0, 1.5, 4.0),
            color_rgba: [0.22, 0.27, 0.37, 1.0],
            dimensions: [1.8, 3.0, 1.8],
            intensity: 0.0,
            asset_path: None,
        }],
    );
    let original_json = v1.to_json_pretty().expect("serialize v1");
    fs::write(&legacy_path, &original_json).expect("write v1 scene");

    let loaded = load_scene_with_migration(&legacy_path).expect("migrate v1 -> v2");
    assert_eq!(loaded.migrated_from, Some(SCENE_SCHEMA_VERSION_V1));
    assert_eq!(loaded.document.schema_version, SCENE_SCHEMA_VERSION_V2);
    assert_eq!(loaded.document.scene_name, "Legacy Room");
    assert_eq!(loaded.document.entities.len(), 1);
    assert_eq!(loaded.document.entities[0].entity_id, stable_id);
    assert_eq!(loaded.document.entities[0].name, "Legacy Monolith");

    // Original source file must remain untouched by load-time migration.
    let disk_after = fs::read_to_string(&legacy_path).expect("re-read v1 file");
    assert_eq!(disk_after, original_json);
}

#[test]
fn asset_registry_hashes_files_detects_duplicates_missing_and_traversal() {
    let temp = TempDirGuard::new("assets");
    let ws = ProjectWorkspace::create(temp.path().join("AssetTest"), "AssetTest")
        .expect("create workspace");

    let model_path = ws.root_dir.join("Assets/Models/crate.txt");
    fs::write(&model_path, b"placeholder-mesh-bytes-v1").expect("write dummy asset");

    let mut registry = AssetRegistry::new();
    let mut meta = BTreeMap::new();
    meta.insert("author".to_string(), "AETHER".to_string());

    let entry = registry
        .register_file(
            &ws.root_dir,
            "Assets/Models/crate.txt",
            AssetType::Model,
            AssetImportSettings::default(),
            meta,
        )
        .expect("register asset");

    assert_eq!(entry.sha256.len(), 64);
    assert!(registry.verify_integrity(&ws.root_dir).is_clean());

    // Reject duplicate ID.
    let dup_id_err = registry
        .register_file_with_id(
            &ws.root_dir,
            entry.id,
            "Assets/Models/crate.txt",
            AssetType::Model,
            AssetImportSettings::default(),
            BTreeMap::new(),
        )
        .unwrap_err();
    assert!(matches!(dup_id_err, ProjectError::DuplicateAsset { field: "id", .. }));

    // Reject path traversal outside project root.
    let traversal_err = registry
        .register_file(
            &ws.root_dir,
            "../outside.png",
            AssetType::Texture,
            AssetImportSettings::default(),
            BTreeMap::new(),
        )
        .unwrap_err();
    assert!(matches!(traversal_err, ProjectError::InvalidRelativePath(_)));

    // Persist and reload registry.
    registry
        .save_atomic(&ws.root_dir, Some(&ws.backups_dir()))
        .expect("save registry");
    let reloaded = AssetRegistry::load(&ws.root_dir).expect("reload registry");
    assert_eq!(reloaded.entries.len(), 1);
    assert_eq!(reloaded.entries[0].sha256, entry.sha256);

    // Unregister must NEVER delete the source file on disk.
    let mut copy = reloaded.clone();
    copy.unregister(entry.id);
    assert!(model_path.is_file(), "unregister must preserve source asset on disk");

    // Detect hash drift and missing files.
    fs::write(&model_path, b"modified-bytes").expect("modify asset");
    let drift_report = reloaded.verify_integrity(&ws.root_dir);
    assert_eq!(drift_report.hash_mismatches, vec!["Assets/Models/crate.txt"]);

    fs::remove_file(&model_path).expect("remove temp asset");
    let missing_report = reloaded.verify_integrity(&ws.root_dir);
    assert_eq!(missing_report.missing_paths, vec!["Assets/Models/crate.txt"]);
}
