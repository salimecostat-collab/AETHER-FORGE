# Plugin Lifecycle & Compatibility

## Lifecycle state machine

`Discovered -> Validating -> Installed -> Disabled -> Enabling -> Enabled -> Disabling -> Disabled`

Failure states:
- `Rejected`: invalid manifest, incompatible API, invalid package, or policy violation.
- `Faulted`: runtime trap, repeated timeout, or unrecoverable plugin error.
- `PendingRemoval`: active tasks or resources must be cleaned up before uninstall.

Transitions must be explicit, logged, and testable. Enabling must not occur before validation and permission review.

## Lifecycle hooks

- Discover: locate package metadata without executing plugin code.
- Validate: schema, IDs, version, entrypoint, integrity, compatibility, dependencies.
- Install: copy package into managed plugin directory using safe paths.
- Enable: create isolated runtime and scoped host context.
- Disable: stop new work, cancel tasks, release UI contributions, flush safe state.
- Unload: destroy runtime instance and release resources.
- Update: verify new package, compare compatibility, preserve rollback copy where feasible.
- Uninstall: require disabled state and remove only managed package files.

## Dependency handling

- Detect dependency cycles.
- Resolve compatible semantic versions deterministically.
- Fail closed on missing or incompatible required dependencies.
- Distinguish required and optional dependencies.
- Do not auto-install network dependencies without user approval.

## Compatibility matrix

Validate:
- Manifest schema version.
- AETHER Plugin API range.
- Host AETHER version.
- Plugin type.
- OS/architecture.
- Required host capabilities.
- Dependency versions.
- Package integrity/signature policy.

## Recovery

- Quarantine repeatedly faulting plugins.
- Preserve logs and diagnostics.
- Allow user to disable or remove a faulted plugin.
- Do not automatically retry a plugin in a tight loop.
- Ensure a plugin fault cannot corrupt the project or crash the editor.
