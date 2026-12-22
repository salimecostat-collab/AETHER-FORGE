# Acceptance tests — 0.5 and 0.6

## Import pipeline
- [ ] Import valid GLB.
- [ ] Import valid glTF with external resources.
- [ ] Reject malformed files with actionable errors.
- [ ] Preserve original source files.
- [ ] Detect changed source hash and offer reimport.
- [ ] Missing texture/dependency is reported.

## Materials
- [ ] Create and save material.
- [ ] Reload material with same values.
- [ ] Assign material to selected entity.
- [ ] Reject metallic/roughness/color values outside allowed ranges.
- [ ] Missing texture reference is diagnosed.

## Procedural tools
- [ ] Create each supported primitive.
- [ ] Validate dimensions and subdivision limits.
- [ ] Repeated generation with same parameters is deterministic where promised.

## AI assistant
- [ ] Mock provider test is deterministic.
- [ ] Provider output is validated before import.
- [ ] User consent required before cloud transfer.
- [ ] Provenance and license metadata are stored.
- [ ] Unsupported text-to-3D capability is described honestly.

## Play and build
- [ ] Play mode starts and stops.
- [ ] Authoring scene is not overwritten by runtime changes.
- [ ] Diagnostics point to affected entities/assets.
- [ ] Build log records actual commands and exit status.
- [ ] Windows/Linux claims are backed by platform build results.
