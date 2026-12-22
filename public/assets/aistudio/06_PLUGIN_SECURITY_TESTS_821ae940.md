# Plugin Security Test Plan

## Manifest and package
- Reject malformed JSON and unknown required fields.
- Reject invalid plugin IDs, versions, entrypoints, and unsupported schema versions.
- Reject duplicate plugin IDs.
- Reject invalid hashes/signatures.
- Reject missing dependencies and dependency cycles.
- Reject incompatible host/API versions.

## Permission enforcement
- A requested but ungranted capability is denied.
- Revoking a capability takes effect on subsequent calls.
- UI hiding does not substitute for host-side authorization.
- Plugin cannot call an API outside its plugin type.
- `ai.invoke`, network, filesystem, and build requests remain denied until granted.

## WASM runtime
- Memory and fuel limits are enforced where supported.
- Infinite/long-running tasks are cancelled.
- Runtime traps are contained and reported.
- Plugin cannot access undeclared imports.
- Plugin cannot access arbitrary filesystem, network, process, environment, or credentials.
- One plugin cannot inspect another plugin's memory or state.
- Unload releases resources and cancels tasks.

## Path traversal
Test `../`, absolute paths, Windows drive paths, UNC paths, encoded traversal, symlinks, and mixed separators. Ensure resolved paths remain under the approved root.

## Reliability
- Host remains responsive if a plugin traps.
- Plugin disable/unload is idempotent.
- Duplicate UI registrations are rejected.
- Faulted plugin can be quarantined.
- Audit log redacts credentials and secret values.

## Evidence
For each test, report command, platform, expected result, actual result, and pass/fail. Do not claim tests passed unless executed.
