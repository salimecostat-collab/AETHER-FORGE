//! Plugin manifest schema (`02_PLUGIN_MANIFEST_SCHEMA.json` v0.7) parsing and
//! strict boundary validation.
//!
//! Safety guarantees:
//! - Unknown fields are rejected (`#[serde(deny_unknown_fields)]`).
//! - Manifest payload byte size is bounded (`MAX_MANIFEST_BYTES`).
//! - Plugin IDs, SemVer 2.0.0 strings, capabilities, SHA-256 digests, and
//!   project-relative entrypoints are strictly validated before entering the registry.

use std::collections::{BTreeMap, BTreeSet};
use std::fmt;

use semver::{Version, VersionReq};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::PluginError;

/// Exact manifest schema version required by `02_PLUGIN_MANIFEST_SCHEMA.json`.
pub const PLUGIN_MANIFEST_VERSION_0_7: &str = "0.7";
/// Maximum accepted raw JSON manifest size (256 KiB) to prevent memory abuse.
pub const MAX_MANIFEST_BYTES: usize = 256 * 1024;
/// Maximum plugin display name length in characters.
pub const MAX_NAME_LEN: usize = 80;
/// Maximum plugin description length in characters.
pub const MAX_DESCRIPTION_LEN: usize = 1000;
/// Maximum publisher name length in characters.
pub const MAX_PUBLISHER_LEN: usize = 120;
/// Maximum license string length in characters.
pub const MAX_LICENSE_LEN: usize = 80;
/// Maximum entrypoint path length in characters.
pub const MAX_ENTRYPOINT_LEN: usize = 240;
/// Maximum signature string length in characters.
pub const MAX_SIGNATURE_LEN: usize = 4096;
/// Maximum key_id length in characters.
pub const MAX_KEY_ID_LEN: usize = 128;

/// Validated reverse-domain plugin identifier matching:
/// `^[a-z][a-z0-9]*(\.[a-z][a-z0-9-]*){1,5}$`
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct PluginId(String);

impl PluginId {
    pub fn parse(raw: &str) -> Result<Self, PluginError> {
        if !is_valid_plugin_id(raw) {
            return Err(PluginError::InvalidPluginId(raw.to_string()));
        }
        Ok(Self(raw.to_string()))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl fmt::Display for PluginId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

fn is_valid_plugin_id(s: &str) -> bool {
    let segments: Vec<&str> = s.split('.').collect();
    // 1 leading segment + 1..=5 dot-separated segments => 2..=6 total segments.
    if !(2..=6).contains(&segments.len()) {
        return false;
    }
    for (idx, seg) in segments.iter().enumerate() {
        let mut chars = seg.chars();
        let Some(first) = chars.next() else {
            return false;
        };
        if !first.is_ascii_lowercase() {
            return false;
        }
        if idx == 0 {
            if !chars.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit()) {
                return false;
            }
        } else if !chars.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-') {
            return false;
        }
    }
    true
}

/// Plugin execution profile separating editor extensions from runtime/game plugins.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PluginType {
    Editor,
    Runtime,
    AssetImporter,
    Tooling,
}

impl PluginType {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Editor => "editor",
            Self::Runtime => "runtime",
            Self::AssetImporter => "asset_importer",
            Self::Tooling => "tooling",
        }
    }
}

/// Supported target OS/architecture identifiers from `02_PLUGIN_MANIFEST_SCHEMA.json`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub enum TargetPlatform {
    #[serde(rename = "windows-x86_64")]
    WindowsX86_64,
    #[serde(rename = "linux-x86_64")]
    LinuxX86_64,
    #[serde(rename = "linux-aarch64")]
    LinuxAarch64,
}

impl TargetPlatform {
    pub fn current() -> Option<Self> {
        #[cfg(all(target_os = "windows", target_arch = "x86_64"))]
        {
            return Some(Self::WindowsX86_64);
        }
        #[cfg(all(target_os = "linux", target_arch = "x86_64"))]
        {
            return Some(Self::LinuxX86_64);
        }
        #[cfg(all(target_os = "linux", target_arch = "aarch64"))]
        {
            return Some(Self::LinuxAarch64);
        }
        #[allow(unreachable_code)]
        None
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::WindowsX86_64 => "windows-x86_64",
            Self::LinuxX86_64 => "linux-x86_64",
            Self::LinuxAarch64 => "linux-aarch64",
        }
    }
}

/// Capabilities defined by `02_PLUGIN_MANIFEST_SCHEMA.json` and `03_PLUGIN_PERMISSIONS.md`.
///
/// Listing a capability in a plugin manifest is a **request**, never authorization.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub enum Capability {
    #[serde(rename = "project.read")]
    ProjectRead,
    #[serde(rename = "project.write")]
    ProjectWrite,
    #[serde(rename = "scene.read")]
    SceneRead,
    #[serde(rename = "scene.write")]
    SceneWrite,
    #[serde(rename = "assets.read")]
    AssetsRead,
    #[serde(rename = "assets.import")]
    AssetsImport,
    #[serde(rename = "assets.export")]
    AssetsExport,
    #[serde(rename = "editor.ui")]
    EditorUi,
    #[serde(rename = "editor.commands")]
    EditorCommands,
    #[serde(rename = "network.http")]
    NetworkHttp,
    #[serde(rename = "filesystem.project_scoped")]
    FilesystemProjectScoped,
    #[serde(rename = "ai.invoke")]
    AiInvoke,
    #[serde(rename = "build.request")]
    BuildRequest,
}

impl Capability {
    pub const ALL: &'static [Capability] = &[
        Self::ProjectRead,
        Self::ProjectWrite,
        Self::SceneRead,
        Self::SceneWrite,
        Self::AssetsRead,
        Self::AssetsImport,
        Self::AssetsExport,
        Self::EditorUi,
        Self::EditorCommands,
        Self::NetworkHttp,
        Self::FilesystemProjectScoped,
        Self::AiInvoke,
        Self::BuildRequest,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::ProjectRead => "project.read",
            Self::ProjectWrite => "project.write",
            Self::SceneRead => "scene.read",
            Self::SceneWrite => "scene.write",
            Self::AssetsRead => "assets.read",
            Self::AssetsImport => "assets.import",
            Self::AssetsExport => "assets.export",
            Self::EditorUi => "editor.ui",
            Self::EditorCommands => "editor.commands",
            Self::NetworkHttp => "network.http",
            Self::FilesystemProjectScoped => "filesystem.project_scoped",
            Self::AiInvoke => "ai.invoke",
            Self::BuildRequest => "build.request",
        }
    }
}

impl fmt::Display for Capability {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

/// Inclusive SemVer API range declared by a plugin.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ApiVersionRange {
    pub min: String,
    pub max: String,
}

impl ApiVersionRange {
    pub fn parse_and_validate(&self) -> Result<(Version, Version), PluginError> {
        let min = parse_strict_semver(&self.min)?;
        let max = parse_strict_semver(&self.max)?;
        if min > max {
            return Err(PluginError::Validation(format!(
                "aether_api.min ({min}) cannot exceed aether_api.max ({max})"
            )));
        }
        Ok((min, max))
    }

    pub fn supports(&self, api_version: &Version) -> Result<bool, PluginError> {
        let (min, max) = self.parse_and_validate()?;
        Ok(api_version >= &min && api_version <= &max)
    }
}

/// Optional host version range and target platform constraints.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct HostCompatibility {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub min: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub platforms: Vec<TargetPlatform>,
}

impl HostCompatibility {
    pub fn validate(&self) -> Result<(), PluginError> {
        let min_v = match &self.min {
            Some(s) => Some(parse_strict_semver(s)?),
            None => None,
        };
        let max_v = match &self.max {
            Some(s) => Some(parse_strict_semver(s)?),
            None => None,
        };
        if let (Some(lo), Some(hi)) = (&min_v, &max_v)
            && lo > hi
        {
            return Err(PluginError::Validation(format!(
                "host_compatibility.min ({lo}) cannot exceed host_compatibility.max ({hi})"
            )));
        }
        let mut seen = BTreeSet::new();
        for &platform in &self.platforms {
            if !seen.insert(platform) {
                return Err(PluginError::Validation(format!(
                    "duplicate platform '{}' in host_compatibility.platforms",
                    platform.as_str()
                )));
            }
        }
        Ok(())
    }

    pub fn supports(
        &self,
        host_version: &Version,
        platform: TargetPlatform,
    ) -> Result<bool, PluginError> {
        self.validate()?;
        if let Some(ref min) = self.min
            && host_version < &parse_strict_semver(min)?
        {
            return Ok(false);
        }
        if let Some(ref max) = self.max
            && host_version > &parse_strict_semver(max)?
        {
            return Ok(false);
        }
        if !self.platforms.is_empty() && !self.platforms.contains(&platform) {
            return Ok(false);
        }
        Ok(true)
    }
}

/// Plugin dependency declaration matching `02_PLUGIN_MANIFEST_SCHEMA.json`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PluginDependency {
    pub id: String,
    pub version_req: String,
}

impl PluginDependency {
    pub fn validate(&self) -> Result<VersionReq, PluginError> {
        if !is_valid_plugin_id(&self.id) {
            return Err(PluginError::InvalidPluginId(self.id.clone()));
        }
        VersionReq::parse(&self.version_req).map_err(|e| PluginError::InvalidVersion {
            value: self.version_req.clone(),
            reason: format!("invalid dependency version_req: {e}"),
        })
    }
}

/// Package integrity metadata (actual signature verification is deferred to 0.7D).
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PluginIntegrity {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sha256: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub signature: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub key_id: Option<String>,
}

impl PluginIntegrity {
    pub fn validate(&self) -> Result<(), PluginError> {
        if let Some(ref hash) = self.sha256
            && (hash.len() != 64 || !hash.bytes().all(|b| b.is_ascii_hexdigit()))
        {
            return Err(PluginError::Validation(
                "integrity.sha256 must be exactly 64 hexadecimal characters".to_string(),
            ));
        }
        if let Some(ref sig) = self.signature {
            if sig.is_empty() || sig.chars().count() > MAX_SIGNATURE_LEN {
                return Err(PluginError::Validation(format!(
                    "integrity.signature must be 1..={MAX_SIGNATURE_LEN} characters"
                )));
            }
        }
        if let Some(ref key_id) = self.key_id {
            if key_id.is_empty() || key_id.chars().count() > MAX_KEY_ID_LEN {
                return Err(PluginError::Validation(format!(
                    "integrity.key_id must be 1..={MAX_KEY_ID_LEN} characters"
                )));
            }
        }
        Ok(())
    }
}

/// Complete AETHER FORGE 0.7 plugin manifest (`02_PLUGIN_MANIFEST_SCHEMA.json`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PluginManifestV07 {
    pub manifest_version: String,
    pub id: PluginId,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    pub version: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub publisher: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub license: Option<String>,
    pub plugin_type: PluginType,
    pub aether_api: ApiVersionRange,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub host_compatibility: Option<HostCompatibility>,
    pub entrypoint: String,
    pub requested_capabilities: Vec<Capability>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub dependencies: Vec<PluginDependency>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub integrity: Option<PluginIntegrity>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub metadata: BTreeMap<String, Value>,
}

impl PluginManifestV07 {
    /// Parses and validates a raw JSON string within `MAX_MANIFEST_BYTES`.
    pub fn from_json_str(raw: &str) -> Result<Self, PluginError> {
        parse_manifest_json(raw)
    }

    /// Parses the manifest's semantic version.
    pub fn parsed_version(&self) -> Result<Version, PluginError> {
        parse_strict_semver(&self.version)
    }

    /// Validates all schema constraints, path safety, uniqueness, and version fields.
    pub fn validate(&self) -> Result<(), PluginError> {
        if self.manifest_version != PLUGIN_MANIFEST_VERSION_0_7 {
            return Err(PluginError::UnsupportedManifestVersion {
                found: self.manifest_version.clone(),
                expected: PLUGIN_MANIFEST_VERSION_0_7,
            });
        }

        // Re-validate PluginId in case constructed programmatically.
        if !is_valid_plugin_id(self.id.as_str()) {
            return Err(PluginError::InvalidPluginId(self.id.as_str().to_string()));
        }

        let name_len = self.name.trim().chars().count();
        if name_len == 0 || self.name.chars().count() > MAX_NAME_LEN {
            return Err(PluginError::Validation(format!(
                "plugin name must be non-empty and at most {MAX_NAME_LEN} characters"
            )));
        }

        if let Some(ref desc) = self.description
            && desc.chars().count() > MAX_DESCRIPTION_LEN
        {
            return Err(PluginError::Validation(format!(
                "plugin description exceeds {MAX_DESCRIPTION_LEN} characters"
            )));
        }

        if let Some(ref publisher) = self.publisher
            && publisher.chars().count() > MAX_PUBLISHER_LEN
        {
            return Err(PluginError::Validation(format!(
                "plugin publisher exceeds {MAX_PUBLISHER_LEN} characters"
            )));
        }

        if let Some(ref license) = self.license
            && license.chars().count() > MAX_LICENSE_LEN
        {
            return Err(PluginError::Validation(format!(
                "plugin license exceeds {MAX_LICENSE_LEN} characters"
            )));
        }

        parse_strict_semver(&self.version)?;
        self.aether_api.parse_and_validate()?;

        if let Some(ref hc) = self.host_compatibility {
            hc.validate()?;
        }

        validate_relative_entrypoint(&self.entrypoint)?;

        let mut seen_caps = BTreeSet::new();
        for &cap in &self.requested_capabilities {
            if !seen_caps.insert(cap) {
                return Err(PluginError::Validation(format!(
                    "duplicate capability '{cap}' in requested_capabilities"
                )));
            }
        }

        let mut seen_deps = BTreeSet::new();
        for dep in &self.dependencies {
            dep.validate()?;
            if dep.id == self.id.as_str() {
                return Err(PluginError::DependencyCycle(vec![
                    self.id.as_str().to_string(),
                    dep.id.clone(),
                ]));
            }
            if !seen_deps.insert(dep.id.as_str()) {
                return Err(PluginError::Validation(format!(
                    "duplicate dependency '{}'",
                    dep.id
                )));
            }
        }

        if let Some(ref integrity) = self.integrity {
            integrity.validate()?;
        }

        Ok(())
    }

    pub fn requested_capability_set(&self) -> BTreeSet<Capability> {
        self.requested_capabilities.iter().copied().collect()
    }
}

/// Parses a bounded JSON plugin manifest string and runs full validation.
pub fn parse_manifest_json(raw: &str) -> Result<PluginManifestV07, PluginError> {
    if raw.len() > MAX_MANIFEST_BYTES {
        return Err(PluginError::ManifestTooLarge {
            found: raw.len(),
            max: MAX_MANIFEST_BYTES,
        });
    }
    let manifest: PluginManifestV07 = serde_json::from_str(raw)?;
    manifest.validate()?;
    Ok(manifest)
}

/// Parses strict SemVer 2.0.0 without leading zeros or loose coercion.
pub fn parse_strict_semver(raw: &str) -> Result<Version, PluginError> {
    Version::parse(raw).map_err(|e| PluginError::InvalidVersion {
        value: raw.to_string(),
        reason: e.to_string(),
    })
}

/// Validates a plugin entrypoint path as a safe, forward-slash relative path
/// confined within the managed plugin package directory.
///
/// Rejects:
/// - Empty or overlong paths (`> 240` chars)
/// - Null bytes and control characters
/// - Percent-encoded separators/traversal (`%2e`, `%2f`, `%5c`)
/// - Backslashes (enforces canonical forward-slash paths across Windows & Linux)
/// - Leading `/` or `\\` (absolute Unix / UNC paths)
/// - Windows drive prefixes (`C:...`)
/// - Current/parent segments (`.` or `..`) and empty segments (`a//b`)
/// - URL schemes (`http:`, `file:`, etc.)
pub fn validate_relative_entrypoint(path: &str) -> Result<(), PluginError> {
    if path.is_empty() {
        return Err(PluginError::InvalidEntrypoint(
            path.to_string(),
            "entrypoint cannot be empty",
        ));
    }
    if path.chars().count() > MAX_ENTRYPOINT_LEN {
        return Err(PluginError::InvalidEntrypoint(
            path.to_string(),
            "entrypoint exceeds maximum length of 240 characters",
        ));
    }
    if path.chars().any(|c| c == '\0' || c.is_control()) {
        return Err(PluginError::InvalidEntrypoint(
            path.to_string(),
            "entrypoint contains null or control character",
        ));
    }
    let lower = path.to_ascii_lowercase();
    if lower.contains("%2e") || lower.contains("%2f") || lower.contains("%5c") {
        return Err(PluginError::InvalidEntrypoint(
            path.to_string(),
            "entrypoint contains percent-encoded path traversal characters",
        ));
    }
    if path.contains('\\') {
        return Err(PluginError::InvalidEntrypoint(
            path.to_string(),
            "entrypoint must use forward slashes ('/') only",
        ));
    }
    if path.starts_with('/') {
        return Err(PluginError::InvalidEntrypoint(
            path.to_string(),
            "entrypoint must be relative, not absolute",
        ));
    }
    if path.contains(':') {
        return Err(PluginError::InvalidEntrypoint(
            path.to_string(),
            "entrypoint cannot contain drive letters or URL schemes",
        ));
    }
    if path.ends_with('/') {
        return Err(PluginError::InvalidEntrypoint(
            path.to_string(),
            "entrypoint must refer to a file, not a directory",
        ));
    }
    for segment in path.split('/') {
        if segment.is_empty() || segment == "." || segment == ".." {
            return Err(PluginError::InvalidEntrypoint(
                path.to_string(),
                "entrypoint cannot contain empty, '.', or '..' segments",
            ));
        }
    }
    Ok(())
}
