# AETHER FORGE 0.7A — Plugin Architecture, Threat Model & Compatibility Notes

## Scope of Milestone 0.7A
`crates/af-plugin-host` implements **metadata-only** plugin management:
- Strict `plugin.json` manifest parsing (`02_PLUGIN_MANIFEST_SCHEMA.json` v0.7) with `#[serde(deny_unknown_fields)]` and bounded payload size (`MAX_MANIFEST_BYTES = 256 KiB`).
- Strict reverse-domain `PluginId`, strict SemVer 2.0.0 (`semver = "1.0"`), canonical forward-slash relative entrypoint validation (rejecting `..`, absolute paths, drive letters, UNC paths, backslashes, URL schemes, null/control bytes, and `%2e`/`%2f`/`%5c` encoded escapes).
- Separate capability **request** vs **grant** model (`effective = host_supported ∩ manifest_requested ∩ user_granted ∩ allowed_for_plugin_type`).
- Deterministic `BTreeMap`-backed `PluginRegistry` with duplicate-ID rejection, compatibility checks, deterministic topological dependency resolution, DFS cycle reporting, metadata updates with rollback copy (`previous_manifest`), permission re-review when new capabilities appear, fault quarantine tracker, and uninstall planning.
- Explicit lifecycle state machine (`Discovered -> Validating -> Installed -> Disabled -> Enabling -> Enabled -> Disabling -> Disabled`, plus `Rejected`, `Faulted`, `PendingRemoval`).
- Secret-redacting structured audit log (`api_key=`, `token=`, `secret=`, `password=`, `authorization:`, `bearer `).
- Host-side lifecycle trait (`AetherPluginHostHook`) and `MockPluginHost` for tests.

**No third-party native or WASM code is loaded or executed in 0.7A.**

## Crate & Toolchain Compatibility Notes
- Current pinned toolchain: `rustc 1.97.1`, `edition = "2024"`, `resolver = "3"`, `unsafe_code = "forbid"`.
- Added in 0.7A: `semver = { version = "1.0", features = ["serde"] }` (pure Rust, MSRV 1.31+).
- Deferred to **0.7B**: `wasmtime` (the `50.x` line aligns with Rust `1.97` MSRV — verify exact patch & API before pinning in `crates/af-plugin-runtime`).
- No `Cargo.lock` exists in `aether-forge-v02/` yet because `cargo`/`rustc` are not installed in this sandbox environment.

## Plugin Type Separation
- `editor`: may request editor UI, editor commands, scene/project/asset/AI/build capabilities (all still require explicit grant).
- `tooling`: same as `editor` except `network.http` is disallowed.
- `asset_importer`: restricted to `project.read`, `assets.read`, `assets.import`, `assets.export`, and `filesystem.project_scoped`.
- `runtime`: restricted to `scene.read`, `scene.write`, `assets.read`, and `ai.invoke` (no editor UI/commands or build requests).

## Threat Model & Remaining Risks (Pre-0.7B)
Even after Wasmtime isolation is added in **0.7B**, WASM alone is **not** a complete security boundary:
- **Host function bugs**: Every host import must validate bounds, canonicalize paths, prevent symlinks escaping the project root (Linux) and drive/UNC escapes (Windows), and re-check effective capability grants on every call.
- **Resource exhaustion**: 0.7B must enforce fuel/instruction budgets, memory/table limits, wall-clock cancellation, and per-plugin crash containment.
- **Integrity & signing**: 0.7A validates `integrity.sha256` format and field bounds only; cryptographic signature verification (using an audited crate such as Ed25519) and key management are deferred to **0.7D**.
- **No ambient authority**: Plugins must never receive ambient filesystem, network sockets, process/shell execution, environment variables, OS credential store contents, or raw Bevy `World` pointers.
- **Redaction limits**: Pattern-based redaction catches common markers in audit text but is defense-in-depth — callers must avoid passing raw secrets into plugin contexts or logs in the first place.
- **Local development plugins**: Flagged with `local_dev_untrusted = true` so the editor UI can display explicit trust warnings before enabling.
