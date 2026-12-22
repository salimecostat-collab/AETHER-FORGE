# AETHER FORGE — MILESTONES 0.3 AND 0.4 IMPLEMENTATION DIRECTIVE

You are continuing the existing AETHER FORGE Rust + Bevy desktop project. Read all previously supplied source files and milestone prompts before editing.

## Absolute requirements
- Rust desktop application for Windows and Linux.
- Bevy 0.20.1 is the runtime foundation.
- Preserve the AETHER-owned Bevy bridge boundary.
- Do not replace the native project with a web app.
- Do not invent crate APIs or claim compilation without real build output.
- Work incrementally and provide complete source files with exact paths.
- Pin compatible dependencies and explain each new dependency.
- Keep project data local by default.

## Milestone 0.3 — Project and Asset System

Implement a versioned project manifest containing project UUID, name, schema version, timestamps, default scene, asset root, settings and engine compatibility metadata.

Use a documented `.aether` project descriptor. Choose clearly whether it is a file inside a project directory or another layout; do not use the extension ambiguously.

Implement:
- create project;
- validate and open project;
- atomic metadata save;
- detection of unsupported newer schema versions;
- recoverable errors for malformed files;
- versioned AETHER scene serialization;
- stable AETHER entity IDs independent of transient Bevy Entity values;
- initial support for transforms and primitive components;
- schema migration tests;
- asset registry with UUID, relative path, type, content hash, import settings and metadata.

Do not serialize raw Bevy internals as the public project format. Do not claim a complete asset importer if only registry functionality exists.

## Milestone 0.4 — AI Scene Agent

Create a provider-independent text generation interface and deterministic mock provider for tests. API keys must never be hardcoded.

Implement typed commands from `02_SCENE_COMMAND_SCHEMA.json`, including:
- create primitive entity;
- delete entity;
- set transform;
- create light;
- set material color;
- save scene.

AI output must be parsed into typed commands. Never execute arbitrary generated Rust, shell commands, scripts or raw Bevy API calls.

Validation:
- reject NaN and infinite values;
- enforce position and scale bounds;
- reject unknown entity IDs;
- validate color ranges;
- limit command count and name length;
- require explicit confirmation for deletion and bulk destructive operations;
- log accepted and rejected commands;
- preview multi-step changes before applying;
- apply through AETHER scene APIs only.

Implement undo/redo transactions and tests for create, transform, delete, undo and redo.

## Agent workflow
1. receive user request;
2. send only necessary context to selected provider;
3. request structured command output;
4. parse and validate;
5. show an action summary;
6. request confirmation when required;
7. execute through AETHER scene services;
8. update viewport and hierarchy;
9. record transaction and audit log.

## Required output
1. Repository audit and architecture decisions.
2. Implementation order.
3. Full Rust source for every changed/new file.
4. Unit and integration tests.
5. Example project and scene.
6. Windows/Linux build commands.
7. Feature status table: Implemented / Tested / Not tested / Planned.
8. Demonstration of a natural-language request translated into validated commands.

## Do not
- claim arbitrary high-quality 3D mesh generation if only primitives are supported;
- call prompt/context storage "model training";
- send project files to a cloud provider without explicit consent;
- put API keys in code;
- add fake UI buttons;
- skip serialization and validation tests.

## First action
Implement milestone 0.3 only. Do not start provider integration until project and scene persistence tests pass. Then report test results and request approval to proceed to 0.4.
