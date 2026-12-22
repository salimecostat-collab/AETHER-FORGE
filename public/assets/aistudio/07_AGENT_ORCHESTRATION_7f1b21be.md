# AETHER INTELLIGENCE — Multi-Agent Orchestration (0.8)

## Architecture

User request
  -> Intent/Policy Gate
  -> Director/Planner
  -> Task Graph Validator
  -> Orchestrator/Scheduler
  -> Specialist Agents
  -> Typed Tool Gateway
  -> AETHER APIs / Plugin APIs
  -> Result Validator
  -> Human Approval Queue (when required)
  -> Apply / Preview / Report

The LLM never receives direct mutable access to Bevy World. Agents return structured proposals. The host validates proposals and executes only authorized typed commands.

## Agent responsibilities

- Director: create brief, constraints, deliverables, and dependency graph.
- Game Designer: mechanics, gameplay loop, balancing hypotheses, design docs.
- World Builder: scene composition and environment commands.
- Level Designer: playable-space layout, navigation, objectives, pacing.
- 3D Asset Assistant: asset briefs, provider requests, import validation.
- Material Agent: PBR material proposals and texture assignments.
- Animation Agent: animation plans and supported API commands.
- Audio Agent: sound briefs, event mapping, asset metadata.
- Code Agent: propose patch files and explain changes; no silent execution.
- QA Agent: test plan, approved test execution, defect reports.
- Optimizer Agent: interpret profiler evidence and propose measurable changes.
- Publisher Agent: build and publishing plan; external actions require approval.

## Orchestrator invariants

- Every run has a unique ID and trace ID.
- Every task has an owner agent, typed input/output schema, budget, and timeout.
- Task graph must be acyclic.
- Agent output is untrusted until validated.
- Tool calls require schema validation and capability checks.
- Limit retries and prevent retry loops.
- Cancellation propagates to child tasks.
- Shared context is immutable snapshot or explicitly versioned state.
- Conflicting edits must be detected; do not silently overwrite.
- Human approval is required for delete, overwrite, external upload, publish, broad code changes, and expensive provider calls when configured.
- Keep a complete event trail with redaction.

## Budget controls

Configure per run and per task:
- Maximum agent steps.
- Maximum tool calls.
- Maximum wall-clock duration.
- Maximum output bytes.
- Token/cost ceiling when provider exposes usage.
- Maximum concurrent agents.
- Retry ceiling.

## Agent memory

Keep project facts, run scratchpad, retrieval index, and user-approved reusable workflows separate. Store provenance, timestamps, source IDs, and confidence where relevant. Never store provider secrets in memory.

## JSON agent portability

Export only versioned agent definition data:
- ID, display name, role, description.
- Prompt/template version.
- Allowed tools and requested capabilities.
- Input/output schema references.
- Budget defaults.
- Provider preference identifiers (not credentials).
- Memory policy.
- Evaluation metadata.

Import must validate schema, IDs, tools, and permissions. Imported agents start disabled until reviewed.
