import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronRight,
  Flame,
  GitBranch,
  Home,
  ImagePlus,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Sun,
  Terminal,
} from 'lucide-react';
import type { EngineSceneData } from '../types/engine';
import {
  PcgNodeGraphPanel,
  type PcgGraphEdgeView,
  type PcgGraphNodeView,
  type PcgGraphParamsView,
} from './PcgNodeGraphPanel';

interface ConsoleEntry {
  id: string;
  kind: 'user' | 'agent' | 'tool' | 'summary';
  text: string;
  detail?: string;
  durationSec?: number;
}

interface PcgAgentConsolePanelProps {
  sceneData: EngineSceneData;
  onLoadLivingRoomScenario?: () => void;
  onLoadCitySampleScenario?: () => void;
  onLoadStreetHazardScenario?: () => void;
  onOpenShaders?: () => void;
  onOpenBlueprints?: () => void;
  onPollMcpProposals?: () => Promise<void>;
}

const DEFAULT_GRAPH_NODES: PcgGraphNodeView[] = [
  { id: 'n_shape', title: 'CityShape & Arteries', subtitle: 'Spline Data', category: 'input', x: 16, y: 24, active: true },
  { id: 'n_subdiv', title: 'Subdivide Districts', subtitle: 'Voronoi Cells', category: 'geometry', x: 172, y: 24, active: true },
  { id: 'n_filter', title: 'Filter District Size', subtitle: 'S<32 M<64 L>64', category: 'filter', x: 332, y: 24, active: true },
  { id: 'n_lots', title: 'Grid Lots (24x12m)', subtitle: 'SmallLotsWithCourtyard', category: 'geometry', x: 172, y: 102, active: false },
  { id: 'n_extrude', title: 'WriteHeight & Extrude', subtitle: 'FromTexture Remap', category: 'geometry', x: 332, y: 102, active: false },
  { id: 'n_highway', title: 'Highway Splines', subtitle: 'Tag: Highway', category: 'input', x: 16, y: 184, active: false },
  { id: 'n_grammar', title: 'Assign_CitySampleBuildings', subtitle: 'Grammar Subgraph', category: 'spawner', x: 492, y: 102, active: false },
  { id: 'n_exclude', title: 'ExcludeCity & Highway', subtitle: 'Boolean Difference', category: 'exclusion', x: 332, y: 184, active: false },
  { id: 'n_forest', title: 'ProjectOnTerrain + Trees', subtitle: 'Hazel / Alder / Beech', category: 'spawner', x: 492, y: 184, active: false },
];

const DEFAULT_GRAPH_EDGES: PcgGraphEdgeView[] = [
  { from: 'n_shape', to: 'n_subdiv' },
  { from: 'n_subdiv', to: 'n_filter' },
  { from: 'n_filter', to: 'n_lots' },
  { from: 'n_lots', to: 'n_extrude' },
  { from: 'n_extrude', to: 'n_grammar' },
  { from: 'n_highway', to: 'n_exclude' },
  { from: 'n_filter', to: 'n_exclude' },
  { from: 'n_exclude', to: 'n_forest' },
];

const INITIAL_ENTRIES: ConsoleEntry[] = [
  {
    id: 'boot_1',
    kind: 'agent',
    text: 'Connected to aether-forge-mcp (/api/mcp). Supports Coastal City PCG, Living Room PCG, AI Atmosphere/GPS/Photo Lighting, Hero Tower Subgraph Scaling, M_WarningLamp Pulse Shader, NS_SteamVent Fire, and BP_ProximityControl.',
  },
];

const CITY_QUICK_PROMPTS = [
  {
    label: '1. Districts (S/M/L)',
    prompt: "Let's create a new graph for the districts and visualize three categories with parameters.",
  },
  {
    label: '2. Grid Lots (24x12m)',
    prompt: 'Now subdivide those districts with 24x12m grid blocks and courtyards.',
  },
  {
    label: '3. Extrude + Highways',
    prompt: 'Extrude the three categories from texture heights and draw two highway splines.',
  },
  {
    label: '4. Assign Building Grammar',
    prompt: 'Move to the building graph and assign Assign_CitySampleBuildings grammar.',
  },
  {
    label: '5. Scale Hero Tower 3x',
    prompt: 'Scale the hero skyscraper landmark tower up by 3x across its subgraphs.',
  },
  {
    label: '6. Scatter Forest (All)',
    prompt: "Let's scatter Hazel, Alder, and Beech trees on the terrain.",
  },
  {
    label: '7. Exclude City & Highway',
    prompt: 'Make sure there are no trees spawned over the city or the highway.',
  },
];

const ROOM_QUICK_PROMPTS = [
  {
    label: 'Create MyLivingRoom PCG Volume',
    prompt: 'Create a new actor in the scene with an empty PCG graph. Name the actor MyLivingRoom.',
  },
  {
    label: 'Furnish modern living room',
    prompt: 'I would like to furnish this modern apartment living room.',
  },
  {
    label: "Try another layout (keep spirit)",
    prompt: "Let's try another layout. Keep the same spirit.",
  },
];

const UNREAL_FX_QUICK_PROMPTS = [
  {
    label: 'Purple Dusk',
    prompt: 'I would like to create a purple dusk.',
  },
  {
    label: 'Overcast Sky',
    prompt: 'Turn the lighting to be overcast.',
  },
  {
    label: 'Bogota 9:30 AM',
    prompt: 'Set the sun position and sky for Bogota, Colombia at 9:30am.',
  },
  {
    label: 'Scale Hero Tower 3x',
    prompt: 'Scale the hero skyscraper landmark tower up by 3x across its subgraphs.',
  },
  {
    label: 'M_WarningLamp Pulse',
    prompt: 'Add an exponential decay pulse curve to M_WarningLamp and spawn the warning beacon.',
  },
  {
    label: 'NS_SteamVent Fire (95%)',
    prompt: 'Configure NS_SteamVent intensity to 0.95 to ignite flames and embers.',
  },
  {
    label: 'BP_ProximityControl + Sim',
    prompt: 'Wire BP_ProximityControl 3-lane EventGraph and launch Street Hazard Proximity simulation.',
  },
  {
    label: 'Reset Sky Override',
    prompt: 'Reset the atmosphere override back to preset lighting.',
  },
];

function rgbToHex(r: number, g: number, b: number): string {
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clampByte(r), clampByte(g), clampByte(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
  );
}

async function sampleImageLightingPalette(file: File): Promise<{
  skyZenith: string;
  skyHorizon: string;
  sunColor: string;
  fogColor: string;
  cloudCover: number;
}> {
  const bitmap = await createImageBitmap(file);
  const w = 32;
  const h = 32;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    return {
      skyZenith: '#312e81',
      skyHorizon: '#f97316',
      sunColor: '#fde68a',
      fogColor: '#fb923c',
      cloudCover: 0.45,
    };
  }
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const data = ctx.getImageData(0, 0, w, h).data;

  let zR = 0, zG = 0, zB = 0, zN = 0;
  let hR = 0, hG = 0, hB = 0, hN = 0;
  let bestLum = -1;
  let sunR = 253, sunG = 230, sunB = 138;
  let brightCount = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (y < 8) {
        zR += r;
        zG += g;
        zB += b;
        zN++;
      } else if (y >= 10 && y < 18) {
        hR += r;
        hG += g;
        hB += b;
        hN++;
      }
      if (y < 20 && lum > bestLum) {
        bestLum = lum;
        sunR = r;
        sunG = g;
        sunB = b;
      }
      if (lum > 185) brightCount++;
    }
  }

  const zenith = rgbToHex(zR / Math.max(1, zN), zG / Math.max(1, zN), zB / Math.max(1, zN));
  const horizon = rgbToHex(hR / Math.max(1, hN), hG / Math.max(1, hN), hB / Math.max(1, hN));
  const sun = rgbToHex(Math.min(255, sunR + 24), Math.min(255, sunG + 18), Math.min(255, sunB + 12));
  const cloudCover = Number(Math.min(0.85, Math.max(0.2, brightCount / (w * h))).toFixed(2));

  return {
    skyZenith: zenith,
    skyHorizon: horizon,
    sunColor: sun,
    fogColor: horizon,
    cloudCover,
  };
}

async function callMcpToolRpc(
  name: string,
  args: Record<string, unknown>
): Promise<{ text: string; structured?: Record<string, unknown> }> {
  const res = await fetch('/api/mcp', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'X-Requested-With': 'AetherForge',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: `pcg_${Date.now()}`,
      method: 'tools/call',
      params: {
        name,
        arguments: args,
      },
    }),
  });
  const raw = await res.text();
  if (!res.ok) throw new Error(raw || `MCP HTTP ${res.status}`);

  let payloadStr = raw;
  if (raw.includes('data:')) {
    const lines = raw
      .split('\n')
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.replace(/^data:\s*/, '').trim())
      .filter(Boolean);
    if (lines.length > 0) payloadStr = lines[lines.length - 1];
  }
  const parsed = JSON.parse(payloadStr) as {
    result?: { content?: Array<{ text?: string }> };
    error?: { message?: string };
  };
  if (parsed.error?.message) throw new Error(parsed.error.message);
  return { text: parsed.result?.content?.[0]?.text ?? 'Executed MCP call.' };
}

export const PcgAgentConsolePanel: React.FC<PcgAgentConsolePanelProps> = ({
  sceneData,
  onLoadLivingRoomScenario,
  onLoadCitySampleScenario,
  onLoadStreetHazardScenario,
  onOpenShaders,
  onOpenBlueprints,
  onPollMcpProposals,
}) => {
  const [workflowTab, setWorkflowTab] = useState<'city' | 'living_room' | 'unreal_fx'>('city');
  const [entries, setEntries] = useState<ConsoleEntry[]>(INITIAL_ENTRIES);
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [layoutStep, setLayoutStep] = useState(0);
  const [graphAsset, setGraphAsset] = useState('/Game/PCG/PCG_CitySample_Island');
  const [graphStage, setGraphStage] = useState<string>('districts');
  const [graphParams, setGraphParams] = useState<PcgGraphParamsView>({
    smallDistrictSize: 32,
    mediumDistrictSize: 64,
    forestDensity: 1.0,
    excludeCityAndHighway: false,
  });
  const [graphNodes, setGraphNodes] = useState<PcgGraphNodeView[]>(DEFAULT_GRAPH_NODES);
  const [graphEdges, setGraphEdges] = useState<PcgGraphEdgeView[]>(DEFAULT_GRAPH_EDGES);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const syncGraphStateFromServer = async () => {
    try {
      const res = await callMcpToolRpc('aether_pcg_get_graph', {});
      const parsed = JSON.parse(res.text) as {
        graphAsset?: string;
        stage?: string;
        params?: PcgGraphParamsView;
        nodes?: PcgGraphNodeView[];
        edges?: PcgGraphEdgeView[];
      };
      if (parsed.graphAsset) setGraphAsset(parsed.graphAsset);
      if (parsed.stage) setGraphStage(parsed.stage);
      if (parsed.params) setGraphParams(parsed.params);
      if (Array.isArray(parsed.nodes)) setGraphNodes(parsed.nodes);
      if (Array.isArray(parsed.edges)) setGraphEdges(parsed.edges);
    } catch {
      // ignore initial sync failure
    }
  };

  useEffect(() => {
    void syncGraphStateFromServer();
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [entries, busy]);

  const toggleExpand = (id: string) => {
    setExpandedTools((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const runCityStage = async (
    stage: string,
    agentNarrative: string,
    summaryText: string,
    extraArgs: Record<string, unknown> = {}
  ) => {
    const tStart = performance.now();
    setEntries((prev) => [...prev, { id: `ag_${Date.now()}`, kind: 'agent', text: agentNarrative }]);
    const out = await callMcpToolRpc('aether_pcg_city_stage', { stage, ...extraArgs });
    if (onPollMcpProposals) await onPollMcpProposals();
    await syncGraphStateFromServer();
    const elapsed = Math.max(1, Math.round((performance.now() - tStart) / 1000));
    setEntries((prev) => [
      ...prev,
      {
        id: `tl_${Date.now()}`,
        kind: 'tool',
        text: `Called aether-mcp · aether_pcg_city_stage (${stage})`,
        detail: out.text,
      },
      {
        id: `sm_${Date.now()}`,
        kind: 'summary',
        durationSec: elapsed,
        text: summaryText,
      },
    ]);
  };

  const handleGraphParamChange = async (next: Partial<PcgGraphParamsView>) => {
    const merged = { ...graphParams, ...next };
    setGraphParams(merged);
    try {
      await callMcpToolRpc('aether_pcg_update_graph_params', merged);
      if (onPollMcpProposals) await onPollMcpProposals();
      await syncGraphStateFromServer();
    } catch {
      // ignore
    }
  };

  const handlePhotoUploadMatch = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || busy) return;
    setBusy(true);
    setWorkflowTab('unreal_fx');
    const tStart = performance.now();
    setEntries((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, kind: 'user', text: `Match the lighting in this image: ${file.name}` },
    ]);
    try {
      const palette = await sampleImageLightingPalette(file);
      const out = await callMcpToolRpc('aether_set_lighting_mood', {
        mood: 'photo_match',
        skyZenith: palette.skyZenith,
        skyHorizon: palette.skyHorizon,
        sunColor: palette.sunColor,
        fogColor: palette.fogColor,
        cloudCover: palette.cloudCover,
      });
      if (onPollMcpProposals) await onPollMcpProposals();
      const elapsed = Math.max(1, Math.round((performance.now() - tStart) / 1000));
      setEntries((prev) => [
        ...prev,
        {
          id: `tl_${Date.now()}`,
          kind: 'tool',
          text: `Called aether-mcp · aether_set_lighting_mood (photo_match: ${palette.skyHorizon})`,
          detail: out.text,
        },
        {
          id: `sm_${Date.now()}`,
          kind: 'summary',
          durationSec: elapsed,
          text: `Sampled ${file.name} -> Zenith ${palette.skyZenith}, Horizon ${palette.skyHorizon}, Sun ${palette.sunColor}, CloudCover ${palette.cloudCover}. Volumetric sky dome updated.`,
        },
      ]);
    } catch (err: unknown) {
      setEntries((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          kind: 'summary',
          text: `Photo match error: ${err instanceof Error ? err.message : 'Unable to analyze image.'}`,
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const handleRunPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || busy) return;
    setInput('');
    setBusy(true);
    const tStart = performance.now();

    setEntries((prev) => [...prev, { id: `u_${Date.now()}`, kind: 'user', text: trimmed }]);

    try {
      const lower = trimmed.toLowerCase();

      // 1. State of Unreal 2026: Atmosphere / Weather / GPS Solar / Photo Match
      if (lower.includes('purple') || (lower.includes('dusk') && !lower.includes('reset'))) {
        setWorkflowTab('unreal_fx');
        const out = await callMcpToolRpc('aether_set_lighting_mood', { mood: 'purple_dusk' });
        if (onPollMcpProposals) await onPollMcpProposals();
        const elapsed = Math.max(1, Math.round((performance.now() - tStart) / 1000));
        setEntries((prev) => [
          ...prev,
          { id: `tl_${Date.now()}`, kind: 'tool', text: 'Called aether-mcp · aether_set_lighting_mood (purple_dusk)', detail: out.text },
          { id: `sm_${Date.now()}`, kind: 'summary', durationSec: elapsed, text: out.text },
        ]);
      } else if (lower.includes('overcast') || lower.includes('cloudy') || lower.includes('cloud deck')) {
        setWorkflowTab('unreal_fx');
        const out = await callMcpToolRpc('aether_set_lighting_mood', { mood: 'overcast', cloudCover: 0.92 });
        if (onPollMcpProposals) await onPollMcpProposals();
        const elapsed = Math.max(1, Math.round((performance.now() - tStart) / 1000));
        setEntries((prev) => [
          ...prev,
          { id: `tl_${Date.now()}`, kind: 'tool', text: 'Called aether-mcp · aether_set_lighting_mood (overcast)', detail: out.text },
          { id: `sm_${Date.now()}`, kind: 'summary', durationSec: elapsed, text: out.text },
        ]);
      } else if (lower.includes('bogota') || lower.includes('colombia') || lower.includes('9:30') || lower.includes('gps')) {
        setWorkflowTab('unreal_fx');
        const out = await callMcpToolRpc('aether_set_lighting_mood', {
          mood: 'bogota_morning',
          location: 'Bogota, Colombia (4.71°N, 74.07°W)',
          timeOfDay: '9:30 AM',
        });
        if (onPollMcpProposals) await onPollMcpProposals();
        const elapsed = Math.max(1, Math.round((performance.now() - tStart) / 1000));
        setEntries((prev) => [
          ...prev,
          { id: `tl_${Date.now()}`, kind: 'tool', text: 'Called aether-mcp · aether_set_lighting_mood (bogota_morning)', detail: out.text },
          { id: `sm_${Date.now()}`, kind: 'summary', durationSec: elapsed, text: out.text },
        ]);
      } else if (lower.includes('match') && (lower.includes('image') || lower.includes('photo') || lower.includes('lighting'))) {
        setWorkflowTab('unreal_fx');
        const out = await callMcpToolRpc('aether_set_lighting_mood', {
          mood: 'photo_match',
          skyZenith: '#312e81',
          skyHorizon: '#f97316',
          sunColor: '#fde68a',
          fogColor: '#fb923c',
        });
        if (onPollMcpProposals) await onPollMcpProposals();
        const elapsed = Math.max(1, Math.round((performance.now() - tStart) / 1000));
        setEntries((prev) => [
          ...prev,
          { id: `tl_${Date.now()}`, kind: 'tool', text: 'Called aether-mcp · aether_set_lighting_mood (photo_match)', detail: out.text },
          { id: `sm_${Date.now()}`, kind: 'summary', durationSec: elapsed, text: `${out.text} Use "Match Photo" button above to sample any local image.` },
        ]);
      } else if (lower.includes('reset sky') || lower.includes('clear override') || lower.includes('reset the atmosphere')) {
        setWorkflowTab('unreal_fx');
        const out = await callMcpToolRpc('aether_set_lighting_mood', { mood: 'clear_override' });
        if (onPollMcpProposals) await onPollMcpProposals();
        const elapsed = Math.max(1, Math.round((performance.now() - tStart) / 1000));
        setEntries((prev) => [
          ...prev,
          { id: `tl_${Date.now()}`, kind: 'tool', text: 'Called aether-mcp · aether_set_lighting_mood (clear_override)', detail: out.text },
          { id: `sm_${Date.now()}`, kind: 'summary', durationSec: elapsed, text: out.text },
        ]);
      } else if (
        lower.includes('hero') ||
        lower.includes('tower') ||
        lower.includes('skyscraper') ||
        lower.includes('subgraph') ||
        lower.includes('landmark')
      ) {
        const multMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*x/i);
        const mult = multMatch ? Math.min(4, Math.max(1, Number(multMatch[1]))) : 3;
        const out = await callMcpToolRpc('aether_pcg_scale_landmark', { scaleMultiplier: mult });
        if (onPollMcpProposals) await onPollMcpProposals();
        const elapsed = Math.max(1, Math.round((performance.now() - tStart) / 1000));
        setEntries((prev) => [
          ...prev,
          { id: `tl_${Date.now()}`, kind: 'tool', text: `Called aether-mcp · aether_pcg_scale_landmark (${mult}x)`, detail: out.text },
          { id: `sm_${Date.now()}`, kind: 'summary', durationSec: elapsed, text: out.text },
        ]);
      } else if (lower.includes('warning') || lower.includes('lamp') || lower.includes('pulse')) {
        setWorkflowTab('unreal_fx');
        const out = await callMcpToolRpc('aether_shader_add_pulse', {
          glowColor: '#ff4d00',
          pulseIntensity: 3.4,
          pulsePhase: 0.65,
          sharpness: 3.2,
          spawnLampProp: true,
        });
        if (onPollMcpProposals) await onPollMcpProposals();
        const elapsed = Math.max(1, Math.round((performance.now() - tStart) / 1000));
        setEntries((prev) => [
          ...prev,
          { id: `tl_${Date.now()}`, kind: 'tool', text: 'Called aether-mcp · aether_shader_add_pulse', detail: out.text },
          { id: `sm_${Date.now()}`, kind: 'summary', durationSec: elapsed, text: out.text },
        ]);
      } else if (lower.includes('steam') || lower.includes('niagara') || lower.includes('fire') || lower.includes('vent')) {
        setWorkflowTab('unreal_fx');
        const intMatch = trimmed.match(/0?\.\d+|1(?:\.0)?/);
        const intensity = intMatch ? Number(intMatch[0]) : 0.95;
        const out = await callMcpToolRpc('aether_niagara_configure_fire', {
          intensity,
          spawnRate: 180,
          spriteSize: 1.4,
          dropletSize: 0.25,
          emissionRadius: 0.42,
        });
        if (onPollMcpProposals) await onPollMcpProposals();
        const elapsed = Math.max(1, Math.round((performance.now() - tStart) / 1000));
        setEntries((prev) => [
          ...prev,
          { id: `tl_${Date.now()}`, kind: 'tool', text: `Called aether-mcp · aether_niagara_configure_fire (${intensity})`, detail: out.text },
          { id: `sm_${Date.now()}`, kind: 'summary', durationSec: elapsed, text: out.text },
        ]);
      } else if (lower.includes('proximity') || lower.includes('hazard') || lower.includes('blueprint') || lower.includes('danger')) {
        setWorkflowTab('unreal_fx');
        const out = await callMcpToolRpc('aether_blueprint_proximity_fx', {
          innerRadius: 2.8,
          outerRadius: 6.2,
          spawnHazardScene: true,
        });
        if (onPollMcpProposals) await onPollMcpProposals();
        const elapsed = Math.max(1, Math.round((performance.now() - tStart) / 1000));
        setEntries((prev) => [
          ...prev,
          { id: `tl_${Date.now()}`, kind: 'tool', text: 'Called aether-mcp · aether_blueprint_proximity_fx', detail: out.text },
          { id: `sm_${Date.now()}`, kind: 'summary', durationSec: elapsed, text: out.text },
        ]);
      } else if (lower.includes('exclude') || lower.includes('no trees') || lower.includes('over the city')) {
        setWorkflowTab('city');
        await runCityStage(
          'forest_excluded',
          `Building exclusion zones now — city boundary expanded by road half-width + buffer, plus highway exclusion, both subtracted from terrain footprint before scatter.
• Wiring: Footprint -> ExcludeCity (- expanded city) -> ExcludeHighway (- highway) -> ProjectOnTerrain.`,
          `Trees filtered cleanly outside city perimeter and both highway corridors. Common Hazel, Black Alder & European Beech density active.`
        );
      } else if (lower.includes('scatter') || lower.includes('tree')) {
        setWorkflowTab('city');
        await runCityStage(
          'forest_all',
          `Wiring tree scatter nodes across coastal terrain surface mesh:
• 3 species variants: Common Hazel, Black Alder (amber), European Beech
• FillRandomly -> ProjectOnTerrain -> StaticMeshSpawner.`,
          `Trees scattered across the coastal peninsula & island hills. Say "Exclude city and highway" to carve clear road/urban exclusion masks.`
        );
      } else if (lower.includes('grammar') || lower.includes('building') || lower.includes('citysample')) {
        setWorkflowTab('city');
        await runCityStage(
          'buildings',
          `Replaced colored extrude massing blocks with Assign_CitySampleBuildings subgraph (minHeight, maxHeight, staggered & glass core rules):
• Small parcels -> courtyard townhouses
• Medium parcels -> brick/limestone apartments
• Large core parcels -> downtown glass skyscrapers.`,
          `CitySample building grammar cooked cleanly over the coastal headland and dual highways.`
        );
      } else if (lower.includes('highway') || lower.includes('spline') || lower.includes('extrude') || lower.includes('texture')) {
        setWorkflowTab('city');
        await runCityStage(
          'highways',
          `Each filter+writeHeight+extrude chain wired:
• Small (<${graphParams.smallDistrictSize}km²) -> Red (10–20m)
• Medium (<${graphParams.mediumDistrictSize}km²) -> Green (20–40m)
• Large (>${graphParams.mediumDistrictSize}km²) -> Blue (40–80m downtown core)
• Both Highway splines tagged "Highway" and bridge-projected across terrain.`,
          `3-category extruded massing blocks and dual curved highways visible in viewport.`
        );
      } else if (lower.includes('grid') || lower.includes('block') || lower.includes('lot') || lower.includes('subdivide')) {
        setWorkflowTab('city');
        await runCityStage(
          'lots',
          `Districts + Grid (24x12m courtyard blocks) + Subdividing_splines wired in lots graph:
• SmallLotsWithCourtyard -> Mesh Small Lots (Red)
• MediumLotsWithCourtyard -> Mesh Medium Lots (Green)
• SubdivideLargeLots -> Mesh Large Lots (Blue).`,
          `Subdivided 24x12m courtyard city blocks visible inside the coastal districts.`
        );
      } else if (lower.includes('district') || lower.includes('city') || lower.includes('categor')) {
        setWorkflowTab('city');
        await runCityStage(
          'districts',
          `City Shape + Arteries + Subdivide into Districts + Filter 3 size categories:
• Small (<${graphParams.smallDistrictSize}km²) -> Red
• Medium (<${graphParams.mediumDistrictSize}km²) -> Green
• Large (>${graphParams.mediumDistrictSize}km²) -> Blue
• Exposed parameters: SmallDistrictSize, MediumDistrictSize.`,
          `Coastal PCG City districts and exposed filter parameters ready in viewport and PCG Node Graph.`
        );
      } else if (lower.includes('empty pcg') || lower.includes('mylivingroom') || lower.includes('create a new actor')) {
        setWorkflowTab('living_room');
        if (!sceneData.objects.some((o) => o.type === 'arch_room') && onLoadLivingRoomScenario) {
          onLoadLivingRoomScenario();
        }
        setEntries((prev) => [
          ...prev,
          {
            id: `a1_${Date.now()}`,
            kind: 'agent',
            text: "I'll create a new empty PCG graph and spawn it into the scene as an actor named MyLivingRoom.",
          },
        ]);
        const toolOut = await callMcpToolRpc('aether_pcg_create_volume', {
          actorName: 'MyLivingRoom (PCG Volume)',
          width: 9.2,
          height: 3.1,
          depth: 7.4,
        });
        if (onPollMcpProposals) await onPollMcpProposals();
        const elapsed = Math.max(1, Math.round((performance.now() - tStart) / 1000));
        setEntries((prev) => [
          ...prev,
          {
            id: `t1_${Date.now()}`,
            kind: 'tool',
            text: 'Called aether-mcp · aether_pcg_create_volume',
            detail: toolOut.text,
          },
          {
            id: `s1_${Date.now()}`,
            kind: 'summary',
            durationSec: elapsed,
            text: `Done. Spawned MyLivingRoom (PCG Volume) inside Modern Apartment Living Room.`,
          },
        ]);
      } else if (
        lower.includes('another layout') ||
        lower.includes('shuffle') ||
        lower.includes('rearrange') ||
        lower.includes('nook')
      ) {
        setWorkflowTab('living_room');
        const nextVariant = lower.includes('nook') || layoutStep % 2 === 1 ? 'reading_nook' : 'alternate_layout';
        setLayoutStep((v) => v + 1);
        const toolOut = await callMcpToolRpc('aether_pcg_furnish_room', {
          variant: nextVariant,
          spawnRoomShell: !sceneData.objects.some((o) => o.type === 'arch_room'),
          seed: 42 + layoutStep * 13,
        });
        if (onPollMcpProposals) await onPollMcpProposals();
        const elapsed = Math.max(1, Math.round((performance.now() - tStart) / 1000));
        setEntries((prev) => [
          ...prev,
          {
            id: `t2_${Date.now()}`,
            kind: 'tool',
            text: 'Called aether-mcp · aether_pcg_furnish_room (batched graph rebuild)',
            detail: toolOut.text,
          },
          {
            id: `s2_${Date.now()}`,
            kind: 'summary',
            durationSec: elapsed,
            text: `Moved lounge chair to (-2.45, +0.60), yaw 20° & re-scattered book stacks around coffee table & gallery wall.`,
          },
        ]);
      } else if (lower.includes('furnish') || lower.includes('living room') || lower.includes('sofa')) {
        setWorkflowTab('living_room');
        if (!sceneData.objects.some((o) => o.type === 'arch_room') && onLoadLivingRoomScenario) {
          onLoadLivingRoomScenario();
        }
        const toolOut = await callMcpToolRpc('aether_pcg_furnish_room', {
          variant: 'initial_furnish',
          spawnRoomShell: true,
          seed: 42,
        });
        if (onPollMcpProposals) await onPollMcpProposals();
        const elapsed = Math.max(1, Math.round((performance.now() - tStart) / 1000));
        setEntries((prev) => [
          ...prev,
          {
            id: `t3_${Date.now()}`,
            kind: 'tool',
            text: 'Called aether-mcp · aether_pcg_furnish_room',
            detail: toolOut.text,
          },
          {
            id: `s3_${Date.now()}`,
            kind: 'summary',
            durationSec: elapsed,
            text: `Done. Populated Modern Apartment Living Room with furniture, lamps, frames & book stacks.`,
          },
        ]);
      } else {
        const toolOut = await callMcpToolRpc('aether_get_scene', {});
        setEntries((prev) => [
          ...prev,
          { id: `t4_${Date.now()}`, kind: 'tool', text: 'Called aether-mcp · aether_get_scene', detail: toolOut.text },
          {
            id: `s4_${Date.now()}`,
            kind: 'summary',
            durationSec: 1,
            text: `Active scene: "${sceneData.name}" (${sceneData.objects.length} entities). Use the step chips below for City PCG, Living Room PCG, or VFX & Moods.`,
          },
        ]);
      }
    } catch (err: unknown) {
      setEntries((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          kind: 'summary',
          text: `MCP error: ${err instanceof Error ? err.message : 'Unable to execute tool.'}`,
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const activePrompts =
    workflowTab === 'city'
      ? CITY_QUICK_PROMPTS
      : workflowTab === 'living_room'
        ? ROOM_QUICK_PROMPTS
        : UNREAL_FX_QUICK_PROMPTS;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#06080d] text-[#d6dde8] font-mono">
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoUploadMatch}
        className="hidden"
      />

      {/* Terminal Top Header */}
      <div className="px-3 py-2 bg-[#0c1018] border-b border-[#1c2333] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Terminal className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="text-[11px] font-semibold text-white truncate">aether-mcp CLI</span>
        </div>
        <div className="flex flex-wrap items-center gap-1 shrink-0 font-sans">
          <button
            onClick={() => {
              setWorkflowTab('city');
              onLoadCitySampleScenario?.();
            }}
            className={`flex items-center gap-1 px-2 py-1 text-[10px] font-medium rounded border cursor-pointer ${
              workflowTab === 'city'
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200'
                : 'bg-[#141c2c] border-[#28354f] text-[#9fb0c7] hover:text-white'
            }`}
          >
            <Building2 className="w-3 h-3" />
            City Sample
          </button>
          <button
            onClick={() => {
              setWorkflowTab('living_room');
              onLoadLivingRoomScenario?.();
            }}
            className={`flex items-center gap-1 px-2 py-1 text-[10px] font-medium rounded border cursor-pointer ${
              workflowTab === 'living_room'
                ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-200'
                : 'bg-[#141c2c] border-[#28354f] text-[#9fb0c7] hover:text-white'
            }`}
          >
            <Home className="w-3 h-3" />
            Living Room
          </button>
          <button
            onClick={() => {
              setWorkflowTab('unreal_fx');
            }}
            className={`flex items-center gap-1 px-2 py-1 text-[10px] font-medium rounded border cursor-pointer ${
              workflowTab === 'unreal_fx'
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-200'
                : 'bg-[#141c2c] border-[#28354f] text-[#9fb0c7] hover:text-white'
            }`}
          >
            <Sun className="w-3 h-3" />
            Moods &amp; VFX
          </button>
          <button
            onClick={() => {
              setWorkflowTab('unreal_fx');
              onLoadStreetHazardScenario?.();
            }}
            title="Load Street Hazard Proximity Sim"
            className="flex items-center gap-1 px-2 py-1 text-[10px] font-medium rounded border bg-[#141c2c] border-rose-500/35 text-rose-200 hover:bg-rose-500/15 cursor-pointer"
          >
            <Flame className="w-3 h-3" />
            Hazard Sim
          </button>
          <button
            onClick={() => photoInputRef.current?.click()}
            disabled={busy}
            title="Upload reference photo to match horizon, zenith & sun lighting"
            className="flex items-center gap-1 px-2 py-1 text-[10px] font-medium rounded border bg-[#141c2c] border-violet-500/35 text-violet-200 hover:bg-violet-500/15 cursor-pointer"
          >
            <ImagePlus className="w-3 h-3" />
            Match Photo
          </button>
          {onOpenShaders && (
            <button
              onClick={onOpenShaders}
              title="Open Material Lab (M_WarningLamp)"
              className="p-1 rounded border border-[#28354f] bg-[#141c2c] text-[#9fb0c7] hover:text-amber-300 cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
            </button>
          )}
          {onOpenBlueprints && (
            <button
              onClick={onOpenBlueprints}
              title="Open Blueprints (BP_ProximityControl)"
              className="p-1 rounded border border-[#28354f] bg-[#141c2c] text-[#9fb0c7] hover:text-cyan-300 cursor-pointer"
            >
              <GitBranch className="w-3 h-3" />
            </button>
          )}
          <button
            onClick={() => setEntries(INITIAL_ENTRIES)}
            title="Clear console log"
            className="p-1 rounded hover:bg-[#182030] text-[#7c8aa0] hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Top Terminal Feed */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-[11px] leading-relaxed min-h-0">
        {entries.map((entry) => {
          if (entry.kind === 'user') {
            return (
              <div key={entry.id} className="px-2.5 py-1.5 bg-[#1c2028] border border-[#2d3646] text-[#f8fafc] rounded">
                <span className="text-[#8b949e] mr-2">&gt;</span>
                {entry.text}
              </div>
            );
          }

          if (entry.kind === 'tool') {
            const expanded = Boolean(expandedTools[entry.id]);
            return (
              <div key={entry.id} className="pl-2 border-l border-[#253047]">
                <button
                  onClick={() => toggleExpand(entry.id)}
                  className="flex items-center gap-1.5 text-[10.5px] text-[#8b98b2] hover:text-cyan-300 cursor-pointer"
                >
                  {expanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                  <span>{entry.text}</span>
                </button>
                {expanded && entry.detail && (
                  <pre className="mt-1 p-2 rounded bg-[#0c111b] border border-[#1d273b] text-[10px] text-emerald-300 whitespace-pre-wrap overflow-x-auto">
                    {entry.detail}
                  </pre>
                )}
              </div>
            );
          }

          return (
            <div key={entry.id} className="space-y-1">
              <div className="flex items-start gap-2">
                <span className="text-emerald-400 select-none">●</span>
                <div className="whitespace-pre-wrap text-[#cbd5e1]">{entry.text}</div>
              </div>
              {typeof entry.durationSec === 'number' && (
                <div className="pl-4 text-[10px] text-[#7c8aa0]">
                  ✻ Sautéed for {entry.durationSec}s · Live viewport synced
                </div>
              )}
            </div>
          );
        })}

        {busy && (
          <div className="flex items-center gap-2 text-cyan-300 text-[11px]">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Calling aether-mcp & cooking live graph...</span>
          </div>
        )}
        <div ref={scrollRef} />
      </div>

      {/* Quick Prompts & Terminal Prompt Input */}
      <div className="p-2 bg-[#090c13] border-t border-[#1c2333] space-y-1.5 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {activePrompts.map((q) => (
            <button
              key={q.label}
              onClick={() => handleRunPrompt(q.prompt)}
              disabled={busy}
              className="px-2 py-1 text-[10px] font-sans bg-[#131926] hover:bg-[#1b2436] text-[#cbd5e1] border border-[#253147] rounded whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
            >
              {q.label}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleRunPrompt(input);
          }}
          className="flex items-center gap-2"
        >
          <span className="text-cyan-400 text-[12px] pl-1">&gt;</span>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Command aether-mcp (Purple dusk, Bogota 9:30am, Scale tower 3x, Warning lamp, Fire vent)..."
            className="flex-1 h-7 px-2.5 text-[11px] bg-[#04060a] border border-[#232d40] focus:border-cyan-500/60 rounded text-white placeholder:text-[#4e5b73] outline-none"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="flex items-center gap-1 px-2.5 h-7 text-[10.5px] font-sans font-semibold bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white rounded cursor-pointer"
          >
            <Send className="w-3 h-3" />
            Run
          </button>
        </form>
      </div>

      {/* Bottom Right: Interactive PCG Node Graph View (matches Unreal PCG Graph panel) */}
      <PcgNodeGraphPanel
        graphAsset={graphAsset}
        stage={graphStage}
        params={graphParams}
        nodes={graphNodes}
        edges={graphEdges}
        onUpdateParams={handleGraphParamChange}
        onSelectStage={(stage) => {
          void runCityStage(
            stage,
            `Executing node stage "${stage}" from PCG Node Graph.`,
            `Stage "${stage}" cooked cleanly.`
          );
        }}
      />
    </div>
  );
};
