# Tasks for Google AI Studio

## Task 1 — Repository audit
Read the complete project bundle. Identify Cargo manifest, Rust toolchain, Bevy feature and API compatibility risks. Do not claim build success without logs from a real Cargo build.

## Task 2 — Editor 0.2 design
Design a custom dark AETHER editor layout with:
- hierarchy panel;
- central 3D viewport;
- inspector panel;
- bottom console and asset tabs;
- toolbar for select/move/rotate/scale;
- project title and save state.

Keep this as a design or optional web preview only unless a Rust desktop implementation is explicitly produced.

## Task 3 — Rust implementation
Generate actual Rust code changes in the existing workspace. Preserve Bevy as the runtime foundation and route Bevy integration through af-bevy-bridge. Include full file paths and build commands.

## Task 4 — Project system
Implement a versioned project manifest and scene persistence with tests. Avoid losing data when a project file is malformed or from a newer version.

## Task 5 — AI scene agent
Design a provider-independent agent interface and typed scene command schema. Add validation, authorization, logging and undo support. Keep secrets out of source code.

## Definition of done
A feature is complete only when source code exists, builds on supported platforms, tests pass, and behavior is demonstrated. UI mockups do not count as implemented engine functionality.
