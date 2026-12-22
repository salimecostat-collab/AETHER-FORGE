# AETHER FORGE 0.7–0.8 — MASTER IMPLEMENTATION PROMPT

You are the senior Rust engine architect implementing the next milestones of **AETHER FORGE 1.0**. Work against the actual uploaded repository. Do not invent files, APIs, dependency versions, successful builds, or completed features.

## 1. Product identity and architecture — non-negotiable

Product: AETHER FORGE 1.0  
Tagline: BUILD THE WORLD. SHAPE THE FUTURE.  
Language: Rust  
Targets: Windows and Linux  
Engine foundation: Bevy, using the version already pinned in the repository after verifying it.

Architecture: **Bevy Foundation + AETHER Innovation**.

Bevy remains responsible for its ECS, rendering foundation, assets foundation, animation, audio, windowing, and related engine primitives. AETHER owns the editor experience, project system, typed scene APIs, AI agents, plugin API, workflows, build/publishing, and marketplace.

Preserve the `af-bevy-bridge` boundary. Do not create a second ECS or parallel renderer. LLMs and plugins must not mutate Bevy `World` directly. They must use versioned, validated AETHER host APIs.

## 2. Repository-first workflow

Before editing:
1. Inspect the full repository tree and existing Cargo workspace.
2. Read current source, Cargo manifests, rust-toolchain, lockfile, tests, and docs.
3. Identify implemented features versus placeholders.
4. Check actual compatibility of Bevy, Rust toolchain, Wasmtime, serialization crates, and platform targets from authoritative crate metadata available in the environment.
5. Produce a short implementation plan and list conflicts with this specification.
6. Do not overwrite existing working features merely to match a proposed directory layout.

After each milestone:
- Run formatting, linting, unit tests, integration tests, and builds where the environment supports them.
- Report exact commands and actual outcomes.
- If a command cannot run, state that clearly.
- Do not label a feature Tested or Production Ready without evidence.

## 3. Milestone 0.7 — Plugin SDK & Extensions

### 0.7A — Safe plugin metadata foundation (implement first)
Implement:
- Versioned plugin manifest parsing and validation.
- Stable plugin ID format and semantic version validation.
- Plugin registry with install, enable, disable, update metadata, and uninstall planning.
- Compatibility declarations for AETHER API version, host version range, target platform, and required capabilities.
- Dependency declarations with cycle detection and deterministic resolution.
- Plugin lifecycle state machine.
- Structured error types and audit events.
- A mock plugin host for tests.

Do not execute third-party plugin code in 0.7A.

### 0.7B — WASM execution boundary
Use Wasmtime only after verifying the selected version and its Rust/API compatibility with the workspace. Design a dedicated runtime crate (for example `af-plugin-runtime`) behind an internal abstraction so the rest of AETHER does not depend on Wasmtime implementation details.

Requirements:
- WASM component/module validation.
- Fuel or instruction budgeting where supported.
- Memory limits and bounded tables/stacks where supported.
- Wall-clock and cancellation controls at the host orchestration layer.
- No ambient filesystem, network, process, environment, or unrestricted clock access.
- Explicit host imports only.
- Per-plugin instance isolation.
- Deterministic host API error handling.
- Runtime crash containment and safe unload.
- Resource quotas per plugin.
- Platform-aware behavior documented and tested.

Do not claim that WASM alone guarantees complete security. Document the threat model and remaining risks.

### 0.7C — Permission enforcement and SDK
Implement capability checks at every privileged host API boundary. A manifest declaration is a request, not authorization. The user/admin grant is the effective permission.

Example capabilities:
- `project.read`
- `project.write`
- `scene.read`
- `scene.write`
- `assets.read`
- `assets.import`
- `assets.export`
- `editor.ui`
- `editor.commands`
- `network.http`
- `filesystem.project_scoped`
- `ai.invoke`
- `build.request`

High-risk capabilities must be denied by default and shown in a permission review screen. Never expose arbitrary shell execution or unrestricted host filesystem access to plugins.

### 0.7D — Developer experience
Provide:
- Plugin template and example plugin.
- SDK documentation and API version policy.
- Local development mode with explicit trust warning.
- Plugin diagnostics and logs.
- Package validation command.
- Signing/integrity design. Do not invent a cryptographic signature scheme; use a well-reviewed library and document key management.
- Marketplace-ready metadata, but do not implement payments or claim a marketplace is live.

Separate editor plugins from runtime/game plugins. They must have different capability profiles and lifecycle contracts.

## 4. Milestone 0.8 — Advanced AI Agents

### 0.8A — Agent orchestration contracts
Implement a provider-independent orchestration layer:
- `AgentId`, `TaskId`, `RunId`, typed task input/output, status, and cancellation.
- Planner/orchestrator that decomposes a user request into bounded subtasks.
- Explicit dependency graph and deterministic scheduling.
- Tool registry with schemas and permission checks.
- Shared project context through controlled snapshots, not mutable shared global state.
- Task budget: maximum steps, tokens/estimated cost, wall time, tool calls, and output size.
- Event log and trace IDs for every agent action.
- Human approval gates for destructive or external actions.
- Mock provider and deterministic mock agents for tests.

### 0.8B — Initial specialist agents
Create typed contracts and mock implementations for:
1. Director Agent — translates a high-level request into a project brief and task graph.
2. Game Designer Agent — gameplay loops, mechanics, and design constraints.
3. World Builder Agent — scene/world structure using AETHER scene commands.
4. Level Designer Agent — level layout and navigation constraints.
5. 3D Asset Assistant — asset briefs and import/generation requests; do not claim production-quality text-to-3D unless a real provider is integrated and evaluated.
6. Material Agent — PBR material descriptions and validated material commands.
7. Animation Agent — animation task descriptions and supported animation API calls.
8. Audio Agent — sound design briefs and audio asset workflow.
9. Code Agent — proposes code changes as patches for review; never silently executes arbitrary code.
10. QA Agent — creates test plans, runs approved test tools, reports reproducible results.
11. Optimizer Agent — analyzes profiler data and proposes changes; no unverified performance claims.
12. Publisher Agent — prepares build/publishing plans; external publishing requires explicit approval.

### 0.8C — Memory and learning boundaries
Keep separate:
- Project Memory: project facts, preferences, decisions, and constraints.
- Agent Run Memory: bounded context for a single task/run.
- Retrieval Knowledge: indexed documentation/assets with provenance.
- User-approved reusable workflows.
- Model fine-tuning: a separate future capability requiring datasets, consent, evaluation, and model/provider support.

Do not call prompt edits, conversation history, retrieval, or saved examples “training the model.” Add export/import of agent definitions as versioned JSON, excluding secrets and credentials.

### 0.8D — Provider abstraction
Support local and cloud providers through a common trait/interface. Keep credentials in a secure secret store or OS credential facility, never in project JSON, logs, exported agent files, or source control. Cloud transfer must be opt-in and visible to the user.

## 5. UI requirements

Keep the established dark futuristic AETHER visual identity with restrained cyan/blue accents. Do not imitate Unreal, Unity, or Godot branding.

Plugin UI:
- Installed plugins list, status, version, compatibility.
- Permission review and revoke controls.
- Enable/disable, update, uninstall, diagnostics.
- Clear warnings for untrusted/local-development plugins.

AI UI:
- Agent workspace with task graph and run history.
- Per-agent status, progress, outputs, errors, and budget.
- Approval queue for privileged operations.
- Provider status without exposing API keys.
- Agent editor and JSON import/export.
- Cancel and retry controls.

A UI mockup is not an implemented backend. Connect each control to real state and tested operations.

## 6. Safety and reliability

- Validate all data at boundaries.
- Use stable IDs and schema versions.
- Apply project-scoped paths and canonicalization to prevent path traversal.
- Prevent dependency cycles and plugin ID collisions.
- Bound untrusted input sizes and output sizes.
- Avoid logging secrets, prompts containing sensitive data, or credentials.
- Require confirmation before deletion, overwriting, network upload, publishing, or broad code changes.
- Make operations auditable and reversible where feasible.
- Support cancellation and graceful shutdown.
- Never let an agent bypass plugin permissions.

## 7. Required output

Implement in this order:
1. 0.7A metadata, registry, lifecycle, tests.
2. 0.7B WASM runtime abstraction and sandbox.
3. 0.7C capability enforcement.
4. 0.7D SDK tooling and example.
5. 0.8A orchestration contracts and mock agents.
6. 0.8B specialist agents one by one.
7. 0.8C memory boundaries and JSON export/import.
8. 0.8D provider integration.

For every step return:
- Files added/changed.
- Design decisions and dependency changes.
- Exact commands executed.
- Test/build results with platform.
- Known limitations.
- Feature status.
- Next smallest safe step.

Do not implement all milestones in one unreviewable code dump. Stop after 0.7A and report results before proceeding.
