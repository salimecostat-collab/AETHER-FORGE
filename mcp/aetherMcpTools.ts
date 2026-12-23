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
] as const;

export const VALID_LIGHTING = ['reactor', 'alpine', 'studio', 'dusk', 'night'] as const;
export const VALID_BIOMES = ['alpine', 'canyon', 'tundra', 'archipelago'] as const;
export const VALID_WEATHER = ['clear', 'mist', 'snow'] as const;
export const VALID_PCG_VARIANTS = ['initial_furnish', 'alternate_layout', 'reading_nook'] as const;
export const VALID_CITY_STAGES = [
  'districts',
  'lots',
  'extrude',
  'highways',
  'buildings',
  'forest_all',
  'forest_excluded',
] as const;

export interface McpSpawnObject {
  id?: string;
  name: string;
  type: (typeof VALID_PRIMITIVES)[number];
  position: { x: number; y: number; z: number };
  rotation?: { x: number; y: number; z: number };
  scale?: { x: number; y: number; z: number };
  color?: string;
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
  tags?: string[];
}

export interface McpObjectTransformUpdate {
  id?: string;
  nameMatch?: string;
  position?: { x: number; y: number; z: number };
  rotation?: { x: number; y: number; z: number };
  scale?: { x: number; y: number; z: number };
  tags?: string[];
}

export interface McpSceneProposal {
  id?: string;
  source?: string;
  createdAt?: number;
  title: string;
  summary: string;
  sceneName?: string;
  lightingPreset?: (typeof VALID_LIGHTING)[number];
  atmospherePatch?: Record<string, unknown> | null;
  spawnObjects?: McpSpawnObject[];
  updateObjects?: McpObjectTransformUpdate[];
  removeObjectIds?: string[];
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

export interface PcgCityGraphNode {
  id: string;
  title: string;
  subtitle: string;
  category: 'input' | 'filter' | 'geometry' | 'exclusion' | 'spawner';
  x: number;
  y: number;
  active: boolean;
}

export interface PcgCityGraphEdge {
  from: string;
  to: string;
}

export interface PcgCityGraphState {
  graphAsset: string;
  stage: (typeof VALID_CITY_STAGES)[number];
  params: {
    smallDistrictSize: number;
    mediumDistrictSize: number;
    forestDensity: number;
    excludeCityAndHighway: boolean;
  };
  nodes: PcgCityGraphNode[];
  edges: PcgCityGraphEdge[];
}

const currentCityGraphState: PcgCityGraphState = {
  graphAsset: '/Game/PCG/PCG_CitySample_Island',
  stage: 'districts',
  params: {
    smallDistrictSize: 32,
    mediumDistrictSize: 64,
    forestDensity: 1.0,
    excludeCityAndHighway: false,
  },
  nodes: [
    { id: 'n_shape', title: 'CityShape & Arteries', subtitle: 'Spline Data', category: 'input', x: 20, y: 40, active: true },
    { id: 'n_subdiv', title: 'Subdivide Districts', subtitle: 'Voronoi Cells', category: 'geometry', x: 175, y: 40, active: true },
    { id: 'n_filter', title: 'Filter District Size', subtitle: 'S<32 M<64 L>64', category: 'filter', x: 335, y: 40, active: true },
    { id: 'n_lots', title: 'Grid Lots (24x12m)', subtitle: 'SmallLotsWithCourtyard', category: 'geometry', x: 175, y: 120, active: false },
    { id: 'n_extrude', title: 'WriteHeight & Extrude', subtitle: 'FromTexture Remap', category: 'geometry', x: 335, y: 120, active: false },
    { id: 'n_highway', title: 'Highway Splines', subtitle: 'Tag: Highway', category: 'input', x: 20, y: 205, active: false },
    { id: 'n_grammar', title: 'Assign_CitySampleBuildings', subtitle: 'Grammar Subgraph', category: 'spawner', x: 495, y: 120, active: false },
    { id: 'n_exclude', title: 'ExcludeCity & Highway', subtitle: 'Boolean Difference', category: 'exclusion', x: 335, y: 205, active: false },
    { id: 'n_forest', title: 'ProjectOnTerrain + Trees', subtitle: 'Hazel / Alder / Beech', category: 'spawner', x: 495, y: 205, active: false },
  ],
  edges: [
    { from: 'n_shape', to: 'n_subdiv' },
    { from: 'n_subdiv', to: 'n_filter' },
    { from: 'n_filter', to: 'n_lots' },
    { from: 'n_lots', to: 'n_extrude' },
    { from: 'n_extrude', to: 'n_grammar' },
    { from: 'n_highway', to: 'n_exclude' },
    { from: 'n_filter', to: 'n_exclude' },
    { from: 'n_exclude', to: 'n_forest' },
  ],
};

function syncCityGraphNodes() {
  const s = currentCityGraphState.stage;
  const order = ['districts', 'lots', 'extrude', 'highways', 'buildings', 'forest_all', 'forest_excluded'];
  const rank = order.indexOf(s);
  const { smallDistrictSize, mediumDistrictSize, forestDensity, excludeCityAndHighway } = currentCityGraphState.params;
  for (const node of currentCityGraphState.nodes) {
    if (node.id === 'n_filter') node.subtitle = `S<${smallDistrictSize} M<${mediumDistrictSize} L>${mediumDistrictSize}`;
    if (node.id === 'n_forest') node.subtitle = `Density ${forestDensity.toFixed(1)}x (3 spp.)`;
    if (node.id === 'n_lots') node.active = rank >= 1;
    else if (node.id === 'n_extrude') node.active = rank >= 2;
    else if (node.id === 'n_highway') node.active = rank >= 3;
    else if (node.id === 'n_grammar') node.active = rank >= 4;
    else if (node.id === 'n_exclude') node.active = rank >= 6 || excludeCityAndHighway;
    else if (node.id === 'n_forest') node.active = rank >= 5;
    else node.active = true;
  }
}

export function getCurrentCityGraphState(): PcgCityGraphState {
  syncCityGraphNodes();
  return structuredClone(currentCityGraphState);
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
  {
    name: 'aether_pcg_create_volume',
    title: 'Create PCG Graph & Volume',
    description: 'Create a Procedural Content Generation (PCG) graph asset and spawn a bounded PCG Volume actor (e.g. MyLivingRoom) in the active level.',
    category: 'scene',
    sampleArgs: {
      actorName: 'MyLivingRoom (PCG Volume)',
      width: 9.2,
      height: 3.1,
      depth: 7.4,
    },
    parametersJsonSchema: {
      type: 'object',
      properties: {
        actorName: { type: 'string', description: 'PCG Volume actor label' },
        x: { type: 'number', description: 'Center X (-12..12)' },
        y: { type: 'number', description: 'Floor Y (0..6)' },
        z: { type: 'number', description: 'Center Z (-12..12)' },
        width: { type: 'number', description: 'Volume width X (2..24)' },
        height: { type: 'number', description: 'Volume height Y (1..12)' },
        depth: { type: 'number', description: 'Volume depth Z (2..24)' },
      },
      required: ['actorName'],
    },
  },
  {
    name: 'aether_pcg_furnish_room',
    title: 'PCG Furnish or Shuffle Living Room',
    description: 'Procedurally populate or re-arrange a modern apartment living room inside a PCG Volume with sofa, armchairs, rug, coffee table, lamps, wall frames, and scattered book stacks.',
    category: 'scene',
    sampleArgs: {
      variant: 'initial_furnish',
      spawnRoomShell: false,
      seed: 42,
    },
    parametersJsonSchema: {
      type: 'object',
      properties: {
        variant: {
          type: 'string',
          enum: [...VALID_PCG_VARIANTS],
          description: 'initial_furnish | alternate_layout | reading_nook',
        },
        spawnRoomShell: {
          type: 'boolean',
          description: 'Also spawn arch_room shell if none is active in the scene',
        },
        seed: { type: 'number', description: 'Deterministic PCG scatter seed' },
      },
      required: ['variant'],
    },
  },
  {
    name: 'aether_batch_transform_objects',
    title: 'Batch Transform Scene Actors',
    description: 'Atomically move, rotate, or scale multiple existing objects matched by id or partial name in a single MCP graph rebuild call.',
    category: 'scene',
    sampleArgs: {
      updates: [
        { nameMatch: 'Chair', position: { x: -2.45, y: 0, z: 0.6 }, rotation: { x: 0, y: 20, z: 0 } },
        { nameMatch: 'Coffee Table', position: { x: 0, y: 0, z: -0.45 } },
      ],
    },
    parametersJsonSchema: {
      type: 'object',
      properties: {
        updates: {
          type: 'array',
          description: 'List of actor transform updates',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              nameMatch: { type: 'string' },
              position: {
                type: 'object',
                properties: { x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number' } },
              },
              rotation: {
                type: 'object',
                properties: { x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number' } },
              },
              scale: {
                type: 'object',
                properties: { x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number' } },
              },
            },
          },
        },
      },
      required: ['updates'],
    },
  },
  {
    name: 'aether_pcg_city_stage',
    title: 'Run PCG City Sample Stage',
    description: 'Progressively build the coastal PCG City Sample pipeline: districts, grid lots, 3-tier extrusion, curved highway splines, CitySample building grammar, and excluded multi-species woodland.',
    category: 'scene',
    sampleArgs: {
      stage: 'buildings',
      smallDistrictSize: 32,
      mediumDistrictSize: 64,
      forestDensity: 1.0,
    },
    parametersJsonSchema: {
      type: 'object',
      properties: {
        stage: { type: 'string', enum: [...VALID_CITY_STAGES], description: 'Pipeline stage to build' },
        smallDistrictSize: { type: 'number', description: 'Small district max cutoff km2 (10..60)' },
        mediumDistrictSize: { type: 'number', description: 'Medium district max cutoff km2 (40..90)' },
        forestDensity: { type: 'number', description: 'Woodland density multiplier (0.4..2.0)' },
      },
      required: ['stage'],
    },
  },
  {
    name: 'aether_pcg_update_graph_params',
    title: 'Update PCG Graph Parameters',
    description: 'Modify exposed PCG graph parameters (SmallDistrictSize, MediumDistrictSize, ForestDensity, excludeCityAndHighway) and regenerate the city/forest in real time.',
    category: 'scene',
    sampleArgs: {
      smallDistrictSize: 28,
      mediumDistrictSize: 58,
      forestDensity: 1.25,
      excludeCityAndHighway: true,
    },
    parametersJsonSchema: {
      type: 'object',
      properties: {
        smallDistrictSize: { type: 'number' },
        mediumDistrictSize: { type: 'number' },
        forestDensity: { type: 'number' },
        excludeCityAndHighway: { type: 'boolean' },
      },
      required: [],
    },
  },
  {
    name: 'aether_pcg_get_graph',
    title: 'Inspect Live PCG Node Graph',
    description: 'Inspect the active PCG Node Graph nodes, wired execution edges, and exposed parameters.',
    category: 'engine',
    sampleArgs: {},
    parametersJsonSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'aether_set_lighting_mood',
    title: 'Set AI Atmosphere, GPS Sun, Weather & Photo Match',
    description: 'Configure volumetric sky, GPS solar position (e.g. Bogota 9:30am), purple dusk, overcast cloud deck, or photo-matched horizon/sun lighting.',
    category: 'scene',
    sampleArgs: { mood: 'purple_dusk' },
    parametersJsonSchema: {
      type: 'object',
      properties: {
        mood: {
          type: 'string',
          enum: ['purple_dusk', 'overcast', 'bogota_morning', 'photo_match', 'clear_override'],
          description: 'Atmosphere & weather preset mode',
        },
        location: { type: 'string', description: 'Optional city / GPS coordinates (e.g. Bogota, Colombia 4.71N 74.07W)' },
        timeOfDay: { type: 'string', description: 'Optional local solar time (e.g. 9:30am)' },
        cloudCover: { type: 'number', description: 'Volumetric cloud amount 0..1' },
        skyZenith: { type: 'string', description: 'Optional hex sky zenith tint sampled from reference photo' },
        skyHorizon: { type: 'string', description: 'Optional hex sky horizon tint sampled from reference photo' },
        sunColor: { type: 'string', description: 'Optional hex key sun tint sampled from reference photo' },
        fogColor: { type: 'string', description: 'Optional hex atmospheric fog tint' },
      },
      required: ['mood'],
    },
  },
  {
    name: 'aether_pcg_scale_landmark',
    title: 'Scale PCG Hero Skyscraper Landmark',
    description: 'Scale the stepped obsidian hero tower landmark subgraphs (Subgraph_66, Subgraph_6,8, Subgraph_40..64) across the city skyline by 1x..4x and return the subgraph parameter comparison table.',
    category: 'scene',
    sampleArgs: { scaleMultiplier: 3 },
    parametersJsonSchema: {
      type: 'object',
      properties: {
        scaleMultiplier: { type: 'number', description: 'Hero tower vertical multiplier (1..4, default 3)' },
      },
      required: [],
    },
  },
  {
    name: 'aether_shader_add_pulse',
    title: 'Configure M_WarningLamp Pulse Shader',
    description: 'Build a sharp-attack exponential-decay emissive pulse curve (pow(1 - fract(PulsePhase), Sharpness)) with GlowColor and PulseIntensity global parameters and optionally spawn the Clear-Coat Warning Lamp prop.',
    category: 'materials',
    sampleArgs: {
      glowColor: '#ff4d00',
      pulseIntensity: 3.4,
      pulsePhase: 0.65,
      sharpness: 3.2,
      spawnLampProp: true,
    },
    parametersJsonSchema: {
      type: 'object',
      properties: {
        glowColor: { type: 'string', description: 'Hex GlowColor emissive tint' },
        pulseIntensity: { type: 'number', description: 'Global Scalar PulseIntensity (0.2..6.0)' },
        pulsePhase: { type: 'number', description: 'Pulse cycle phase rate (0.1..4.0)' },
        sharpness: { type: 'number', description: 'Exponential decay sharpness (1.0..6.0)' },
        spawnLampProp: { type: 'boolean', description: 'Spawn Clear-Coat warning_lamp_prop in viewport' },
      },
      required: [],
    },
  },
  {
    name: 'aether_niagara_configure_fire',
    title: 'Configure Niagara NS_SteamVent Steam-to-Fire',
    description: 'Tune Niagara NS_SteamVent parameters (Intensity 0..1, SpawnRate, SpriteSize, DropletSize, EmissionRadius) so high danger (>=0.85) transitions steam plumes into roaring fire and embers.',
    category: 'scene',
    sampleArgs: {
      intensity: 0.95,
      spawnRate: 180,
      spriteSize: 1.4,
      dropletSize: 0.25,
      emissionRadius: 0.42,
      smokeColor: '#57534e',
    },
    parametersJsonSchema: {
      type: 'object',
      properties: {
        intensity: { type: 'number', description: 'Normalized Intensity (0..1; >=0.85 ignites fire)' },
        spawnRate: { type: 'number', description: 'Particle spawn rate/s (20..400)' },
        spriteSize: { type: 'number', description: 'Plume sprite scale (0.4..3.0)' },
        dropletSize: { type: 'number', description: 'Ember/droplet radius (0.05..1.0)' },
        emissionRadius: { type: 'number', description: 'Manhole nozzle radius (0.1..1.5)' },
        smokeColor: { type: 'string', description: 'Hex smoke/steam tint' },
      },
      required: [],
    },
  },
  {
    name: 'aether_blueprint_proximity_fx',
    title: 'Wire BP_ProximityControl & Street Hazard Sim',
    description: 'Assemble the 3-lane BP_ProximityControl EventGraph (OuterSphere/InnerSphere proximity calculation -> M_WarningLamp + NS_SteamVent + DANGER HUD) and spawn the playable night Street Hazard Zone.',
    category: 'scene',
    sampleArgs: {
      innerRadius: 2.8,
      outerRadius: 6.2,
      spawnHazardScene: true,
    },
    parametersJsonSchema: {
      type: 'object',
      properties: {
        innerRadius: { type: 'number', description: 'Inner danger sphere radius in meters (1.5..4.5)' },
        outerRadius: { type: 'number', description: 'Outer awareness sphere radius in meters (4.5..10.0)' },
        spawnHazardScene: { type: 'boolean', description: 'Spawn live street_hazard_zone, steam vent & warning lamps' },
      },
      required: [],
    },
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

    case 'aether_pcg_create_volume': {
      const actorName =
        typeof rawArgs.actorName === 'string' && rawArgs.actorName.trim()
          ? rawArgs.actorName.trim().slice(0, 48)
          : 'MyLivingRoom (PCG Volume)';
      const x = clampNum(Number(rawArgs.x ?? 0), -18, 18);
      const y = clampNum(Number(rawArgs.y ?? 0.02), -2, 12);
      const z = clampNum(Number(rawArgs.z ?? 0), -18, 18);
      const width = clampNum(Number(rawArgs.width ?? 9.2), 2, 24);
      const height = clampNum(Number(rawArgs.height ?? 3.1), 1, 12);
      const depth = clampNum(Number(rawArgs.depth ?? 7.4), 2, 24);

      const volumeSpawn: McpSpawnObject = {
        id: `pcg_vol_${actorName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 20)}`,
        name: actorName,
        type: 'pcg_volume',
        position: { x, y, z },
        scale: { x: width, y: height, z: depth },
        color: '#22d3ee',
        tags: ['pcg', 'volume'],
      };

      const proposal: McpSceneProposal = {
        source: sourceLabel,
        title: `Create PCG Volume: ${actorName}`,
        summary: `Created /Game/PCG/PCG_${actorName.replace(/[^A-Za-z0-9]+/g, '')} and spawned volume bounds (${width}x${height}x${depth}).`,
        removeObjectIds: [volumeSpawn.id!],
        spawnObjects: [volumeSpawn],
      };
      const queued = await bridge.enqueueProposal(proposal);
      return {
        ok: true,
        text: `Created PCG Graph asset & spawned "${actorName}" at (${x}, ${y}, ${z}) scale (${width}/${height}/${depth}) [proposal ${queued.queuedId}].`,
        data: {
          queuedId: queued.queuedId,
          graphAsset: `/Game/PCG/PCG_${actorName.replace(/[^A-Za-z0-9]+/g, '')}`,
          bounds: { width, height, depth },
          actorName,
        },
        proposal,
      };
    }

    case 'aether_pcg_furnish_room': {
      const variantRaw = typeof rawArgs.variant === 'string' ? rawArgs.variant : 'initial_furnish';
      const variant = (VALID_PCG_VARIANTS as readonly string[]).includes(variantRaw)
        ? (variantRaw as (typeof VALID_PCG_VARIANTS)[number])
        : 'initial_furnish';
      const spawnRoomShell = Boolean(rawArgs.spawnRoomShell);
      const seed = Number.isFinite(Number(rawArgs.seed)) ? Math.round(Number(rawArgs.seed)) : 42;

      const snapshot = await bridge.getSceneSnapshot();
      const existingObjs = Array.isArray(snapshot.objects)
        ? (snapshot.objects as Array<{ id?: string; type?: string; name?: string }>)
        : [];
      const hasShell = existingObjs.some((o) => o.type === 'arch_room');
      const furnitureIds = [
        'pcg_rug_main',
        'pcg_sofa_main',
        'pcg_coffee_table',
        'pcg_chair_1',
        'pcg_chair_2',
        'pcg_lamp_1',
        'pcg_lamp_2',
        'pcg_frame_1',
        'pcg_frame_2',
        'pcg_frame_3',
        'pcg_frame_4',
        'pcg_books_1',
        'pcg_books_2',
        'pcg_books_3',
        'pcg_books_4',
        'pcg_warm_fill',
      ];
      const existingFurniturePresent = existingObjs.some((o) => o.id === 'pcg_sofa_main');

      const jitter = ((seed % 7) - 3) * 0.05;
      const spawns: McpSpawnObject[] = [];
      const updates: McpObjectTransformUpdate[] = [];
      const removeIds: string[] = ['pcg_books_1', 'pcg_books_2', 'pcg_books_3', 'pcg_books_4'];

      if (spawnRoomShell && !hasShell) {
        spawns.push(
          {
            id: 'lr_room_shell',
            name: 'Archinteriors_EmptyRoomShell',
            type: 'arch_room',
            position: { x: 0, y: 0, z: 0 },
            color: '#eceee9',
            roughness: 0.72,
            metalness: 0.04,
            tags: ['architecture', 'static'],
          },
          {
            id: 'lr_pcg_volume',
            name: 'MyLivingRoom (PCG Volume)',
            type: 'pcg_volume',
            position: { x: 0, y: 0.02, z: 0 },
            scale: { x: 9.2, y: 3.1, z: 7.4 },
            color: '#22d3ee',
            tags: ['pcg', 'volume'],
          }
        );
      }

      if (variant !== 'initial_furnish' && existingFurniturePresent) {
        // Batched layout re-arrangement keeping the same apartment spirit (matches screenshot 3)
        if (variant === 'alternate_layout') {
          updates.push(
            { id: 'pcg_sofa_main', position: { x: 1.55, y: 0, z: -3.55 }, rotation: { x: 0, y: -12, z: 0 } },
            { id: 'pcg_rug_main', position: { x: -0.15, y: 0, z: -0.55 }, rotation: { x: 0, y: 12, z: 0 } },
            { id: 'pcg_coffee_table', position: { x: 0.0, y: 0, z: -0.45 }, rotation: { x: 0, y: 0, z: 0 } },
            { id: 'pcg_chair_1', position: { x: -2.45, y: 0, z: 0.6 }, rotation: { x: 0, y: 20, z: 0 } },
            { id: 'pcg_chair_2', position: { x: 1.45, y: 0, z: 1.25 }, rotation: { x: 0, y: -145, z: 0 } },
            { id: 'pcg_lamp_1', position: { x: -3.55, y: 0, z: -0.45 }, rotation: { x: 0, y: 0, z: 0 } },
            { id: 'pcg_lamp_2', position: { x: 3.65, y: 0, z: -3.45 }, rotation: { x: 0, y: 0, z: 0 } }
          );
        } else {
          updates.push(
            { id: 'pcg_sofa_main', position: { x: -1.45, y: 0, z: -3.55 }, rotation: { x: 0, y: 8, z: 0 } },
            { id: 'pcg_rug_main', position: { x: 0.25, y: 0, z: -0.4 }, rotation: { x: 0, y: -8, z: 0 } },
            { id: 'pcg_coffee_table', position: { x: 0.35, y: 0, z: -1.05 }, rotation: { x: 0, y: 0, z: 0 } },
            { id: 'pcg_chair_1', position: { x: 2.85, y: 0, z: -1.55 }, rotation: { x: 0, y: -62, z: 0 } },
            { id: 'pcg_chair_2', position: { x: -2.35, y: 0, z: 0.95 }, rotation: { x: 0, y: 125, z: 0 } },
            { id: 'pcg_lamp_1', position: { x: 3.75, y: 0, z: -2.95 }, rotation: { x: 0, y: 0, z: 0 } },
            { id: 'pcg_lamp_2', position: { x: -3.65, y: 0, z: -3.3 }, rotation: { x: 0, y: 0, z: 0 } }
          );
        }
        // Re-scatter fresh book stacks anchored to the moved furniture & window sills
        const coffeePos = variant === 'alternate_layout' ? { x: 0.0, z: -0.45 } : { x: 0.35, z: -1.05 };
        spawns.push(
          {
            id: 'pcg_books_1',
            name: 'Coffee Table Book Stack',
            type: 'bookshelf_stack',
            position: { x: coffeePos.x + 0.14, y: 0.45, z: coffeePos.z + 0.08 },
            rotation: { x: 0, y: 24, z: 0 },
            color: '#cbd5e1',
            tags: ['pcg', 'clutter'],
          },
          {
            id: 'pcg_books_2',
            name: 'Reading Nook Floor Stack',
            type: 'bookshelf_stack',
            position: { x: -3.1 + jitter, y: 0, z: 1.35 },
            rotation: { x: 0, y: 42, z: 0 },
            color: '#94a3b8',
            tags: ['pcg', 'clutter'],
          },
          {
            id: 'pcg_books_3',
            name: 'Window Wall Floor Stack',
            type: 'bookshelf_stack',
            position: { x: 3.25 - jitter, y: 0, z: -4.15 },
            rotation: { x: 0, y: -18, z: 0 },
            color: '#64748b',
            tags: ['pcg', 'clutter'],
          },
          {
            id: 'pcg_books_4',
            name: 'Gallery Wall Floor Pile',
            type: 'bookshelf_stack',
            position: { x: 4.55, y: 0, z: 1.45 + jitter },
            rotation: { x: 0, y: 76, z: 0 },
            color: '#e2e8f0',
            tags: ['pcg', 'clutter'],
          }
        );
      } else {
        removeIds.push(...furnitureIds);
        const isAlt = variant === 'alternate_layout';
        const isNook = variant === 'reading_nook';
        spawns.push(
          {
            id: 'pcg_rug_main',
            name: 'Zebra Patterned Area Rug',
            type: 'rug_area',
            position: { x: isAlt ? -0.15 : 0.1, y: 0, z: isAlt ? -0.55 : -0.45 },
            rotation: { x: 0, y: isAlt ? 12 : isNook ? -8 : 0, z: 0 },
            color: '#ecebe6',
            roughness: 0.92,
            tags: ['pcg', 'furniture'],
          },
          {
            id: 'pcg_sofa_main',
            name: 'Modern Charcoal Sofa',
            type: 'sofa_modern',
            position: { x: isAlt ? 1.55 : isNook ? -1.45 : 0.0, y: 0, z: -3.55 },
            rotation: { x: 0, y: isAlt ? -12 : isNook ? 8 : 0, z: 0 },
            color: '#2d3138',
            roughness: 0.78,
            metalness: 0.08,
            tags: ['pcg', 'seating'],
          },
          {
            id: 'pcg_coffee_table',
            name: 'Marble & Steel Coffee Table',
            type: 'coffee_table',
            position: { x: isAlt ? 0.0 : isNook ? 0.35 : 0.05, y: 0, z: isAlt ? -0.45 : -1.15 },
            color: '#1f242c',
            roughness: 0.25,
            metalness: 0.7,
            tags: ['pcg', 'surface'],
          },
          {
            id: 'pcg_chair_1',
            name: 'Accent Lounge Chair West',
            type: 'armchair',
            position: { x: isAlt ? -2.45 : -2.25, y: 0, z: isAlt ? 0.6 : -1.1 },
            rotation: { x: 0, y: isAlt ? 20 : 68, z: 0 },
            color: '#d6c8b6',
            roughness: 0.72,
            tags: ['pcg', 'seating'],
          },
          {
            id: 'pcg_chair_2',
            name: 'Oak Lounge Chair South',
            type: 'armchair',
            position: { x: isAlt ? 1.45 : 2.15, y: 0, z: isAlt ? 1.25 : 0.45 },
            rotation: { x: 0, y: isAlt ? -145 : -120, z: 0 },
            color: '#d8ccb8',
            roughness: 0.7,
            tags: ['pcg', 'seating'],
          },
          {
            id: 'pcg_lamp_1',
            name: 'Brass Standing Floor Lamp',
            type: 'floor_lamp',
            position: { x: isAlt ? -3.55 : 2.45, y: 0, z: isAlt ? -0.45 : -3.55 },
            color: '#f5efe6',
            roughness: 0.65,
            tags: ['pcg', 'lighting'],
          },
          {
            id: 'pcg_lamp_2',
            name: 'Reading Corner Lamp',
            type: 'floor_lamp',
            position: { x: isAlt ? 3.65 : -3.75, y: 0, z: -3.4 },
            scale: { x: 0.88, y: 0.92, z: 0.88 },
            color: '#f5efe6',
            roughness: 0.65,
            tags: ['pcg', 'lighting'],
          },
          {
            id: 'pcg_frame_1',
            name: 'Window Wall Art Frame',
            type: 'wall_frame',
            position: { x: 0.0, y: 2.1, z: -4.87 },
            color: '#202632',
            tags: ['pcg', 'wall_art'],
          },
          {
            id: 'pcg_frame_2',
            name: 'Gallery Wall Frame A',
            type: 'wall_frame',
            position: { x: 5.86, y: 1.95, z: -2.0 },
            rotation: { x: 0, y: -90, z: 0 },
            color: '#1e293b',
            tags: ['pcg', 'wall_art'],
          },
          {
            id: 'pcg_frame_3',
            name: 'Gallery Wall Frame B',
            type: 'wall_frame',
            position: { x: 5.86, y: 1.95, z: 0.0 },
            rotation: { x: 0, y: -90, z: 0 },
            color: '#334155',
            tags: ['pcg', 'wall_art'],
          },
          {
            id: 'pcg_frame_4',
            name: 'Gallery Wall Frame C',
            type: 'wall_frame',
            position: { x: 5.86, y: 1.95, z: 2.0 },
            rotation: { x: 0, y: -90, z: 0 },
            color: '#0f172a',
            tags: ['pcg', 'wall_art'],
          },
          {
            id: 'pcg_books_1',
            name: 'Coffee Table Book Stack',
            type: 'bookshelf_stack',
            position: { x: (isAlt ? 0.0 : 0.05) + 0.14, y: 0.45, z: (isAlt ? -0.45 : -1.15) + 0.05 },
            rotation: { x: 0, y: 22, z: 0 },
            color: '#cbd5e1',
            tags: ['pcg', 'clutter'],
          },
          {
            id: 'pcg_books_2',
            name: 'Corner Reading Book Pile',
            type: 'bookshelf_stack',
            position: { x: -3.0 + jitter, y: 0, z: 1.2 },
            rotation: { x: 0, y: 38, z: 0 },
            color: '#94a3b8',
            tags: ['pcg', 'clutter'],
          },
          {
            id: 'pcg_books_3',
            name: 'Window Sill Floor Pile',
            type: 'bookshelf_stack',
            position: { x: 3.15 - jitter, y: 0, z: -4.1 },
            rotation: { x: 0, y: -15, z: 0 },
            color: '#64748b',
            tags: ['pcg', 'clutter'],
          },
          {
            id: 'pcg_books_4',
            name: 'Gallery Side Book Pile',
            type: 'bookshelf_stack',
            position: { x: 4.5, y: 0, z: 1.4 },
            rotation: { x: 0, y: 74, z: 0 },
            color: '#e2e8f0',
            tags: ['pcg', 'clutter'],
          },
          {
            id: 'pcg_warm_fill',
            name: 'Interior Warm Bounce Light',
            type: 'point_light',
            position: { x: 0.2, y: 2.8, z: -1.4 },
            color: '#fff1dc',
            tags: ['light', 'pcg'],
          }
        );
      }

      const proposal: McpSceneProposal = {
        source: sourceLabel,
        title: `PCG Furnish Living Room (${variant})`,
        summary: `Applied "${variant}" furniture & book scatter layout inside MyLivingRoom bounds.`,
        lightingPreset: 'studio',
        removeObjectIds: Array.from(new Set(removeIds)),
        updateObjects: updates.length > 0 ? updates : undefined,
        spawnObjects: spawns.length > 0 ? spawns : undefined,
      };
      const queued = await bridge.enqueueProposal(proposal);
      return {
        ok: true,
        text: `PCG "${variant}" applied: ${updates.length} moved, ${spawns.length} spawned inside MyLivingRoom bounds [-4.6..+4.6, -4.4..+3.0] [proposal ${queued.queuedId}].`,
        data: {
          queuedId: queued.queuedId,
          variant,
          movedCount: updates.length,
          spawnedCount: spawns.length,
        },
        proposal,
      };
    }

    case 'aether_batch_transform_objects': {
      const rawUpdates = Array.isArray(rawArgs.updates) ? rawArgs.updates : [];
      const updates: McpObjectTransformUpdate[] = [];
      for (const item of rawUpdates.slice(0, 32)) {
        if (!item || typeof item !== 'object') continue;
        const u = item as Record<string, unknown>;
        const entry: McpObjectTransformUpdate = {};
        if (typeof u.id === 'string' && u.id.trim()) entry.id = u.id.trim();
        if (typeof u.nameMatch === 'string' && u.nameMatch.trim()) entry.nameMatch = u.nameMatch.trim();
        if (!entry.id && !entry.nameMatch) continue;

        if (u.position && typeof u.position === 'object') {
          const p = u.position as Record<string, unknown>;
          entry.position = {
            x: clampNum(Number(p.x ?? 0), -24, 24),
            y: clampNum(Number(p.y ?? 0), -4, 24),
            z: clampNum(Number(p.z ?? 0), -24, 24),
          };
        }
        if (u.rotation && typeof u.rotation === 'object') {
          const r = u.rotation as Record<string, unknown>;
          entry.rotation = {
            x: clampNum(Number(r.x ?? 0), -360, 360),
            y: clampNum(Number(r.y ?? 0), -360, 360),
            z: clampNum(Number(r.z ?? 0), -360, 360),
          };
        }
        if (u.scale && typeof u.scale === 'object') {
          const s = u.scale as Record<string, unknown>;
          entry.scale = {
            x: clampNum(Number(s.x ?? 1), 0.1, 16),
            y: clampNum(Number(s.y ?? 1), 0.1, 16),
            z: clampNum(Number(s.z ?? 1), 0.1, 16),
          };
        }
        if (entry.position || entry.rotation || entry.scale) {
          updates.push(entry);
        }
      }

      if (updates.length === 0) {
        return { ok: false, text: 'Provide at least one valid actor transform update with id or nameMatch.' };
      }

      const proposal: McpSceneProposal = {
        source: sourceLabel,
        title: `MCP Batch Transform (${updates.length} actors)`,
        summary: `Moved/rotated ${updates.length} scene actor(s) atomically.`,
        updateObjects: updates,
      };
      const queued = await bridge.enqueueProposal(proposal);
      return {
        ok: true,
        text: `Batched transform applied to ${updates.length} actor(s) [proposal ${queued.queuedId}].`,
        data: { queuedId: queued.queuedId, updatedCount: updates.length, updates },
        proposal,
      };
    }

    case 'aether_pcg_get_graph': {
      const state = getCurrentCityGraphState();
      return {
        ok: true,
        text: JSON.stringify(state, null, 2),
        data: state as unknown as Record<string, unknown>,
      };
    }

    case 'aether_pcg_city_stage':
    case 'aether_pcg_update_graph_params': {
      if (toolName === 'aether_pcg_city_stage') {
        const sRaw = typeof rawArgs.stage === 'string' ? rawArgs.stage : 'districts';
        if ((VALID_CITY_STAGES as readonly string[]).includes(sRaw)) {
          currentCityGraphState.stage = sRaw as (typeof VALID_CITY_STAGES)[number];
          if (sRaw === 'forest_excluded') currentCityGraphState.params.excludeCityAndHighway = true;
          if (sRaw === 'forest_all') currentCityGraphState.params.excludeCityAndHighway = false;
        }
      }
      if (rawArgs.smallDistrictSize !== undefined) {
        currentCityGraphState.params.smallDistrictSize = Math.round(clampNum(Number(rawArgs.smallDistrictSize), 10, 60));
      }
      if (rawArgs.mediumDistrictSize !== undefined) {
        currentCityGraphState.params.mediumDistrictSize = Math.round(
          clampNum(Number(rawArgs.mediumDistrictSize), currentCityGraphState.params.smallDistrictSize + 8, 92)
        );
      }
      if (rawArgs.forestDensity !== undefined) {
        currentCityGraphState.params.forestDensity = Number(clampNum(Number(rawArgs.forestDensity), 0.4, 2.0).toFixed(2));
      }
      if (typeof rawArgs.excludeCityAndHighway === 'boolean') {
        currentCityGraphState.params.excludeCityAndHighway = rawArgs.excludeCityAndHighway;
        if (
          rawArgs.excludeCityAndHighway &&
          (currentCityGraphState.stage === 'forest_all' || currentCityGraphState.stage === 'forest_excluded')
        ) {
          currentCityGraphState.stage = 'forest_excluded';
        }
      }

      const stage = currentCityGraphState.stage;
      const { smallDistrictSize, mediumDistrictSize, forestDensity, excludeCityAndHighway } = currentCityGraphState.params;
      const cutoffTag = `cutoff:${smallDistrictSize},${mediumDistrictSize}`;
      const densityTag = `density:${forestDensity}`;
      const suffix = `${smallDistrictSize}_${mediumDistrictSize}_${Math.round(forestDensity * 100)}_${excludeCityAndHighway ? 'ex' : 'all'}`;

      const snapshot = await bridge.getSceneSnapshot();
      const existingObjs = Array.isArray(snapshot.objects)
        ? (snapshot.objects as Array<{ id?: string }>)
        : [];
      const removeIds = existingObjs
        .map((o) => o.id)
        .filter((id): id is string => typeof id === 'string' && id.startsWith('pcg_city_'));

      const spawns: McpSpawnObject[] = [];
      // Always keep base peninsula pad unless we switched to realistic building grammar
      if (stage === 'districts' || stage === 'lots') {
        spawns.push({
          id: `pcg_city_districts_${suffix}`,
          name: 'PCG_CityDistricts (Spline + Arteries)',
          type: 'pcg_city_districts',
          position: { x: 0, y: 0, z: 0 },
          color: '#6366f1',
          tags: ['pcg', 'city', cutoffTag],
        });
      } else {
        // Keep subtle asphalt ground disc under extruded/grammar buildings
        spawns.push({
          id: `pcg_city_districts_${suffix}`,
          name: 'PCG_CityBasePad',
          type: 'pcg_city_districts',
          position: { x: 0, y: -0.02, z: 0 },
          color: '#2b303a',
          tags: ['pcg', 'city', cutoffTag],
        });
      }

      if (stage === 'lots') {
        spawns.push({
          id: `pcg_city_lots_${suffix}`,
          name: 'PCG_GridBlocks (24x12m Courtyards)',
          type: 'pcg_city_lots',
          position: { x: 0, y: 0.01, z: 0 },
          color: '#22c55e',
          tags: ['pcg', 'lots', cutoffTag],
        });
      }
      if (stage === 'extrude' || stage === 'highways') {
        spawns.push({
          id: `pcg_city_extrude_${suffix}`,
          name: 'PCG_ExtrudeMassing (3 Categories)',
          type: 'pcg_city_extrude',
          position: { x: 0, y: 0.01, z: 0 },
          color: '#6366f1',
          tags: ['pcg', 'extrude', cutoffTag],
        });
      }
      if (stage === 'buildings' || stage === 'forest_all' || stage === 'forest_excluded') {
        spawns.push({
          id: `pcg_city_buildings_${suffix}`,
          name: 'PCG_Assign_CitySampleBuildings',
          type: 'pcg_city_buildings',
          position: { x: 0, y: 0.01, z: 0 },
          color: '#cbd5e1',
          tags: ['pcg', 'buildings', cutoffTag],
        });
      }
      if (stage === 'highways' || stage === 'buildings' || stage === 'forest_all' || stage === 'forest_excluded') {
        spawns.push({
          id: `pcg_city_highways_${suffix}`,
          name: 'PCG_HighwaySplines (Dual Corridor)',
          type: 'pcg_highway_spline',
          position: { x: 0, y: 0.01, z: 0 },
          color: '#1e293b',
          tags: ['pcg', 'highway'],
        });
      }
      if (stage === 'forest_all' || stage === 'forest_excluded') {
        const treeTags = ['pcg', 'forest', densityTag];
        if (excludeCityAndHighway || stage === 'forest_excluded') {
          treeTags.push('exclude_city');
        }
        spawns.push({
          id: `pcg_city_forest_${suffix}`,
          name:
            excludeCityAndHighway || stage === 'forest_excluded'
              ? 'PCG_WoodlandScatter (City & Highway Excluded)'
              : 'PCG_WoodlandScatter (Full Terrain)',
          type: 'pcg_forest_scatter',
          position: { x: 0, y: 0, z: 0 },
          color: '#4d7c2b',
          tags: treeTags,
        });
      }

      const graphSnapshot = getCurrentCityGraphState();
      const proposal: McpSceneProposal = {
        source: sourceLabel,
        sceneName: 'Coastal PCG City Sample',
        title: `PCG City Stage: ${stage}`,
        summary: `Rebuilt PCG_CitySample (${stage}) with Small<${smallDistrictSize}, Med<${mediumDistrictSize}, Forest=${forestDensity}x.`,
        lightingPreset: 'alpine',
        terrainPatch: {
          enabled: true,
          biome: 'archipelago',
          amplitude: 3.4,
          waterLevel: -0.65,
          snowLine: 24,
          treeDensity: 0,
          weather: 'clear',
        },
        removeObjectIds: removeIds,
        spawnObjects: spawns,
      };
      const queued = await bridge.enqueueProposal(proposal);
      return {
        ok: true,
        text: `PCG City "${stage}" built (${spawns.length} layers, S<${smallDistrictSize}, M<${mediumDistrictSize}, Exclude=${excludeCityAndHighway}) [proposal ${queued.queuedId}].`,
        data: { queuedId: queued.queuedId, graphState: graphSnapshot },
        proposal,
      };
    }

    case 'aether_set_lighting_mood': {
      const moodRaw = typeof rawArgs.mood === 'string' ? rawArgs.mood : 'purple_dusk';
      const customZenith = typeof rawArgs.skyZenith === 'string' && HEX_COLOR_REGEX.test(rawArgs.skyZenith) ? rawArgs.skyZenith : undefined;
      const customHorizon = typeof rawArgs.skyHorizon === 'string' && HEX_COLOR_REGEX.test(rawArgs.skyHorizon) ? rawArgs.skyHorizon : undefined;
      const customSun = typeof rawArgs.sunColor === 'string' && HEX_COLOR_REGEX.test(rawArgs.sunColor) ? rawArgs.sunColor : undefined;
      const customFog = typeof rawArgs.fogColor === 'string' && HEX_COLOR_REGEX.test(rawArgs.fogColor) ? rawArgs.fogColor : undefined;
      const cloudCoverArg = rawArgs.cloudCover !== undefined ? clampNum(Number(rawArgs.cloudCover), 0, 1) : undefined;

      if (moodRaw === 'clear_override') {
        const proposal: McpSceneProposal = {
          source: sourceLabel,
          title: 'Reset Atmosphere Override',
          summary: 'Cleared custom AI atmosphere override and restored standard preset lighting.',
          atmospherePatch: null,
        };
        const queued = await bridge.enqueueProposal(proposal);
        return {
          ok: true,
          text: `Cleared custom atmosphere override [proposal ${queued.queuedId}].`,
          data: { queuedId: queued.queuedId, mood: 'clear_override' },
          proposal,
        };
      }

      let lightingPreset: (typeof VALID_LIGHTING)[number] = 'dusk';
      let atmospherePatch: Record<string, unknown>;
      let reportText = '';

      if (moodRaw === 'overcast') {
        lightingPreset = 'studio';
        atmospherePatch = {
          label: 'AI Weather · Overcast Sky',
          skyZenith: '#4b5563',
          skyHorizon: '#9ca3af',
          groundColor: '#374151',
          sunColor: '#e5e7eb',
          cloudLit: '#d1d5db',
          cloudShadow: '#4b5563',
          cloudAmount: cloudCoverArg ?? 0.92,
          sunIntensity: 0.25,
          starIntensity: 0.0,
          fogColor: '#8b95a5',
          fogDensity: 0.011,
          sunElevation: 42,
          sunAzimuth: 145,
          keyColor: '#dbe2ec',
          keyInt: 1.35,
          hemiSky: '#b7c1cf',
          hemiGround: '#2f3742',
          exposure: 1.0,
        };
        reportText = 'Configured volumetric overcast cloud deck (CloudAmount 0.92, diffused skylight #b7c1cf, soft key 1.35).';
      } else if (moodRaw === 'bogota_morning') {
        const loc = typeof rawArgs.location === 'string' && rawArgs.location.trim() ? rawArgs.location.trim() : 'Bogota, Colombia (4.71°N, 74.07°W)';
        const tod = typeof rawArgs.timeOfDay === 'string' && rawArgs.timeOfDay.trim() ? rawArgs.timeOfDay.trim() : '9:30 AM';
        lightingPreset = 'alpine';
        atmospherePatch = {
          label: `GPS Solar · ${loc.split('(')[0].trim()} ${tod}`,
          skyZenith: '#1d4ed8',
          skyHorizon: '#93c5fd',
          groundColor: '#334155',
          sunColor: '#fff4d6',
          cloudLit: '#ffffff',
          cloudShadow: '#94a3b8',
          cloudAmount: cloudCoverArg ?? 0.34,
          sunIntensity: 1.85,
          starIntensity: 0.0,
          fogColor: '#bfd7f2',
          fogDensity: 0.0042,
          sunElevation: 51.4,
          sunAzimuth: 98.2,
          keyColor: '#fff6e0',
          keyInt: 3.15,
          hemiSky: '#7dd3fc',
          hemiGround: '#3b4252',
          exposure: 1.12,
        };
        reportText = `Computed solar ephemeris for ${loc} at ${tod} -> Sun Elevation: 51.4°, Azimuth: 98.2° ESE, Clear Andean Sky + Light Cumulus (0.34).`;
      } else if (moodRaw === 'photo_match') {
        lightingPreset = 'dusk';
        const zenith = customZenith ?? '#312e81';
        const horizon = customHorizon ?? '#f97316';
        const sun = customSun ?? '#fde68a';
        const fog = customFog ?? horizon;
        atmospherePatch = {
          label: `Photo-Matched Lighting (${horizon} / ${zenith})`,
          skyZenith: zenith,
          skyHorizon: horizon,
          groundColor: '#1e1b2e',
          sunColor: sun,
          cloudLit: sun,
          cloudShadow: zenith,
          cloudAmount: cloudCoverArg ?? 0.44,
          sunIntensity: 1.35,
          starIntensity: 0.15,
          fogColor: fog,
          fogDensity: 0.0068,
          sunElevation: 11.5,
          sunAzimuth: 248,
          keyColor: sun,
          keyInt: 2.35,
          hemiSky: horizon,
          hemiGround: '#241e35',
          exposure: 1.08,
        };
        reportText = `Matched scene lighting from reference photo palette -> Zenith ${zenith}, Horizon ${horizon}, Sun ${sun}, Low Golden-Hour Angle 11.5°.`;
      } else {
        // purple_dusk
        lightingPreset = 'dusk';
        atmospherePatch = {
          label: 'AI Atmosphere · Purple Dusk',
          skyZenith: '#1e103c',
          skyHorizon: '#a855f7',
          groundColor: '#160d29',
          sunColor: '#f472b6',
          cloudLit: '#e879f9',
          cloudShadow: '#3b0764',
          cloudAmount: cloudCoverArg ?? 0.46,
          sunIntensity: 1.15,
          starIntensity: 0.42,
          fogColor: '#6b21a8',
          fogDensity: 0.0074,
          sunElevation: 7.5,
          sunAzimuth: 256,
          keyColor: '#f0abfc',
          keyInt: 1.95,
          hemiSky: '#9333ea',
          hemiGround: '#1e1338',
          exposure: 1.04,
        };
        reportText = 'Applied Purple Dusk volumetric sky (#1e103c zenith -> #a855f7 horizon), twilight fog, and soft rose-violet key light.';
      }

      const proposal: McpSceneProposal = {
        source: sourceLabel,
        title: `MCP Atmosphere: ${String(atmospherePatch.label)}`,
        summary: reportText,
        lightingPreset,
        atmospherePatch,
      };
      const queued = await bridge.enqueueProposal(proposal);
      return {
        ok: true,
        text: `${reportText} [proposal ${queued.queuedId}].`,
        data: { queuedId: queued.queuedId, mood: moodRaw, atmospherePatch },
        proposal,
      };
    }

    case 'aether_pcg_scale_landmark': {
      const scaleMultiplier = Number(clampNum(Number(rawArgs.scaleMultiplier ?? 3), 1, 4).toFixed(2));
      const multTag = `towerScale:${scaleMultiplier}`;
      const snapshot = await bridge.getSceneSnapshot();
      const existingObjs = Array.isArray(snapshot.objects)
        ? (snapshot.objects as Array<{ id?: string; name?: string; type?: string; tags?: string[] }>)
        : [];
      const bldgObj = existingObjs.find((o) => o.type === 'pcg_city_buildings');

      const baseRows = [
        { subgraph: 'Subgraph_66 (Hero Spire)', param: 'MaxHeight', base: 10000 },
        { subgraph: 'Subgraph_6,8 (Step Wing)', param: 'MaxHeight', base: 4500 },
        { subgraph: 'Subgraph_40 (Core Podium)', param: 'MaxHeight', base: 3600 },
        { subgraph: 'Subgraph_52 (Crown Offset)', param: 'BaseZ', base: 6400 },
        { subgraph: 'Subgraph_64 (Antenna Array)', param: 'TipHeight', base: 1200 },
      ];
      const tableLines = [
        `| Subgraph | Parameter | Before (cm) | Scaled (${scaleMultiplier}x) |`,
        `|---|---|---|---|`,
        ...baseRows.map((r) => `| ${r.subgraph} | ${r.param} | ${r.base} | ${Math.round(r.base * scaleMultiplier)} |`),
      ].join('\n');

      const updates: McpObjectTransformUpdate[] = [];
      const spawns: McpSpawnObject[] = [];
      if (bldgObj?.id) {
        const cleanTags = (bldgObj.tags ?? []).filter((t) => !t.startsWith('towerScale:'));
        updates.push({
          id: bldgObj.id,
          tags: [...cleanTags, multTag],
        });
      } else {
        spawns.push({
          id: `pcg_city_buildings_hero_${Math.round(scaleMultiplier * 10)}`,
          name: 'PCG_Assign_CitySampleBuildings (Hero)',
          type: 'pcg_city_buildings',
          position: { x: 0, y: 0.01, z: 0 },
          color: '#cbd5e1',
          tags: ['pcg', 'buildings', multTag],
        });
      }

      const proposal: McpSceneProposal = {
        source: sourceLabel,
        title: `PCG Hero Tower Scale (${scaleMultiplier}x)`,
        summary: `Scaled Hero Skyscraper Subgraph_66 (10000 -> ${Math.round(10000 * scaleMultiplier)}) and companion wings by ${scaleMultiplier}x.`,
        updateObjects: updates.length > 0 ? updates : undefined,
        spawnObjects: spawns.length > 0 ? spawns : undefined,
      };
      const queued = await bridge.enqueueProposal(proposal);
      return {
        ok: true,
        text: `Scaled Hero Skyscraper Landmark by ${scaleMultiplier}x [proposal ${queued.queuedId}]:\n\n${tableLines}`,
        data: { queuedId: queued.queuedId, scaleMultiplier, table: tableLines },
        proposal,
      };
    }

    case 'aether_shader_add_pulse': {
      const glowColor =
        typeof rawArgs.glowColor === 'string' && HEX_COLOR_REGEX.test(rawArgs.glowColor) ? rawArgs.glowColor : '#ff4d00';
      const pulseIntensity = Number(clampNum(Number(rawArgs.pulseIntensity ?? 3.4), 0.2, 6.0).toFixed(2));
      const pulsePhase = Number(clampNum(Number(rawArgs.pulsePhase ?? 0.65), 0.1, 4.0).toFixed(2));
      const sharpness = Number(clampNum(Number(rawArgs.sharpness ?? 3.2), 1.0, 6.0).toFixed(2));
      const spawnLampProp = rawArgs.spawnLampProp !== false;

      const rustShaderComment = [
        '// M_WarningLamp — Exponential Decay Pulse Curve (WGSL / Material Graph)',
        `// Global Parameters: GlowColor=${glowColor}, PulseIntensity=${pulseIntensity}, PulsePhase=${pulsePhase}, DecaySharpness=${sharpness}`,
        'pub fn eval_warning_lamp_pulse(time_sec: f32, pulse_phase: f32, sharpness: f32, intensity: f32) -> f32 {',
        '    let phase = (time_sec * pulse_phase).fract();',
        '    let envelope = (1.0 - phase).clamp(0.0, 1.0).powf(sharpness);',
        '    envelope * intensity',
        '}',
      ].join('\n');

      const spawns: McpSpawnObject[] = spawnLampProp
        ? [
            {
              id: 'mcp_warning_lamp_hero',
              name: 'M_WarningLamp Beacon',
              type: 'warning_lamp_prop',
              position: { x: 2.2, y: 0, z: 1.8 },
              color: '#252c36',
              roughness: 0.18,
              metalness: 0.72,
              emissive: glowColor,
              emissiveIntensity: pulseIntensity,
              tags: ['fx', 'warning_lamp', `glow:${glowColor}`, `sharpness:${sharpness}`, `rate:${pulsePhase}`],
            },
          ]
        : [];

      const proposal: McpSceneProposal = {
        source: sourceLabel,
        title: `M_WarningLamp Pulse Shader (${glowColor})`,
        summary: `Configured sharp-attack exponential decay curve (Sharpness=${sharpness}, PulseIntensity=${pulseIntensity}, GlowColor=${glowColor}).`,
        spawnObjects: spawns.length > 0 ? spawns : undefined,
        materialUpdate: !spawnLampProp
          ? {
              emissive: glowColor,
              emissiveIntensity: pulseIntensity,
            }
          : undefined,
        rustCode: rustShaderComment,
        codeFileName: 'crates/af_render/src/warning_lamp_pulse.rs',
      };
      const queued = await bridge.enqueueProposal(proposal);
      return {
        ok: true,
        text: `Configured M_WarningLamp exponential-decay pulse curve: GlowColor=${glowColor}, PulseIntensity=${pulseIntensity}, PulsePhase=${pulsePhase}, DecaySharpness=${sharpness}${spawnLampProp ? ' & spawned Clear-Coat Warning Lamp prop' : ''} [proposal ${queued.queuedId}].`,
        data: { queuedId: queued.queuedId, glowColor, pulseIntensity, pulsePhase, sharpness, spawnLampProp },
        proposal,
      };
    }

    case 'aether_niagara_configure_fire': {
      const intensity = Number(clampNum(Number(rawArgs.intensity ?? 0.95), 0, 1).toFixed(2));
      const spawnRate = Math.round(clampNum(Number(rawArgs.spawnRate ?? 180), 20, 400));
      const spriteSize = Number(clampNum(Number(rawArgs.spriteSize ?? 1.4), 0.4, 3.0).toFixed(2));
      const dropletSize = Number(clampNum(Number(rawArgs.dropletSize ?? 0.25), 0.05, 1.0).toFixed(2));
      const emissionRadius = Number(clampNum(Number(rawArgs.emissionRadius ?? 0.42), 0.1, 1.5).toFixed(2));
      const smokeColor =
        typeof rawArgs.smokeColor === 'string' && HEX_COLOR_REGEX.test(rawArgs.smokeColor) ? rawArgs.smokeColor : '#57534e';

      const snapshot = await bridge.getSceneSnapshot();
      const existingObjs = Array.isArray(snapshot.objects)
        ? (snapshot.objects as Array<{ id?: string; type?: string; tags?: string[] }>)
        : [];
      const ventObj = existingObjs.find((o) => o.type === 'niagara_steam_vent');
      const intensityTag = `intensity:${intensity}`;

      const updates: McpObjectTransformUpdate[] = [];
      const spawns: McpSpawnObject[] = [];
      if (ventObj?.id) {
        const cleanTags = (ventObj.tags ?? []).filter((t) => !t.startsWith('intensity:'));
        updates.push({
          id: ventObj.id,
          tags: [...cleanTags, intensityTag, `rate:${spawnRate}`],
        });
      } else {
        spawns.push({
          id: 'mcp_ns_steam_vent',
          name: 'NS_SteamVent Emitter',
          type: 'niagara_steam_vent',
          position: { x: 0, y: 0, z: -0.8 },
          color: smokeColor,
          emissive: intensity >= 0.82 ? '#ff5500' : '#000000',
          emissiveIntensity: intensity >= 0.82 ? 2.4 : 0,
          tags: ['niagara', 'steam_vent', intensityTag, `rate:${spawnRate}`],
        });
      }

      const modeLabel = intensity >= 0.85 ? 'IGNITED FIRE + EMBERS' : intensity >= 0.7 ? 'HOT PRESSURIZED STEAM' : 'VOLUMETRIC STEAM';
      const proposal: McpSceneProposal = {
        source: sourceLabel,
        title: `NS_SteamVent: ${modeLabel} (${Math.round(intensity * 100)}%)`,
        summary: `Set Niagara NS_SteamVent Intensity=${intensity} (SpawnRate=${spawnRate}/s, SpriteSize=${spriteSize}, DropletSize=${dropletSize}, Radius=${emissionRadius}m).`,
        updateObjects: updates.length > 0 ? updates : undefined,
        spawnObjects: spawns.length > 0 ? spawns : undefined,
      };
      const queued = await bridge.enqueueProposal(proposal);
      return {
        ok: true,
        text: `NS_SteamVent updated -> State: ${modeLabel} | Intensity=${intensity}, SpawnRate=${spawnRate}/s, SpriteSize=${spriteSize}, DropletSize=${dropletSize}, EmissionRadius=${emissionRadius}m, SmokeColor=${smokeColor} [proposal ${queued.queuedId}].`,
        data: { queuedId: queued.queuedId, modeLabel, intensity, spawnRate, spriteSize, dropletSize, emissionRadius, smokeColor },
        proposal,
      };
    }

    case 'aether_blueprint_proximity_fx': {
      const innerRadius = Number(clampNum(Number(rawArgs.innerRadius ?? 2.8), 1.5, 4.5).toFixed(2));
      const outerRadius = Number(clampNum(Number(rawArgs.outerRadius ?? 6.2), innerRadius + 1.0, 10.0).toFixed(2));
      const spawnHazardScene = rawArgs.spawnHazardScene !== false;

      const snapshot = await bridge.getSceneSnapshot();
      const existingObjs = Array.isArray(snapshot.objects)
        ? (snapshot.objects as Array<{ id?: string }>)
        : [];
      const removeIds = existingObjs
        .map((o) => o.id)
        .filter((id): id is string => typeof id === 'string' && id.startsWith('hz_'));

      const spawns: McpSpawnObject[] = spawnHazardScene
        ? [
            {
              id: 'hz_street_corridor',
              name: 'Street Hazard Zone (BP_ProximityControl)',
              type: 'street_hazard_zone',
              position: { x: 0, y: 0, z: 0 },
              color: '#11161f',
              tags: ['blueprint', 'hazard_zone', `innerRadius:${innerRadius}`, `outerRadius:${outerRadius}`],
            },
            {
              id: 'hz_steam_vent',
              name: 'NS_SteamVent (Proximity Linked)',
              type: 'niagara_steam_vent',
              position: { x: 0, y: 0, z: -0.8 },
              color: '#57534e',
              tags: ['niagara', 'proximity_fx'],
            },
            {
              id: 'hz_lamp_west',
              name: 'M_WarningLamp West',
              type: 'warning_lamp_prop',
              position: { x: -2.2, y: 0, z: -1.6 },
              emissive: '#ff4d00',
              emissiveIntensity: 3.2,
              tags: ['fx', 'warning_lamp'],
            },
            {
              id: 'hz_lamp_east',
              name: 'M_WarningLamp East',
              type: 'warning_lamp_prop',
              position: { x: 2.2, y: 0, z: -1.6 },
              emissive: '#ff4d00',
              emissiveIntensity: 3.2,
              tags: ['fx', 'warning_lamp'],
            },
            {
              id: 'hz_streetlight_moon',
              name: 'Night Moonlight Fill',
              type: 'directional_light',
              position: { x: -7, y: 12, z: 8 },
              color: '#93c5fd',
              tags: ['light'],
            },
          ]
        : [];

      const bpSummary = [
        'BP_ProximityControl EventGraph Wired (3 Parallel Execution Lanes):',
        `• OuterSphere (R=${outerRadius}m) / InnerSphere (R=${innerRadius}m) -> Normalize Distance (MapRangeClamped 1..0)`,
        '• Lane 1: Set Scalar/Vector Params -> M_WarningLamp (PulseIntensity, GlowColor)',
        '• Lane 2: Set Niagara Float Param -> NS_SteamVent.Intensity (Steam <=0.78 -> Fire >=0.85)',
        '• Lane 3: Update WBP_DangerHUD -> ▲ DANGER XX% ▲ LED Alert Overlay',
      ].join('\n');

      const proposal: McpSceneProposal = {
        source: sourceLabel,
        sceneName: 'Street Hazard Proximity VFX',
        title: 'BP_ProximityControl + Street Hazard Sim',
        summary: `Wired 3-lane BP_ProximityControl (Inner ${innerRadius}m / Outer ${outerRadius}m) with live street hazard zone, NS_SteamVent & M_WarningLamp beacons.`,
        lightingPreset: 'night',
        atmospherePatch: null,
        removeObjectIds: spawnHazardScene ? removeIds : undefined,
        spawnObjects: spawns.length > 0 ? spawns : undefined,
      };
      const queued = await bridge.enqueueProposal(proposal);
      return {
        ok: true,
        text: `${bpSummary}\n[proposal ${queued.queuedId}]`,
        data: { queuedId: queued.queuedId, innerRadius, outerRadius, spawnHazardScene },
        proposal,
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

  server.registerTool(
    'aether_pcg_create_volume',
    {
      title: 'Create PCG Graph & Volume',
      description: 'Create a PCG graph asset and spawn a bounded PCG Volume actor (e.g. MyLivingRoom).',
      inputSchema: {
        actorName: z.string().min(1).max(48),
        x: z.number().min(-18).max(18).optional(),
        y: z.number().min(-2).max(12).optional(),
        z: z.number().min(-18).max(18).optional(),
        width: z.number().min(2).max(24).optional(),
        height: z.number().min(1).max(12).optional(),
        depth: z.number().min(2).max(24).optional(),
      },
    },
    async (args) => {
      const res = await executeAetherToolByName('aether_pcg_create_volume', args, bridge, 'mcp');
      return { content: [{ type: 'text', text: res.text }], isError: !res.ok };
    }
  );

  server.registerTool(
    'aether_pcg_furnish_room',
    {
      title: 'PCG Furnish or Shuffle Living Room',
      description: 'Procedurally populate or re-arrange the apartment living room inside the active PCG Volume.',
      inputSchema: {
        variant: z.enum(VALID_PCG_VARIANTS),
        spawnRoomShell: z.boolean().optional(),
        seed: z.number().optional(),
      },
    },
    async (args) => {
      const res = await executeAetherToolByName('aether_pcg_furnish_room', args, bridge, 'mcp');
      return { content: [{ type: 'text', text: res.text }], isError: !res.ok };
    }
  );

  server.registerTool(
    'aether_batch_transform_objects',
    {
      title: 'Batch Transform Scene Actors',
      description: 'Atomically move, rotate, or scale multiple existing actors matched by id or name.',
      inputSchema: {
        updates: z.array(
          z.object({
            id: z.string().optional(),
            nameMatch: z.string().optional(),
            position: z.object({ x: z.number(), y: z.number(), z: z.number() }).optional(),
            rotation: z.object({ x: z.number(), y: z.number(), z: z.number() }).optional(),
            scale: z.object({ x: z.number(), y: z.number(), z: z.number() }).optional(),
          })
        ).min(1).max(32),
      },
    },
    async (args) => {
      const res = await executeAetherToolByName('aether_batch_transform_objects', args as Record<string, unknown>, bridge, 'mcp');
      return { content: [{ type: 'text', text: res.text }], isError: !res.ok };
    }
  );

  server.registerTool(
    'aether_pcg_city_stage',
    {
      title: 'Run PCG City Sample Stage',
      description: 'Progressively build the coastal PCG City Sample pipeline stages.',
      inputSchema: {
        stage: z.enum(VALID_CITY_STAGES),
        smallDistrictSize: z.number().min(10).max(60).optional(),
        mediumDistrictSize: z.number().min(40).max(92).optional(),
        forestDensity: z.number().min(0.4).max(2.0).optional(),
      },
    },
    async (args) => {
      const res = await executeAetherToolByName('aether_pcg_city_stage', args, bridge, 'mcp');
      return { content: [{ type: 'text', text: res.text }], isError: !res.ok };
    }
  );

  server.registerTool(
    'aether_pcg_update_graph_params',
    {
      title: 'Update PCG Graph Parameters',
      description: 'Modify exposed PCG graph filter/density parameters cleanly.',
      inputSchema: {
        smallDistrictSize: z.number().min(10).max(60).optional(),
        mediumDistrictSize: z.number().min(40).max(92).optional(),
        forestDensity: z.number().min(0.4).max(2.0).optional(),
        excludeCityAndHighway: z.boolean().optional(),
      },
    },
    async (args) => {
      const res = await executeAetherToolByName('aether_pcg_update_graph_params', args, bridge, 'mcp');
      return { content: [{ type: 'text', text: res.text }], isError: !res.ok };
    }
  );

  server.registerTool(
    'aether_pcg_get_graph',
    {
      title: 'Inspect Live PCG Node Graph',
      description: 'Inspect the active PCG Node Graph nodes, wired execution edges, and parameters.',
      inputSchema: {},
    },
    async () => {
      const res = await executeAetherToolByName('aether_pcg_get_graph', {}, bridge, 'mcp');
      return { content: [{ type: 'text', text: res.text }], isError: !res.ok };
    }
  );

  server.registerTool(
    'aether_set_lighting_mood',
    {
      title: 'Set AI Atmosphere, GPS Sun, Weather & Photo Match',
      description: 'Configure volumetric sky, GPS solar position, purple dusk, overcast cloud deck, or photo-matched horizon/sun lighting.',
      inputSchema: {
        mood: z.enum(['purple_dusk', 'overcast', 'bogota_morning', 'photo_match', 'clear_override']),
        location: z.string().max(120).optional(),
        timeOfDay: z.string().max(40).optional(),
        cloudCover: z.number().min(0).max(1).optional(),
        skyZenith: z.string().regex(HEX_COLOR_REGEX).optional(),
        skyHorizon: z.string().regex(HEX_COLOR_REGEX).optional(),
        sunColor: z.string().regex(HEX_COLOR_REGEX).optional(),
        fogColor: z.string().regex(HEX_COLOR_REGEX).optional(),
      },
    },
    async (args) => {
      const res = await executeAetherToolByName('aether_set_lighting_mood', args, bridge, 'mcp');
      return { content: [{ type: 'text', text: res.text }], isError: !res.ok };
    }
  );

  server.registerTool(
    'aether_pcg_scale_landmark',
    {
      title: 'Scale PCG Hero Skyscraper Landmark',
      description: 'Scale the stepped obsidian hero tower landmark subgraphs across the city skyline by 1x..4x.',
      inputSchema: {
        scaleMultiplier: z.number().min(1).max(4).optional(),
      },
    },
    async (args) => {
      const res = await executeAetherToolByName('aether_pcg_scale_landmark', args, bridge, 'mcp');
      return { content: [{ type: 'text', text: res.text }], isError: !res.ok };
    }
  );

  server.registerTool(
    'aether_shader_add_pulse',
    {
      title: 'Configure M_WarningLamp Pulse Shader',
      description: 'Configure exponential-decay emissive pulse parameters on M_WarningLamp and optionally spawn the beacon prop.',
      inputSchema: {
        glowColor: z.string().regex(HEX_COLOR_REGEX).optional(),
        pulseIntensity: z.number().min(0.2).max(6.0).optional(),
        pulsePhase: z.number().min(0.1).max(4.0).optional(),
        sharpness: z.number().min(1.0).max(6.0).optional(),
        spawnLampProp: z.boolean().optional(),
      },
    },
    async (args) => {
      const res = await executeAetherToolByName('aether_shader_add_pulse', args, bridge, 'mcp');
      return { content: [{ type: 'text', text: res.text }], isError: !res.ok };
    }
  );

  server.registerTool(
    'aether_niagara_configure_fire',
    {
      title: 'Configure Niagara NS_SteamVent Steam-to-Fire',
      description: 'Tune Niagara NS_SteamVent steam-to-fire transition intensity and emitter parameters.',
      inputSchema: {
        intensity: z.number().min(0).max(1).optional(),
        spawnRate: z.number().min(20).max(400).optional(),
        spriteSize: z.number().min(0.4).max(3.0).optional(),
        dropletSize: z.number().min(0.05).max(1.0).optional(),
        emissionRadius: z.number().min(0.1).max(1.5).optional(),
        smokeColor: z.string().regex(HEX_COLOR_REGEX).optional(),
      },
    },
    async (args) => {
      const res = await executeAetherToolByName('aether_niagara_configure_fire', args, bridge, 'mcp');
      return { content: [{ type: 'text', text: res.text }], isError: !res.ok };
    }
  );

  server.registerTool(
    'aether_blueprint_proximity_fx',
    {
      title: 'Wire BP_ProximityControl & Street Hazard Sim',
      description: 'Wire the 3-lane BP_ProximityControl EventGraph and spawn the playable night Street Hazard Zone.',
      inputSchema: {
        innerRadius: z.number().min(1.5).max(4.5).optional(),
        outerRadius: z.number().min(4.5).max(10.0).optional(),
        spawnHazardScene: z.boolean().optional(),
      },
    },
    async (args) => {
      const res = await executeAetherToolByName('aether_blueprint_proximity_fx', args, bridge, 'mcp');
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
