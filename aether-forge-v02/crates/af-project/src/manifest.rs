//! Versioned `.aether` project manifest and workspace directory layout.
//!
//! Format contract (unambiguous):
//! A `.aether` descriptor is a UTF-8 JSON file located directly inside the
//! project root folder: `<ProjectRoot>/<SafeProjectName>.aether`.

use std::fs;
use std::path::{Path, PathBuf};

use af_foundation::AETHER_VERSION;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{ProjectError, now_utc_rfc3339, write_atomic_with_backup};

pub const PROJECT_MANIFEST_SCHEMA_VERSION: u32 = 1;
pub const DEFAULT_SCENE_REL_PATH: &str = "Scenes/Main.scene.json";
pub const DEFAULT_ASSET_ROOT: &str = "Assets";
pub const DEFAULT_SETTINGS_REL_PATH: &str = "Config/project_settings.json";
pub const PROJECT_DIRS: &[&str] = &[
    "Config",
    "Scenes",
    "Assets/Models",
    "Assets/Materials",
    "Assets/Textures",
    "Assets/Audio",
    "Scripts",
    "Plugins",
    "AI/agents",
    "AI/workflows",
    "Builds",
    "Cache",
    "Backups",
];

/// Engine runtime compatibility recorded in every `.aether` manifest.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct EngineCompatibility {
    pub min_engine_version: String,
    pub target_engine_version: String,
    pub bevy_version: String,
}

impl Default for EngineCompatibility {
    fn default() -> Self {
        Self {
            min_engine_version: "0.3.0".to_string(),
            target_engine_version: AETHER_VERSION.to_string(),
            bevy_version: "0.20.1".to_string(),
        }
    }
}

/// Editable project settings persisted in `Config/project_settings.json`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ProjectSettings {
    pub target_fps: u32,
    pub default_grid_visible: bool,
    pub cloud_ai_context_opt_in: bool,
    pub autosave_backups_enabled: bool,
}

impl Default for ProjectSettings {
    fn default() -> Self {
        Self {
            target_fps: 60,
            default_grid_visible: true,
            // Local-first default: cloud sharing must always be explicitly opted into.
            cloud_ai_context_opt_in: false,
            autosave_backups_enabled: true,
        }
    }
}

/// Top-level versioned `.aether` project manifest stored as JSON.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct AetherProjectManifest {
    pub project_id: Uuid,
    pub name: String,
    pub schema_version: u32,
    pub created_at_utc: String,
    pub updated_at_utc: String,
    pub default_scene: String,
    pub asset_root: String,
    pub settings_path: String,
    pub engine_compatibility: EngineCompatibility,
    #[serde(default)]
    pub settings: ProjectSettings,
}

impl AetherProjectManifest {
    pub fn new(name: impl Into<String>) -> Self {
        let now = now_utc_rfc3339();
        Self {
            project_id: Uuid::new_v4(),
            name: name.into(),
            schema_version: PROJECT_MANIFEST_SCHEMA_VERSION,
            created_at_utc: now.clone(),
            updated_at_utc: now,
            default_scene: DEFAULT_SCENE_REL_PATH.to_string(),
            asset_root: DEFAULT_ASSET_ROOT.to_string(),
            settings_path: DEFAULT_SETTINGS_REL_PATH.to_string(),
            engine_compatibility: EngineCompatibility::default(),
            settings: ProjectSettings::default(),
        }
    }

    pub fn validate(&self) -> Result<(), ProjectError> {
        if self.schema_version > PROJECT_MANIFEST_SCHEMA_VERSION {
            return Err(ProjectError::UnsupportedSchemaVersion {
                kind: "project manifest",
                found: self.schema_version,
                supported: PROJECT_MANIFEST_SCHEMA_VERSION,
            });
        }
        if self.name.trim().is_empty() {
            return Err(ProjectError::Validation(
                "project name cannot be empty".to_string(),
            ));
        }
        if self.default_scene.trim().is_empty() || Path::new(&self.default_scene).is_absolute() {
            return Err(ProjectError::InvalidRelativePath(self.default_scene.clone()));
        }
        if self.asset_root.trim().is_empty() || Path::new(&self.asset_root).is_absolute() {
            return Err(ProjectError::InvalidRelativePath(self.asset_root.clone()));
        }
        if self.settings_path.trim().is_empty() || Path::new(&self.settings_path).is_absolute() {
            return Err(ProjectError::InvalidRelativePath(self.settings_path.clone()));
        }
        Ok(())
    }
}

/// Handle to an opened AETHER project directory on disk.
#[derive(Debug, Clone)]
pub struct ProjectWorkspace {
    pub root_dir: PathBuf,
    pub manifest_path: PathBuf,
    pub manifest: AetherProjectManifest,
}

impl ProjectWorkspace {
    /// Creates a new project layout following `03_PROJECT_LAYOUT.md` and writes
    /// `<ProjectName>.aether`, `Config/project_settings.json`, and an initial scene.
    pub fn create(root_dir: impl Into<PathBuf>, name: impl Into<String>) -> Result<Self, ProjectError> {
        let root_dir = root_dir.into();
        let name = name.into();
        let trimmed = name.trim();
        if trimmed.is_empty() {
            return Err(ProjectError::Validation(
                "project name cannot be empty".to_string(),
            ));
        }

        let safe_stem = sanitize_file_stem(trimmed);
        let manifest_path = root_dir.join(format!("{safe_stem}.aether"));
        let manifest = AetherProjectManifest::new(trimmed);
        manifest.validate()?;

        for rel in PROJECT_DIRS {
            let dir = root_dir.join(rel);
            fs::create_dir_all(&dir).map_err(|source| ProjectError::Io { path: dir, source })?;
        }

        let workspace = Self {
            root_dir,
            manifest_path,
            manifest,
        };
        workspace.save_manifest_atomic()?;
        workspace.save_settings_atomic()?;
        Ok(workspace)
    }

    /// Opens an existing project from either its root directory or its `.aether` file path.
    pub fn open(path: impl AsRef<Path>) -> Result<Self, ProjectError> {
        let path = path.as_ref();
        let (root_dir, manifest_path) = if path.is_dir() {
            let found = find_aether_descriptor(path)?;
            (path.to_path_buf(), found)
        } else {
            let parent = path
                .parent()
                .map(|p| p.to_path_buf())
                .unwrap_or_else(|| PathBuf::from("."));
            (parent, path.to_path_buf())
        };

        let raw = fs::read_to_string(&manifest_path).map_err(|source| ProjectError::Io {
            path: manifest_path.clone(),
            source,
        })?;

        // Check schema version first so newer manifests fail cleanly even if new fields exist.
        let header: serde_json::Value =
            serde_json::from_str(&raw).map_err(|source| ProjectError::MalformedJson {
                path: manifest_path.clone(),
                source,
            })?;
        if let Some(version) = header.get("schema_version").and_then(|v| v.as_u64())
            && version as u32 > PROJECT_MANIFEST_SCHEMA_VERSION
        {
            return Err(ProjectError::UnsupportedSchemaVersion {
                kind: "project manifest",
                found: version as u32,
                supported: PROJECT_MANIFEST_SCHEMA_VERSION,
            });
        }

        let mut manifest: AetherProjectManifest =
            serde_json::from_str(&raw).map_err(|source| ProjectError::MalformedJson {
                path: manifest_path.clone(),
                source,
            })?;
        manifest.validate()?;

        // Merge Config/project_settings.json when present on disk.
        let settings_path = root_dir.join(&manifest.settings_path);
        if settings_path.exists() {
            let sraw = fs::read_to_string(&settings_path).map_err(|source| ProjectError::Io {
                path: settings_path.clone(),
                source,
            })?;
            let settings: ProjectSettings =
                serde_json::from_str(&sraw).map_err(|source| ProjectError::MalformedJson {
                    path: settings_path,
                    source,
                })?;
            manifest.settings = settings;
        }

        Ok(Self {
            root_dir,
            manifest_path,
            manifest,
        })
    }

    pub fn backups_dir(&self) -> PathBuf {
        self.root_dir.join("Backups")
    }

    pub fn default_scene_path(&self) -> PathBuf {
        self.root_dir.join(&self.manifest.default_scene)
    }

    pub fn settings_path(&self) -> PathBuf {
        self.root_dir.join(&self.manifest.settings_path)
    }

    pub fn asset_root_dir(&self) -> PathBuf {
        self.root_dir.join(&self.manifest.asset_root)
    }

    /// Saves the `.aether` manifest atomically with non-overwriting backup in `Backups/`.
    pub fn save_manifest_atomic(&self) -> Result<(), ProjectError> {
        self.manifest.validate()?;
        let json = serde_json::to_string_pretty(&self.manifest)?;
        let backups = if self.manifest.settings.autosave_backups_enabled {
            Some(self.backups_dir())
        } else {
            None
        };
        write_atomic_with_backup(&self.manifest_path, &json, backups.as_deref())
    }

    /// Touches `updated_at_utc` and persists the manifest atomically.
    pub fn touch_and_save_manifest(&mut self) -> Result<(), ProjectError> {
        self.manifest.updated_at_utc = now_utc_rfc3339();
        self.save_manifest_atomic()
    }

    /// Saves `Config/project_settings.json` atomically with non-overwriting backup.
    pub fn save_settings_atomic(&self) -> Result<(), ProjectError> {
        let json = serde_json::to_string_pretty(&self.manifest.settings)?;
        let backups = if self.manifest.settings.autosave_backups_enabled {
            Some(self.backups_dir())
        } else {
            None
        };
        write_atomic_with_backup(&self.settings_path(), &json, backups.as_deref())
    }
}

fn find_aether_descriptor(dir: &Path) -> Result<PathBuf, ProjectError> {
    let entries = fs::read_dir(dir).map_err(|source| ProjectError::Io {
        path: dir.to_path_buf(),
        source,
    })?;
    let mut matches = Vec::new();
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_file() && p.extension().and_then(|s| s.to_str()) == Some("aether") {
            matches.push(p);
        }
    }
    matches.sort();
    matches.into_iter().next().ok_or_else(|| {
        ProjectError::Validation(format!(
            "no .aether descriptor found in {}",
            dir.display()
        ))
    })
}

fn sanitize_file_stem(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = cleaned.trim_matches('_');
    if trimmed.is_empty() {
        "AetherProject".to_string()
    } else {
        trimmed.to_string()
    }
}
