# Acceptance tests — 0.3 and 0.4

## Project system
- [ ] Create and open a project.
- [ ] Reject malformed metadata with a useful error.
- [ ] Detect unsupported newer schema versions.
- [ ] Save metadata atomically.
- [ ] Reopen and verify project UUID/name/settings.

## Scene persistence
- [ ] Save and reload stable AETHER entity IDs.
- [ ] Preserve names and transforms.
- [ ] Test at least one schema migration.

## Asset registry
- [ ] Register asset UUID and relative path.
- [ ] Detect duplicate IDs and missing files.
- [ ] Store type, hash and import metadata.
- [ ] Never silently delete source assets.

## AI command safety
- [ ] Parse valid create command.
- [ ] Reject malformed JSON.
- [ ] Reject NaN/infinite values.
- [ ] Reject invalid scale and color.
- [ ] Reject unknown entity IDs.
- [ ] Require confirmation before deletion.
- [ ] Log accepted and rejected commands.

## Transactions and provider
- [ ] Create, undo and redo.
- [ ] Transform, undo and redo.
- [ ] Delete only after confirmation.
- [ ] Mock provider tests are deterministic.
- [ ] Missing API key yields clear error.
- [ ] Secret values are never logged.
- [ ] Cloud context sharing is opt-in.
