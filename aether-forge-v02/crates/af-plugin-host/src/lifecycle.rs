//! Plugin lifecycle state machine, audit events with secret redaction, and fault
//! quarantine policy (`05_PLUGIN_LIFECYCLE_COMPATIBILITY.md`).

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{PluginError, now_utc_rfc3339};

/// Explicit plugin lifecycle state machine matching `05_PLUGIN_LIFECYCLE_COMPATIBILITY.md`.
///
/// Happy path:
/// `Discovered -> Validating -> Installed -> Disabled -> Enabling -> Enabled -> Disabling -> Disabled`
///
/// Failure / cleanup states:
/// - `Rejected`: invalid manifest, incompatible API/host/platform, or policy violation.
/// - `Faulted`: runtime trap, repeated timeout, or unrecoverable plugin error.
/// - `PendingRemoval`: active tasks/resources must be cleaned up before uninstall.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PluginLifecycleState {
    Discovered,
    Validating,
    Installed,
    Disabled,
    Enabling,
    Enabled,
    Disabling,
    Rejected,
    Faulted,
    PendingRemoval,
}

impl PluginLifecycleState {
    pub fn can_uninstall(self) -> bool {
        matches!(self, Self::Disabled | Self::Rejected | Self::Faulted)
    }

    pub fn is_active(self) -> bool {
        matches!(self, Self::Enabling | Self::Enabled | Self::Disabling)
    }
}

/// Validates whether transitioning `from -> to` is permitted by the lifecycle state machine.
pub fn validate_transition(
    plugin_id: &str,
    from: PluginLifecycleState,
    to: PluginLifecycleState,
) -> Result<(), PluginError> {
    use PluginLifecycleState::{
        Disabled, Disabling, Discovered, Enabled, Enabling, Faulted, Installed, PendingRemoval,
        Rejected, Validating,
    };

    let allowed = matches!(
        (from, to),
        (Discovered, Validating)
            | (Validating, Installed)
            | (Validating, Rejected)
            | (Installed, Disabled)
            | (Installed, Faulted)
            | (Disabled, Enabling)
            | (Disabled, PendingRemoval)
            | (Disabled, Validating)
            | (Enabling, Enabled)
            | (Enabling, Faulted)
            | (Enabling, Disabled)
            | (Enabled, Disabling)
            | (Enabled, Faulted)
            | (Disabling, Disabled)
            | (Disabling, Faulted)
            | (Faulted, Disabled)
            | (Faulted, PendingRemoval)
            | (Rejected, PendingRemoval)
            | (Rejected, Validating)
            | (PendingRemoval, Disabled)
    );

    if allowed {
        Ok(())
    } else {
        Err(PluginError::InvalidTransition {
            plugin_id: plugin_id.to_string(),
            from,
            to,
            reason: "transition not permitted by 0.7 lifecycle state machine",
        })
    }
}

/// Outcome recorded on a plugin audit log event.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AuditResult {
    Allowed,
    Denied,
    Succeeded,
    Failed,
}

/// Structured audit record per `03_PLUGIN_PERMISSIONS.md`.
/// Secret-like key/value fragments are redacted before storage.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PluginAuditEvent {
    pub correlation_id: Uuid,
    pub timestamp: String,
    pub plugin_id: String,
    pub plugin_version: String,
    pub action: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub capability: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target_resource: Option<String>,
    pub result: AuditResult,
    pub detail: String,
}

impl PluginAuditEvent {
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        correlation_id: Uuid,
        plugin_id: impl Into<String>,
        plugin_version: impl Into<String>,
        action: impl Into<String>,
        capability: Option<String>,
        target_resource: Option<String>,
        result: AuditResult,
        detail: impl Into<String>,
    ) -> Self {
        Self {
            correlation_id,
            timestamp: now_utc_rfc3339(),
            plugin_id: plugin_id.into(),
            plugin_version: plugin_version.into(),
            action: action.into(),
            capability,
            target_resource,
            result,
            detail: redact_sensitive(&detail.into()),
        }
    }
}

/// Redacts common credential/secret key patterns from audit detail messages so
/// secrets never leak into plugin logs or exported diagnostics.
pub fn redact_sensitive(input: &str) -> String {
    const SENSITIVE_MARKERS: &[&str] = &[
        "api_key=",
        "apikey=",
        "token=",
        "secret=",
        "password=",
        "authorization:",
        "bearer ",
    ];

    let mut out = String::with_capacity(input.len());
    let mut cursor = 0;
    let lower = input.to_ascii_lowercase();

    while cursor < input.len() {
        let slice_lower = &lower[cursor..];
        let mut earliest: Option<(usize, usize)> = None;
        for marker in SENSITIVE_MARKERS {
            if let Some(pos) = slice_lower.find(marker) {
                let candidate = (cursor + pos, marker.len());
                if earliest.is_none_or(|best| candidate.0 < best.0) {
                    earliest = Some(candidate);
                }
            }
        }

        let Some((match_start, marker_len)) = earliest else {
            out.push_str(&input[cursor..]);
            break;
        };

        let value_start = match_start + marker_len;
        out.push_str(&input[cursor..value_start]);
        out.push_str("[REDACTED]");

        let rest = &input[value_start..];
        let value_len = rest
            .find(|c: char| c.is_whitespace() || c == ',' || c == ';' || c == '"' || c == '}')
            .unwrap_or(rest.len());
        cursor = value_start + value_len;
    }

    out
}

/// Tracks plugin faults and quarantines repeatedly faulting plugins to prevent
/// tight crash/retry loops.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PluginFaultTracker {
    pub fault_count: u32,
    pub quarantine_threshold: u32,
    pub quarantined: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_fault_reason: Option<String>,
}

impl Default for PluginFaultTracker {
    fn default() -> Self {
        Self::new(3)
    }
}

impl PluginFaultTracker {
    pub fn new(quarantine_threshold: u32) -> Self {
        Self {
            fault_count: 0,
            quarantine_threshold: quarantine_threshold.max(1),
            quarantined: false,
            last_fault_reason: None,
        }
    }

    /// Records a fault and returns `true` if the plugin is now quarantined.
    pub fn record_fault(&mut self, reason: impl Into<String>) -> bool {
        self.fault_count = self.fault_count.saturating_add(1);
        self.last_fault_reason = Some(redact_sensitive(&reason.into()));
        if self.fault_count >= self.quarantine_threshold {
            self.quarantined = true;
        }
        self.quarantined
    }

    pub fn clear_quarantine(&mut self) {
        self.fault_count = 0;
        self.quarantined = false;
        self.last_fault_reason = None;
    }
}
