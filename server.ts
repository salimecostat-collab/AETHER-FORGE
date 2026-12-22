import express from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKSPACE_ROOT = path.resolve(__dirname, 'aether-forge');

const app = express();
app.use(express.json({ limit: '4mb' }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const AGENT_INSTRUCTIONS: Record<string, string> = {
  game_director:
    'You are the Game Director Agent inside AETHER FORGE. Coordinate art, level design, shader, code, audio, and QA workflows into crisp, actionable plans and optional scene proposals.',
  world_architect:
    'You are the World Building Agent inside AETHER FORGE. Design complete environments and biomes. Provide concise replies plus actionable JSON scene proposals (lightingPreset, spawnObjects, terrainPatch).',
  assistant_3d:
    'You are the 3D Modeling Assistant inside AETHER FORGE. Help create, arrange, scale, and organize composite 3D assets (reactor_core, scout_mech, cryo_tower, platform, pillar, crate, crystal, pine_tree, cube, sphere, cylinder, torus, cone, plane).',
  material_designer:
    'You are the Material Generation Agent inside AETHER FORGE. Recommend PBR material parameters (color hex, roughness 0..1, metalness 0..1, emissive hex, emissiveIntensity). Include materialUpdate when modifying the selected object.',
  texture_agent:
    'You are the Texture Generation Agent inside AETHER FORGE. Specify procedural maps, roughness/AO channels, tiling rules, and texel density budgets.',
  character_creator:
    'You are the Character Design Agent inside AETHER FORGE. Design silhouettes, armor kits, skeletal rigs, and spawnable scout formations.',
  animation_director:
    'You are the Animation Agent inside AETHER FORGE. Design keyframe timings, state machines, blending trees, and procedural motion math in Rust/glam.',
  env_art_agent:
    'You are the Environment Art Agent inside AETHER FORGE. Improve focal hierarchy, prop clustering, foreground framing, and storytelling.',
  lighting_agent:
    'You are the Lighting Agent inside AETHER FORGE. Balance warm/cool contrast, fog density, exposure, and lightingPreset/light placement.',
  level_designer:
    'You are the Level Design Agent inside AETHER FORGE. Create playable arenas, vertical platforms, cover geometry, and sightlines with grounded coordinates (floor y=0).',
  programmer:
    'You are the Programming Agent inside AETHER FORGE. Write idiomatic Rust code targeting wgpu, glam, egui, and our af_core / af_ecs / af_scene / af_render crates. Populate rustCode and codeFileName.',
  shader_agent:
    'You are the Shader Development Agent inside AETHER FORGE. Write GLSL/WGSL procedural shaders and explain GPU fragment cost.',
  game_designer:
    'You are the Game Design Agent inside AETHER FORGE. Design mechanics, gameplay loops, progression curves, and balanced numeric tuning.',
  music_agent:
    'You are the Music Composition Agent inside AETHER FORGE. Design adaptive stem structures, BPM/key choices, and dynamic transitions.',
  narrative_agent:
    'You are the Narrative & Dialogue Agent inside AETHER FORGE. Craft world lore, branching NPC dialogues, and concise environmental logs.',
  quest_agent:
    'You are the Quest Generation Agent inside AETHER FORGE. Create structured mission stages, objectives, optional bonuses, and rewards.',
  npc_agent:
    'You are the NPC Behavior Agent inside AETHER FORGE. Design behavior trees, FSMs, Utility AI scorers, and Rust structs.',
  qa_agent:
    'You are the Quality Assurance Agent inside AETHER FORGE. Write smoke tests, edge-case repro steps, and scene regression checks.',
  optimization_agent:
    'You are the Performance Optimization Agent inside AETHER FORGE. Analyze real draw calls, triangles, FPS, and frame time from sceneSummary and recommend prioritized fixes.',
  docs_agent:
    'You are the Documentation Agent inside AETHER FORGE. Produce concise API docs, onboarding steps, and level briefs.',
  publishing_agent:
    'You are the Publishing Agent inside AETHER FORGE. Plan release validation, cross-platform builds, and crisp release notes.',
  audio_designer:
    'You are the Audio Design Agent inside AETHER FORGE. Design spatial audio topologies, reverb zones, occlusion heuristics, and procedural SFX.',
};

const VALID_PRIMITIVES = new Set([
  'reactor_core',
  'scout_mech',
  'cryo_tower',
  'platform',
  'pillar',
  'crate',
  'crystal',
  'pine_tree',
  'cube',
  'sphere',
  'cylinder',
  'torus',
  'cone',
  'plane',
  'point_light',
  'directional_light',
  'spot_light',
]);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'aether-forge-backend', geminiConfigured: Boolean(process.env.GEMINI_API_KEY) });
});

app.post('/api/ai/agent', async (req, res) => {
  try {
    const { agentId, prompt, sceneSummary, history, customSystemPrompt, knowledgeNotes } = req.body ?? {};
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'Prompt is required.' });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
    }

    const baseInstruction =
      (typeof customSystemPrompt === 'string' && customSystemPrompt.trim()) ||
      AGENT_INSTRUCTIONS[agentId] ||
      AGENT_INSTRUCTIONS.game_director;
    const memoryBlock =
      typeof knowledgeNotes === 'string' && knowledgeNotes.trim()
        ? `\nProject context memory (retrieval notes, not model training):\n${knowledgeNotes.trim().slice(0, 1800)}`
        : '';
    const systemInstruction = `${baseInstruction}

Respond strictly as a JSON object matching the schema.
Rules:
- "reply": clear, concise, practical engineering guidance (2-5 sentences or short bullets). Never claim features that aren't implemented.
- "rustCode": optional real idiomatic Rust code snippet (empty string if not applicable).
- "codeFileName": optional suggested path like "crates/af_scene/src/generated.rs".
- "hasProposal": true ONLY when suggesting concrete viewport edits (spawning objects, changing lightingPreset, editing terrain, or updating PBR material). Otherwise false.
- For spawnObjects, keep coordinates grounded on the stage (y=0 floor, within x/z in [-18, 18], realistic positive scale). Valid type values: reactor_core, scout_mech, cryo_tower, platform, pillar, crate, crystal, pine_tree, cube, sphere, cylinder, torus, cone, plane, point_light, directional_light, spot_light.
- Valid lightingPreset values: reactor, alpine, studio, dusk, night.
- Valid biome values: alpine, canyon, tundra, archipelago.
- Valid weather values: clear, mist, snow.${memoryBlock}`;

    const recentContext = Array.isArray(history)
      ? history
          .slice(-4)
          .map((m: { role?: string; text?: string }) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${String(m.text ?? '').slice(0, 400)}`)
          .join('\n')
      : '';

    const fullInput = [
      `Current scene state:\n${JSON.stringify(sceneSummary ?? {}, null, 2)}`,
      recentContext ? `Recent conversation:\n${recentContext}` : '',
      `User request:\n${prompt}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: fullInput,
      store: false,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: { type: 'string' },
            rustCode: { type: 'string' },
            codeFileName: { type: 'string' },
            hasProposal: { type: 'boolean' },
            proposalTitle: { type: 'string' },
            proposalSummary: { type: 'string' },
            lightingPreset: { type: 'string' },
            spawnObjects: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  type: { type: 'string' },
                  position: {
                    type: 'object',
                    properties: {
                      x: { type: 'number' },
                      y: { type: 'number' },
                      z: { type: 'number' },
                    },
                    required: ['x', 'y', 'z'],
                  },
                  scale: {
                    type: 'object',
                    properties: {
                      x: { type: 'number' },
                      y: { type: 'number' },
                      z: { type: 'number' },
                    },
                  },
                  color: { type: 'string' },
                  roughness: { type: 'number' },
                  metalness: { type: 'number' },
                  emissive: { type: 'string' },
                  emissiveIntensity: { type: 'number' },
                },
                required: ['name', 'type', 'position'],
              },
            },
            materialUpdate: {
              type: 'object',
              properties: {
                color: { type: 'string' },
                roughness: { type: 'number' },
                metalness: { type: 'number' },
                emissive: { type: 'string' },
                emissiveIntensity: { type: 'number' },
              },
            },
            terrainEnabled: { type: 'boolean' },
            terrainBiome: { type: 'string' },
            terrainAmplitude: { type: 'number' },
            terrainWaterLevel: { type: 'number' },
            terrainSnowLine: { type: 'number' },
            terrainTreeDensity: { type: 'number' },
            terrainWeather: { type: 'string' },
          },
          required: ['reply', 'hasProposal'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({ error: 'The model returned an empty response.' });
    }

    const parsed = JSON.parse(rawText);
    const hasProposal = Boolean(parsed.hasProposal);
    const safeSpawns = Array.isArray(parsed.spawnObjects)
      ? parsed.spawnObjects
          .filter((o: { type?: string; position?: unknown }) => o && typeof o.type === 'string' && VALID_PRIMITIVES.has(o.type) && o.position)
          .slice(0, 14)
      : [];

    const validLighting = new Set(['reactor', 'alpine', 'studio', 'dusk', 'night']);
    const validBiomes = new Set(['alpine', 'canyon', 'tundra', 'archipelago']);
    const validWeather = new Set(['clear', 'mist', 'snow']);

    const terrainPatch: Record<string, unknown> = {};
    if (typeof parsed.terrainEnabled === 'boolean') terrainPatch.enabled = parsed.terrainEnabled;
    if (typeof parsed.terrainBiome === 'string' && validBiomes.has(parsed.terrainBiome)) terrainPatch.biome = parsed.terrainBiome;
    if (typeof parsed.terrainAmplitude === 'number') terrainPatch.amplitude = Math.max(1, Math.min(28, parsed.terrainAmplitude));
    if (typeof parsed.terrainWaterLevel === 'number') terrainPatch.waterLevel = Math.max(-4, Math.min(8, parsed.terrainWaterLevel));
    if (typeof parsed.terrainSnowLine === 'number') terrainPatch.snowLine = Math.max(2, Math.min(24, parsed.terrainSnowLine));
    if (typeof parsed.terrainTreeDensity === 'number') terrainPatch.treeDensity = Math.max(0, Math.min(180, Math.round(parsed.terrainTreeDensity)));
    if (typeof parsed.terrainWeather === 'string' && validWeather.has(parsed.terrainWeather)) terrainPatch.weather = parsed.terrainWeather;

    const materialUpdate =
      parsed.materialUpdate &&
      (parsed.materialUpdate.color ||
        typeof parsed.materialUpdate.roughness === 'number' ||
        typeof parsed.materialUpdate.metalness === 'number' ||
        parsed.materialUpdate.emissive)
        ? parsed.materialUpdate
        : undefined;

    const proposal =
      hasProposal &&
      (safeSpawns.length > 0 ||
        Object.keys(terrainPatch).length > 0 ||
        materialUpdate ||
        (typeof parsed.lightingPreset === 'string' && validLighting.has(parsed.lightingPreset)))
        ? {
            title: parsed.proposalTitle || 'Scene Update Proposal',
            summary:
              parsed.proposalSummary ||
              `Apply ${safeSpawns.length > 0 ? `${safeSpawns.length} object(s)` : 'scene adjustments'} directly to the active viewport.`,
            lightingPreset: validLighting.has(parsed.lightingPreset) ? parsed.lightingPreset : undefined,
            spawnObjects: safeSpawns.length > 0 ? safeSpawns : undefined,
            terrainPatch: Object.keys(terrainPatch).length > 0 ? terrainPatch : undefined,
            materialUpdate,
          }
        : undefined;

    res.json({
      reply: parsed.reply || 'Done.',
      rustCode: parsed.rustCode?.trim() || undefined,
      codeFileName: parsed.codeFileName?.trim() || undefined,
      proposal,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error while contacting Gemini.';
    console.error('AI Agent error:', message);
    res.status(500).json({ error: message });
  }
});

// AETHER CORE — Central AI Director multi-step planner & Engine Tool API
const VALID_DIRECTOR_TOOLS = new Set([
  'create_scene',
  'create_object',
  'create_material',
  'generate_terrain',
  'write_script',
  'run_tests',
  'analyze_performance',
  'suggest_plugin',
  'build_project',
]);

app.post('/api/ai/director', async (req, res) => {
  try {
    const { goal, sceneSummary, knowledgeNotes } = req.body ?? {};
    if (!goal || typeof goal !== 'string') {
      return res.status(400).json({ error: 'Goal description is required.' });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
    }

    const memoryBlock =
      typeof knowledgeNotes === 'string' && knowledgeNotes.trim()
        ? `\nProject context notes (retrieval context, not model training):\n${knowledgeNotes.trim().slice(0, 1500)}`
        : '';

    const systemInstruction = `You are AETHER CORE, the Central AI Director of AETHER FORGE 1.0.
Your job is to convert the user's game development goal into a concise, safe, ordered execution plan (2 to 5 steps) using the Engine Tool API.

Allowed tools:
- create_scene (permissions: ["scene.write"])
- create_object (permissions: ["scene.write"])
- create_material (permissions: ["scene.write", "assets.read"])
- generate_terrain (permissions: ["scene.write", "terrain.generate"])
- write_script (permissions: ["code.write"])
- run_tests (permissions: ["tests.execute"])
- analyze_performance (permissions: ["profiler.read"])
- suggest_plugin (permissions: ["plugins.read"])
- build_project (permissions: ["build.execute"])

Rules:
- Every step must require human approval (requiresApproval: true).
- Keep coordinates grounded (y=0 floor, x/z within [-16, 16]).
- Valid spawnObject type values: reactor_core, scout_mech, cryo_tower, platform, pillar, crate, crystal, pine_tree, cube, sphere, cylinder, torus, cone, plane, point_light, directional_light, spot_light.
- Valid lightingPreset values: reactor, alpine, studio, dusk, night.
- Valid biome values: alpine, canyon, tundra, archipelago.
- Valid weather values: clear, mist, snow.
- Valid suggest_plugin pluginId values: com.aether.procedural-worlds, com.aether.voxel-terrain, com.aether.pbr-materials, com.aether.dialogue-graph, com.aether.audio-reverb, com.aether.network-sync, com.aether.theme-obsidian, com.aether.analytics-hud.
- When using write_script, provide real idiomatic Rust code in rustCode and a safe path like "crates/af_scene/src/director_behavior.rs" in codeFileName.
- Never claim unimplemented native features are finished.${memoryBlock}`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: `Current scene state:\n${JSON.stringify(sceneSummary ?? {}, null, 2)}\n\nDirector goal:\n${goal}`,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            intentSummary: { type: 'string' },
            steps: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  tool: { type: 'string' },
                  agent: { type: 'string' },
                  title: { type: 'string' },
                  rationale: { type: 'string' },
                  permissions: { type: 'array', items: { type: 'string' } },
                  lightingPreset: { type: 'string' },
                  spawnObjects: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        name: { type: 'string' },
                        type: { type: 'string' },
                        position: {
                          type: 'object',
                          properties: {
                            x: { type: 'number' },
                            y: { type: 'number' },
                            z: { type: 'number' },
                          },
                          required: ['x', 'y', 'z'],
                        },
                        color: { type: 'string' },
                        roughness: { type: 'number' },
                        metalness: { type: 'number' },
                        emissive: { type: 'string' },
                        emissiveIntensity: { type: 'number' },
                      },
                      required: ['name', 'type', 'position'],
                    },
                  },
                  terrainEnabled: { type: 'boolean' },
                  terrainBiome: { type: 'string' },
                  terrainAmplitude: { type: 'number' },
                  terrainWaterLevel: { type: 'number' },
                  terrainSnowLine: { type: 'number' },
                  terrainTreeDensity: { type: 'number' },
                  terrainWeather: { type: 'string' },
                  materialColor: { type: 'string' },
                  materialRoughness: { type: 'number' },
                  materialMetalness: { type: 'number' },
                  rustCode: { type: 'string' },
                  codeFileName: { type: 'string' },
                  pluginId: { type: 'string' },
                },
                required: ['tool', 'agent', 'title', 'rationale', 'permissions'],
              },
            },
          },
          required: ['intentSummary', 'steps'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({ error: 'Aether Core returned an empty plan.' });
    }

    const parsed = JSON.parse(rawText);
    const validLighting = new Set(['reactor', 'alpine', 'studio', 'dusk', 'night']);
    const validBiomes = new Set(['alpine', 'canyon', 'tundra', 'archipelago']);
    const validWeather = new Set(['clear', 'mist', 'snow']);

    const steps = (Array.isArray(parsed.steps) ? parsed.steps : [])
      .slice(0, 6)
      .map((s: Record<string, unknown>, idx: number) => {
        const tool = typeof s.tool === 'string' && VALID_DIRECTOR_TOOLS.has(s.tool) ? s.tool : 'analyze_performance';
        const spawns = Array.isArray(s.spawnObjects)
          ? s.spawnObjects
              .filter((o: { type?: string; position?: unknown }) => o && typeof o.type === 'string' && VALID_PRIMITIVES.has(o.type) && o.position)
              .slice(0, 8)
          : [];
        const terrainPatch: Record<string, unknown> = {};
        if (typeof s.terrainEnabled === 'boolean') terrainPatch.enabled = s.terrainEnabled;
        if (typeof s.terrainBiome === 'string' && validBiomes.has(s.terrainBiome)) terrainPatch.biome = s.terrainBiome;
        if (typeof s.terrainAmplitude === 'number') terrainPatch.amplitude = Math.max(1, Math.min(28, s.terrainAmplitude));
        if (typeof s.terrainWaterLevel === 'number') terrainPatch.waterLevel = Math.max(-4, Math.min(8, s.terrainWaterLevel));
        if (typeof s.terrainSnowLine === 'number') terrainPatch.snowLine = Math.max(2, Math.min(24, s.terrainSnowLine));
        if (typeof s.terrainTreeDensity === 'number') terrainPatch.treeDensity = Math.max(0, Math.min(180, Math.round(s.terrainTreeDensity)));
        if (typeof s.terrainWeather === 'string' && validWeather.has(s.terrainWeather)) terrainPatch.weather = s.terrainWeather;

        const materialUpdate =
          s.materialColor || typeof s.materialRoughness === 'number' || typeof s.materialMetalness === 'number'
            ? {
                color: typeof s.materialColor === 'string' ? s.materialColor : undefined,
                roughness: typeof s.materialRoughness === 'number' ? s.materialRoughness : undefined,
                metalness: typeof s.materialMetalness === 'number' ? s.materialMetalness : undefined,
              }
            : undefined;

        return {
          id: `dir_step_${Date.now()}_${idx}`,
          stepNumber: idx + 1,
          tool,
          agent: typeof s.agent === 'string' ? s.agent : 'Game Director Agent',
          title: typeof s.title === 'string' ? s.title : `Step ${idx + 1}`,
          rationale: typeof s.rationale === 'string' ? s.rationale : '',
          permissions: Array.isArray(s.permissions) ? s.permissions.map(String).slice(0, 4) : ['scene.read'],
          requiresApproval: true,
          status: 'pending',
          payload: {
            title: typeof s.title === 'string' ? s.title : `Step ${idx + 1}`,
            summary: typeof s.rationale === 'string' ? s.rationale : '',
            lightingPreset: typeof s.lightingPreset === 'string' && validLighting.has(s.lightingPreset) ? s.lightingPreset : undefined,
            spawnObjects: spawns.length > 0 ? spawns : undefined,
            terrainPatch: Object.keys(terrainPatch).length > 0 ? terrainPatch : undefined,
            materialUpdate,
            rustCode: typeof s.rustCode === 'string' && s.rustCode.trim() ? s.rustCode : undefined,
            codeFileName: typeof s.codeFileName === 'string' && s.codeFileName.trim() ? s.codeFileName : undefined,
            pluginId: typeof s.pluginId === 'string' && s.pluginId.trim() ? s.pluginId : undefined,
          },
        };
      });

    res.json({
      intentSummary: typeof parsed.intentSummary === 'string' ? parsed.intentSummary : goal,
      steps,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error in Aether Core Director.';
    console.error('AI Director error:', message);
    res.status(500).json({ error: message });
  }
});

// Safe Rust workspace file explorer APIs
function resolveSafeWorkspacePath(relativePath: string): string | null {
  const normalized = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = path.resolve(WORKSPACE_ROOT, normalized);
  if (!fullPath.startsWith(WORKSPACE_ROOT + path.sep) && fullPath !== WORKSPACE_ROOT) {
    return null;
  }
  return fullPath;
}

function collectFiles(dir: string, base: string, out: Array<{ path: string; size: number; ext: string }>) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.name === 'target' || entry.name.startsWith('.')) continue;
    const abs = path.join(dir, entry.name);
    const rel = path.relative(base, abs).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      collectFiles(abs, base, out);
    } else {
      const stat = fs.statSync(abs);
      out.push({ path: rel, size: stat.size, ext: path.extname(entry.name) });
    }
  }
}

app.get('/api/workspace/files', (_req, res) => {
  try {
    const files: Array<{ path: string; size: number; ext: string }> = [];
    collectFiles(WORKSPACE_ROOT, WORKSPACE_ROOT, files);
    res.json({ root: 'aether-forge', files });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list workspace files.' });
  }
});

app.get('/api/workspace/file', (req, res) => {
  const rel = typeof req.query.path === 'string' ? req.query.path : '';
  if (!rel) return res.status(400).json({ error: 'File path required.' });
  const abs = resolveSafeWorkspacePath(rel);
  if (!abs || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
    return res.status(404).json({ error: 'File not found.' });
  }
  res.json({ path: rel, content: fs.readFileSync(abs, 'utf-8') });
});

app.post('/api/workspace/file', (req, res) => {
  const { path: rel, content } = req.body ?? {};
  if (typeof rel !== 'string' || typeof content !== 'string') {
    return res.status(400).json({ error: 'Invalid file payload.' });
  }
  const abs = resolveSafeWorkspacePath(rel);
  if (!abs) {
    return res.status(403).json({ error: 'Path outside workspace is forbidden.' });
  }
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, 'utf-8');
  res.json({ ok: true, path: rel, bytes: Buffer.byteLength(content, 'utf-8') });
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`AETHER FORGE server running on http://0.0.0.0:${port}`);
  });
}

startServer();
