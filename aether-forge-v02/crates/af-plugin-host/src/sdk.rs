//! Host contract traits and deterministic mock plugin host for Milestone 0.7A.
//!
//! Important:
//! - These traits define the host-side lifecycle interface (`04_PLUGIN_SDK_CONTRACT.md`).
//! - Native Rust traits do **not** cross the future WASM boundary (0.7B will use a
//!   dedicated `af-plugin-runtime` crate backed by Wasmtime and serialized ABI payloads).
//! - No third-party code is loaded or executed in 0.7A.

use std::collections::BTreeSet;

use crate::PluginError;
use crate::manifest::{Capability, PluginId, PluginManifestV07};

/// Scoped host context passed to lifecycle hooks with strictly intersected effective capabilities.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PluginHostContext {
    pub plugin_id: PluginId,
    pub plugin_version: String,
    pub api_version: String,
    pub effective_capabilities: BTreeSet<Capability>,
    pub local_dev_mode: bool,
}

impl PluginHostContext {
    pub fn has_capability(&self, capability: Capability) -> bool {
        self.effective_capabilities.contains(&capability)
    }

    pub fn require_capability(&self, capability: Capability) -> Result<(), PluginError> {
        if self.has_capability(capability) {
            Ok(())
        } else {
            Err(PluginError::PermissionDenied {
                plugin_id: self.plugin_id.as_str().to_string(),
                capability: capability.as_str().to_string(),
            })
        }
    }
}

/// Host-side lifecycle adapter trait invoked by [`crate::PluginRegistry`].
///
/// In 0.7A only [`MockPluginHost`] implements this trait for deterministic testing.
/// In 0.7B a sandboxed WASM runtime implementation will live in `af-plugin-runtime`.
pub trait AetherPluginHostHook {
    fn on_load(&mut self, manifest: &PluginManifestV07, ctx: &PluginHostContext) -> Result<(), PluginError>;
    fn on_enable(&mut self, manifest: &PluginManifestV07, ctx: &PluginHostContext) -> Result<(), PluginError>;
    fn on_disable(&mut self, plugin_id: &PluginId) -> Result<(), PluginError>;
    fn on_unload(&mut self, plugin_id: &PluginId) -> Result<(), PluginError>;
}

/// Recorded lifecycle invocation captured by [`MockPluginHost`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PluginHookCall {
    Load {
        plugin_id: String,
        version: String,
    },
    Enable {
        plugin_id: String,
        capabilities: BTreeSet<Capability>,
    },
    Disable {
        plugin_id: String,
    },
    Unload {
        plugin_id: String,
    },
}

/// Deterministic mock host used to verify lifecycle ordering, error handling,
/// and capability snapshots without executing third-party code.
#[derive(Debug, Default)]
pub struct MockPluginHost {
    pub calls: Vec<PluginHookCall>,
    pub fail_next_enable_with: Option<String>,
}

impl MockPluginHost {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn simulate_enable_failure(&mut self, reason: impl Into<String>) {
        self.fail_next_enable_with = Some(reason.into());
    }
}

impl AetherPluginHostHook for MockPluginHost {
    fn on_load(
        &mut self,
        manifest: &PluginManifestV07,
        _ctx: &PluginHostContext,
    ) -> Result<(), PluginError> {
        self.calls.push(PluginHookCall::Load {
            plugin_id: manifest.id.as_str().to_string(),
            version: manifest.version.clone(),
        });
        Ok(())
    }

    fn on_enable(
        &mut self,
        manifest: &PluginManifestV07,
        ctx: &PluginHostContext,
    ) -> Result<(), PluginError> {
        self.calls.push(PluginHookCall::Enable {
            plugin_id: manifest.id.as_str().to_string(),
            capabilities: ctx.effective_capabilities.clone(),
        });
        if let Some(reason) = self.fail_next_enable_with.take() {
            return Err(PluginError::Validation(format!(
                "simulated enable failure: {reason}"
            )));
        }
        Ok(())
    }

    fn on_disable(&mut self, plugin_id: &PluginId) -> Result<(), PluginError> {
        self.calls.push(PluginHookCall::Disable {
            plugin_id: plugin_id.as_str().to_string(),
        });
        Ok(())
    }

    fn on_unload(&mut self, plugin_id: &PluginId) -> Result<(), PluginError> {
        self.calls.push(PluginHookCall::Unload {
            plugin_id: plugin_id.as_str().to_string(),
        });
        Ok(())
    }
}
