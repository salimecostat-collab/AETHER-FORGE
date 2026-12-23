import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Maximize2,
  Play,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';

type BpKind = 'event' | 'condition' | 'action' | 'physics' | 'audio' | 'ai';

interface BpNode {
  id: string;
  kind: BpKind;
  title: string;
  detail: string;
  x: number;
  y: number;
  codeLine: string;
}

interface BpEdge {
  id: string;
  from: string;
  to: string;
}

interface BlueprintWorkflow {
  id: string;
  name: string;
  category: string;
  summary: string;
  nodes: BpNode[];
  edges: BpEdge[];
}

const NODE_WIDTH = 178;
const NODE_HEIGHT = 68;
const CANVAS_W = 960;
const CANVAS_H = 520;

const NODE_PALETTE: Array<Omit<BpNode, 'id' | 'x' | 'y'>> = [
  { kind: 'event', title: 'On Begin Play', detail: 'Fires once on scene load', codeLine: '// Triggered on frame 0' },
  { kind: 'event', title: 'On Tick (dt)', detail: 'Fixed timestep loop', codeLine: '// Fixed timestep update' },
  { kind: 'condition', title: 'If Health < 30%', detail: 'Low-health branch', codeLine: 'if state.health < 30.0 {' },
  { kind: 'condition', title: 'If Key Pressed (E)', detail: 'Interact trigger', codeLine: 'if input.just_pressed("Interact") {' },
  { kind: 'condition', title: 'If Temp > 85%', detail: 'Reactor thermal gate', codeLine: 'if state.core_temp > 0.85 {' },
  { kind: 'condition', title: 'If In Sight Cone', detail: 'Enemy FOV sensor', codeLine: 'if sensors.player_in_fov(18.0, 75.0) {' },
  { kind: 'physics', title: 'Apply Impulse', detail: 'Upward velocity boost', codeLine: 'body.apply_impulse(Vec3::Y * 6.5);' },
  { kind: 'physics', title: 'Drop Supply Crate', detail: 'Spawn dynamic rigidbody', codeLine: 'physics.spawn_body("supply_crate", spawn_pos);' },
  { kind: 'action', title: 'Rotate Entity', detail: 'Spin yaw continuously', codeLine: 'transform.rotation_deg.y += 45.0 * dt;' },
  { kind: 'action', title: 'Set Emissive Glow', detail: 'Pulse alert intensity', codeLine: 'material.emissive_intensity = 2.6;' },
  { kind: 'action', title: 'Blend Camera', detail: 'Smooth dolly cut', codeLine: 'camera.blend_to("hero_cam", 1.25);' },
  { kind: 'action', title: 'Show Subtitle', detail: 'Dispatch HUD message', codeLine: 'hud.push_subtitle("Sector breach detected.");' },
  { kind: 'audio', title: 'Play SFX Event', detail: 'Spatial sound cue', codeLine: 'audio.play_event("plasma_pulse", transform.position);' },
  { kind: 'audio', title: 'Trigger Klaxon', detail: 'Looping alarm bus', codeLine: 'audio.play_loop("klaxon_warn", Bus::Sfx);' },
  { kind: 'ai', title: 'Alert Nearby NPCs', detail: 'Raise squad threat', codeLine: 'ai_squad.broadcast_alert(transform.position);' },
  { kind: 'ai', title: 'Set AI Patrol', detail: 'Assign next waypoint', codeLine: 'ai.set_state(AiState::Investigate(target));' },
];

const KIND_COLOR: Record<BpKind, string> = {
  event: '#f43f5e',
  condition: '#f59e0b',
  action: '#22d3ee',
  physics: '#38bdf8',
  audio: '#f472b6',
  ai: '#a78bfa',
};

const WORKFLOW_PRESETS: BlueprintWorkflow[] = [
  {
    id: 'reactor_stabilize',
    name: 'Reactor Stabilization',
    category: 'Sci-Fi Core',
    summary: 'Monitors core temperature, pulses emissive warning glow, triggers klaxon audio, and alerts nearby drones.',
    nodes: [
      { id: 'r1', kind: 'event', title: 'On Tick (dt)', detail: 'Fixed timestep loop', x: 24, y: 170, codeLine: '// Fixed timestep update' },
      { id: 'r2', kind: 'condition', title: 'If Temp > 85%', detail: 'Reactor thermal gate', x: 244, y: 170, codeLine: 'if state.core_temp > 0.85 {' },
      { id: 'r3', kind: 'action', title: 'Set Emissive Glow', detail: 'Pulse alert intensity', x: 472, y: 66, codeLine: 'material.emissive_intensity = 2.6;' },
      { id: 'r4', kind: 'audio', title: 'Trigger Klaxon', detail: 'Looping alarm bus', x: 472, y: 170, codeLine: 'audio.play_loop("klaxon_warn", Bus::Sfx);' },
      { id: 'r5', kind: 'ai', title: 'Alert Nearby NPCs', detail: 'Raise squad threat', x: 472, y: 274, codeLine: 'ai_squad.broadcast_alert(transform.position);' },
      { id: 'r6', kind: 'action', title: 'Rotate Entity', detail: 'Spin yaw continuously', x: 700, y: 170, codeLine: 'transform.rotation_deg.y += 45.0 * dt;' },
    ],
    edges: [
      { id: 're1', from: 'r1', to: 'r2' },
      { id: 're2', from: 'r2', to: 'r3' },
      { id: 're3', from: 'r2', to: 'r4' },
      { id: 're4', from: 'r2', to: 'r5' },
      { id: 're5', from: 'r3', to: 'r6' },
      { id: 're6', from: 'r4', to: 'r6' },
    ],
  },
  {
    id: 'stealth_alert',
    name: 'Squad Stealth Alert',
    category: 'Tactical AI',
    summary: 'Checks enemy FOV cone, transitions squad to investigate state, plays sonar cue, and shows radio subtitle.',
    nodes: [
      { id: 's1', kind: 'event', title: 'On Tick (dt)', detail: 'Fixed timestep loop', x: 24, y: 160, codeLine: '// Fixed timestep update' },
      { id: 's2', kind: 'condition', title: 'If In Sight Cone', detail: 'Enemy FOV sensor', x: 244, y: 160, codeLine: 'if sensors.player_in_fov(18.0, 75.0) {' },
      { id: 's3', kind: 'ai', title: 'Set AI Patrol', detail: 'Assign next waypoint', x: 472, y: 74, codeLine: 'ai.set_state(AiState::Investigate(target));' },
      { id: 's4', kind: 'audio', title: 'Play SFX Event', detail: 'Spatial sound cue', x: 472, y: 178, codeLine: 'audio.play_event("sonar_ping", transform.position);' },
      { id: 's5', kind: 'action', title: 'Show Subtitle', detail: 'Dispatch HUD message', x: 472, y: 282, codeLine: 'hud.push_subtitle("Contact sighted — sweep sector.");' },
    ],
    edges: [
      { id: 'se1', from: 's1', to: 's2' },
      { id: 'se2', from: 's2', to: 's3' },
      { id: 'se3', from: 's2', to: 's4' },
      { id: 'se4', from: 's2', to: 's5' },
    ],
  },
  {
    id: 'low_health_loop',
    name: 'Low-Health Survival',
    category: 'Player Feedback',
    summary: 'Triggers visceral low-health warning, camera focus shift, emissive visor flash, and emergency impulse.',
    nodes: [
      { id: 'h1', kind: 'event', title: 'On Tick (dt)', detail: 'Fixed timestep loop', x: 24, y: 170, codeLine: '// Fixed timestep update' },
      { id: 'h2', kind: 'condition', title: 'If Health < 30%', detail: 'Low-health branch', x: 244, y: 170, codeLine: 'if state.health < 30.0 {' },
      { id: 'h3', kind: 'action', title: 'Set Emissive Glow', detail: 'Pulse alert intensity', x: 472, y: 92, codeLine: 'material.emissive_intensity = 3.1;' },
      { id: 'h4', kind: 'audio', title: 'Trigger Klaxon', detail: 'Low pulse audio warning', x: 472, y: 238, codeLine: 'audio.play_event("heartbeat_low", transform.position);' },
      { id: 'h5', kind: 'physics', title: 'Apply Impulse', detail: 'Emergency evade boost', x: 700, y: 164, codeLine: 'body.apply_impulse(Vec3::Y * 4.5);' },
    ],
    edges: [
      { id: 'he1', from: 'h1', to: 'h2' },
      { id: 'he2', from: 'h2', to: 'h3' },
      { id: 'he3', from: 'h2', to: 'h4' },
      { id: 'he4', from: 'h3', to: 'h5' },
    ],
  },
  {
    id: 'wave_spawner',
    name: 'Wave Spawner & Drop',
    category: 'Physics Loop',
    summary: 'Listens for interact input, drops dynamic physics crates, triggers plasma sound, and notifies HUD.',
    nodes: [
      { id: 'w1', kind: 'event', title: 'On Tick (dt)', detail: 'Fixed timestep loop', x: 24, y: 168, codeLine: '// Fixed timestep update' },
      { id: 'w2', kind: 'condition', title: 'If Key Pressed (E)', detail: 'Interact trigger', x: 244, y: 168, codeLine: 'if input.just_pressed("Interact") {' },
      { id: 'w3', kind: 'physics', title: 'Drop Supply Crate', detail: 'Spawn dynamic rigidbody', x: 472, y: 80, codeLine: 'physics.spawn_body("supply_crate", spawn_pos);' },
      { id: 'w4', kind: 'audio', title: 'Play SFX Event', detail: 'Spatial sound cue', x: 472, y: 196, codeLine: 'audio.play_event("plasma_pulse", transform.position);' },
      { id: 'w5', kind: 'action', title: 'Show Subtitle', detail: 'Dispatch HUD message', x: 700, y: 136, codeLine: 'hud.push_subtitle("Drop pod inbound.");' },
    ],
    edges: [
      { id: 'we1', from: 'w1', to: 'w2' },
      { id: 'we2', from: 'w2', to: 'w3' },
      { id: 'we3', from: 'w2', to: 'w4' },
      { id: 'we4', from: 'w3', to: 'w5' },
    ],
  },
  {
    id: 'cinematic_cut',
    name: 'Cinematic Intro Cut',
    category: 'Sequencer',
    summary: 'Runs on scene start to smoothly blend into the hero camera, spin focal monolith, and display intro copy.',
    nodes: [
      { id: 'c1', kind: 'event', title: 'On Begin Play', detail: 'Fires once on scene load', x: 24, y: 164, codeLine: '// Triggered on frame 0' },
      { id: 'c2', kind: 'action', title: 'Blend Camera', detail: 'Smooth dolly cut', x: 248, y: 92, codeLine: 'camera.blend_to("hero_cam", 1.25);' },
      { id: 'c3', kind: 'audio', title: 'Play SFX Event', detail: 'Intro ambience bed', x: 248, y: 236, codeLine: 'audio.play_event("ambient_chord", transform.position);' },
      { id: 'c4', kind: 'action', title: 'Rotate Entity', detail: 'Hero showcase spin', x: 478, y: 92, codeLine: 'transform.rotation_deg.y += 18.0 * dt;' },
      { id: 'c5', kind: 'action', title: 'Show Subtitle', detail: 'Mission briefing text', x: 478, y: 236, codeLine: 'hud.push_subtitle("Unit 01: Stabilize orbital relay.");' },
    ],
    edges: [
      { id: 'ce1', from: 'c1', to: 'c2' },
      { id: 'ce2', from: 'c1', to: 'c3' },
      { id: 'ce3', from: 'c2', to: 'c4' },
      { id: 'ce4', from: 'c3', to: 'c5' },
    ],
  },
  {
    id: 'proximity_fx_control',
    name: 'BP_ProximityControl (FX)',
    category: 'VFX Proximity',
    summary: '3-lane EventGraph: OuterSphere BeginOverlap/EndOverlap gates & Tick Distance MapRangeClamped driving NS_SteamVent Intensity and M_WarningLamp Pulse.',
    nodes: [
      { id: 'px1', kind: 'event', title: 'BeginOverlap (Outer)', detail: 'Other == PlayerPawn', x: 24, y: 42, codeLine: 'if overlap_outer.entered(player_pawn) {' },
      { id: 'px2', kind: 'action', title: 'Activate NS_SteamVent', detail: 'Enable steam & pulse', x: 256, y: 42, codeLine: 'niagara.activate("NS_SteamVent"); lamp.set_active(true);' },
      { id: 'px3', kind: 'event', title: 'On Tick (Distance)', detail: 'GetPlayerPawn->Dist', x: 24, y: 176, codeLine: 'let dist = player_pos.distance(transform.position);' },
      { id: 'px4', kind: 'condition', title: 'MapRangeClamped', detail: 'Inner 2.6m -> Outer 6.2m', x: 256, y: 176, codeLine: 'let danger = ((6.2 - dist) / (6.2 - 2.6)).clamp(0.0, 1.0);' },
      { id: 'px5', kind: 'action', title: 'Set Niagara Intensity', detail: 'Steam <=0.78 -> Fire >=0.85', x: 488, y: 120, codeLine: 'niagara.set_float("Intensity", 0.35 + danger * 0.65);' },
      { id: 'px6', kind: 'action', title: 'Set Lamp Pulse & HUD', detail: 'DANGER % LED Overlay', x: 488, y: 232, codeLine: 'lamp.pulse_intensity = 0.4 + danger * 4.6; hud.danger_pct = danger;' },
      { id: 'px7', kind: 'event', title: 'EndOverlap (Outer)', detail: 'Reset Intensity=0', x: 24, y: 312, codeLine: 'if overlap_outer.exited(player_pawn) {' },
      { id: 'px8', kind: 'action', title: 'Deactivate Steam & Lamp', detail: 'Idle standby mode', x: 256, y: 312, codeLine: 'niagara.set_float("Intensity", 0.0); hud.danger_pct = 0.0; }' },
    ],
    edges: [
      { id: 'pe1', from: 'px1', to: 'px2' },
      { id: 'pe2', from: 'px3', to: 'px4' },
      { id: 'pe3', from: 'px4', to: 'px5' },
      { id: 'pe4', from: 'px4', to: 'px6' },
      { id: 'pe5', from: 'px7', to: 'px8' },
    ],
  },
];

interface VisualScriptingWorkspaceProps {
  onSaveRust: (fileName: string, code: string) => Promise<void>;
  onLog: (level: 'info' | 'success' | 'warn', source: string, msg: string) => void;
}

export const VisualScriptingWorkspace: React.FC<VisualScriptingWorkspaceProps> = ({
  onSaveRust,
  onLog,
}) => {
  const [activeWorkflowId, setActiveWorkflowId] = useState<string>(WORKFLOW_PRESETS[0].id);
  const [nodes, setNodes] = useState<BpNode[]>(WORKFLOW_PRESETS[0].nodes);
  const [edges, setEdges] = useState<BpEdge[]>(WORKFLOW_PRESETS[0].edges);
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const [activeTraceId, setActiveTraceId] = useState<string | null>(null);
  const [activeEdgeId, setActiveEdgeId] = useState<string | null>(null);
  const [traceLog, setTraceLog] = useState<string[]>([]);
  const [showRust, setShowRust] = useState(true);
  const [paletteFilter, setPaletteFilter] = useState<'all' | BpKind>('all');
  const [drag, setDrag] = useState<{ id: string; ox: number; oy: number } | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const traceTimersRef = useRef<number[]>([]);

  const loadWorkflow = (wf: BlueprintWorkflow) => {
    traceTimersRef.current.forEach((id) => window.clearTimeout(id));
    traceTimersRef.current = [];
    setActiveTraceId(null);
    setActiveEdgeId(null);
    setTraceLog([]);
    setConnectFrom(null);
    setActiveWorkflowId(wf.id);
    setNodes(wf.nodes.map((n) => ({ ...n })));
    setEdges(wf.edges.map((e) => ({ ...e })));
    onLog('info', 'Blueprints', `Loaded workflow "${wf.name}" (${wf.nodes.length} nodes).`);
  };

  const fitLayout = () => {
    if (nodes.length === 0) return;
    const cols: Record<BpKind, number> = {
      event: 0,
      condition: 1,
      physics: 2,
      action: 2,
      audio: 2,
      ai: 2,
    };
    const colBuckets: Record<number, BpNode[]> = { 0: [], 1: [], 2: [] };
    nodes.forEach((n) => {
      const c = cols[n.kind];
      colBuckets[c].push(n);
    });
    const nextNodes = nodes.map((n) => {
      const c = cols[n.kind];
      const bucket = colBuckets[c];
      const idx = bucket.findIndex((b) => b.id === n.id);
      const totalH = bucket.length * 98;
      const startY = Math.max(24, Math.round((CANVAS_H - totalH) / 2));
      return { ...n, x: 24 + c * 226, y: startY + idx * 98 };
    });
    setNodes(nextNodes);
    onLog('info', 'Blueprints', 'Auto-arranged blueprint layout to fit viewport.');
  };

  const orderedNodes = useMemo(() => {
    const roots = nodes.filter((n) => n.kind === 'event');
    const visited = new Set<string>();
    const result: BpNode[] = [];
    const dfs = (id: string) => {
      if (visited.has(id)) return;
      visited.add(id);
      const node = nodes.find((n) => n.id === id);
      if (node) result.push(node);
      for (const e of edges.filter((ed) => ed.from === id)) dfs(e.to);
    };
    roots.forEach((r) => dfs(r.id));
    return result;
  }, [nodes, edges]);

  const validationIssues = useMemo(() => {
    const issues: string[] = [];
    if (!nodes.some((n) => n.kind === 'event')) {
      issues.push('Graph has no Event entry node.');
    }
    const connected = new Set<string>();
    edges.forEach((e) => {
      connected.add(e.from);
      connected.add(e.to);
    });
    const orphans = nodes.filter((n) => n.kind !== 'event' && !connected.has(n.id));
    if (orphans.length > 0) {
      issues.push(`${orphans.length} unreachable node(s): ${orphans.map((o) => o.title).join(', ')}`);
    }
    return issues;
  }, [nodes, edges]);

  const generatedRust = useMemo(() => {
    const wfName = WORKFLOW_PRESETS.find((w) => w.id === activeWorkflowId)?.name ?? 'Custom Blueprint';
    const conditionNode = orderedNodes.find((n) => n.kind === 'condition');
    const bodyNodes = orderedNodes.filter((n) => n.kind !== 'event' && n.id !== conditionNode?.id);

    const lines: string[] = [];
    if (conditionNode) {
      lines.push(`    ${conditionNode.codeLine}`);
      bodyNodes.forEach((n) => lines.push(`        ${n.codeLine}`));
      if (bodyNodes.length === 0) lines.push('        // Connect action nodes inside branch');
      lines.push('    }');
    } else if (bodyNodes.length > 0) {
      bodyNodes.forEach((n) => lines.push(`    ${n.codeLine}`));
    } else {
      lines.push('    // Add connected nodes to generate ECS logic');
    }

    return `//! Generated by AETHER FORGE Game Logic Studio
//! Workflow: ${wfName}
use af_ecs::{AiState, AudioBus, Transform};
use glam::Vec3;

pub struct BlueprintState {
    pub active: bool,
    pub health: f32,
    pub core_temp: f32,
}

pub fn tick_blueprint(
    dt: f32,
    state: &mut BlueprintState,
    transform: &mut Transform,
) {
    let _ = (dt, &mut *state, &mut *transform);
${lines.join('\n')}
}
`;
  }, [orderedNodes, activeWorkflowId]);

  const runVisualTrace = () => {
    traceTimersRef.current.forEach((id) => window.clearTimeout(id));
    traceTimersRef.current = [];
    setTraceLog([]);
    setActiveEdgeId(null);

    if (orderedNodes.length === 0) {
      onLog('warn', 'Blueprints', 'No entry event node to execute.');
      return;
    }

    orderedNodes.forEach((node, idx) => {
      const t = window.setTimeout(() => {
        const incoming = edges.find((ed) => ed.to === node.id);
        setActiveTraceId(node.id);
        setActiveEdgeId(incoming?.id ?? null);
        const ms = (0.12 + idx * 0.08).toFixed(2);
        setTraceLog((prev) => [...prev, `[${ms}ms] ${node.kind.toUpperCase()} · ${node.title} -> ${node.codeLine}`]);
        if (idx === orderedNodes.length - 1) {
          const endTimer = window.setTimeout(() => {
            setActiveTraceId(null);
            setActiveEdgeId(null);
          }, 600);
          traceTimersRef.current.push(endTimer);
          onLog('success', 'Blueprints', `Traced ${orderedNodes.length} node(s) cleanly.`);
        }
      }, idx * 340);
      traceTimersRef.current.push(t);
    });
  };

  const addNode = (tpl: Omit<BpNode, 'id' | 'x' | 'y'>) => {
    const id = `bp_${Date.now().toString(36)}`;
    setNodes((prev) => [
      ...prev,
      { ...tpl, id, x: 100 + (prev.length % 4) * 70, y: 60 + (prev.length % 4) * 72 },
    ]);
  };

  const exportWorkflowJson = () => {
    const wf = WORKFLOW_PRESETS.find((w) => w.id === activeWorkflowId);
    const payload = {
      name: wf?.name ?? 'Custom Blueprint',
      version: '1.0.0',
      nodes,
      edges,
      rustPreview: generatedRust,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `blueprint-${activeWorkflowId}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onLog('success', 'Blueprints', `Exported blueprint-${activeWorkflowId}.json`);
  };

  const filteredPalette =
    paletteFilter === 'all' ? NODE_PALETTE : NODE_PALETTE.filter((n) => n.kind === paletteFilter);

  const renderRustLine = (line: string, index: number) => {
    let colorClass = 'text-[#cbd5e1]';
    if (line.trimStart().startsWith('//')) colorClass = 'text-[#64748b] italic';
    else if (line.startsWith('use ') || line.startsWith('pub fn ') || line.startsWith('pub struct ')) {
      colorClass = 'text-cyan-300';
    } else if (line.trimStart().startsWith('if ') || line.trimStart().startsWith('let ')) {
      colorClass = 'text-amber-300';
    } else if (line.includes('audio.') || line.includes('hud.')) {
      colorClass = 'text-pink-300';
    } else if (line.includes('ai_squad.') || line.includes('ai.')) {
      colorClass = 'text-violet-300';
    }
    return (
      <div key={index} className="flex leading-[1.6] hover:bg-[#141c2b] px-1 rounded-sm">
        <span className="w-7 shrink-0 text-right pr-2.5 select-none text-[#3d4d66] tabular-nums">
          {index + 1}
        </span>
        <span className={`${colorClass} whitespace-pre`}>{line || ' '}</span>
      </div>
    );
  };

  return (
    <div className="flex flex-1 min-h-0 w-full bg-[#070a10] overflow-hidden">
      {/* Node Palette */}
      <aside className="w-56 shrink-0 flex flex-col bg-[#0d111a] border-r border-[#1c2638] min-h-0">
        <div className="px-3 h-10 flex items-center justify-between border-b border-[#1c2638] shrink-0">
          <span className="text-[12px] font-semibold text-[#eef2f8]">Node Library</span>
          <span className="text-[10.5px] font-mono text-[#64748b] tabular-nums">{filteredPalette.length}</span>
        </div>

        <div className="px-2 py-2 flex flex-wrap gap-1 border-b border-[#1c2638] shrink-0">
          {(['all', 'event', 'condition', 'action', 'physics', 'audio', 'ai'] as const).map((k) => (
            <button
              key={k}
              onClick={() => setPaletteFilter(k)}
              className={`px-1.5 py-0.5 text-[10px] rounded capitalize cursor-pointer whitespace-nowrap transition-colors ${
                paletteFilter === k
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-[#7c8aa0] hover:text-[#cbd5e1] border border-transparent'
              }`}
            >
              {k}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredPalette.map((tpl) => (
            <button
              key={tpl.title}
              onClick={() => addNode(tpl)}
              className="w-full text-left px-2.5 py-2 rounded bg-[#111724] hover:bg-[#182235] border border-[#1c2638] hover:border-cyan-500/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-[11.5px] font-medium text-[#e2e8f0]">
                <span className="flex items-center gap-1.5 truncate">
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: KIND_COLOR[tpl.kind] }}
                  />
                  <span className="truncate">{tpl.title}</span>
                </span>
                <Plus className="w-3 h-3 shrink-0 text-[#64748b]" />
              </div>
              <div className="text-[10px] text-[#7c8aa0] mt-0.5 capitalize truncate">
                {tpl.kind} · {tpl.detail}
              </div>
            </button>
          ))}
        </div>
      </aside>

      {/* Center Graph Canvas */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Toolbar */}
        <div className="flex items-center justify-between gap-2 px-3 h-10 bg-[#0d111a] border-b border-[#1c2638] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-[12px] font-semibold text-[#eef2f8] whitespace-nowrap">
              Event Graph
            </span>
            {validationIssues.length === 0 ? (
              <span className="flex items-center gap-1 text-[11px] text-emerald-400 whitespace-nowrap">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Valid · {nodes.length} nodes
              </span>
            ) : (
              <span
                className="flex items-center gap-1 text-[11px] text-amber-300 whitespace-nowrap truncate"
                title={validationIssues.join(' | ')}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {validationIssues.length} warning(s)
              </span>
            )}
            {connectFrom && (
              <button
                onClick={() => setConnectFrom(null)}
                className="flex items-center gap-1 text-[10.5px] text-amber-300 hover:text-amber-200 whitespace-nowrap cursor-pointer"
              >
                Wiring pin · Cancel
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={fitLayout}
              className="flex items-center gap-1 px-2 h-7 text-[11px] bg-[#141c2c] hover:bg-[#1d283e] text-[#cbd5e1] border border-[#24324a] rounded whitespace-nowrap cursor-pointer"
            >
              <Maximize2 className="w-3 h-3" />
              Fit
            </button>
            <button
              onClick={exportWorkflowJson}
              className="flex items-center gap-1 px-2 h-7 text-[11px] bg-[#141c2c] hover:bg-[#1d283e] text-[#cbd5e1] border border-[#24324a] rounded whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3 h-3" />
              JSON
            </button>
            <button
              onClick={runVisualTrace}
              className="flex items-center gap-1 px-2.5 h-7 text-[11px] font-semibold bg-cyan-500 hover:bg-cyan-400 text-[#041016] rounded whitespace-nowrap cursor-pointer"
            >
              <Play className="w-3 h-3" />
              Run Trace
            </button>
            <button
              onClick={() => setShowRust((v) => !v)}
              className={`flex items-center gap-1 px-2.5 h-7 text-[11px] border rounded whitespace-nowrap cursor-pointer ${
                showRust
                  ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200'
                  : 'bg-[#141c2c] border-[#24324a] text-[#cbd5e1]'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              Rust
            </button>
          </div>
        </div>

        {/* Ready-Made Workflows Strip */}
        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[#090d14] border-b border-[#1c2638] overflow-x-auto shrink-0">
          <span className="text-[10.5px] text-[#64748b] uppercase tracking-wider mr-1 whitespace-nowrap shrink-0">
            Workflows
          </span>
          {WORKFLOW_PRESETS.map((wf) => {
            const active = wf.id === activeWorkflowId;
            return (
              <button
                key={wf.id}
                onClick={() => loadWorkflow(wf)}
                title={wf.summary}
                className={`px-2.5 py-1 text-[11px] rounded border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200 font-medium'
                    : 'bg-[#111724] border-[#1c2638] text-[#94a3b8] hover:text-[#e2e8f0] hover:border-[#2a3954]'
                }`}
              >
                {wf.name}
              </button>
            );
          })}
        </div>

        {/* Interactive Node Canvas */}
        <div
          ref={canvasRef}
          onPointerMove={(e) => {
            if (!drag || !canvasRef.current) return;
            const rect = canvasRef.current.getBoundingClientRect();
            const nx = Math.max(8, Math.min(CANVAS_W - NODE_WIDTH - 8, Math.round(e.clientX - rect.left + canvasRef.current.scrollLeft - drag.ox)));
            const ny = Math.max(8, Math.min(CANVAS_H - NODE_HEIGHT - 8, Math.round(e.clientY - rect.top + canvasRef.current.scrollTop - drag.oy)));
            setNodes((prev) => prev.map((n) => (n.id === drag.id ? { ...n, x: nx, y: ny } : n)));
          }}
          onPointerUp={() => setDrag(null)}
          onPointerLeave={() => setDrag(null)}
          onClick={(e) => {
            if (e.target === canvasRef.current) setConnectFrom(null);
          }}
          className="relative flex-1 min-h-0 overflow-auto bg-[#070a10]"
          style={{
            backgroundImage: 'radial-gradient(#1f2b40 1px, transparent 1px)',
            backgroundSize: '22px 22px',
          }}
        >
          <div className="relative" style={{ width: CANVAS_W, height: CANVAS_H }}>
            <svg className="absolute inset-0 w-full h-full pointer-events-auto">
              <defs>
                <marker id="af-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#475569" />
                </marker>
                <marker id="af-arrow-active" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#22d3ee" />
                </marker>
              </defs>
              {edges.map((e) => {
                const fn = nodes.find((n) => n.id === e.from);
                const tn = nodes.find((n) => n.id === e.to);
                if (!fn || !tn) return null;
                const x1 = fn.x + NODE_WIDTH;
                const y1 = fn.y + 46;
                const x2 = tn.x;
                const y2 = tn.y + 46;
                const dx = Math.max(46, Math.abs(x2 - x1) * 0.48);
                const active = activeEdgeId === e.id || activeTraceId === e.to;
                const stroke = active ? '#22d3ee' : KIND_COLOR[fn.kind];
                return (
                  <g
                    key={e.id}
                    className="cursor-pointer group"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setEdges((prev) => prev.filter((ed) => ed.id !== e.id));
                      onLog('info', 'Blueprints', 'Removed execution wire.');
                    }}
                  >
                    <path
                      d={`M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={12}
                    />
                    <path
                      d={`M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`}
                      fill="none"
                      stroke={stroke}
                      strokeOpacity={active ? 1 : 0.72}
                      strokeWidth={active ? 3 : 2}
                      markerEnd={active ? 'url(#af-arrow-active)' : 'url(#af-arrow)'}
                    />
                  </g>
                );
              })}
            </svg>

            {nodes.map((node) => {
              const accent = KIND_COLOR[node.kind];
              const isTracing = activeTraceId === node.id;
              return (
                <div
                  key={node.id}
                  onPointerDown={(e) => {
                    if ((e.target as HTMLElement).closest('button')) return;
                    const rect = canvasRef.current?.getBoundingClientRect();
                    if (!rect || !canvasRef.current) return;
                    setDrag({
                      id: node.id,
                      ox: e.clientX - rect.left + canvasRef.current.scrollLeft - node.x,
                      oy: e.clientY - rect.top + canvasRef.current.scrollTop - node.y,
                    });
                  }}
                  style={{ left: node.x, top: node.y, width: NODE_WIDTH }}
                  className={`absolute rounded-md bg-[#111724] border shadow-xl select-none cursor-grab active:cursor-grabbing transition-shadow ${
                    isTracing ? 'border-cyan-400 shadow-cyan-500/25' : 'border-[#253249]'
                  }`}
                >
                  <div
                    className="flex items-center justify-between px-2.5 h-7 rounded-t-md border-b border-[#1f2b40]"
                    style={{ backgroundColor: `${accent}1e` }}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: accent }} />
                      <span className="text-[11px] font-semibold text-[#eef2f8] truncate">{node.title}</span>
                    </span>
                    <button
                      onClick={() => {
                        setNodes((prev) => prev.filter((n) => n.id !== node.id));
                        setEdges((prev) => prev.filter((ed) => ed.from !== node.id && ed.to !== node.id));
                      }}
                      title="Delete node"
                      className="text-[#64748b] hover:text-rose-400 cursor-pointer shrink-0 ml-1"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="px-2.5 h-[40px] text-[10.5px] text-[#94a3b8] flex items-center justify-between gap-2">
                    <button
                      onClick={() => {
                        if (connectFrom && connectFrom !== node.id) {
                          setEdges((prev) => [
                            ...prev.filter((ed) => !(ed.from === connectFrom && ed.to === node.id)),
                            { id: `e_${Date.now()}`, from: connectFrom, to: node.id },
                          ]);
                          setConnectFrom(null);
                        }
                      }}
                      title="Input exec pin"
                      className={`w-3 h-3 -ml-4 rounded-full border-2 border-[#070a10] cursor-pointer shrink-0 transition-transform hover:scale-125 ${
                        connectFrom && connectFrom !== node.id ? 'bg-amber-400' : 'bg-[#64748b]'
                      }`}
                    />
                    <span className="truncate">{node.detail}</span>
                    <button
                      onClick={() => setConnectFrom(node.id)}
                      title="Output exec pin"
                      className="w-3 h-3 -mr-4 rounded-full border-2 border-[#070a10] cursor-pointer shrink-0 transition-transform hover:scale-125"
                      style={{ backgroundColor: connectFrom === node.id ? '#fbbf24' : accent }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Execution Trace Drawer */}
        {traceLog.length > 0 && (
          <div className="h-24 overflow-y-auto px-3 py-2 bg-[#0a0f17] border-t border-[#1c2638] font-mono text-[11px] shrink-0">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] uppercase tracking-wider text-cyan-400 font-sans font-semibold">
                Execution Trace
              </span>
              <button
                onClick={() => setTraceLog([])}
                className="text-[10px] font-sans text-[#64748b] hover:text-[#cbd5e1] cursor-pointer"
              >
                Clear
              </button>
            </div>
            <div className="space-y-0.5 text-[#a7f3d0]">
              {traceLog.map((line, i) => (
                <div key={i} className="truncate tabular-nums">
                  {line}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Non-Clipped Rust Output Panel */}
      {showRust && (
        <aside className="w-[330px] xl:w-[376px] shrink-0 flex flex-col bg-[#0a0e16] border-l border-[#1c2638] min-h-0">
          <div className="flex items-center justify-between gap-2 px-3 h-10 border-b border-[#1c2638] shrink-0">
            <span className="text-[12px] font-semibold text-[#eef2f8] whitespace-nowrap">
              Generated Rust
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(generatedRust);
                  onLog('info', 'Blueprints', 'Copied generated Rust ECS code.');
                }}
                className="flex items-center gap-1 px-2 h-6 text-[11px] bg-[#141c2c] hover:bg-[#1d283e] text-[#cbd5e1] border border-[#24324a] rounded whitespace-nowrap cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                Copy
              </button>
              <button
                onClick={() => onSaveRust('crates/af_scene/src/blueprint_gen.rs', generatedRust)}
                className="flex items-center gap-1 px-2.5 h-6 text-[11px] font-semibold bg-cyan-500 hover:bg-cyan-400 text-[#041016] rounded whitespace-nowrap cursor-pointer"
              >
                <Save className="w-3 h-3" />
                Save
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-auto p-2.5 font-mono text-[11px]">
            {generatedRust.split('\n').map(renderRustLine)}
          </div>
          <div className="px-3 py-2 border-t border-[#1c2638] text-[10.5px] text-[#64748b] flex items-center justify-between shrink-0">
            <span>Target: af_ecs::tick_blueprint</span>
            <span className="tabular-nums font-mono">{orderedNodes.length} exec ops</span>
          </div>
        </aside>
      )}
    </div>
  );
};
