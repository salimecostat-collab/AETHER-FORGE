//! AETHER FORGE 0.7A — Safe plugin metadata, validation, permission model,
//! registry, and lifecycle state machine.
//!
//! Security boundary for 0.7A:
//! - Completely independent of Bevy, `egui`, and Wasmtime.
//! - Parses, validates, and manages plugin manifests and lifecycle metadata ONLY.
//! - Never loads or executes third-party native or WASM plugin code in 0.7A.
//! - Treats manifest capability lists as *requests*, never as authorization.

pub mod lifecycle;
pub mod manifest;
pub mod permissions;
pub mod registry;
pub mod sdk;

use std::time::{SystemTime, UNIX_EPOCH};

use semver::Version;
use thiserror::Error;

pub use lifecycle::{
    AuditResult, PluginAuditEvent, PluginFaultTracker, PluginLifecycleState,
    validate_transition,
};
pub use manifest::{
    ApiVersionRange, Capability, HostCompatibility, MAX_MANIFEST_BYTES,
    PLUGIN_MANIFEST_VERSION_0_7, PluginDependency, PluginId, PluginIntegrity,
    PluginManifestV07, PluginType, TargetPlatform, parse_manifest_json,
    validate_relative_entrypoint,
};
pub use permissions::{
    CapabilityDecision, CapabilityRisk, PluginPermissionGrants, allowed_for_plugin_type,
    capability_risk, default_decision, effective_capabilities,
};
pub use registry::{
    CompatibilityContext, DependencyResolution, InstallPlan, PluginRecord, PluginRegistry,
    UninstallPlan, UpdatePlan,
};
pub use sdk::{AetherPluginHostHook, MockPluginHost, PluginHostContext, PluginHookCall};

/// Current AETHER Plugin Host API version exposed by 0.7A.
pub const AETHER_PLUGIN_API_VERSION: &str = "0.7.0";

/// Structured errors produced by plugin manifest validation, permissions,
/// compatibility checks, dependency resolution, and lifecycle transitions.
#[derive(Debug, Error)]
pub enum PluginError {
    #[error("manifest payload size {found} bytes exceeds maximum allowed {max} bytes")]
    ManifestTooLarge { found: usize, max: usize },

    #[error("unsupported manifest_version '{found}' (expected '{expected}')")]
    UnsupportedManifestVersion { found: String, expected: &'static str },

    #[error("invalid plugin ID '{0}': must match ^[a-z][a-z0-9]*(\\.[a-z][a-z0-9-]*){{1,5}}$")]
    InvalidPluginId(String),

    #[error("invalid semantic version '{value}': {reason}")]
    InvalidVersion { value: String, reason: String },

    #[error("invalid entrypoint path '{0}': {1}")]
    InvalidEntrypoint(String, &'static str),

    #[error("manifest validation failed: {0}")]
    Validation(String),

    #[error("duplicate plugin ID: {0}")]
    DuplicatePluginId(String),

    #[error("plugin not found: {0}")]
    PluginNotFound(String),

    #[error("incompatible plugin '{plugin_id}': {reason}")]
    Incompatible { plugin_id: String, reason: String },

    #[error("missing required dependency '{dependency}' required by '{plugin_id}'")]
    MissingDependency {
        plugin_id: String,
        dependency: String,
    },

    #[error("incompatible dependency '{dependency}' (requires '{required}', found '{found}') for '{plugin_id}'")]
    IncompatibleDependency {
        plugin_id: String,
        dependency: String,
        required: String,
        found: String,
    },

    #[error("dependency cycle detected: {}", .0.join(" -> "))]
    DependencyCycle(Vec<String>),

    #[error("invalid lifecycle transition for '{plugin_id}': {from:?} -> {to:?} ({reason})")]
    InvalidTransition {
        plugin_id: String,
        from: PluginLifecycleState,
        to: PluginLifecycleState,
        reason: &'static str,
    },

    #[error("permission denied for plugin '{plugin_id}': capability '{capability}' is not granted")]
    PermissionDenied {
        plugin_id: String,
        capability: String,
    },

    #[error("cannot uninstall plugin '{plugin_id}' while in state {state:?} (must be Disabled, Rejected, or Faulted)")]
    UninstallBlocked {
        plugin_id: String,
        state: PluginLifecycleState,
    },

    #[error("plugin '{plugin_id}' is quarantined after {fault_count} faults")]
    Quarantined {
        plugin_id: String,
        fault_count: u32,
    },

    #[error("malformed manifest JSON: {0}")]
    Json(#[from] serde_json::Error),
}

/// Returns the declared AETHER Plugin API version parsed as [`Version`].
pub fn current_api_version() -> Version {
    Version::parse(AETHER_PLUGIN_API_VERSION).expect("AETHER_PLUGIN_API_VERSION is valid SemVer")
}

/// Returns current UTC timestamp formatted as RFC-3339 (`YYYY-MM-DDTHH:MM:SSZ`)
/// using only `std::time::SystemTime` (no extra date dependencies).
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
