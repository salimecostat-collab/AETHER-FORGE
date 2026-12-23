import express, { type Request, type Response } from 'express';
import dotenv from 'dotenv';
import crypto from 'node:crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {
  AETHER_MCP_TOOL_SPECS,
  createAetherMcpServer,
  executeAetherToolByName,
  getOpenRouterToolDefinitions,
  resolveSafeRustWorkspacePath,
  type AetherMcpBridge,
  type McpSceneProposal,
} from './mcp/aetherMcpTools.js';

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
  'arch_room',
  'sofa_modern',
  'armchair',
  'coffee_table',
  'floor_lamp',
  'bookshelf_stack',
  'rug_area',
  'wall_frame',
  'pcg_volume',
  'pcg_city_districts',
  'pcg_city_lots',
  'pcg_city_extrude',
  'pcg_city_buildings',
  'pcg_highway_spline',
  'pcg_forest_scatter',
  'warning_lamp_prop',
  'niagara_steam_vent',
  'street_hazard_zone',
]);

const BRIDGE_STATE_FILE = path.join(WORKSPACE_ROOT, '.aether-mcp-bridge.json');

let activeSceneSnapshot: Record<string, unknown> = {
  name: 'AETHER FORGE Viewport',
  note: 'Waiting for browser viewport sync...',
};
const pendingMcpProposals: McpSceneProposal[] = [];

function persistBridgeScene(scene: Record<string, unknown>) {
  try {
    fs.mkdirSync(WORKSPACE_ROOT, { recursive: true });
    let existingProposals: McpSceneProposal[] = [];
    if (fs.existsSync(BRIDGE_STATE_FILE)) {
      const prev = JSON.parse(fs.readFileSync(BRIDGE_STATE_FILE, 'utf-8'));
      if (Array.isArray(prev?.proposals)) existingProposals = prev.proposals;
    }
    fs.writeFileSync(
      BRIDGE_STATE_FILE,
      JSON.stringify({ scene, proposals: existingProposals.slice(-20) }, null, 2),
      'utf-8'
    );
  } catch {
    // Non-fatal cache write
  }
}

function drainFileBridgeProposals(): McpSceneProposal[] {
  try {
    if (!fs.existsSync(BRIDGE_STATE_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(BRIDGE_STATE_FILE, 'utf-8'));
    const list = Array.isArray(parsed?.proposals) ? (parsed.proposals as McpSceneProposal[]) : [];
    if (list.length > 0) {
      fs.writeFileSync(
        BRIDGE_STATE_FILE,
        JSON.stringify({ scene: parsed?.scene ?? activeSceneSnapshot, proposals: [] }, null, 2),
        'utf-8'
      );
    }
    return list;
  } catch {
    return [];
  }
}

function enqueueServerProposal(proposal: McpSceneProposal): { queuedId: string } {
  const queuedId = proposal.id || `mcp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const entry: McpSceneProposal = {
    ...proposal,
    id: queuedId,
    createdAt: proposal.createdAt || Date.now(),
  };
  pendingMcpProposals.push(entry);
  if (pendingMcpProposals.length > 25) {
    pendingMcpProposals.shift();
  }
  return { queuedId };
}

const serverMcpBridge: AetherMcpBridge = {
  workspaceRoot: WORKSPACE_ROOT,
  async getSceneSnapshot() {
    return activeSceneSnapshot;
  },
  async enqueueProposal(proposal) {
    return enqueueServerProposal(proposal);
  },
};

function isSameOriginBrowserRequest(req: Request): boolean {
  const origin = req.headers.origin;
  const hostHeader = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
  if (!origin) return false;
  try {
    const parsedOrigin = new URL(origin);
    if (hostHeader && parsedOrigin.host === hostHeader) return true;
    const appUrl = process.env.APP_URL?.trim();
    if (appUrl && appUrl !== 'MY_APP_URL') {
      const parsedAppUrl = new URL(appUrl);
      if (parsedOrigin.host === parsedAppUrl.host) return true;
    }
  } catch {
    return false;
  }
  return false;
}

function verifyBearerToken(authHeader: string | undefined, expectedToken: string): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const provided = authHeader.slice(7).trim();
  const a = Buffer.from(provided, 'utf-8');
  const b = Buffer.from(expectedToken, 'utf-8');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

function authorizeMcpOrBridgeRequest(req: Request, res: Response): boolean {
  if (req.headers.origin && !isSameOriginBrowserRequest(req)) {
    res.status(403).json({ error: 'Cross-origin access is forbidden.' });
    return false;
  }

  const expectedToken = process.env.AETHER_MCP_TOKEN?.trim();
  if (expectedToken) {
    const sameOriginUi = isSameOriginBrowserRequest(req) && req.headers['x-requested-with'] === 'AetherForge';
    const validBearer = verifyBearerToken(req.headers.authorization, expectedToken);
    if (!sameOriginUi && !validBearer) {
      res.status(401).json({ error: 'Valid AETHER_MCP_TOKEN bearer authorization is required.' });
      return false;
    }
  }
  return true;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'aether-forge-backend',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    openRouterConfigured: Boolean(process.env.OPENROUTER_API_KEY),
    mcpTokenProtected: Boolean(process.env.AETHER_MCP_TOKEN?.trim()),
  });
});

// Model Context Protocol (MCP) Streamable HTTP endpoint & Live Viewport Bridge
app.get('/api/mcp/tools', (_req, res) => {
  res.json({
    serverName: 'aether-forge-mcp',
    version: '1.0.0',
    endpoint: '/api/mcp',
    transports: ['streamable-http', 'stdio'],
    tools: AETHER_MCP_TOOL_SPECS,
    resources: [
      { uri: 'aether://scene/active', name: 'Active 3D Scene', mimeType: 'application/json' },
      { uri: 'aether://architecture/crates', name: 'Rust Workspace Crates', mimeType: 'application/json' },
    ],
  });
});

app.post('/api/mcp', async (req, res) => {
  if (!authorizeMcpOrBridgeRequest(req, res)) return;
  try {
    const mcpServer = createAetherMcpServer(serverMcpBridge);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });
    res.on('close', () => {
      transport.close().catch(() => {});
      mcpServer.close().catch(() => {});
    });
    await mcpServer.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err: unknown) {
    console.error('MCP HTTP error:', err instanceof Error ? err.message : err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal MCP server error.' },
        id: null,
      });
    }
  }
});

app.get('/api/mcp', (_req, res) => {
  res.status(405).json({
    jsonrpc: '2.0',
    error: { code: -32000, message: 'Stateless MCP HTTP server accepts JSON-RPC requests via POST /api/mcp.' },
    id: null,
  });
});

app.delete('/api/mcp', (_req, res) => {
  res.status(405).json({
    jsonrpc: '2.0',
    error: { code: -32000, message: 'Session termination is disabled in stateless MCP mode.' },
    id: null,
  });
});

app.post('/api/mcp/scene-sync', (req, res) => {
  if (!authorizeMcpOrBridgeRequest(req, res)) return;
  const payload = req.body;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return res.status(400).json({ error: 'Valid scene object required.' });
  }
  activeSceneSnapshot = {
    ...(payload as Record<string, unknown>),
    syncedAt: new Date().toISOString(),
  };
  persistBridgeScene(activeSceneSnapshot);
  res.json({ ok: true });
});

app.get('/api/mcp/scene-snapshot', (req, res) => {
  if (!authorizeMcpOrBridgeRequest(req, res)) return;
  res.json({ scene: activeSceneSnapshot });
});

app.post('/api/mcp/queue', (req, res) => {
  if (!authorizeMcpOrBridgeRequest(req, res)) return;
  const proposal = req.body as McpSceneProposal | undefined;
  if (!proposal || typeof proposal.title !== 'string') {
    return res.status(400).json({ error: 'Valid MCP proposal payload required.' });
  }
  const result = enqueueServerProposal({ ...proposal, source: proposal.source || 'mcp-stdio' });
  res.json({ ok: true, queuedId: result.queuedId });
});

app.get('/api/mcp/pending-proposals', (req, res) => {
  if (!authorizeMcpOrBridgeRequest(req, res)) return;
  const memoryItems = pendingMcpProposals.splice(0, pendingMcpProposals.length);
  const fileItems = drainFileBridgeProposals();
  const combined = [...memoryItems, ...fileItems];
  res.json({ proposals: combined, count: combined.length });
});

// OpenRouter AI Gateway with live AETHER FORGE MCP Tool Calling
const ALLOWED_OPENROUTER_MODELS = new Set([
  'anthropic/claude-3.7-sonnet',
  'openai/gpt-4.1',
  'google/gemini-2.5-pro',
  'deepseek/deepseek-chat-v3-0324',
  'qwen/qwen-2.5-coder-32b-instruct',
  'meta-llama/llama-3.3-70b-instruct',
]);

app.post('/api/ai/openrouter', async (req, res) => {
  if (req.headers.origin && !isSameOriginBrowserRequest(req)) {
    return res.status(403).json({ error: 'Cross-origin access is forbidden.' });
  }
  try {
    const apiKey = process.env.OPENROUTER_API_KEY?.trim();
    if (!apiKey) {
      return res.status(503).json({
        error: 'OPENROUTER_API_KEY is not configured on the server. Add OPENROUTER_API_KEY in Settings > Secrets.',
      });
    }

    const { prompt, model, sceneSummary, history } = req.body ?? {};
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'Prompt is required.' });
    }

    const chosenModel =
      typeof model === 'string' && ALLOWED_OPENROUTER_MODELS.has(model)
        ? model
        : 'anthropic/claude-3.7-sonnet';

    const messages: Array<Record<string, unknown>> = [
      {
        role: 'system',
        content: `You are connected to the AETHER FORGE 3D Game Engine via MCP tools.
Inspect the active scene or call tools like aether_spawn_object, aether_set_lighting, aether_generate_terrain, aether_update_material, aether_read_rust_file, or aether_write_rust_file when modifying the viewport or Rust workspace.
Keep spawned coordinates grounded on the y=0 stage within x/z in [-18, 18]. Keep explanations crisp and technical.`,
      },
    ];

    if (Array.isArray(history)) {
      for (const h of history.slice(-4)) {
        if (h && typeof h.text === 'string') {
          messages.push({
            role: h.role === 'user' ? 'user' : 'assistant',
            content: h.text.slice(0, 600),
          });
        }
      }
    }

    messages.push({
      role: 'user',
      content: `Active scene summary:\n${JSON.stringify(sceneSummary ?? activeSceneSnapshot, null, 2)}\n\nRequest:\n${prompt}`,
    });

    const openRouterTools = getOpenRouterToolDefinitions();
    const toolCallsExecuted: Array<{ tool: string; ok: boolean; summary: string }> = [];
    const collectedProposals: McpSceneProposal[] = [];
    let finalReply = '';
    let generatedRustCode: string | undefined;
    let generatedCodeFileName: string | undefined;

    for (let round = 0; round < 3; round++) {
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
          'X-Title': 'AETHER FORGE 3D Engine MCP',
        },
        body: JSON.stringify({
          model: chosenModel,
          messages,
          tools: openRouterTools,
          tool_choice: 'auto',
          max_tokens: 1400,
        }),
        signal: AbortSignal.timeout(30000),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        return res.status(response.status).json({
          error: `OpenRouter returned ${response.status}: ${errBody.slice(0, 300) || 'Upstream error.'}`,
        });
      }

      const completion = (await response.json()) as {
        choices?: Array<{
          message?: {
            content?: string | null;
            tool_calls?: Array<{
              id: string;
              type: string;
              function: { name: string; arguments?: string };
            }>;
          };
        }>;
      };

      const msg = completion.choices?.[0]?.message;
      if (!msg) break;

      const toolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
      if (toolCalls.length === 0) {
        finalReply = (msg.content || '').trim();
        break;
      }

      messages.push({
        role: 'assistant',
        content: msg.content ?? '',
        tool_calls: toolCalls,
      });

      for (const tc of toolCalls.slice(0, 6)) {
        const fnName = tc.function?.name || '';
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
        } catch {
          parsedArgs = {};
        }

        const result = await executeAetherToolByName(fnName, parsedArgs, serverMcpBridge, `openrouter:${chosenModel}`);
        toolCallsExecuted.push({ tool: fnName, ok: result.ok, summary: result.text.slice(0, 200) });
        if (result.proposal) {
          collectedProposals.push(result.proposal);
        }
        if (fnName === 'aether_write_rust_file' && result.ok && typeof parsedArgs.content === 'string') {
          generatedRustCode = parsedArgs.content;
          generatedCodeFileName = typeof parsedArgs.path === 'string' ? parsedArgs.path : undefined;
        }

        messages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: result.text.slice(0, 4000),
        });
      }

      if (msg.content) {
        finalReply = msg.content.trim();
      }
    }

    const allSpawns = collectedProposals.flatMap((p) => p.spawnObjects ?? []);
    const allUpdates = collectedProposals.flatMap((p) => p.updateObjects ?? []);
    const allRemoveIds = collectedProposals.flatMap((p) => p.removeObjectIds ?? []);
    const mergedTerrainPatch = collectedProposals.reduce<Record<string, unknown>>(
      (acc, p) => (p.terrainPatch ? { ...acc, ...p.terrainPatch } : acc),
      {}
    );
    const mergedProposal =
      collectedProposals.length > 0
        ? {
            title: `OpenRouter MCP (${toolCallsExecuted.length} tool call${toolCallsExecuted.length > 1 ? 's' : ''})`,
            summary: collectedProposals.map((p) => p.summary).join(' · '),
            sceneName: [...collectedProposals].reverse().find((p) => p.sceneName)?.sceneName,
            lightingPreset: [...collectedProposals].reverse().find((p) => p.lightingPreset)?.lightingPreset,
            atmospherePatch: [...collectedProposals].reverse().find((p) => p.atmospherePatch !== undefined)?.atmospherePatch,
            removeObjectIds: allRemoveIds.length > 0 ? allRemoveIds : undefined,
            updateObjects: allUpdates.length > 0 ? allUpdates : undefined,
            spawnObjects: allSpawns.length > 0 ? allSpawns : undefined,
            terrainPatch: Object.keys(mergedTerrainPatch).length > 0 ? mergedTerrainPatch : undefined,
            materialUpdate: [...collectedProposals].reverse().find((p) => p.materialUpdate)?.materialUpdate,
          }
        : undefined;

    res.json({
      reply:
        finalReply ||
        (toolCallsExecuted.length > 0
          ? `Executed ${toolCallsExecuted.length} MCP tool(s) via ${chosenModel}.`
          : 'Done.'),
      model: chosenModel,
      toolCallsExecuted,
      rustCode: generatedRustCode,
      codeFileName: generatedCodeFileName,
      proposal: mergedProposal,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error while contacting OpenRouter.';
    console.error('OpenRouter error:', message);
    res.status(500).json({ error: message });
  }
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
  return resolveSafeRustWorkspacePath(WORKSPACE_ROOT, relativePath);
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
  if (req.headers.origin && !isSameOriginBrowserRequest(req)) {
    return res.status(403).json({ error: 'Cross-origin access is forbidden.' });
  }
  const { path: rel, content } = req.body ?? {};
  if (typeof rel !== 'string' || typeof content !== 'string') {
    return res.status(400).json({ error: 'Invalid file payload.' });
  }
  if (Buffer.byteLength(content, 'utf-8') > 512 * 1024) {
    return res.status(413).json({ error: 'File exceeds maximum 512 KB limit.' });
  }
  const abs = resolveSafeWorkspacePath(rel);
  if (!abs) {
    return res.status(403).json({ error: 'Path outside workspace is forbidden.' });
  }
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, 'utf-8');
  res.json({ ok: true, path: rel, bytes: Buffer.byteLength(content, 'utf-8') });
});

const ALLOWED_LINUX_INSTALLER_FILES = new Set([
  'install-aether-forge.sh',
  'uninstall-aether-forge.sh',
  'build-deb.sh',
  'build-appimage.sh',
]);

app.get('/api/installers/linux/:filename', (req, res) => {
  const filename = req.params.filename;
  if (!ALLOWED_LINUX_INSTALLER_FILES.has(filename)) {
    return res.status(404).json({ error: 'Installer script not found.' });
  }
  const installersRoot = path.resolve(__dirname, 'installers', 'linux');
  const fullPath = path.resolve(installersRoot, filename);
  if (!fullPath.startsWith(installersRoot + path.sep) || !fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'Installer script not found.' });
  }
  res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(fs.readFileSync(fullPath, 'utf-8'));
});

const ALLOWED_WINDOWS_INSTALLER_FILES = new Set([
  'install-aether-forge.ps1',
  'install-windows.bat',
  'aether-forge.iss',
  'build-windows-package.ps1',
  'uninstall-aether-forge.ps1',
]);

app.get('/api/installers/windows/:filename', (req, res) => {
  const filename = req.params.filename;
  if (!ALLOWED_WINDOWS_INSTALLER_FILES.has(filename)) {
    return res.status(404).json({ error: 'Windows installer script not found.' });
  }
  const installersRoot = path.resolve(__dirname, 'installers', 'windows');
  const fullPath = path.resolve(installersRoot, filename);
  if (!fullPath.startsWith(installersRoot + path.sep) || !fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'Windows installer script not found.' });
  }
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(fs.readFileSync(fullPath, 'utf-8'));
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
