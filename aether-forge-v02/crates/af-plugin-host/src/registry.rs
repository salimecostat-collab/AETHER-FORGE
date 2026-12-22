//! Deterministic plugin registry, compatibility checker, dependency resolver
//! with cycle detection, permission review gate, and lifecycle orchestration.
//!
//! No third-party code is executed in 0.7A.

use std::collections::{BTreeMap, BTreeSet};

use semver::{Version, VersionReq};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::lifecycle::{
    AuditResult, PluginAuditEvent, PluginFaultTracker, PluginLifecycleState, validate_transition,
};
use crate::manifest::{
    Capability, PluginId, PluginManifestV07, TargetPlatform, parse_manifest_json,
    parse_strict_semver,
};
use crate::permissions::{PluginPermissionGrants, effective_capabilities};
use crate::sdk::{AetherPluginHostHook, PluginHostContext};
use crate::{AETHER_PLUGIN_API_VERSION, PluginError, current_api_version, now_utc_rfc3339};

/// Host environment snapshot evaluated during compatibility validation.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CompatibilityContext {
    pub host_version: Version,
    pub api_version: Version,
    pub platform: TargetPlatform,
    pub supported_capabilities: BTreeSet<Capability>,
}

impl CompatibilityContext {
    pub fn for_current_host(host_version: &str, platform: TargetPlatform) -> Result<Self, PluginError> {
        Ok(Self {
            host_version: parse_strict_semver(host_version)?,
            api_version: current_api_version(),
            platform,
            supported_capabilities: Capability::ALL.iter().copied().collect(),
        })
    }
}

/// Registry record storing plugin metadata, state, separate permission grants,
/// rollback metadata, and fault quarantine status.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginRecord {
    pub manifest: PluginManifestV07,
    pub state: PluginLifecycleState,
    pub grants: PluginPermissionGrants,
    /// Must be explicitly reviewed by the user/admin before enabling.
    pub permission_reviewed: bool,
    /// Flag indicating a local-development / untrusted plugin source.
    pub local_dev_untrusted: bool,
    /// Previous manifest retained on metadata update for rollback inspection.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub previous_manifest: Option<PluginManifestV07>,
    pub fault_tracker: PluginFaultTracker,
    pub installed_at: String,
    pub updated_at: String,
}

impl PluginRecord {
    pub fn effective_capabilities(&self, ctx: &CompatibilityContext) -> BTreeSet<Capability> {
        let requested = self.manifest.requested_capability_set();
        effective_capabilities(
            self.manifest.plugin_type,
            &ctx.supported_capabilities,
            &requested,
            &self.grants,
        )
    }
}

/// Plan returned when installing a validated plugin into the registry.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InstallPlan {
    pub plugin_id: PluginId,
    pub version: String,
    pub target_relative_dir: String,
    pub requested_capabilities: Vec<Capability>,
    pub warning_untrusted_local_dev: bool,
}

/// Plan returned when updating plugin metadata cleanly.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UpdatePlan {
    pub plugin_id: PluginId,
    pub from_version: String,
    pub to_version: String,
    pub newly_requested_capabilities: Vec<Capability>,
    pub requires_permission_rereview: bool,
}

/// Plan returned before removing a managed plugin directory (0.7A does not delete host files).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UninstallPlan {
    pub plugin_id: PluginId,
    pub version: String,
    pub managed_relative_dir: String,
    pub requires_user_confirmation: bool,
}

/// Deterministic topological dependency order for installed plugins.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DependencyResolution {
    /// Plugins ordered so dependencies always appear before dependents.
    pub load_order: Vec<PluginId>,
}

/// Deterministic, BTreeMap-backed registry managing plugin metadata and lifecycle.
#[derive(Debug, Clone)]
pub struct PluginRegistry {
    plugins: BTreeMap<PluginId, PluginRecord>,
    audit_log: Vec<PluginAuditEvent>,
}

impl Default for PluginRegistry {
    fn default() -> Self {
        Self::new()
    }
}

impl PluginRegistry {
    pub fn new() -> Self {
        Self {
            plugins: BTreeMap::new(),
            audit_log: Vec::new(),
        }
    }

    pub fn len(&self) -> usize {
        self.plugins.len()
    }

    pub fn is_empty(&self) -> bool {
        self.plugins.is_empty()
    }

    pub fn get(&self, id: &PluginId) -> Option<&PluginRecord> {
        self.plugins.get(id)
    }

    pub fn iter(&self) -> impl Iterator<Item = (&PluginId, &PluginRecord)> {
        self.plugins.iter()
    }

    pub fn audit_log(&self) -> &[PluginAuditEvent] {
        &self.audit_log
    }

    /// Validates a manifest JSON payload against the host compatibility matrix
    /// without mutating the registry or executing any plugin code.
    pub fn validate_manifest_json(
        raw: &str,
        ctx: &CompatibilityContext,
    ) -> Result<PluginManifestV07, PluginError> {
        let manifest = parse_manifest_json(raw)?;
        check_compatibility(&manifest, ctx)?;
        Ok(manifest)
    }

    /// Installs a validated plugin manifest in `Disabled` state with **zero**
    /// granted capabilities. User/admin review is mandatory before enabling.
    pub fn install(
        &mut self,
        manifest: PluginManifestV07,
        ctx: &CompatibilityContext,
        local_dev_untrusted: bool,
    ) -> Result<InstallPlan, PluginError> {
        let correlation = Uuid::new_v4();
        manifest.validate()?;
        check_compatibility(&manifest, ctx)?;

        if self.plugins.contains_key(&manifest.id) {
            self.audit_log.push(PluginAuditEvent::new(
                correlation,
                manifest.id.as_str(),
                &manifest.version,
                "plugin.install",
                None,
                None,
                AuditResult::Denied,
                "duplicate plugin ID rejected",
            ));
            return Err(PluginError::DuplicatePluginId(manifest.id.as_str().to_string()));
        }

        // Verify explicit lifecycle transition sequence:
        // Discovered -> Validating -> Installed -> Disabled
        validate_transition(
            manifest.id.as_str(),
            PluginLifecycleState::Discovered,
            PluginLifecycleState::Validating,
        )?;
        validate_transition(
            manifest.id.as_str(),
            PluginLifecycleState::Validating,
            PluginLifecycleState::Installed,
        )?;
        validate_transition(
            manifest.id.as_str(),
            PluginLifecycleState::Installed,
            PluginLifecycleState::Disabled,
        )?;

        let now = now_utc_rfc3339();
        let plugin_id = manifest.id.clone();
        let version = manifest.version.clone();
        let requested_caps = manifest.requested_capabilities.clone();

        let record = PluginRecord {
            manifest,
            state: PluginLifecycleState::Disabled,
            grants: PluginPermissionGrants::empty(),
            permission_reviewed: false,
            local_dev_untrusted,
            previous_manifest: None,
            fault_tracker: PluginFaultTracker::default(),
            installed_at: now.clone(),
            updated_at: now,
        };
        self.plugins.insert(plugin_id.clone(), record);

        let detail = if local_dev_untrusted {
            "installed in Disabled state (local development / untrusted warning active)"
        } else {
            "installed in Disabled state pending permission review"
        };
        self.audit_log.push(PluginAuditEvent::new(
            correlation,
            plugin_id.as_str(),
            &version,
            "plugin.install",
            None,
            Some(managed_relative_dir(&plugin_id)),
            AuditResult::Succeeded,
            detail,
        ));

        Ok(InstallPlan {
            target_relative_dir: managed_relative_dir(&plugin_id),
            plugin_id,
            version,
            requested_capabilities: requested_caps,
            warning_untrusted_local_dev: local_dev_untrusted,
        })
    }

    /// Records explicit user/admin permission review and sets granted capabilities.
    /// Does not modify the manifest's `requested_capabilities`.
    pub fn review_permissions(
        &mut self,
        plugin_id: &PluginId,
        grants: PluginPermissionGrants,
    ) -> Result<(), PluginError> {
        let correlation = Uuid::new_v4();
        let record = self
            .plugins
            .get_mut(plugin_id)
            .ok_or_else(|| PluginError::PluginNotFound(plugin_id.as_str().to_string()))?;

        let version = record.manifest.version.clone();
        record.grants = grants;
        record.permission_reviewed = true;
        record.updated_at = now_utc_rfc3339();

        let granted_list = record
            .grants
            .iter()
            .map(Capability::as_str)
            .collect::<Vec<_>>()
            .join(", ");

        self.audit_log.push(PluginAuditEvent::new(
            correlation,
            plugin_id.as_str(),
            version,
            "plugin.permissions.review",
            None,
            None,
            AuditResult::Succeeded,
            format!("user granted: [{granted_list}]"),
        ));
        Ok(())
    }

    /// Revokes a single granted capability immediately for all subsequent authorization checks.
    pub fn revoke_capability(
        &mut self,
        plugin_id: &PluginId,
        capability: Capability,
    ) -> Result<bool, PluginError> {
        let correlation = Uuid::new_v4();
        let record = self
            .plugins
            .get_mut(plugin_id)
            .ok_or_else(|| PluginError::PluginNotFound(plugin_id.as_str().to_string()))?;

        let removed = record.grants.revoke(capability);
        let version = record.manifest.version.clone();
        record.updated_at = now_utc_rfc3339();

        self.audit_log.push(PluginAuditEvent::new(
            correlation,
            plugin_id.as_str(),
            version,
            "plugin.permissions.revoke",
            Some(capability.as_str().to_string()),
            None,
            AuditResult::Succeeded,
            if removed {
                "capability revoked"
            } else {
                "capability was not granted"
            },
        ));
        Ok(removed)
    }

    /// Host-side authorization gate checking effective capability intersection.
    pub fn authorize_capability(
        &mut self,
        plugin_id: &PluginId,
        capability: Capability,
        ctx: &CompatibilityContext,
    ) -> Result<(), PluginError> {
        let correlation = Uuid::new_v4();
        let record = self
            .plugins
            .get(plugin_id)
            .ok_or_else(|| PluginError::PluginNotFound(plugin_id.as_str().to_string()))?;

        let version = record.manifest.version.clone();
        let effective = record.effective_capabilities(ctx);
        let allowed = effective.contains(&capability);

        self.audit_log.push(PluginAuditEvent::new(
            correlation,
            plugin_id.as_str(),
            version,
            "plugin.capability.check",
            Some(capability.as_str().to_string()),
            None,
            if allowed {
                AuditResult::Allowed
            } else {
                AuditResult::Denied
            },
            if allowed {
                "authorized by effective intersection"
            } else {
                "denied by host policy or missing grant"
            },
        ));

        if allowed {
            Ok(())
        } else {
            Err(PluginError::PermissionDenied {
                plugin_id: plugin_id.as_str().to_string(),
                capability: capability.as_str().to_string(),
            })
        }
    }

    /// Enables a plugin after verifying quarantine status, permission review,
    /// compatibility, and dependency validity.
    pub fn enable<H: AetherPluginHostHook>(
        &mut self,
        plugin_id: &PluginId,
        ctx: &CompatibilityContext,
        hook: &mut H,
    ) -> Result<(), PluginError> {
        let correlation = Uuid::new_v4();

        // Check dependencies and cycle freedom across the whole registry first.
        self.resolve_dependencies()?;

        let (manifest, version, current_state, effective, local_dev, fault_count, quarantined, reviewed) = {
            let record = self
                .plugins
                .get(plugin_id)
                .ok_or_else(|| PluginError::PluginNotFound(plugin_id.as_str().to_string()))?;
            (
                record.manifest.clone(),
                record.manifest.version.clone(),
                record.state,
                record.effective_capabilities(ctx),
                record.local_dev_untrusted,
                record.fault_tracker.fault_count,
                record.fault_tracker.quarantined,
                record.permission_reviewed,
            )
        };

        if quarantined {
            self.audit_log.push(PluginAuditEvent::new(
                correlation,
                plugin_id.as_str(),
                version,
                "plugin.enable",
                None,
                None,
                AuditResult::Denied,
                "plugin is quarantined",
            ));
            return Err(PluginError::Quarantined {
                plugin_id: plugin_id.as_str().to_string(),
                fault_count,
            });
        }

        if !reviewed {
            self.audit_log.push(PluginAuditEvent::new(
                correlation,
                plugin_id.as_str(),
                version,
                "plugin.enable",
                None,
                None,
                AuditResult::Denied,
                "permission review must be completed before enabling",
            ));
            return Err(PluginError::Validation(format!(
                "plugin '{}' requires permission review before enabling",
                plugin_id.as_str()
            )));
        }

        check_compatibility(&manifest, ctx)?;
        validate_transition(
            plugin_id.as_str(),
            current_state,
            PluginLifecycleState::Enabling,
        )?;

        if let Some(record) = self.plugins.get_mut(plugin_id) {
            record.state = PluginLifecycleState::Enabling;
            record.updated_at = now_utc_rfc3339();
        }

        let host_ctx = PluginHostContext {
            plugin_id: plugin_id.clone(),
            plugin_version: version.clone(),
            api_version: AETHER_PLUGIN_API_VERSION.to_string(),
            effective_capabilities: effective,
            local_dev_mode: local_dev,
        };

        let hook_result = hook
            .on_load(&manifest, &host_ctx)
            .and_then(|()| hook.on_enable(&manifest, &host_ctx));

        match hook_result {
            Ok(()) => {
                validate_transition(
                    plugin_id.as_str(),
                    PluginLifecycleState::Enabling,
                    PluginLifecycleState::Enabled,
                )?;
                if let Some(record) = self.plugins.get_mut(plugin_id) {
                    record.state = PluginLifecycleState::Enabled;
                    record.updated_at = now_utc_rfc3339();
                }
                self.audit_log.push(PluginAuditEvent::new(
                    correlation,
                    plugin_id.as_str(),
                    version,
                    "plugin.enable",
                    None,
                    None,
                    AuditResult::Succeeded,
                    "plugin transitioned to Enabled",
                ));
                Ok(())
            }
            Err(err) => {
                let err_msg = err.to_string();
                let quarantined_now = if let Some(record) = self.plugins.get_mut(plugin_id) {
                    record.state = PluginLifecycleState::Faulted;
                    record.updated_at = now_utc_rfc3339();
                    record.fault_tracker.record_fault(&err_msg)
                } else {
                    false
                };
                self.audit_log.push(PluginAuditEvent::new(
                    correlation,
                    plugin_id.as_str(),
                    version,
                    "plugin.enable",
                    None,
                    None,
                    AuditResult::Failed,
                    if quarantined_now {
                        format!("enable failed (quarantined): {err_msg}")
                    } else {
                        format!("enable failed: {err_msg}")
                    },
                ));
                Err(err)
            }
        }
    }

    /// Idempotent disable + unload sequence (`Enabled -> Disabling -> Disabled`).
    pub fn disable<H: AetherPluginHostHook>(
        &mut self,
        plugin_id: &PluginId,
        hook: &mut H,
    ) -> Result<(), PluginError> {
        let correlation = Uuid::new_v4();
        let (state, version) = {
            let record = self
                .plugins
                .get(plugin_id)
                .ok_or_else(|| PluginError::PluginNotFound(plugin_id.as_str().to_string()))?;
            (record.state, record.manifest.version.clone())
        };

        if state == PluginLifecycleState::Disabled {
            return Ok(());
        }

        if state == PluginLifecycleState::Faulted {
            validate_transition(plugin_id.as_str(), state, PluginLifecycleState::Disabled)?;
            if let Some(record) = self.plugins.get_mut(plugin_id) {
                record.state = PluginLifecycleState::Disabled;
                record.updated_at = now_utc_rfc3339();
            }
            let _ = hook.on_unload(plugin_id);
            return Ok(());
        }

        validate_transition(plugin_id.as_str(), state, PluginLifecycleState::Disabling)?;
        if let Some(record) = self.plugins.get_mut(plugin_id) {
            record.state = PluginLifecycleState::Disabling;
            record.updated_at = now_utc_rfc3339();
        }

        hook.on_disable(plugin_id)?;
        hook.on_unload(plugin_id)?;

        validate_transition(
            plugin_id.as_str(),
            PluginLifecycleState::Disabling,
            PluginLifecycleState::Disabled,
        )?;
        if let Some(record) = self.plugins.get_mut(plugin_id) {
            record.state = PluginLifecycleState::Disabled;
            record.updated_at = now_utc_rfc3339();
        }

        self.audit_log.push(PluginAuditEvent::new(
            correlation,
            plugin_id.as_str(),
            version,
            "plugin.disable",
            None,
            None,
            AuditResult::Succeeded,
            "plugin disabled and unloaded cleanly",
        ));
        Ok(())
    }

    /// Records a runtime/host fault and transitions active plugin to `Faulted`.
    pub fn record_fault(&mut self, plugin_id: &PluginId, reason: &str) -> Result<bool, PluginError> {
        let correlation = Uuid::new_v4();
        let record = self
            .plugins
            .get_mut(plugin_id)
            .ok_or_else(|| PluginError::PluginNotFound(plugin_id.as_str().to_string()))?;

        let version = record.manifest.version.clone();
        if matches!(
            record.state,
            PluginLifecycleState::Installed
                | PluginLifecycleState::Enabling
                | PluginLifecycleState::Enabled
                | PluginLifecycleState::Disabling
        ) {
            record.state = PluginLifecycleState::Faulted;
        }
        let quarantined = record.fault_tracker.record_fault(reason);
        record.updated_at = now_utc_rfc3339();

        self.audit_log.push(PluginAuditEvent::new(
            correlation,
            plugin_id.as_str(),
            version,
            "plugin.fault",
            None,
            None,
            AuditResult::Failed,
            if quarantined {
                format!("quarantined after fault: {reason}")
            } else {
                format!("fault recorded: {reason}")
            },
        ));
        Ok(quarantined)
    }

    /// Clears quarantine on a faulted plugin and returns it to `Disabled`.
    pub fn clear_quarantine(&mut self, plugin_id: &PluginId) -> Result<(), PluginError> {
        let record = self
            .plugins
            .get_mut(plugin_id)
            .ok_or_else(|| PluginError::PluginNotFound(plugin_id.as_str().to_string()))?;
        record.fault_tracker.clear_quarantine();
        if record.state == PluginLifecycleState::Faulted {
            record.state = PluginLifecycleState::Disabled;
        }
        record.updated_at = now_utc_rfc3339();
        Ok(())
    }

    /// Updates metadata for an existing disabled plugin while retaining the previous
    /// manifest for rollback inspection and flagging any newly requested capabilities
    /// for fresh user permission review.
    pub fn update_metadata(
        &mut self,
        new_manifest: PluginManifestV07,
        ctx: &CompatibilityContext,
    ) -> Result<UpdatePlan, PluginError> {
        let correlation = Uuid::new_v4();
        new_manifest.validate()?;
        check_compatibility(&new_manifest, ctx)?;

        let record = self
            .plugins
            .get_mut(&new_manifest.id)
            .ok_or_else(|| PluginError::PluginNotFound(new_manifest.id.as_str().to_string()))?;

        if record.state.is_active() {
            return Err(PluginError::InvalidTransition {
                plugin_id: new_manifest.id.as_str().to_string(),
                from: record.state,
                to: PluginLifecycleState::Validating,
                reason: "plugin must be disabled before updating metadata",
            });
        }

        let old_caps = record.manifest.requested_capability_set();
        let new_caps = new_manifest.requested_capability_set();
        let newly_requested: Vec<Capability> = new_caps.difference(&old_caps).copied().collect();
        let requires_rereview = !newly_requested.is_empty();

        let from_version = record.manifest.version.clone();
        let to_version = new_manifest.version.clone();
        let plugin_id = new_manifest.id.clone();

        record.previous_manifest = Some(std::mem::replace(&mut record.manifest, new_manifest));
        if requires_rereview {
            record.permission_reviewed = false;
        }
        record.updated_at = now_utc_rfc3339();

        self.audit_log.push(PluginAuditEvent::new(
            correlation,
            plugin_id.as_str(),
            &to_version,
            "plugin.update_metadata",
            None,
            None,
            AuditResult::Succeeded,
            format!("updated {from_version} -> {to_version} (rereview={requires_rereview})"),
        ));

        Ok(UpdatePlan {
            plugin_id,
            from_version,
            to_version,
            newly_requested_capabilities: newly_requested,
            requires_permission_rereview: requires_rereview,
        })
    }

    /// Produces an uninstall plan without deleting host files directly.
    /// Blocks uninstall while plugin is active.
    pub fn plan_uninstall(&self, plugin_id: &PluginId) -> Result<UninstallPlan, PluginError> {
        let record = self
            .plugins
            .get(plugin_id)
            .ok_or_else(|| PluginError::PluginNotFound(plugin_id.as_str().to_string()))?;

        if !record.state.can_uninstall() {
            return Err(PluginError::UninstallBlocked {
                plugin_id: plugin_id.as_str().to_string(),
                state: record.state,
            });
        }

        Ok(UninstallPlan {
            plugin_id: plugin_id.clone(),
            version: record.manifest.version.clone(),
            managed_relative_dir: managed_relative_dir(plugin_id),
            requires_user_confirmation: true,
        })
    }

    /// Removes a plugin record from the registry once disabled/rejected/faulted.
    pub fn remove_record(&mut self, plugin_id: &PluginId) -> Result<UninstallPlan, PluginError> {
        let plan = self.plan_uninstall(plugin_id)?;
        let correlation = Uuid::new_v4();
        self.plugins.remove(plugin_id);
        self.audit_log.push(PluginAuditEvent::new(
            correlation,
            plan.plugin_id.as_str(),
            &plan.version,
            "plugin.uninstall",
            None,
            Some(plan.managed_relative_dir.clone()),
            AuditResult::Succeeded,
            "registry record removed",
        ));
        Ok(plan)
    }

    /// Validates all plugin dependencies, checks SemVer compatibility, detects
    /// cycles, and returns a deterministic topological load order.
    pub fn resolve_dependencies(&self) -> Result<DependencyResolution, PluginError> {
        // 1. Validate existence and SemVer range match for every required dependency.
        for (id, record) in &self.plugins {
            for dep in &record.manifest.dependencies {
                let dep_id = PluginId::parse(&dep.id)?;
                let dep_record = self.plugins.get(&dep_id).ok_or_else(|| {
                    PluginError::MissingDependency {
                        plugin_id: id.as_str().to_string(),
                        dependency: dep.id.clone(),
                    }
                })?;
                let req = VersionReq::parse(&dep.version_req).map_err(|e| {
                    PluginError::InvalidVersion {
                        value: dep.version_req.clone(),
                        reason: e.to_string(),
                    }
                })?;
                let found_ver = dep_record.manifest.parsed_version()?;
                if !req.matches(&found_ver) {
                    return Err(PluginError::IncompatibleDependency {
                        plugin_id: id.as_str().to_string(),
                        dependency: dep.id.clone(),
                        required: dep.version_req.clone(),
                        found: found_ver.to_string(),
                    });
                }
            }
        }

        // 2. Deterministic DFS cycle detection + post-order topological sort.
        #[derive(Clone, Copy, PartialEq, Eq)]
        enum VisitState {
            Visiting,
            Visited,
        }

        fn dfs<'a>(
            current: &'a PluginId,
            plugins: &'a BTreeMap<PluginId, PluginRecord>,
            state: &mut BTreeMap<&'a PluginId, VisitState>,
            stack: &mut Vec<String>,
            order: &mut Vec<PluginId>,
        ) -> Result<(), PluginError> {
            state.insert(current, VisitState::Visiting);
            stack.push(current.as_str().to_string());

            let record = &plugins[current];
            // Sort dependency IDs deterministically before traversing.
            let mut dep_ids: Vec<PluginId> = record
                .manifest
                .dependencies
                .iter()
                .filter_map(|d| PluginId::parse(&d.id).ok())
                .collect();
            dep_ids.sort();

            for dep_id in dep_ids {
                if let Some((key, _)) = plugins.get_key_value(&dep_id) {
                    match state.get(key) {
                        Some(VisitState::Visiting) => {
                            let start_idx = stack
                                .iter()
                                .position(|s| s == key.as_str())
                                .unwrap_or(0);
                            let mut cycle = stack[start_idx..].to_vec();
                            cycle.push(key.as_str().to_string());
                            return Err(PluginError::DependencyCycle(cycle));
                        }
                        Some(VisitState::Visited) => {}
                        None => dfs(key, plugins, state, stack, order)?,
                    }
                }
            }

            stack.pop();
            state.insert(current, VisitState::Visited);
            order.push(current.clone());
            Ok(())
        }

        let mut visit_state = BTreeMap::new();
        let mut stack = Vec::new();
        let mut order = Vec::new();

        for id in self.plugins.keys() {
            if !visit_state.contains_key(id) {
                dfs(id, &self.plugins, &mut visit_state, &mut stack, &mut order)?;
            }
        }

        Ok(DependencyResolution { load_order: order })
    }
}

fn check_compatibility(
    manifest: &PluginManifestV07,
    ctx: &CompatibilityContext,
) -> Result<(), PluginError> {
    if !manifest.aether_api.supports(&ctx.api_version)? {
        return Err(PluginError::Incompatible {
            plugin_id: manifest.id.as_str().to_string(),
            reason: format!(
                "requires AETHER API [{}..={}], host exposes {}",
                manifest.aether_api.min, manifest.aether_api.max, ctx.api_version
            ),
        });
    }
    if let Some(ref hc) = manifest.host_compatibility
        && !hc.supports(&ctx.host_version, ctx.platform)?
    {
        return Err(PluginError::Incompatible {
            plugin_id: manifest.id.as_str().to_string(),
            reason: format!(
                "host {} on {} does not satisfy host_compatibility",
                ctx.host_version,
                ctx.platform.as_str()
            ),
        });
    }
    Ok(())
}

fn managed_relative_dir(plugin_id: &PluginId) -> String {
    format!("Plugins/{}", plugin_id.as_str())
}
