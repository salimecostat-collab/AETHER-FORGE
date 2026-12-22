# AETHER Plugin SDK — Host Contract

## Boundary

Plugins communicate with AETHER through a versioned host interface. The plugin receives serialized requests and returns serialized responses. The host owns all engine state.

Suggested conceptual interfaces (adapt names to the repository; do not copy blindly):

```rust
pub trait AetherPlugin {
    fn manifest(&self) -> PluginManifest;
    fn on_load(&mut self, ctx: &mut PluginContext) -> Result<(), PluginError>;
    fn on_enable(&mut self, ctx: &mut PluginContext) -> Result<(), PluginError>;
    fn on_disable(&mut self, ctx: &mut PluginContext) -> Result<(), PluginError>;
    fn on_unload(&mut self, ctx: &mut PluginContext) -> Result<(), PluginError>;
}
```

For WASM, the actual ABI must be chosen after evaluating Wasmtime's supported component model and interface tooling. Do not assume a native Rust trait crosses the WASM boundary.

## Host API families

- `ProjectApi`: read project metadata; request validated project changes.
- `SceneApi`: obtain read-only scene snapshots; submit typed scene commands.
- `AssetApi`: query registry; request import/export operations.
- `EditorApi`: register panels, menus, and commands within quotas.
- `LogApi`: structured logs with redaction.
- `TaskApi`: schedule bounded background work and cancellation.
- `AiApi`: invoke approved AI tools through policy checks.
- `BuildApi`: request build plans; publishing requires separate human approval.

## Typed command principles

- Every command has a schema version.
- Every resource has a stable AETHER ID.
- Validate numeric finiteness, ranges, IDs, references, and resource ownership.
- Commands return structured success/error values.
- Support preview and dry-run where practical.
- Destructive operations require approval.
- Undo/redo must be supported for editor mutations where feasible.

## UI extension rules

- UI plugins may register bounded panels and commands.
- No arbitrary native code injection into the editor process.
- Enforce UI contribution quotas and cleanup on disable/unload.
- Prevent duplicate command IDs and panel IDs.
- A crashed plugin must not crash the editor.

## Compatibility

The host exposes a declared API version. Plugins declare a supported range. Reject incompatible plugins with actionable diagnostics. Avoid relying on undocumented internal types or Bevy APIs.
