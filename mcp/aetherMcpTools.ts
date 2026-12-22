import fs from 'node:fs';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

export const VALID_PRIMITIVES = [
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
] as const;

export const VALID_LIGHTING = ['reactor', 'alpine', 'studio', 'dusk', 'night'] as const;
export const VALID_BIOMES = ['alpine', 'canyon', 'tundra', 'archipelago'] as const;
export const VALID_WEATHER = ['clear', 'mist', 'snow'] as const;

export interface McpSpawnObject {
  name: string;
  type: (typeof VALID_PRIMITIVES)[number];
  position: { x: number; y: number; z: number };
  scale?: { x: number; y: number; z: number };
  color?: string;
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
}

export interface McpSceneProposal {
  id?: string;
  source?: string;
  createdAt?: number;
  title: string;
  summary: string;
  lightingPreset?: (typeof VALID_LIGHTING)[number];
  spawnObjects?: McpSpawnObject[];
  terrainPatch?: {
    enabled?: boolean;
    biome?: (typeof VALID_BIOMES)[number];
    amplitude?: number;
    waterLevel?: number;
    snowLine?: number;
    treeDensity?: number;
    weather?: (typeof VALID_WEATHER)[number];
  };
  materialUpdate?: {
    color?: string;
    roughness?: number;
    metalness?: number;
    emissive?: string;
    emissiveIntensity?: number;
  };
  rustCode?: string;
  codeFileName?: string;
}

export interface AetherMcpBridge {
  workspaceRoot: string;
  getSceneSnapshot: () => Promise<Record<string, unknown>>;
  enqueueProposal: (proposal: McpSceneProposal) => Promise<{ queuedId: string }>;
}

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

function clampNum(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function resolveSafeRustWorkspacePath(workspaceRoot: string, relativePath: string): string | null {
  if (typeof relativePath !== 'string') return null;
  const trimmed = relativePath.trim().replace(/^\/+/, '');
  if (!trimmed || trimmed.includes('\0') || path.isAbsolute(trimmed)) return null;
  const segments = trimmed.split(/[\\/]+/);
  if (segments.some((seg) => !seg || seg === '.' || seg === '..' || seg.startsWith('.'))) {
    return null;
  }
  const baseDir = path.resolve(workspaceRoot);
  const fullPath = path.resolve(baseDir, ...segments);
  if (!fullPath.startsWith(baseDir + path.sep)) {
    return null;
  }
  return fullPath;
}

export function collectWorkspaceFiles(workspaceRoot: string): Array<{ path: string; size: number; ext: string }> {
  const results: Array<{ path: string; size: number; ext: string }> = [];
  const baseDir = path.resolve(workspaceRoot);
  if (!fs.existsSync(baseDir)) return results;

  function walk(dir: string) {
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.name === 'target' || entry.name.startsWith('.')) continue;
      const abs = path.join(dir, entry.name);
      const rel = path.relative(baseDir, abs).replace(/\\/g, '/');
      if (entry.isDirectory()) {
        walk(abs);
      } else {
        const stat = fs.statSync(abs);
        results.push({ path: rel, size: stat.size, ext: path.extname(entry.name) });
      }
    }
  }

  walk(baseDir);
  return results;
}

export interface AetherToolSpec {
  name: string;
  title: string;
  description: string;
  category: 'scene' | 'materials' | 'terrain' | 'workspace' | 'engine';
  sampleArgs: Record<string, unknown>;
  parametersJsonSchema: Record<string, unknown>;
}

export const AETHER_MCP_TOOL_SPECS: AetherToolSpec[] = [
  {
    name: 'aether_get_scene',
    title: 'Get Active 3D Scene',
    description: 'Inspect the live 3D viewport state including entities, selected object, active terrain biome, lighting preset, and profiler metrics.',
    category: 'scene',
    sampleArgs: {},
    parametersJsonSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'aether_spawn_object',
    title: 'Spawn 3D Entity',
    description: 'Spawn a grounded 3D asset, primitive, or light source directly into the live AETHER FORGE viewport with PBR material settings.',
    category: 'scene',
    sampleArgs: {
      name: 'Sentinel Mech',
      type: 'scout_mech',
      x: 3.5,
      y: 0,
      z: -2.0,
      scale: 1.1,
      color: '#38bdf8',
      roughness: 0.28,
      metalness: 0.82,
      emissive: '#0ea5e9',
      emissiveIntensity: 0.45,
    },
    parametersJsonSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Entity label (1-48 chars)' },
        type: { type: 'string', enum: [...VALID_PRIMITIVES], description: '3D asset or primitive type' },
        x: { type: 'number', description: 'World X coordinate (-24..24)' },
        y: { type: 'number', description: 'World Y elevation (0..24)' },
        z: { type: 'number', description: 'World Z coordinate (-24..24)' },
        scale: { type: 'number', description: 'Uniform positive scale (0.1..12)' },
        color: { type: 'string', description: 'Hex albedo color e.g. #38bdf8' },
        roughness: { type: 'number', description: 'PBR roughness 0..1' },
        metalness: { type: 'number', description: 'PBR metalness 0..1' },
        emissive: { type: 'string', description: 'Hex emissive color e.g. #0ea5e9' },
        emissiveIntensity: { type: 'number', description: 'Emissive intensity 0..5' },
      },
      required: ['name', 'type', 'x', 'y', 'z'],
    },
  },
  {
    name: 'aether_set_lighting',
    title: 'Set Atmosphere & Lighting Preset',
    description: 'Switch the live PBR atmosphere, sun elevation, sky dome, and post-processing lighting preset.',
    category: 'scene',
    sampleArgs: { preset: 'dusk' },
    parametersJsonSchema: {
      type: 'object',
      properties: {
        preset: { type: 'string', enum: [...VALID_LIGHTING], description: 'Atmosphere lighting preset' },
      },
      required: ['preset'],
    },
  },
  {
    name: 'aether_generate_terrain',
    title: 'Configure Procedural Terrain & Weather',
    description: 'Update the real-time FBM procedural terrain heightfield, biome palette, water/snow levels, foliage density, and weather particles.',
    category: 'terrain',
    sampleArgs: {
      enabled: true,
      biome: 'alpine',
      amplitude: 11,
      waterLevel: -0.4,
      snowLine: 7.5,
      treeDensity: 85,
      weather: 'snow',
    },
    parametersJsonSchema: {
      type: 'object',
      properties: {
        enabled: { type: 'boolean' },
        biome: { type: 'string', enum: [...VALID_BIOMES] },
        amplitude: { type: 'number' },
        waterLevel: { type: 'number' },
        snowLine: { type: 'number' },
        treeDensity: { type: 'number' },
        weather: { type: 'string', enum: [...VALID_WEATHER] },
      },
      required: ['enabled'],
    },
  },
  {
    name: 'aether_update_material',
    title: 'Update Selected PBR Material',
    description: 'Modify albedo, roughness, metalness, and emissive emission on the currently selected entity in the 3D viewport.',
    category: 'materials',
    sampleArgs: {
      color: '#f59e0b',
      roughness: 0.18,
      metalness: 0.92,
      emissive: '#d97706',
      emissiveIntensity: 0.35,
    },
    parametersJsonSchema: {
      type: 'object',
      properties: {
        color: { type: 'string' },
        roughness: { type: 'number' },
        metalness: { type: 'number' },
        emissive: { type: 'string' },
        emissiveIntensity: { type: 'number' },
      },
      required: [],
    },
  },
  {
    name: 'aether_list_workspace_files',
    title: 'List Rust Workspace Files',
    description: 'List all source files, crates, shaders, and Cargo manifests inside the aether-forge Rust workspace.',
    category: 'workspace',
    sampleArgs: {},
    parametersJsonSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'aether_read_rust_file',
    title: 'Read Rust Workspace File',
    description: 'Read a source file inside the aether-forge workspace using a safe relative path such as crates/af_scene/src/lib.rs.',
    category: 'workspace',
    sampleArgs: { path: 'Cargo.toml' },
    parametersJsonSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path inside aether-forge workspace' },
      },
      required: ['path'],
    },
  },
  {
    name: 'aether_write_rust_file',
    title: 'Write Rust Workspace File',
    description: 'Create or update a Rust source/WGSL file safely confined inside aether-forge/ (e.g. crates/af_scene/src/mcp_script.rs).',
    category: 'workspace',
    sampleArgs: {
      path: 'crates/af_scene/src/mcp_generated.rs',
      content: '// Generated via AETHER FORGE MCP\npub fn pulse_intensity(t: f32) -> f32 {\n    0.5 + 0.5 * (t * 2.4).sin()\n}\n',
    },
    parametersJsonSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative target file path inside aether-forge' },
        content: { type: 'string', description: 'UTF-8 source file content (max 256 KB)' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'aether_list_capabilities',
    title: 'List Engine Capabilities & Crates',
    description: 'Inspect supported primitives, biomes, lighting presets, WebGL shaders, and Rust engine crates.',
    category: 'engine',
    sampleArgs: {},
    parametersJsonSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'aether_export_scene_bundle',
    title: 'Export Scene Snapshot Bundle',
    description: 'Export the active scene state alongside Rust workspace inventory as a structured JSON manifest for external CI or CLI agents.',
    category: 'engine',
    sampleArgs: {},
    parametersJsonSchema: { type: 'object', properties: {}, required: [] },
  },
];

export function getOpenRouterToolDefinitions() {
  return AETHER_MCP_TOOL_SPECS.map((spec) => ({
    type: 'function' as const,
    function: {
      name: spec.name,
      description: spec.description,
      parameters: spec.parametersJsonSchema,
    },
  }));
}

export async function executeAetherToolByName(
  toolName: string,
  rawArgs: Record<string, unknown>,
  bridge: AetherMcpBridge,
  sourceLabel = 'mcp'
): Promise<{
  ok: boolean;
  text: string;
  data?: Record<string, unknown>;
  proposal?: McpSceneProposal;
}> {
  switch (toolName) {
    case 'aether_get_scene': {
      const snapshot = await bridge.getSceneSnapshot();
      return {
        ok: true,
        text: JSON.stringify(snapshot, null, 2),
        data: snapshot,
      };
    }

    case 'aether_spawn_object': {
      const name = typeof rawArgs.name === 'string' && rawArgs.name.trim() ? rawArgs.name.trim().slice(0, 48) : 'MCP Entity';
      const typeRaw = typeof rawArgs.type === 'string' ? rawArgs.type : 'crate';
      const type = (VALID_PRIMITIVES as readonly string[]).includes(typeRaw)
        ? (typeRaw as (typeof VALID_PRIMITIVES)[number])
        : null;
      if (!type) {
        return { ok: false, text: `Unsupported primitive type "${typeRaw}". Allowed: ${VALID_PRIMITIVES.join(', ')}` };
      }

      const x = clampNum(Number(rawArgs.x ?? 0), -24, 24);
      const y = clampNum(Number(rawArgs.y ?? 0), -4, 24);
      const z = clampNum(Number(rawArgs.z ?? 0), -24, 24);
      const scaleVal = rawArgs.scale !== undefined ? clampNum(Number(rawArgs.scale), 0.1, 12) : 1;

      const spawn: McpSpawnObject = {
        name,
        type,
        position: { x, y, z },
        scale: { x: scaleVal, y: scaleVal, z: scaleVal },
        ...(typeof rawArgs.color === 'string' && HEX_COLOR_REGEX.test(rawArgs.color) ? { color: rawArgs.color } : {}),
        ...(rawArgs.roughness !== undefined ? { roughness: clampNum(Number(rawArgs.roughness), 0, 1) } : {}),
        ...(rawArgs.metalness !== undefined ? { metalness: clampNum(Number(rawArgs.metalness), 0, 1) } : {}),
        ...(typeof rawArgs.emissive === 'string' && HEX_COLOR_REGEX.test(rawArgs.emissive)
          ? { emissive: rawArgs.emissive }
          : {}),
        ...(rawArgs.emissiveIntensity !== undefined
          ? { emissiveIntensity: clampNum(Number(rawArgs.emissiveIntensity), 0, 5) }
          : {}),
      };

      const proposal: McpSceneProposal = {
        source: sourceLabel,
        title: `MCP Spawn: ${name}`,
        summary: `Spawn ${type} "${name}" at (${x}, ${y}, ${z}).`,
        spawnObjects: [spawn],
      };

      const queued = await bridge.enqueueProposal(proposal);
      return {
        ok: true,
        text: `Queued spawn of ${type} "${name}" at (${x}, ${y}, ${z}) [proposal ${queued.queuedId}].`,
        data: { queuedId: queued.queuedId, spawn },
        proposal,
      };
    }

    case 'aether_set_lighting': {
      const presetRaw = typeof rawArgs.preset === 'string' ? rawArgs.preset : '';
      if (!(VALID_LIGHTING as readonly string[]).includes(presetRaw)) {
        return { ok: false, text: `Invalid lighting preset "${presetRaw}". Allowed: ${VALID_LIGHTING.join(', ')}` };
      }
      const preset = presetRaw as (typeof VALID_LIGHTING)[number];
      const proposal: McpSceneProposal = {
        source: sourceLabel,
        title: `MCP Lighting: ${preset}`,
        summary: `Switch atmosphere lighting preset to "${preset}".`,
        lightingPreset: preset,
      };
      const queued = await bridge.enqueueProposal(proposal);
      return {
        ok: true,
        text: `Queued atmosphere preset "${preset}" [proposal ${queued.queuedId}].`,
        data: { queuedId: queued.queuedId, preset },
        proposal,
      };
    }

    case 'aether_generate_terrain': {
      const patch: NonNullable<McpSceneProposal['terrainPatch']> = {};
      if (typeof rawArgs.enabled === 'boolean') patch.enabled = rawArgs.enabled;
      if (typeof rawArgs.biome === 'string' && (VALID_BIOMES as readonly string[]).includes(rawArgs.biome)) {
        patch.biome = rawArgs.biome as (typeof VALID_BIOMES)[number];
      }
      if (rawArgs.amplitude !== undefined) patch.amplitude = clampNum(Number(rawArgs.amplitude), 1, 28);
      if (rawArgs.waterLevel !== undefined) patch.waterLevel = clampNum(Number(rawArgs.waterLevel), -4, 8);
      if (rawArgs.snowLine !== undefined) patch.snowLine = clampNum(Number(rawArgs.snowLine), 2, 24);
      if (rawArgs.treeDensity !== undefined) patch.treeDensity = Math.round(clampNum(Number(rawArgs.treeDensity), 0, 180));
      if (typeof rawArgs.weather === 'string' && (VALID_WEATHER as readonly string[]).includes(rawArgs.weather)) {
        patch.weather = rawArgs.weather as (typeof VALID_WEATHER)[number];
      }

      const proposal: McpSceneProposal = {
        source: sourceLabel,
        title: `MCP Terrain: ${patch.biome ?? 'custom'}`,
        summary: `Apply procedural terrain & weather parameters (${JSON.stringify(patch)}).`,
        terrainPatch: patch,
      };
      const queued = await bridge.enqueueProposal(proposal);
      return {
        ok: true,
        text: `Queued terrain update (${JSON.stringify(patch)}) [proposal ${queued.queuedId}].`,
        data: { queuedId: queued.queuedId, terrainPatch: patch },
        proposal,
      };
    }

    case 'aether_update_material': {
      const mat: NonNullable<McpSceneProposal['materialUpdate']> = {};
      if (typeof rawArgs.color === 'string' && HEX_COLOR_REGEX.test(rawArgs.color)) mat.color = rawArgs.color;
      if (rawArgs.roughness !== undefined) mat.roughness = clampNum(Number(rawArgs.roughness), 0, 1);
      if (rawArgs.metalness !== undefined) mat.metalness = clampNum(Number(rawArgs.metalness), 0, 1);
      if (typeof rawArgs.emissive === 'string' && HEX_COLOR_REGEX.test(rawArgs.emissive)) mat.emissive = rawArgs.emissive;
      if (rawArgs.emissiveIntensity !== undefined) {
        mat.emissiveIntensity = clampNum(Number(rawArgs.emissiveIntensity), 0, 5);
      }
      if (Object.keys(mat).length === 0) {
        return { ok: false, text: 'Provide at least one valid PBR parameter (color, roughness, metalness, emissive, emissiveIntensity).' };
      }

      const proposal: McpSceneProposal = {
        source: sourceLabel,
        title: 'MCP Material Update',
        summary: `Apply PBR material adjustments (${JSON.stringify(mat)}).`,
        materialUpdate: mat,
      };
      const queued = await bridge.enqueueProposal(proposal);
      return {
        ok: true,
        text: `Queued PBR material update [proposal ${queued.queuedId}].`,
        data: { queuedId: queued.queuedId, materialUpdate: mat },
        proposal,
      };
    }

    case 'aether_list_workspace_files': {
      const files = collectWorkspaceFiles(bridge.workspaceRoot);
      return {
        ok: true,
        text: JSON.stringify({ root: 'aether-forge', count: files.length, files }, null, 2),
        data: { root: 'aether-forge', count: files.length, files },
      };
    }

    case 'aether_read_rust_file': {
      const rel = typeof rawArgs.path === 'string' ? rawArgs.path : '';
      const abs = resolveSafeRustWorkspacePath(bridge.workspaceRoot, rel);
      if (!abs || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
        return { ok: false, text: `File "${rel}" not found inside aether-forge workspace.` };
      }
      const content = fs.readFileSync(abs, 'utf-8');
      return {
        ok: true,
        text: content,
        data: { path: rel, bytes: Buffer.byteLength(content, 'utf-8'), content },
      };
    }

    case 'aether_write_rust_file': {
      const rel = typeof rawArgs.path === 'string' ? rawArgs.path : '';
      const content = typeof rawArgs.content === 'string' ? rawArgs.content : '';
      if (!content || Buffer.byteLength(content, 'utf-8') > 256 * 1024) {
        return { ok: false, text: 'File content must be non-empty and under 256 KB.' };
      }
      const abs = resolveSafeRustWorkspacePath(bridge.workspaceRoot, rel);
      if (!abs) {
        return { ok: false, text: `Forbidden workspace path "${rel}". Writes are strictly confined inside aether-forge/.` };
      }
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, content, 'utf-8');
      return {
        ok: true,
        text: `Wrote ${Buffer.byteLength(content, 'utf-8')} bytes to aether-forge/${rel}.`,
        data: { path: rel, bytes: Buffer.byteLength(content, 'utf-8') },
      };
    }

    case 'aether_list_capabilities': {
      const caps = {
        engine: 'AETHER FORGE 3D Engine',
        primitives: VALID_PRIMITIVES,
        lightingPresets: VALID_LIGHTING,
        biomes: VALID_BIOMES,
        weatherModes: VALID_WEATHER,
        crates: ['af_core', 'af_ecs', 'af_scene', 'af_render', 'af_physics', 'af_audio', 'af_assets', 'af_editor'],
        transports: ['StreamableHTTP (/api/mcp)', 'Stdio (mcp/stdio-server.ts)', 'OpenRouter Tool Calling (/api/ai/openrouter)'],
      };
      return {
        ok: true,
        text: JSON.stringify(caps, null, 2),
        data: caps,
      };
    }

    case 'aether_export_scene_bundle': {
      const scene = await bridge.getSceneSnapshot();
      const files = collectWorkspaceFiles(bridge.workspaceRoot);
      const bundle = {
        exportedAt: new Date().toISOString(),
        engine: 'AETHER FORGE',
        scene,
        workspaceFiles: files,
      };
      return {
        ok: true,
        text: JSON.stringify(bundle, null, 2),
        data: bundle,
      };
    }

    default:
      return { ok: false, text: `Unknown tool "${toolName}".` };
  }
}

export function createAetherMcpServer(bridge: AetherMcpBridge): McpServer {
  const server = new McpServer({
    name: 'aether-forge-mcp',
    version: '1.0.0',
  });

  server.registerTool(
    'aether_get_scene',
    {
      title: 'Get Active 3D Scene',
      description: 'Inspect the live 3D viewport state including entities, selected object, active terrain biome, lighting preset, and profiler metrics.',
      inputSchema: {},
    },
    async () => {
      const res = await executeAetherToolByName('aether_get_scene', {}, bridge, 'mcp');
      return { content: [{ type: 'text', text: res.text }], isError: !res.ok };
    }
  );

  server.registerTool(
    'aether_spawn_object',
    {
      title: 'Spawn 3D Entity',
      description: 'Spawn a grounded 3D asset, primitive, or light source directly into the live AETHER FORGE viewport.',
      inputSchema: {
        name: z.string().min(1).max(48),
        type: z.enum(VALID_PRIMITIVES),
        x: z.number().min(-24).max(24),
        y: z.number().min(-4).max(24),
        z: z.number().min(-24).max(24),
        scale: z.number().min(0.1).max(12).optional(),
        color: z.string().regex(HEX_COLOR_REGEX).optional(),
        roughness: z.number().min(0).max(1).optional(),
        metalness: z.number().min(0).max(1).optional(),
        emissive: z.string().regex(HEX_COLOR_REGEX).optional(),
        emissiveIntensity: z.number().min(0).max(5).optional(),
      },
    },
    async (args) => {
      const res = await executeAetherToolByName('aether_spawn_object', args, bridge, 'mcp');
      return { content: [{ type: 'text', text: res.text }], isError: !res.ok };
    }
  );

  server.registerTool(
    'aether_set_lighting',
    {
      title: 'Set Atmosphere & Lighting Preset',
      description: 'Switch the live PBR atmosphere, sun elevation, sky dome, and post-processing lighting preset.',
      inputSchema: {
        preset: z.enum(VALID_LIGHTING),
      },
    },
    async (args) => {
      const res = await executeAetherToolByName('aether_set_lighting', args, bridge, 'mcp');
      return { content: [{ type: 'text', text: res.text }], isError: !res.ok };
    }
  );

  server.registerTool(
    'aether_generate_terrain',
    {
      title: 'Configure Procedural Terrain & Weather',
      description: 'Update the real-time FBM procedural terrain heightfield, biome palette, water/snow levels, foliage density, and weather particles.',
      inputSchema: {
        enabled: z.boolean(),
        biome: z.enum(VALID_BIOMES).optional(),
        amplitude: z.number().min(1).max(28).optional(),
        waterLevel: z.number().min(-4).max(8).optional(),
        snowLine: z.number().min(2).max(24).optional(),
        treeDensity: z.number().min(0).max(180).optional(),
        weather: z.enum(VALID_WEATHER).optional(),
      },
    },
    async (args) => {
      const res = await executeAetherToolByName('aether_generate_terrain', args, bridge, 'mcp');
      return { content: [{ type: 'text', text: res.text }], isError: !res.ok };
    }
  );

  server.registerTool(
    'aether_update_material',
    {
      title: 'Update Selected PBR Material',
      description: 'Modify albedo, roughness, metalness, and emissive glow on the currently selected entity in the 3D viewport.',
      inputSchema: {
        color: z.string().regex(HEX_COLOR_REGEX).optional(),
        roughness: z.number().min(0).max(1).optional(),
        metalness: z.number().min(0).max(1).optional(),
        emissive: z.string().regex(HEX_COLOR_REGEX).optional(),
        emissiveIntensity: z.number().min(0).max(5).optional(),
      },
    },
    async (args) => {
      const res = await executeAetherToolByName('aether_update_material', args, bridge, 'mcp');
      return { content: [{ type: 'text', text: res.text }], isError: !res.ok };
    }
  );

  server.registerTool(
    'aether_list_workspace_files',
    {
      title: 'List Rust Workspace Files',
      description: 'List all Rust source files, crates, shaders, and Cargo manifests inside aether-forge/.',
      inputSchema: {},
    },
    async () => {
      const res = await executeAetherToolByName('aether_list_workspace_files', {}, bridge, 'mcp');
      return { content: [{ type: 'text', text: res.text }], isError: !res.ok };
    }
  );

  server.registerTool(
    'aether_read_rust_file',
    {
      title: 'Read Rust Workspace File',
      description: 'Read a source file inside the aether-forge Rust workspace using a safe relative path.',
      inputSchema: {
        path: z.string().min(1).max(200),
      },
    },
    async (args) => {
      const res = await executeAetherToolByName('aether_read_rust_file', args, bridge, 'mcp');
      return { content: [{ type: 'text', text: res.text }], isError: !res.ok };
    }
  );

  server.registerTool(
    'aether_write_rust_file',
    {
      title: 'Write Rust Workspace File',
      description: 'Create or update a Rust/WGSL file safely confined inside aether-forge/.',
      inputSchema: {
        path: z.string().min(1).max(200),
        content: z.string().min(1).max(262144),
      },
    },
    async (args) => {
      const res = await executeAetherToolByName('aether_write_rust_file', args, bridge, 'mcp');
      return { content: [{ type: 'text', text: res.text }], isError: !res.ok };
    }
  );

  server.registerTool(
    'aether_list_capabilities',
    {
      title: 'List Engine Capabilities & Crates',
      description: 'Inspect supported primitives, biomes, lighting presets, shaders, and Rust engine crates.',
      inputSchema: {},
    },
    async () => {
      const res = await executeAetherToolByName('aether_list_capabilities', {}, bridge, 'mcp');
      return { content: [{ type: 'text', text: res.text }], isError: !res.ok };
    }
  );

  server.registerTool(
    'aether_export_scene_bundle',
    {
      title: 'Export Scene Snapshot Bundle',
      description: 'Export the active scene state alongside Rust workspace inventory as JSON.',
      inputSchema: {},
    },
    async () => {
      const res = await executeAetherToolByName('aether_export_scene_bundle', {}, bridge, 'mcp');
      return { content: [{ type: 'text', text: res.text }], isError: !res.ok };
    }
  );

  server.registerResource(
    'active-scene',
    'aether://scene/active',
    {
      title: 'Active AETHER FORGE 3D Scene',
      description: 'Live JSON snapshot of the active 3D viewport scene, lighting, terrain, and entity hierarchy.',
      mimeType: 'application/json',
    },
    async () => {
      const snapshot = await bridge.getSceneSnapshot();
      return {
        contents: [
          {
            uri: 'aether://scene/active',
            mimeType: 'application/json',
            text: JSON.stringify(snapshot, null, 2),
          },
        ],
      };
    }
  );

  server.registerResource(
    'workspace-crates',
    'aether://architecture/crates',
    {
      title: 'AETHER FORGE Rust Workspace Files',
      description: 'Complete file manifest of the modular Rust crates inside aether-forge/.',
      mimeType: 'application/json',
    },
    async () => {
      const files = collectWorkspaceFiles(bridge.workspaceRoot);
      return {
        contents: [
          {
            uri: 'aether://architecture/crates',
            mimeType: 'application/json',
            text: JSON.stringify({ root: 'aether-forge', files }, null, 2),
          },
        ],
      };
    }
  );

  return server;
}
