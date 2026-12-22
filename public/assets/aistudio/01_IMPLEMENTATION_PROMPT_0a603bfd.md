# AETHER FORGE 0.2 — IMPLEMENTATION PROMPT

Act as the lead Rust desktop application engineer for AETHER FORGE.

You are continuing the existing AETHER FORGE 0.1 Rust workspace. Do not create a replacement project and do not silently convert the native desktop application into a web application.

## Product
Name: AETHER FORGE
Tagline: BUILD THE WORLD. SHAPE THE FUTURE.
Language: Rust
Runtime foundation: Bevy 0.20.1
Platforms: Windows and Linux
Visual direction: distinctive dark futuristic editor, restrained cyan accents, professional production-tool layout.

## First inspect
Read the existing Cargo workspace and all source files. Confirm the actual Bevy APIs and enabled features from the dependency version. Identify compile risks before editing. Do not assume the current code compiles.

## Milestone 0.2 — Custom editor shell
Implement a first usable editor shell with:
- top menu/toolbar area;
- left Scene Hierarchy panel;
- central 3D viewport;
- right Inspector panel;
- bottom Console/Assets tabs;
- project name and dirty/clean save indicator;
- responsive panel sizing where feasible.

The editor must remain a native Rust desktop application. Choose a Rust UI integration only after verifying that it is compatible with Bevy 0.20.1 and Windows/Linux. Explain the choice and pin exact compatible versions. Do not invent APIs.

## Viewport requirements
- Keep the existing Bevy 3D scene visible.
- Add viewport camera controls if the selected UI integration supports them.
- Add selection of scene entities.
- Provide clear separation between editor camera and game camera.
- Avoid creating a second renderer or ECS.

## Hierarchy and Inspector
- Show scene entities in a hierarchy panel.
- Selecting an entity shows its transform in the Inspector.
- Allow editing translation, rotation and scale through validated controls.
- Ensure changes are applied to the actual Bevy world, not just displayed in UI.
- Handle entity despawn safely.

## Architecture rules
- Keep Bevy-specific code behind `af-bevy-bridge` where practical.
- Put editor state and UI in an AETHER-owned crate, not in `main.rs`.
- Avoid direct Bevy internals in future AI-facing interfaces.
- Add clear typed APIs and documentation.
- Do not add placeholder buttons that appear functional but do nothing.

## Required output
1. A concise audit of the supplied 0.1 source.
2. An architecture decision explaining the UI integration.
3. A list of exact files to add/change.
4. Complete source code for every changed/new file.
5. Updated Cargo.toml files with compatible pinned dependencies.
6. Unit/integration tests where practical.
7. Exact Windows and Linux build/run commands.
8. A checklist distinguishing implemented, untested and planned features.

## Definition of done
The milestone is complete only if:
- Cargo workspace builds successfully on a real supported environment;
- application opens as a desktop window;
- 3D viewport displays the scene;
- hierarchy reflects actual scene entities;
- selecting an entity updates the Inspector;
- editing transform changes the actual 3D object;
- no UI control is falsely represented as implemented.

If you cannot run Cargo, state that clearly and provide commands for the user to verify. Never claim successful compilation without build output.
