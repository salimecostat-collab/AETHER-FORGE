# Milestone 0.4 Design — AETHER AI Scene Agent (Gated on 0.3 Test Verification)

> **Status: PREPARED / NOT IMPLEMENTED YET.**
> Per `01_MASTER_IMPLEMENTATION_PROMPT.md`, AI provider integration is intentionally gated until Milestone 0.3 (`af-project` manifest, scene v2 IO, migration, and asset registry) passes `cargo test --workspace` on your Windows/Linux machine and you approve proceeding to 0.4.

## 1. Planned Crate Layout
- `crates/af-ai-agent` (100% Bevy-free):
  - `schema.rs` — Typed command envelope matching `02_SCENE_COMMAND_SCHEMA.json`:
    - `CreatePrimitive { temporary_id, name, primitive, transform }`
    - `SetTransform { target, transform }`
    - `CreateLight { temporary_id, name, light_type, intensity, color_rgb }`
    - `SetMaterialColor { target, color_rgba }`
    - `DeleteEntity { target, requires_confirmation }`
    - `SaveScene`
  - `validation.rs` — Strictly enforces:
    - `max_commands_per_request = 100`
    - `max_name_length = 128`
    - All numeric values finite (`!is_nan() && !is_infinite()`)
    - Scale components in `[0.001, 10_000.0]`
    - Position bounds checked against `MAX_WORLD_COORDINATE`
    - Color components in `[0.0, 1.0]`
    - Reject unknown entity UUIDs (allowing earlier `temporary_id`s within the same batch)
    - Require explicit user confirmation for any `delete_entity` or bulk destructive action
  - `provider.rs`:
    - `pub trait TextGenerationProvider` (provider-independent)
    - `MockDeterministicProvider` (for offline unit/integration tests)
    - Optional cloud/local provider adapters reading API keys **strictly from environment variables** (never hardcoded, never logged), gated by `manifest.settings.cloud_ai_context_opt_in == true`.
  - `transaction.rs` — Reversible undo/redo journal (`Create`, `Transform`, `MaterialColor`, `Delete`) + audit log of accepted and rejected commands.
- `crates/af-scene` & `crates/af-bevy-bridge`:
  - Applies **only validated commands** through AETHER scene APIs (never raw Bevy calls or generated code/scripts).
  - Previews the multi-step command summary before execution and prompts for explicit approval before deletions.

## 2. Worked Example — Natural-Language Request → Validated Command Envelope

**User prompt** (from `05_AGENT_EXAMPLE.md`):
> *"Create a small sci-fi room with a floor, four walls, a blue central cube and one ceiling light."*

**Validated JSON command envelope (`schema_version: "1.0"`)**:
```json
{
  "request_id": "a04f1e20-1234-4abc-9def-000000000001",
  "scene_id": "9f1a7b32-8a4c-4c3a-b7c1-02d5e941f100",
  "commands": [
    {
      "type": "create_primitive",
      "temporary_id": "room_floor",
      "name": "Sci-Fi Floor",
      "primitive": "cube",
      "transform": { "translation": [0, -0.1, 0], "rotation_euler_degrees": [0, 0, 0], "scale": [8, 0.2, 8] }
    },
    {
      "type": "create_primitive",
      "temporary_id": "wall_north",
      "name": "North Wall",
      "primitive": "cube",
      "transform": { "translation": [0, 2, -4], "rotation_euler_degrees": [0, 0, 0], "scale": [8, 4, 0.25] }
    },
    {
      "type": "create_primitive",
      "temporary_id": "wall_south",
      "name": "South Wall",
      "primitive": "cube",
      "transform": { "translation": [0, 2, 4], "rotation_euler_degrees": [0, 0, 0], "scale": [8, 4, 0.25] }
    },
    {
      "type": "create_primitive",
      "temporary_id": "wall_west",
      "name": "West Wall",
      "primitive": "cube",
      "transform": { "translation": [-4, 2, 0], "rotation_euler_degrees": [0, 0, 0], "scale": [0.25, 4, 8] }
    },
    {
      "type": "create_primitive",
      "temporary_id": "wall_east",
      "name": "East Wall",
      "primitive": "cube",
      "transform": { "translation": [4, 2, 0], "rotation_euler_degrees": [0, 0, 0], "scale": [0.25, 4, 8] }
    },
    {
      "type": "create_primitive",
      "temporary_id": "center_cube",
      "name": "Central Cube",
      "primitive": "cube",
      "transform": { "translation": [0, 0.75, 0], "rotation_euler_degrees": [0, 0, 0], "scale": [1.5, 1.5, 1.5] }
    },
    {
      "type": "set_material_color",
      "target": "center_cube",
      "color_rgba": [0.13, 0.72, 0.96, 1.0]
    },
    {
      "type": "create_light",
      "temporary_id": "ceiling_light",
      "name": "Ceiling Light",
      "light_type": "point",
      "intensity": 850000,
      "color_rgb": [0.85, 0.94, 1.0]
    },
    {
      "type": "save_scene"
    }
  ]
}
```

**Safety checks applied before execution**:
- 9 commands ≤ max 100.
- All names ≤ 128 bytes and non-empty.
- All numbers finite; scales within `[0.001, 10_000.0]`; colors within `[0.0, 1.0]`.
- `target: "center_cube"` resolves cleanly to the earlier `temporary_id`.
- Zero `delete_entity` commands → no destructive confirmation prompt needed (still previews summary before apply).
