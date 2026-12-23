export type WorkspaceTab =
  | 'dashboard'
  | 'scene'
  | 'world'
  | 'shaders'
  | 'blueprints'
  | 'audio'
  | 'ui'
  | 'ai'
  | 'plugins'
  | 'code'
  | 'qa'
  | 'publish';

export type ViewportMode = '3d' | '2d';
export type TransformMode = 'select' | 'translate' | 'rotate' | 'scale';
export type TransformSpace = 'world' | 'local';
export type QualityPreset = 'low' | 'balanced' | 'high' | 'cinematic';
export type LightingPreset = 'reactor' | 'alpine' | 'studio' | 'dusk' | 'night';

export type PrimitiveType =
  | 'reactor_core'
  | 'scout_mech'
  | 'cryo_tower'
  | 'platform'
  | 'pillar'
  | 'crate'
  | 'crystal'
  | 'pine_tree'
  | 'cube'
  | 'sphere'
  | 'cylinder'
  | 'torus'
  | 'cone'
  | 'plane'
  | 'point_light'
  | 'directional_light'
  | 'spot_light'
  | 'arch_room'
  | 'sofa_modern'
  | 'armchair'
  | 'coffee_table'
  | 'floor_lamp'
  | 'bookshelf_stack'
  | 'rug_area'
  | 'wall_frame'
  | 'pcg_volume'
  | 'pcg_city_districts'
  | 'pcg_city_lots'
  | 'pcg_city_extrude'
  | 'pcg_city_buildings'
  | 'pcg_highway_spline'
  | 'pcg_forest_scatter'
  | 'warning_lamp_prop'
  | 'niagara_steam_vent'
  | 'street_hazard_zone'
  | 'imported_model';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface MaterialConfig {
  color: string;
  roughness: number;
  metalness: number;
  emissive: string;
  emissiveIntensity: number;
  clearcoat: number;
  opacity: number;
  wireframe: boolean;
  shaderId?: string;
}

export interface LightConfig {
  color: string;
  intensity: number;
  distance: number;
  castShadow: boolean;
}

export interface PhysicsConfig {
  enabled: boolean;
  bodyType: 'static' | 'dynamic';
  mass: number;
  restitution: number;
}

export interface Keyframe {
  time: number;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
}

export interface SceneObjectData {
  id: string;
  name: string;
  type: PrimitiveType;
  parentId: string | null;
  visible: boolean;
  locked: boolean;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  material: MaterialConfig;
  light?: LightConfig;
  physics: PhysicsConfig;
  keyframes?: Keyframe[];
  modelUrl?: string;
  modelFormat?: 'gltf' | 'glb' | 'obj';
  tags: string[];
}

export type BiomePreset = 'alpine' | 'canyon' | 'tundra' | 'archipelago';
export type WeatherMode = 'clear' | 'mist' | 'snow';

export interface TerrainConfig {
  enabled: boolean;
  biome: BiomePreset;
  seed: number;
  size: number;
  segments: number;
  amplitude: number;
  frequency: number;
  octaves: number;
  erosionPasses: number;
  waterLevel: number;
  snowLine: number;
  rockSlope: number;
  treeDensity: number;
  sunElevation: number;
  sunAzimuth: number;
  weather: WeatherMode;
}

export interface SceneBookmark {
  id: string;
  name: string;
  lightingPreset: LightingPreset;
  showGrid: boolean;
}

export interface AtmosphereOverride {
  label?: string;
  skyZenith?: string;
  skyHorizon?: string;
  groundColor?: string;
  sunColor?: string;
  cloudLit?: string;
  cloudShadow?: string;
  cloudAmount?: number;
  sunIntensity?: number;
  starIntensity?: number;
  fogColor?: string;
  fogDensity?: number;
  sunElevation?: number;
  sunAzimuth?: number;
  keyColor?: string;
  keyInt?: number;
  hemiSky?: string;
  hemiGround?: string;
  exposure?: number;
}

export interface EngineSceneData {
  version: string;
  name: string;
  lightingPreset: LightingPreset;
  atmosphereOverride?: AtmosphereOverride | null;
  showGrid: boolean;
  showAxes: boolean;
  fogDensity: number;
  exposure: number;
  objects: SceneObjectData[];
  terrain: TerrainConfig;
  bookmarks?: SceneBookmark[];
}

export interface EngineStats {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  objectCount: number;
  rendererLabel: string;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'success';
  source: string;
  message: string;
}

export type ShaderNodeKind =
  | 'time'
  | 'uv'
  | 'noise'
  | 'sin'
  | 'cos'
  | 'remap'
  | 'fresnel'
  | 'color'
  | 'mix'
  | 'multiply'
  | 'combine_rgba'
  | 'output';

export interface ShaderPort {
  id: string;
  label: string;
  type: 'float' | 'vec2' | 'vec3' | 'vec4';
}

export interface ShaderNodeData {
  id: string;
  kind: ShaderNodeKind;
  label: string;
  x: number;
  y: number;
  inputs: ShaderPort[];
  outputs: ShaderPort[];
  params: Record<string, number | string>;
}

export interface ShaderEdgeData {
  id: string;
  fromNode: string;
  fromPort: string;
  toNode: string;
  toPort: string;
}

export interface ShaderPreset {
  id: string;
  name: string;
  category: 'generative' | 'surface' | 'environment';
  description: string;
  nodes: ShaderNodeData[];
  edges: ShaderEdgeData[];
}

export interface AiAgentSpec {
  id: string;
  name: string;
  role: string;
  summary: string;
  quickPrompts: string[];
  accent: string;
  systemPrompt?: string;
  custom?: boolean;
}

export interface SceneProposal {
  title: string;
  summary: string;
  sceneName?: string;
  lightingPreset?: LightingPreset;
  spawnObjects?: Array<{
    id?: string;
    name: string;
    type: PrimitiveType;
    position: Vec3;
    rotation?: Vec3;
    scale?: Vec3;
    color?: string;
    roughness?: number;
    metalness?: number;
    emissive?: string;
    emissiveIntensity?: number;
    tags?: string[];
  }>;
  updateObjects?: Array<{
    id?: string;
    nameMatch?: string;
    position?: Vec3;
    rotation?: Vec3;
    scale?: Vec3;
    tags?: string[];
  }>;
  removeObjectIds?: string[];
  terrainPatch?: Partial<TerrainConfig>;
  atmospherePatch?: AtmosphereOverride | null;
  materialUpdate?: {
    targetNameOrSelected?: string;
    color?: string;
    roughness?: number;
    metalness?: number;
    emissive?: string;
    emissiveIntensity?: number;
  };
}

export interface AiMessage {
  id: string;
  role: 'user' | 'assistant';
  agentId: string;
  text: string;
  rustCode?: string;
  codeFileName?: string;
  proposal?: SceneProposal;
  proposalApplied?: boolean;
  error?: boolean;
  timestamp: string;
}

export interface AssetItem {
  id: string;
  name: string;
  category: 'prefab' | 'primitive' | 'light' | 'imported';
  type: PrimitiveType;
  format: string;
  description: string;
  modelUrl?: string;
  modelFormat?: 'gltf' | 'glb' | 'obj';
  sizeBytes?: number;
  snapshot?: SceneObjectData;
}

export type FeatureStatus =
  | 'Planned'
  | 'In Development'
  | 'Implemented'
  | 'Tested'
  | 'Production Ready';

export interface FeatureMatrixRow {
  domain: string;
  feature: string;
  status: FeatureStatus;
  runtime: string;
  notes: string;
}

export interface GameTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  lightingPreset: LightingPreset;
  buildScene: () => EngineSceneData;
}

export interface QaCheckResult {
  id: string;
  name: string;
  category: 'Scene' | 'Performance' | 'Integrity' | 'Backend';
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface BugIssue {
  id: string;
  title: string;
  severity: 'low' | 'medium' | 'high';
  status: 'open' | 'resolved';
  createdAt: string;
}

/* ---------- AETHER FORGE 1.0 Extensions & Director Types ---------- */

export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  engine: string;
  minimum_engine_version: string;
  runtime: 'wasm';
  capabilities: string[];
  entrypoint: string;
  category: 'Rendering' | 'AI' | 'World' | 'Gameplay' | 'Audio' | 'UI' | 'Networking' | 'Tools';
  author: string;
  description: string;
  latestVersion?: string;
  source?: 'official' | 'community' | 'local';
  signatureStatus?: 'verified' | 'unsigned';
}

export interface InstalledPluginRecord {
  manifest: PluginManifest;
  enabled: boolean;
  installedAt: string;
}

export type DirectorToolName =
  | 'create_scene'
  | 'create_object'
  | 'create_material'
  | 'generate_terrain'
  | 'write_script'
  | 'run_tests'
  | 'analyze_performance'
  | 'suggest_plugin'
  | 'build_project';

export interface DirectorPlanStep {
  id: string;
  stepNumber: number;
  tool: DirectorToolName;
  agent: string;
  title: string;
  rationale: string;
  permissions: string[];
  requiresApproval: boolean;
  status: 'pending' | 'approved' | 'rejected' | 'rolled_back';
  payload?: SceneProposal & {
    rustCode?: string;
    codeFileName?: string;
    pluginId?: string;
  };
}

export interface DirectorLogEntry {
  id: string;
  timestamp: string;
  tool: DirectorToolName | 'plan';
  action: 'planned' | 'approved' | 'rejected' | 'rolled_back' | 'error';
  detail: string;
}

export interface ProjectRecord {
  id: string;
  name: string;
  templateId: string;
  category: string;
  updatedAt: string;
  objectCount: number;
  scene: EngineSceneData;
}

export interface BuildHistoryEntry {
  id: string;
  timestamp: string;
  projectName: string;
  target: string;
  status: 'exported' | 'validated';
  detail: string;
}
