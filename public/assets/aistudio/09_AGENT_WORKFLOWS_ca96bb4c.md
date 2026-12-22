# Initial Multi-Agent Workflows

## Workflow A — Create a small playable scene
1. Director converts the request into a brief with platform, style, constraints, and acceptance criteria.
2. Game Designer proposes a simple gameplay loop and required entities.
3. World Builder creates a scene plan using AETHER typed scene commands.
4. Level Designer checks scale, traversal, objectives, and player spawn.
5. Material Agent proposes validated material assignments.
6. QA Agent creates a scene validation checklist and runs approved checks.
7. User reviews preview and approves scene mutations.

Do not generate arbitrary Rust source as the default way to create a scene.

## Workflow B — Import and prepare a 3D asset
1. Asset Assistant creates an asset brief and checks whether a local source file exists.
2. User selects/approves the file or provider.
3. Import pipeline validates format, size, metadata, and supported features.
4. Material Agent proposes material fixes.
5. QA Agent checks missing textures, invalid references, and scale.
6. Asset registry records UUID, hash, provenance, license, and import report.

Never invent a license or claim ownership. Preserve provenance.

## Workflow C — Investigate a performance issue
1. Optimizer Agent requests profiler evidence.
2. It identifies measurable hotspots and uncertainty.
3. Code Agent proposes a patch or configuration change.
4. QA Agent defines before/after benchmark procedure.
5. User approves changes.
6. Report actual measured results; do not fabricate improvement percentages.

## Workflow D — Prepare a release
1. Publisher Agent creates a release checklist.
2. QA Agent verifies test evidence and known issues.
3. Build system creates local artifacts.
4. User reviews platform, version, files, and release notes.
5. External upload or publishing requires a separate explicit confirmation.
