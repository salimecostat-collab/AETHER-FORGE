//! Integration tests for Milestone 0.7A (`af-plugin-host`).
//!
//! Covers manifest schema validation, path traversal defenses, compatibility checks,
//! duplicate IDs, dependency cycles & SemVer resolution, lifecycle state machine,
//! fault quarantine, requested-vs-granted permission enforcement, metadata updates,
//! uninstall planning, mock host invocation ordering, and audit secret redaction.

use af_plugin_host::{
    AuditResult, Capability, CompatibilityContext, MockPluginHost, PluginError, PluginHookCall,
    PluginId, PluginLifecycleState, PluginPermissionGrants, PluginRegistry,
    TargetPlatform, allowed_for_plugin_type, default_decision, parse_manifest_json,
    redact_sensitive, validate_relative_entrypoint, validate_transition,
};

fn test_ctx() -> CompatibilityContext {
    CompatibilityContext::for_current_host("0.5.0-alpha.1", TargetPlatform::LinuxX86_64)
        .expect("valid host context")
}

fn sample_manifest_json(id: &str, version: &str, plugin_type: &str, caps: &str, deps: &str) -> String {
    format!(
        r#"{{
  "manifest_version": "0.7",
  "id": "{id}",
  "name": "Sample Plugin",
  "description": "Metadata-only plugin fixture for 0.7A tests.",
  "version": "{version}",
  "publisher": "AETHER FORGE Tests",
  "license": "Apache-2.0",
  "plugin_type": "{plugin_type}",
  "aether_api": {{ "min": "0.7.0", "max": "0.7.9" }},
  "host_compatibility": {{
    "min": "0.5.0-alpha.1",
    "max": "1.0.0",
    "platforms": ["linux-x86_64", "windows-x86_64"]
  }},
  "entrypoint": "dist/plugin.wasm",
  "requested_capabilities": [{caps}],
  "dependencies": [{deps}]
}}"#
    )
}

#[test]
fn valid_manifest_parses_and_round_trips() {
    let raw = sample_manifest_json(
        "dev.aether.scene-stats",
        "1.2.3-beta.1+build.4",
        "editor",
        r#""scene.read", "editor.ui""#,
        "",
    );
    let parsed = parse_manifest_json(&raw).expect("valid manifest should parse");
    assert_eq!(parsed.id.as_str(), "dev.aether.scene-stats");
    assert_eq!(parsed.version, "1.2.3-beta.1+build.4");
    assert_eq!(parsed.requested_capabilities.len(), 2);

    let reserialized = serde_json::to_string(&parsed).expect("serialize");
    let reparsed = parse_manifest_json(&reserialized).expect("reparse");
    assert_eq!(parsed, reparsed);
}

#[test]
fn manifest_rejects_malformed_unknown_fields_bad_ids_and_bad_semver() {
    // Malformed JSON
    assert!(parse_manifest_json("{bad").is_err());

    // Wrong schema version
    let wrong_ver = sample_manifest_json("dev.aether.one", "1.0.0", "editor", "", "")
        .replace(r#""manifest_version": "0.7""#, r#""manifest_version": "0.6""#);
    assert!(matches!(
        parse_manifest_json(&wrong_ver),
        Err(PluginError::UnsupportedManifestVersion { .. })
    ));

    // Unknown top-level field (additionalProperties: false)
    let extra_field = sample_manifest_json("dev.aether.one", "1.0.0", "editor", "", "")
        .replace(r#""dependencies": []"#, r#""dependencies": [], "shell": "bash""#);
    assert!(parse_manifest_json(&extra_field).is_err());

    // Invalid plugin IDs
    for bad_id in ["single", "Upper.Case", "a.b.c.d.e.f.g", "has-dash.second", "1a.b", "a..b"] {
        let raw = sample_manifest_json(bad_id, "1.0.0", "editor", "", "");
        assert!(
            matches!(parse_manifest_json(&raw), Err(PluginError::InvalidPluginId(_))),
            "expected InvalidPluginId for {bad_id}"
        );
    }

    // Invalid semantic versions
    for bad_ver in ["1.0", "01.0.0", "v1.0.0", "1.0.0-", "latest"] {
        let raw = sample_manifest_json("dev.aether.one", bad_ver, "editor", "", "");
        assert!(
            matches!(parse_manifest_json(&raw), Err(PluginError::InvalidVersion { .. })),
            "expected InvalidVersion for {bad_ver}"
        );
    }

    // Duplicate requested capability
    let dup_caps = sample_manifest_json(
        "dev.aether.dup",
        "1.0.0",
        "editor",
        r#""scene.read", "scene.read""#,
        "",
    );
    assert!(parse_manifest_json(&dup_caps).is_err());
}

#[test]
fn entrypoint_validation_blocks_path_traversal_and_platform_escapes() {
    let valid = ["plugin.wasm", "dist/main.wasm", "bin/v1/ext.wasm"];
    for ok in valid {
        assert!(validate_relative_entrypoint(ok).is_ok(), "expected ok for {ok}");
    }

    let invalid = [
        "",
        "../secret.wasm",
        "dist/../../etc/passwd",
        "/etc/passwd",
        "C:/Windows/System32/cmd.exe",
        "C:\\Windows\\cmd.exe",
        "\\\\server\\share\\plugin.wasm",
        "dist\\plugin.wasm",
        "%2e%2e/plugin.wasm",
        "dist/%2fplugin.wasm",
        "dist/%5cplugin.wasm",
        "file:///tmp/plugin.wasm",
        "dist/./plugin.wasm",
        "dist//plugin.wasm",
        "dist/",
        "dist/bad\0.wasm",
    ];
    for bad in invalid {
        assert!(
            matches!(
                validate_relative_entrypoint(bad),
                Err(PluginError::InvalidEntrypoint(_, _))
            ),
            "expected InvalidEntrypoint for {bad:?}"
        );
    }
}

#[test]
fn registry_rejects_duplicates_and_incompatible_hosts() {
    let ctx = test_ctx();
    let mut registry = PluginRegistry::new();

    let raw = sample_manifest_json("dev.aether.alpha", "1.0.0", "editor", r#""scene.read""#, "");
    let manifest = parse_manifest_json(&raw).expect("valid");
    registry
        .install(manifest.clone(), &ctx, true)
        .expect("first install ok");

    // Duplicate ID rejected
    assert!(matches!(
        registry.install(manifest, &ctx, false),
        Err(PluginError::DuplicatePluginId(_))
    ));

    // Incompatible API range
    let bad_api = sample_manifest_json("dev.aether.future", "1.0.0", "editor", "", "")
        .replace(r#""min": "0.7.0", "max": "0.7.9""#, r#""min": "2.0.0", "max": "2.9.0""#);
    let m_api = parse_manifest_json(&bad_api).expect("valid syntax");
    assert!(matches!(
        registry.install(m_api, &ctx, false),
        Err(PluginError::Incompatible { .. })
    ));

    // Unsupported platform
    let win_only_ctx =
        CompatibilityContext::for_current_host("0.5.0-alpha.1", TargetPlatform::LinuxAarch64)
            .expect("ctx");
    let raw_b = sample_manifest_json("dev.aether.beta", "1.0.0", "editor", "", "");
    let m_b = parse_manifest_json(&raw_b).expect("valid");
    assert!(matches!(
        registry.install(m_b, &win_only_ctx, false),
        Err(PluginError::Incompatible { .. })
    ));
}

#[test]
fn dependency_resolution_handles_order_missing_mismatch_and_cycles() {
    let ctx = test_ctx();
    let mut registry = PluginRegistry::new();

    let base = parse_manifest_json(&sample_manifest_json("dev.aether.base", "1.2.0", "tooling", "", ""))
        .expect("base");
    let child = parse_manifest_json(&sample_manifest_json(
        "dev.aether.child",
        "0.5.0",
        "editor",
        "",
        r#"{ "id": "dev.aether.base", "version_req": "^1.0.0" }"#,
    ))
    .expect("child");

    // Install child before base to confirm deterministic topological sort.
    registry.install(child, &ctx, false).expect("child");
    assert!(matches!(
        registry.resolve_dependencies(),
        Err(PluginError::MissingDependency { .. })
    ));

    registry.install(base, &ctx, false).expect("base");
    let resolution = registry.resolve_dependencies().expect("resolve ok");
    let order: Vec<&str> = resolution.load_order.iter().map(PluginId::as_str).collect();
    assert_eq!(order, vec!["dev.aether.base", "dev.aether.child"]);

    // Incompatible dependency version
    let bad_dep = parse_manifest_json(&sample_manifest_json(
        "dev.aether.picky",
        "1.0.0",
        "editor",
        "",
        r#"{ "id": "dev.aether.base", "version_req": "^3.0.0" }"#,
    ))
    .expect("picky");
    registry.install(bad_dep, &ctx, false).expect("install picky");
    assert!(matches!(
        registry.resolve_dependencies(),
        Err(PluginError::IncompatibleDependency { .. })
    ));

    // Cycle detection (a -> b -> a)
    let mut cyclic = PluginRegistry::new();
    let a = parse_manifest_json(&sample_manifest_json(
        "dev.aether.cyca",
        "1.0.0",
        "tooling",
        "",
        r#"{ "id": "dev.aether.cycb", "version_req": "^1.0.0" }"#,
    ))
    .expect("a");
    let b = parse_manifest_json(&sample_manifest_json(
        "dev.aether.cycb",
        "1.0.0",
        "tooling",
        "",
        r#"{ "id": "dev.aether.cyca", "version_req": "^1.0.0" }"#,
    ))
    .expect("b");
    cyclic.install(a, &ctx, false).expect("install a");
    cyclic.install(b, &ctx, false).expect("install b");
    assert!(matches!(
        cyclic.resolve_dependencies(),
        Err(PluginError::DependencyCycle(_))
    ));
}

#[test]
fn permission_intersection_and_revocation_are_enforced() {
    let ctx = test_ctx();
    let mut registry = PluginRegistry::new();

    // Runtime plugin requesting editor.ui (disallowed for Runtime) + scene.read + ai.invoke
    let runtime_plugin = parse_manifest_json(&sample_manifest_json(
        "dev.aether.runtime-fx",
        "1.0.0",
        "runtime",
        r#""scene.read", "editor.ui", "ai.invoke""#,
        "",
    ))
    .expect("runtime manifest");
    let id = runtime_plugin.id.clone();
    registry.install(runtime_plugin, &ctx, false).expect("install");

    // Requested but ungranted => denied
    assert!(matches!(
        registry.authorize_capability(&id, Capability::SceneRead, &ctx),
        Err(PluginError::PermissionDenied { .. })
    ));
    assert_eq!(
        default_decision(Capability::AiInvoke),
        af_plugin_host::CapabilityDecision::Deny
    );
    assert!(!allowed_for_plugin_type(
        af_plugin_host::PluginType::Runtime,
        Capability::EditorUi
    ));

    // User grants all three, but host still blocks editor.ui because plugin_type is Runtime.
    let grants = PluginPermissionGrants::from_iter([
        Capability::SceneRead,
        Capability::EditorUi,
        Capability::AiInvoke,
    ]);
    registry.review_permissions(&id, grants).expect("review");
    assert!(registry.authorize_capability(&id, Capability::SceneRead, &ctx).is_ok());
    assert!(registry.authorize_capability(&id, Capability::AiInvoke, &ctx).is_ok());
    assert!(matches!(
        registry.authorize_capability(&id, Capability::EditorUi, &ctx),
        Err(PluginError::PermissionDenied { .. })
    ));

    // Revoking takes effect immediately on subsequent calls.
    assert!(registry.revoke_capability(&id, Capability::AiInvoke).expect("revoke"));
    assert!(matches!(
        registry.authorize_capability(&id, Capability::AiInvoke, &ctx),
        Err(PluginError::PermissionDenied { .. })
    ));
}

#[test]
fn lifecycle_mock_host_quarantine_update_and_uninstall_work() {
    let ctx = test_ctx();
    let mut registry = PluginRegistry::new();
    let mut host = MockPluginHost::new();

    // Direct jump Discovered -> Enabled must be rejected.
    assert!(validate_transition(
        "dev.aether.tool",
        PluginLifecycleState::Discovered,
        PluginLifecycleState::Enabled
    )
    .is_err());

    let m_v1 = parse_manifest_json(&sample_manifest_json(
        "dev.aether.tool",
        "1.0.0",
        "editor",
        r#""scene.read""#,
        "",
    ))
    .expect("v1");
    let id = m_v1.id.clone();
    let install_plan = registry.install(m_v1, &ctx, true).expect("install");
    assert!(install_plan.warning_untrusted_local_dev);

    // Cannot enable before permission review.
    assert!(registry.enable(&id, &ctx, &mut host).is_err());

    registry
        .review_permissions(&id, PluginPermissionGrants::from_iter([Capability::SceneRead]))
        .expect("review");
    registry.enable(&id, &ctx, &mut host).expect("enable");
    assert_eq!(registry.get(&id).unwrap().state, PluginLifecycleState::Enabled);

    // Uninstall blocked while Enabled.
    assert!(matches!(
        registry.plan_uninstall(&id),
        Err(PluginError::UninstallBlocked { .. })
    ));

    // Disable is idempotent.
    registry.disable(&id, &mut host).expect("disable");
    registry.disable(&id, &mut host).expect("disable again");
    assert_eq!(registry.get(&id).unwrap().state, PluginLifecycleState::Disabled);

    assert!(matches!(host.calls[0], PluginHookCall::Load { .. }));
    assert!(matches!(host.calls[1], PluginHookCall::Enable { .. }));
    assert!(matches!(host.calls[2], PluginHookCall::Disable { .. }));
    assert!(matches!(host.calls[3], PluginHookCall::Unload { .. }));

    // Metadata update with newly requested capability forces fresh permission review.
    let m_v2 = parse_manifest_json(&sample_manifest_json(
        "dev.aether.tool",
        "1.1.0",
        "editor",
        r#""scene.read", "scene.write""#,
        "",
    ))
    .expect("v2");
    let update = registry.update_metadata(m_v2, &ctx).expect("update");
    assert!(update.requires_permission_rereview);
    assert_eq!(update.newly_requested_capabilities, vec![Capability::SceneWrite]);
    assert!(registry.get(&id).unwrap().previous_manifest.is_some());

    // Fault quarantine blocks re-enable until cleared.
    assert!(!registry.record_fault(&id, "trap 1").expect("fault 1"));
    assert!(!registry.record_fault(&id, "trap 2").expect("fault 2"));
    assert!(registry.record_fault(&id, "trap 3").expect("fault 3"));
    assert!(matches!(
        registry.enable(&id, &ctx, &mut host),
        Err(PluginError::Quarantined { .. })
    ));

    registry.clear_quarantine(&id).expect("clear quarantine");
    let removed = registry.remove_record(&id).expect("uninstall record");
    assert!(removed.requires_user_confirmation);
    assert!(registry.is_empty());
}

#[test]
fn audit_log_redacts_secrets_and_tokens() {
    let sanitized = redact_sensitive("auth failed api_key=sk-123456 token=abc.def Bearer xyz987");
    assert!(!sanitized.contains("sk-123456"));
    assert!(!sanitized.contains("abc.def"));
    assert!(!sanitized.contains("xyz987"));
    assert!(sanitized.contains("[REDACTED]"));

    let ctx = test_ctx();
    let mut registry = PluginRegistry::new();
    let m = parse_manifest_json(&sample_manifest_json("dev.aether.audit", "1.0.0", "editor", "", ""))
        .expect("valid");
    let id = m.id.clone();
    registry.install(m, &ctx, false).expect("install");
    registry
        .record_fault(&id, "error with secret=topsecretvalue")
        .expect("fault");

    let last = registry.audit_log().last().expect("audit entry");
    assert_eq!(last.result, AuditResult::Failed);
    assert!(!last.detail.contains("topsecretvalue"));
    assert!(last.detail.contains("[REDACTED]"));
}
