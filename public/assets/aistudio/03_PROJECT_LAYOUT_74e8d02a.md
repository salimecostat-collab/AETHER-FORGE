# Proposed project layout

```text
MyFirstWorld/
├── MyFirstWorld.aether
├── Config/
│   └── project_settings.json
├── Scenes/
│   └── Main.scene.json
├── Assets/
│   ├── Models/
│   ├── Materials/
│   ├── Textures/
│   └── Audio/
├── Scripts/
├── Plugins/
├── AI/
│   ├── agents/
│   └── workflows/
├── Builds/
├── Cache/
└── Backups/
```

Rules:
- Project descriptor stores project UUID and schema version.
- Asset paths are relative to project root.
- Cache is regenerable, not source data.
- Backups must not be silently overwritten.
- Scene serialization uses AETHER schema, not raw Bevy serialization.
- Use atomic writes where supported.
