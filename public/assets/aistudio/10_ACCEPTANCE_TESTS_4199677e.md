# Acceptance Criteria — 0.7 and 0.8

## 0.7A
- Manifest schema is versioned and validated.
- Duplicate IDs and invalid semantic versions are rejected.
- Registry operations are deterministic.
- Dependency cycles are detected.
- Lifecycle transitions are explicit and tested.
- No third-party code executes in this milestone.

## 0.7B
- WASM runtime is isolated behind a crate/interface.
- Resource quotas and cancellation work.
- Undeclared host imports are rejected.
- Traps are contained.
- No ambient filesystem/network/process/credential access.
- Threat model and limitations are documented.

## 0.7C–D
- Capability checks enforced at every privileged host API.
- Revocation takes effect.
- SDK example builds and runs in supported environments.
- Plugin packaging validation works.
- Editor and runtime plugin types are separated.
- Plugin diagnostics are actionable.

## 0.8A
- Task graph validation rejects cycles.
- Mock agents run deterministically.
- Cancellation and budget limits work.
- Tool calls are schema- and permission-checked.
- Every task is traceable by run/task IDs.
- Approval queue blocks privileged actions until approved.

## 0.8B–D
- Each specialist has bounded typed responsibility.
- Agent outputs are validated before application.
- Provider credentials never appear in exported JSON or logs.
- Agent import defaults to disabled.
- Cloud data transfer is opt-in.
- Project memory and run memory are separate.
- Code agent proposes reviewable patches rather than silently executing code.

## Release quality
- `cargo fmt --check` passes.
- `cargo clippy` passes with documented exceptions.
- `cargo test` passes.
- Windows and Linux builds are tested where available.
- Docs explain unsupported platforms and features.
- No feature is marked Production Ready without evidence.
