# Architecture guardrails

- Bevy remains the runtime foundation; do not fork or rename it.
- Do not add a parallel ECS.
- Do not run a separate renderer for the same scene.
- AETHER owns product-level APIs, editor UX, project model and AI workflows.
- Bevy-specific operations should be mediated by the bridge layer.
- Keep editor camera separate from game camera.
- AI agents must later call typed AETHER commands, not mutate the Bevy world directly.
- Validate all AI-generated commands and record changes.
- No destructive file operation or cloud upload without explicit user consent.
- A visual mockup is not an implemented native editor.
