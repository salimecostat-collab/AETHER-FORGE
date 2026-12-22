# Plugin Permissions & Security Model

## Core rule

A plugin manifest lists **requested** capabilities. It never grants them. Effective access is the intersection of:
1. Capabilities supported by the host API version.
2. Capabilities requested in the manifest.
3. Capabilities explicitly granted by the user or administrator.
4. Capabilities allowed for that plugin type and current execution context.

Every privileged host call must re-check authorization. Hiding a UI button is not enforcement.

## Capability classes

| Capability | Default | Notes |
|---|---|---|
| `project.read` | Ask/deny by policy | Read project metadata and permitted files |
| `project.write` | Deny | Modify project-scoped data |
| `scene.read` | Allow only if policy says so | Read scene snapshots |
| `scene.write` | Deny | Submit validated scene commands |
| `assets.read` | Policy-based | Read asset metadata/content |
| `assets.import` | Deny | Import into project asset registry |
| `assets.export` | Deny | Export project assets |
| `editor.ui` | Deny | Register bounded editor panels/actions |
| `editor.commands` | Deny | Register typed editor commands |
| `network.http` | Deny | Explicit domains/quotas should be added before enabling |
| `filesystem.project_scoped` | Deny | Restricted to approved project subdirectories |
| `ai.invoke` | Deny | May incur cost or transmit data; user opt-in |
| `build.request` | Deny | Request a build; never silently publish |

## Never expose

- Arbitrary shell or process execution.
- Unrestricted host filesystem.
- Raw access to Bevy `World` or renderer internals.
- OS credential store contents.
- Arbitrary environment variables.
- Unrestricted network sockets.
- Secret values to plugin code.
- Silent external publishing or uploads.

## WASM isolation

Use Wasmtime behind a dedicated runtime abstraction. Confirm the exact Wasmtime version and API before implementation. Configure resource limits supported by that version, such as fuel, memory, and bounded execution resources. Provide explicit host imports only.

WASM isolation is one layer, not a complete security guarantee. The host must also validate inputs, enforce permissions, limit resources, handle panics/traps, and constrain host functions.

## Path security

- Accept project-relative paths only.
- Reject absolute paths, parent traversal (`..`), device paths, and platform-specific escape forms.
- Canonicalize and verify that resolved paths remain under the approved project root.
- Avoid time-of-check/time-of-use gaps where possible.
- Do not follow symlinks outside the approved root.
- Test Windows drive/UNC paths and Linux symlinks.

## Network security

If network capability is later enabled:
- Use domain allowlists and TLS.
- Enforce request/response size limits and timeouts.
- Block loopback, link-local, private, and metadata-service addresses unless a narrowly scoped use case is approved.
- Revalidate redirects and DNS resolution to reduce SSRF risks.
- Never forward project files or prompts without explicit user consent.

## Audit

Record plugin ID/version, action, capability, target resource ID, timestamp, result, and correlation ID. Redact secrets and sensitive payloads. Provide user-facing revoke controls.
