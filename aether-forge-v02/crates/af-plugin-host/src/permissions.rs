//! Capability-based permission model (`03_PLUGIN_PERMISSIONS.md`).
//!
//! Core invariant:
//! Effective access =
//!   host-supported ∩ manifest-requested ∩ user-granted ∩ allowed-for-plugin-type.
//!
//! High-risk capabilities default to `Deny` and must be explicitly granted by the user.

use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};

use crate::manifest::{Capability, PluginType};

/// Policy decision applied when a user has not yet reviewed a capability.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CapabilityDecision {
    Ask,
    Deny,
}

/// Risk tier displayed in the plugin permission review UI.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CapabilityRisk {
    Low,
    Medium,
    High,
}

/// Default policy decision per `03_PLUGIN_PERMISSIONS.md`.
/// Never silently auto-grants privileged access.
pub fn default_decision(capability: Capability) -> CapabilityDecision {
    match capability {
        Capability::ProjectRead | Capability::SceneRead | Capability::AssetsRead => {
            CapabilityDecision::Ask
        }
        Capability::ProjectWrite
        | Capability::SceneWrite
        | Capability::AssetsImport
        | Capability::AssetsExport
        | Capability::EditorUi
        | Capability::EditorCommands
        | Capability::NetworkHttp
        | Capability::FilesystemProjectScoped
        | Capability::AiInvoke
        | Capability::BuildRequest => CapabilityDecision::Deny,
    }
}

/// Risk classification for user permission review screens.
pub fn capability_risk(capability: Capability) -> CapabilityRisk {
    match capability {
        Capability::ProjectRead | Capability::SceneRead | Capability::AssetsRead => {
            CapabilityRisk::Low
        }
        Capability::EditorUi | Capability::EditorCommands | Capability::SceneWrite => {
            CapabilityRisk::Medium
        }
        Capability::ProjectWrite
        | Capability::AssetsImport
        | Capability::AssetsExport
        | Capability::NetworkHttp
        | Capability::FilesystemProjectScoped
        | Capability::AiInvoke
        | Capability::BuildRequest => CapabilityRisk::High,
    }
}

/// Returns whether a capability is permitted for the given plugin type profile.
///
/// Separates editor extensions from runtime/game plugins per `01_MASTER_IMPLEMENTATION_PROMPT.md`:
/// - `Runtime` plugins cannot register editor UI, editor commands, or request engine builds.
/// - `AssetImporter` plugins focus on asset/project read & import workflows.
pub fn allowed_for_plugin_type(plugin_type: PluginType, capability: Capability) -> bool {
    match plugin_type {
        PluginType::Editor => true,
        PluginType::Tooling => !matches!(capability, Capability::NetworkHttp),
        PluginType::AssetImporter => matches!(
            capability,
            Capability::ProjectRead
                | Capability::AssetsRead
                | Capability::AssetsImport
                | Capability::AssetsExport
                | Capability::FilesystemProjectScoped
        ),
        PluginType::Runtime => matches!(
            capability,
            Capability::SceneRead
                | Capability::SceneWrite
                | Capability::AssetsRead
                | Capability::AiInvoke
        ),
    }
}

/// Explicit user/admin capability grants stored separately from the plugin manifest.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct PluginPermissionGrants {
    granted: BTreeSet<Capability>,
}

impl PluginPermissionGrants {
    pub fn empty() -> Self {
        Self::default()
    }

    pub fn from_iter(caps: impl IntoIterator<Item = Capability>) -> Self {
        Self {
            granted: caps.into_iter().collect(),
        }
    }

    pub fn grant(&mut self, capability: Capability) {
        self.granted.insert(capability);
    }

    pub fn revoke(&mut self, capability: Capability) -> bool {
        self.granted.remove(&capability)
    }

    pub fn contains(&self, capability: Capability) -> bool {
        self.granted.contains(&capability)
    }

    pub fn iter(&self) -> impl Iterator<Item = Capability> + '_ {
        self.granted.iter().copied()
    }

    pub fn as_set(&self) -> &BTreeSet<Capability> {
        &self.granted
    }
}

/// Computes effective authorized capabilities as the strict intersection of:
/// 1. `host_supported`
/// 2. `manifest_requested`
/// 3. `user_grants`
/// 4. `allowed_for_plugin_type(plugin_type, cap)`
pub fn effective_capabilities(
    plugin_type: PluginType,
    host_supported: &BTreeSet<Capability>,
    manifest_requested: &BTreeSet<Capability>,
    user_grants: &PluginPermissionGrants,
) -> BTreeSet<Capability> {
    manifest_requested
        .iter()
        .copied()
        .filter(|cap| {
            host_supported.contains(cap)
                && user_grants.contains(*cap)
                && allowed_for_plugin_type(plugin_type, *cap)
        })
        .collect()
}
