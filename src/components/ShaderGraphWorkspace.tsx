import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Box, Circle, Code2, Link2, Maximize2, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { ShaderEdgeData, ShaderNodeData, ShaderNodeKind, ShaderPreset } from '../types/engine';
import { SHADER_PRESETS } from '../engine/presets';
import { compileShaderGraph, createCompiledShaderMaterial, type CompiledShader } from '../engine/shaderCompiler';

interface ShaderGraphWorkspaceProps {
  selectedObjectName: string | null;
  onApplyShaderToSelected: (shaderId: string, name: string, compiled: CompiledShader) => void;
  onRegisterShader: (shaderId: string, name: string, compiled: CompiledShader) => void;
}

type PreviewMeshShape = 'sphere' | 'torus_knot' | 'cube';

const NODE_COLORS: Record<ShaderNodeKind, string> = {
  time: '#10b981',
  uv: '#10b981',
  noise: '#38bdf8',
  sin: '#3b82f6',
  cos: '#3b82f6',
  remap: '#8b5cf6',
  fresnel: '#06b6d4',
  color: '#f59e0b',
  mix: '#a855f7',
  multiply: '#6366f1',
  combine_rgba: '#ec4899',
  output: '#22d3ee',
};

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const ShaderPreviewStage: React.FC<{
  compiled: CompiledShader;
  shape: PreviewMeshShape;
  exposure: number;
}> = ({ compiled, shape, exposure }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const matRef = useRef<THREE.ShaderMaterial | null>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);
  const haloRef = useRef<THREE.Mesh | null>(null);
  const exposureRef = useRef(exposure);
  exposureRef.current = exposure;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const isSoftwareGl = detectSoftwareGl();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth || 320, el.clientHeight || 220);
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      36,
      (el.clientWidth || 320) / Math.max(1, el.clientHeight || 220),
      0.1,
      40
    );
    camera.position.set(0, 0.35, 3.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.0;
    controls.maxDistance = 6.2;
    controls.autoRotate = !isSoftwareGl;
    controls.autoRotateSpeed = 0.85;

    const mat = createCompiledShaderMaterial(compiled);
    matRef.current = mat;

    const geom = new THREE.SphereGeometry(1.06, 72, 54);
    const mesh = new THREE.Mesh(geom, mat);
    meshRef.current = mesh;
    scene.add(mesh);

    // Subtle atmospheric outer glow shell (grounding the shader ball in space)
    const haloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      uniforms: { uColor: { value: new THREE.Color('#22d3ee') } },
      vertexShader: `
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vN = normalize(mat3(modelMatrix) * normal);
          vV = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          float rim = pow(clamp(0.65 - dot(vN, vV), 0.0, 1.0), 3.2);
          gl_FragColor = vec4(uColor * rim * 0.45, rim * 0.55);
        }
      `,
    });
    const halo = new THREE.Mesh(new THREE.SphereGeometry(1.26, 36, 28), haloMat);
    haloRef.current = halo;
    scene.add(halo);

    // Subtle calibrated studio pedestal ring
    const ringGeo = new THREE.RingGeometry(1.12, 1.15, 72);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#1e293b',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.7,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -1.24;
    scene.add(ring);

    let frameId = 0;
    let disposed = false;
    const start = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const t = (performance.now() - start) * 0.001;
      if (matRef.current?.uniforms.uTime) matRef.current.uniforms.uTime.value = t;
      if (matRef.current?.uniforms.uExposure) matRef.current.uniforms.uExposure.value = exposureRef.current;
      controls.update();
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };
    tick();

    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(el);

    return () => {
      disposed = true;
      ro.disconnect();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.dispose();
      meshRef.current?.geometry.dispose();
      matRef.current?.dispose();
      halo.geometry.dispose();
      haloMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    mesh.geometry.dispose();
    if (shape === 'torus_knot') {
      mesh.geometry = new THREE.TorusKnotGeometry(0.72, 0.25, 160, 28);
    } else if (shape === 'cube') {
      mesh.geometry = new THREE.BoxGeometry(1.42, 1.42, 1.42, 16, 16, 16);
    } else {
      mesh.geometry = new THREE.SphereGeometry(1.06, 72, 54);
    }
    if (haloRef.current) {
      haloRef.current.visible = shape === 'sphere';
    }
  }, [shape]);

  useEffect(() => {
    const current = matRef.current;
    if (!current) return;
    current.vertexShader = compiled.vertexShader;
    current.fragmentShader = compiled.fragmentShader;
    current.needsUpdate = true;
    const haloMat = haloRef.current?.material as THREE.ShaderMaterial | undefined;
    if (haloMat?.uniforms.uColor) {
      const colorHex =
        compiled.pattern === 'plasma' || compiled.pattern === 'black_hole'
          ? '#fb923c'
          : compiled.pattern === 'aurora'
            ? '#10b981'
            : compiled.pattern === 'quantum_crystal'
              ? '#a855f7'
              : '#22d3ee';
      haloMat.uniforms.uColor.value.set(colorHex);
    }
  }, [compiled]);

  return <div ref={containerRef} className="w-full h-full min-h-[210px]" />;
};

export const ShaderGraphWorkspace: React.FC<ShaderGraphWorkspaceProps> = ({
  selectedObjectName,
  onApplyShaderToSelected,
  onRegisterShader,
}) => {
  const [activePreset, setActivePreset] = useState<ShaderPreset>(SHADER_PRESETS[0]);
  const [nodes, setNodes] = useState<ShaderNodeData[]>(SHADER_PRESETS[0].nodes);
  const [edges, setEdges] = useState<ShaderEdgeData[]>(SHADER_PRESETS[0].edges);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [connectingFrom, setConnectingFrom] = useState<{ nodeId: string; portId: string } | null>(null);
  const [showCode, setShowCode] = useState<'none' | 'glsl' | 'wgsl'>('none');
  const [previewShape, setPreviewShape] = useState<PreviewMeshShape>('sphere');
  const [exposure, setExposure] = useState(1.12);
  const [filter, setFilter] = useState('');
  const [dragState, setDragState] = useState<{ id: string; ox: number; oy: number } | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'generative' | 'surface' | 'environment'>('all');
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const compiled = useMemo(() => compileShaderGraph(nodes, edges), [nodes, edges]);

  useEffect(() => {
    onRegisterShader(activePreset.id, activePreset.name, compiled);
  }, [activePreset.id, activePreset.name, compiled, onRegisterShader]);

  const loadPreset = (preset: ShaderPreset) => {
    setActivePreset(preset);
    setNodes(preset.nodes.map((n) => ({ ...n, params: { ...n.params } })));
    setEdges(preset.edges.map((e) => ({ ...e })));
    setSelectedNodeId(null);
    setConnectingFrom(null);
  };

  const autoArrange = () => {
    setNodes((prev) =>
      prev.map((n, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        return { ...n, x: 24 + col * 204, y: 28 + row * 150 };
      })
    );
  };

  const handleNodePointerDown = (e: React.PointerEvent, node: ShaderNodeData) => {
    if ((e.target as HTMLElement).closest('button,input,select')) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    setSelectedNodeId(node.id);
    setDragState({
      id: node.id,
      ox: e.clientX - rect.left + (canvasRef.current?.scrollLeft ?? 0) - node.x,
      oy: e.clientY - rect.top + (canvasRef.current?.scrollTop ?? 0) - node.y,
    });
  };

  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    if (!dragState || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const nx = Math.max(12, Math.round(e.clientX - rect.left + canvasRef.current.scrollLeft - dragState.ox));
    const ny = Math.max(12, Math.round(e.clientY - rect.top + canvasRef.current.scrollTop - dragState.oy));
    setNodes((prev) => prev.map((n) => (n.id === dragState.id ? { ...n, x: nx, y: ny } : n)));
  };

  const addNode = (kind: ShaderNodeKind) => {
    const id = `n_${Date.now().toString(36)}`;
    const base: ShaderNodeData = {
      id,
      kind,
      label: kind.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      x: 120 + (nodes.length % 3) * 180,
      y: 60 + (nodes.length % 2) * 130,
      inputs:
        kind === 'time' || kind === 'uv' || kind === 'color' || kind === 'fresnel'
          ? []
          : [{ id: 'a', label: 'in', type: 'float' }],
      outputs: kind === 'output' ? [] : [{ id: 'out', label: 'out', type: kind === 'color' ? 'vec3' : 'float' }],
      params:
        kind === 'color'
          ? { color: '#22d3ee' }
          : kind === 'time'
            ? { speed: 1.0 }
            : kind === 'noise'
              ? { scale: 4.5 }
              : kind === 'sin'
                ? { frequency: 2.2 }
                : kind === 'fresnel'
                  ? { power: 2.5 }
                  : {},
    };
    setNodes((prev) => [...prev, base]);
    setSelectedNodeId(id);
  };

  const connectPort = (toNode: string, toPort: string) => {
    if (!connectingFrom || connectingFrom.nodeId === toNode) {
      setConnectingFrom(null);
      return;
    }
    const id = `e_${Date.now().toString(36)}`;
    setEdges((prev) => [
      ...prev.filter((e) => !(e.toNode === toNode && e.toPort === toPort)),
      { id, fromNode: connectingFrom.nodeId, fromPort: connectingFrom.portId, toNode, toPort },
    ]);
    setConnectingFrom(null);
  };

  const filteredPresets = SHADER_PRESETS.filter(
    (p) =>
      (categoryFilter === 'all' || p.category === categoryFilter) &&
      p.name.toLowerCase().includes(filter.toLowerCase())
  );

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? null;

  return (
    <div className="flex flex-1 min-h-0 w-full bg-[#070a10] overflow-hidden">
      {/* Preset Library Sidebar */}
      <aside className="w-64 shrink-0 flex flex-col bg-[#0c111b] border-r border-[#1e273a] min-h-0">
        <div className="px-3.5 py-3 border-b border-[#1e273a] space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[13px] font-semibold text-[#eef2f8]">Material Shaders</h2>
            <span className="text-[11px] font-mono tabular-nums text-[#64748b]">{SHADER_PRESETS.length}</span>
          </div>
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search shaders..."
            className="w-full h-8 px-2.5 text-[12px] bg-[#070a10] border border-[#1e273a] focus:border-cyan-500/50 rounded-md text-[#e2e8f0] placeholder:text-[#526076] outline-none"
          />
          <div className="flex items-center gap-1 bg-[#070a10] p-0.5 rounded-md border border-[#1a2233]">
            {(['all', 'generative', 'surface', 'environment'] as const).map((cat) => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`flex-1 py-1 text-[10px] font-medium capitalize rounded transition-colors cursor-pointer ${
                  categoryFilter === cat ? 'bg-[#1a2438] text-cyan-200' : 'text-[#73839c] hover:text-[#cbd5e1]'
                }`}
              >
                {cat === 'environment' ? 'env' : cat}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
          {filteredPresets.map((preset) => (
            <button
              key={preset.id}
              onClick={() => loadPreset(preset)}
              className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                activePreset.id === preset.id
                  ? 'bg-[#131d2e] border-cyan-500/50 text-white'
                  : 'bg-[#101622] border-[#1c2536] hover:border-[#2d3b54] text-[#cbd5e1]'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[12.5px] font-semibold truncate">{preset.name}</span>
                <span className="text-[10.5px] text-[#6d7f99] shrink-0">{preset.category}</span>
              </div>
              <p className="text-[11px] text-[#8392a8] mt-1 leading-snug line-clamp-2">{preset.description}</p>
            </button>
          ))}
        </div>
      </aside>

      {/* Center Stage + Node Graph */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Toolbar */}
        <div className="flex items-center justify-between gap-2 px-3 h-10 bg-[#0d121d] border-b border-[#1e273a] shrink-0 overflow-x-auto">
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <span className="text-[13px] font-semibold text-[#eef2f8] whitespace-nowrap">{activePreset.name}</span>
            <span className="text-[11px] text-[#64748b] tabular-nums whitespace-nowrap">
              {nodes.length} nodes · {edges.length} links
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {(['noise', 'color', 'fresnel', 'sin'] as ShaderNodeKind[]).map((k) => (
              <button
                key={k}
                onClick={() => addNode(k)}
                className="flex items-center gap-1 px-2 h-7 text-[11px] bg-[#141c2c] hover:bg-[#1e2940] text-[#cbd5e1] border border-[#253147] rounded capitalize cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3 h-3" />
                {k}
              </button>
            ))}
            <button
              onClick={autoArrange}
              title="Fit & Arrange Nodes"
              className="flex items-center gap-1 px-2 h-7 text-[11px] bg-[#141c2c] hover:bg-[#1e2940] text-[#cbd5e1] border border-[#253147] rounded cursor-pointer whitespace-nowrap"
            >
              <Maximize2 className="w-3 h-3" />
              Fit
            </button>
            <button
              onClick={() => setShowCode((c) => (c === 'none' ? 'glsl' : c === 'glsl' ? 'wgsl' : 'none'))}
              className="flex items-center gap-1 px-2.5 h-7 text-[11px] bg-[#141c2c] hover:bg-[#1e2940] text-[#cbd5e1] border border-[#253147] rounded cursor-pointer whitespace-nowrap"
            >
              <Code2 className="w-3.5 h-3.5" />
              {showCode === 'none' ? 'Code' : showCode === 'glsl' ? 'GLSL' : 'WGSL'}
            </button>
            <button
              onClick={() => onApplyShaderToSelected(activePreset.id, activePreset.name, compiled)}
              disabled={!selectedObjectName}
              className="flex items-center gap-1.5 px-3 h-7 text-[11px] font-semibold bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-[#041016] rounded cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3 h-3" />
              {selectedObjectName ? `Apply to ${selectedObjectName}` : 'Select Object'}
            </button>
          </div>
        </div>

        {/* High-Fidelity 3D Shader Stage */}
        <div
          className="relative h-[240px] shrink-0 border-b border-[#1e273a] overflow-hidden"
          style={{
            background:
              'radial-gradient(circle at 50% 44%, #16233a 0%, #090d16 58%, #05070c 100%)',
          }}
        >
          <ShaderPreviewStage compiled={compiled} shape={previewShape} exposure={exposure} />

          {/* Top-left quiet stage label */}
          <div className="absolute top-2.5 left-3 pointer-events-none text-[11px] text-[#8392a8]">
            Drag to orbit · Seamless 3D object-space GLSL · ACES Filmic
          </div>

          {/* Bottom-center compact stage controls */}
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#0a0f1a]/90 border border-[#1f2c42]">
            <div className="flex items-center gap-0.5">
              {(
                [
                  { id: 'sphere', label: 'Sphere', icon: Circle },
                  { id: 'torus_knot', label: 'Knot', icon: Sparkles },
                  { id: 'cube', label: 'Cube', icon: Box },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setPreviewShape(id)}
                  className={`flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded cursor-pointer whitespace-nowrap ${
                    previewShape === id
                      ? 'bg-cyan-500/20 text-cyan-200'
                      : 'text-[#8494ad] hover:text-white'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  {label}
                </button>
              ))}
            </div>
            <span className="h-3.5 w-px bg-[#24324a]" />
            <label className="flex items-center gap-2 text-[10.5px] text-[#8fa0b8] whitespace-nowrap">
              <span>Exposure</span>
              <input
                type="range"
                min={0.6}
                max={1.8}
                step={0.04}
                value={exposure}
                onChange={(e) => setExposure(Number(e.target.value))}
                className="w-20 accent-cyan-400"
              />
              <span className="font-mono tabular-nums text-[#e2e8f0] w-7">{exposure.toFixed(2)}</span>
            </label>
          </div>

          {connectingFrom && (
            <div className="absolute top-2.5 right-3 text-[11px] text-amber-200 bg-[#1a160c] border border-amber-500/40 px-2.5 py-1 rounded">
              <Link2 className="w-3 h-3 inline mr-1" />
              Click any input pin to wire
            </div>
          )}
        </div>

        {/* Interactive Node Graph Canvas */}
        <div
          ref={canvasRef}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={() => setDragState(null)}
          onClick={(e) => {
            if (e.target === canvasRef.current) {
              setSelectedNodeId(null);
              setConnectingFrom(null);
            }
          }}
          className="relative flex-1 min-h-0 overflow-auto bg-[#070a10]"
          style={{
            backgroundImage: 'radial-gradient(#1b2538 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        >
          <svg className="absolute inset-0 w-[960px] h-[480px] pointer-events-none">
            {edges.map((edge) => {
              const fn = nodes.find((n) => n.id === edge.fromNode);
              const tn = nodes.find((n) => n.id === edge.toNode);
              if (!fn || !tn) return null;
              const x1 = fn.x + 168;
              const y1 = fn.y + 46;
              const x2 = tn.x;
              const y2 = tn.y + 46;
              const dx = Math.max(40, Math.abs(x2 - x1) * 0.48);
              const stroke = NODE_COLORS[fn.kind] ?? '#38bdf8';
              return (
                <path
                  key={edge.id}
                  d={`M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke={stroke}
                  strokeWidth="2.2"
                  opacity="0.82"
                />
              );
            })}
          </svg>

          <div className="relative w-[960px] h-[480px]">
            {nodes.map((node) => {
              const accent = NODE_COLORS[node.kind] ?? '#64748b';
              const isSelected = node.id === selectedNodeId;
              return (
                <div
                  key={node.id}
                  onPointerDown={(e) => handleNodePointerDown(e, node)}
                  style={{ left: node.x, top: node.y }}
                  className={`absolute w-[168px] rounded-lg bg-[#111723] border shadow-lg select-none cursor-grab active:cursor-grabbing ${
                    isSelected ? 'border-cyan-400' : 'border-[#232f45]'
                  }`}
                >
                  <div
                    className="flex items-center justify-between px-2.5 h-7 rounded-t-lg border-b border-[#1e293d]"
                    style={{ backgroundColor: `${accent}24` }}
                  >
                    <span className="text-[11px] font-semibold text-[#eef2f8] truncate">{node.label}</span>
                    {node.kind !== 'output' && (
                      <button
                        onClick={() => {
                          setNodes((prev) => prev.filter((n) => n.id !== node.id));
                          setEdges((prev) => prev.filter((e) => e.fromNode !== node.id && e.toNode !== node.id));
                        }}
                        className="text-[#7c8aa0] hover:text-rose-400 cursor-pointer"
                        title="Remove node"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <div className="p-2 space-y-1.5 text-[11px]">
                    {node.inputs.map((inp) => (
                      <div key={inp.id} className="flex items-center gap-1.5 text-[#9aa5b6]">
                        <button
                          onClick={() => connectPort(node.id, inp.id)}
                          className="w-2.5 h-2.5 rounded-full -ml-3 border-2 border-[#070a10] cursor-pointer hover:scale-125 transition-transform"
                          style={{ backgroundColor: connectingFrom ? '#fbbf24' : accent }}
                          title="Connect input"
                        />
                        <span>{inp.label}</span>
                      </div>
                    ))}

                    {'color' in node.params && (
                      <label className="flex items-center justify-between text-[#cbd5e1] pt-0.5">
                        <span>Color</span>
                        <input
                          type="color"
                          value={String(node.params.color)}
                          onChange={(e) =>
                            setNodes((prev) =>
                              prev.map((n) =>
                                n.id === node.id ? { ...n, params: { ...n.params, color: e.target.value } } : n
                              )
                            )
                          }
                          className="w-7 h-5 bg-transparent border-0 cursor-pointer"
                        />
                      </label>
                    )}
                    {'speed' in node.params && (
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-[#8b949e] tabular-nums">
                          Speed {Number(node.params.speed).toFixed(1)}
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={3}
                          step={0.1}
                          value={Number(node.params.speed)}
                          onChange={(e) =>
                            setNodes((prev) =>
                              prev.map((n) =>
                                n.id === node.id ? { ...n, params: { ...n.params, speed: Number(e.target.value) } } : n
                              )
                            )
                          }
                          className="w-full accent-cyan-400"
                        />
                      </label>
                    )}
                    {'scale' in node.params && (
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-[#8b949e] tabular-nums">
                          Scale {Number(node.params.scale).toFixed(1)}
                        </span>
                        <input
                          type="range"
                          min={1}
                          max={12}
                          step={0.2}
                          value={Number(node.params.scale)}
                          onChange={(e) =>
                            setNodes((prev) =>
                              prev.map((n) =>
                                n.id === node.id ? { ...n, params: { ...n.params, scale: Number(e.target.value) } } : n
                              )
                            )
                          }
                          className="w-full accent-cyan-400"
                        />
                      </label>
                    )}
                    {'frequency' in node.params && (
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-[#8b949e] tabular-nums">
                          Freq {Number(node.params.frequency).toFixed(1)}
                        </span>
                        <input
                          type="range"
                          min={0.5}
                          max={6}
                          step={0.2}
                          value={Number(node.params.frequency)}
                          onChange={(e) =>
                            setNodes((prev) =>
                              prev.map((n) =>
                                n.id === node.id
                                  ? { ...n, params: { ...n.params, frequency: Number(e.target.value) } }
                                  : n
                              )
                            )
                          }
                          className="w-full accent-cyan-400"
                        />
                      </label>
                    )}
                    {'power' in node.params && (
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-[#8b949e] tabular-nums">
                          Power {Number(node.params.power).toFixed(1)}
                        </span>
                        <input
                          type="range"
                          min={0.5}
                          max={6}
                          step={0.1}
                          value={Number(node.params.power)}
                          onChange={(e) =>
                            setNodes((prev) =>
                              prev.map((n) =>
                                n.id === node.id ? { ...n, params: { ...n.params, power: Number(e.target.value) } } : n
                              )
                            )
                          }
                          className="w-full accent-cyan-400"
                        />
                      </label>
                    )}
                    {'intensity' in node.params && (
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-[#8b949e] tabular-nums">
                          PulseIntensity {Number(node.params.intensity).toFixed(2)}
                        </span>
                        <input
                          type="range"
                          min={0.4}
                          max={3.0}
                          step={0.05}
                          value={Number(node.params.intensity)}
                          onChange={(e) =>
                            setNodes((prev) =>
                              prev.map((n) =>
                                n.id === node.id
                                  ? { ...n, params: { ...n.params, intensity: Number(e.target.value) } }
                                  : n
                              )
                            )
                          }
                          className="w-full accent-cyan-400"
                        />
                      </label>
                    )}
                    {'sharpness' in node.params && (
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-[#8b949e] tabular-nums">
                          Sharpness {Number(node.params.sharpness).toFixed(1)}
                        </span>
                        <input
                          type="range"
                          min={1.0}
                          max={8.0}
                          step={0.2}
                          value={Number(node.params.sharpness)}
                          onChange={(e) =>
                            setNodes((prev) =>
                              prev.map((n) =>
                                n.id === node.id
                                  ? { ...n, params: { ...n.params, sharpness: Number(e.target.value) } }
                                  : n
                              )
                            )
                          }
                          className="w-full accent-violet-400"
                        />
                      </label>
                    )}

                    {node.outputs.map((out) => (
                      <div key={out.id} className="flex items-center justify-end gap-1.5 text-[#d6deea]">
                        <span>{out.label}</span>
                        <button
                          onClick={() => setConnectingFrom({ nodeId: node.id, portId: out.id })}
                          className="w-2.5 h-2.5 rounded-full -mr-3 border-2 border-[#070a10] cursor-pointer hover:scale-125 transition-transform"
                          style={{ backgroundColor: accent }}
                          title="Start wire"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Optional GLSL / WGSL Code Panel */}
      {showCode !== 'none' && (
        <aside className="w-96 shrink-0 flex flex-col bg-[#0a0f18] border-l border-[#1e273a] min-h-0">
          <div className="flex items-center justify-between px-3 h-10 border-b border-[#1e273a]">
            <span className="text-[12px] font-semibold text-[#eef2f8]">
              {showCode === 'glsl' ? 'Compiled GLSL Fragment Shader' : 'WGSL Preview (wgpu)'}
            </span>
            <button onClick={() => setShowCode('none')} className="text-[11px] text-[#8b949e] hover:text-white cursor-pointer">
              Close
            </button>
          </div>
          <pre className="flex-1 overflow-auto p-3 text-[11px] font-mono leading-5 text-[#c9d1d9] whitespace-pre">
            {showCode === 'glsl' ? compiled.fragmentShader : compiled.wgslPreview}
          </pre>
        </aside>
      )}
      {showCode === 'none' && (selectedNode || activePreset.id === 'warning_lamp_pulse') && (
        <aside className="hidden xl:flex w-64 shrink-0 flex-col bg-[#0c111b] border-l border-[#1e273a] p-3.5 text-[12px] space-y-3 overflow-y-auto">
          {selectedNode ? (
            <>
              <div>
                <h3 className="font-semibold text-[#eef2f8]">{selectedNode.label}</h3>
                <p className="text-[11px] text-[#8392a8]">Node Type: {selectedNode.kind}</p>
              </div>
              <div className="pt-2 border-t border-[#1e273a] text-[11px] text-[#9aa5b6] space-y-1 font-mono tabular-nums">
                <p>X: {selectedNode.x}px</p>
                <p>Y: {selectedNode.y}px</p>
                <p>In: {selectedNode.inputs.length} · Out: {selectedNode.outputs.length}</p>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div className="border-b border-[#1e273a] pb-2">
                <h3 className="font-semibold text-[#eef2f8]">Global Parameters</h3>
                <p className="text-[10.5px] text-[#8392a8] mt-0.5">M_WarningLamp · Clear-Coat</p>
              </div>
              {(() => {
                const timeN = nodes.find((n) => n.kind === 'time');
                const outN = nodes.find((n) => n.kind === 'output');
                const colN = nodes.find((n) => n.kind === 'color');
                const remapN = nodes.find((n) => n.kind === 'remap');
                return (
                  <div className="space-y-2.5 text-[11px]">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      Scalar Parameters
                    </div>
                    {outN && (
                      <label className="block space-y-1">
                        <div className="flex justify-between text-[#cbd5e1]">
                          <span>PulseIntensity</span>
                          <span className="font-mono tabular-nums">{Number(outN.params.intensity ?? 1.45).toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={0.2}
                          max={3.0}
                          step={0.05}
                          value={Number(outN.params.intensity ?? 1.45)}
                          onChange={(e) =>
                            setNodes((prev) =>
                              prev.map((n) =>
                                n.id === outN.id ? { ...n, params: { ...n.params, intensity: Number(e.target.value) } } : n
                              )
                            )
                          }
                          className="w-full accent-orange-400"
                        />
                      </label>
                    )}
                    {timeN && (
                      <label className="block space-y-1">
                        <div className="flex justify-between text-[#cbd5e1]">
                          <span>PulsePhase</span>
                          <span className="font-mono tabular-nums">{Number(timeN.params.speed ?? 1.0).toFixed(2)}x</span>
                        </div>
                        <input
                          type="range"
                          min={0.1}
                          max={3.0}
                          step={0.1}
                          value={Number(timeN.params.speed ?? 1.0)}
                          onChange={(e) =>
                            setNodes((prev) =>
                              prev.map((n) =>
                                n.id === timeN.id ? { ...n, params: { ...n.params, speed: Number(e.target.value) } } : n
                              )
                            )
                          }
                          className="w-full accent-orange-400"
                        />
                      </label>
                    )}
                    {remapN && (
                      <label className="block space-y-1">
                        <div className="flex justify-between text-[#cbd5e1]">
                          <span>DecaySharpness</span>
                          <span className="font-mono tabular-nums">{Number(remapN.params.sharpness ?? 3.4).toFixed(1)}</span>
                        </div>
                        <input
                          type="range"
                          min={1.0}
                          max={8.0}
                          step={0.2}
                          value={Number(remapN.params.sharpness ?? 3.4)}
                          onChange={(e) =>
                            setNodes((prev) =>
                              prev.map((n) =>
                                n.id === remapN.id ? { ...n, params: { ...n.params, sharpness: Number(e.target.value) } } : n
                              )
                            )
                          }
                          className="w-full accent-violet-400"
                        />
                      </label>
                    )}
                    <div className="pt-2 border-t border-[#1e273a] text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      Vector Parameter
                    </div>
                    {colN && (
                      <label className="flex items-center justify-between text-[#cbd5e1]">
                        <span>GlowColor</span>
                        <input
                          type="color"
                          value={String(colN.params.color ?? '#ff5100')}
                          onChange={(e) =>
                            setNodes((prev) =>
                              prev.map((n) =>
                                n.id === colN.id ? { ...n, params: { ...n.params, color: e.target.value } } : n
                              )
                            )
                          }
                          className="w-8 h-6 bg-transparent border-0 cursor-pointer"
                        />
                      </label>
                    )}
                  </div>
                );
              })()}
            </div>
          )}
        </aside>
      )}
    </div>
  );
};
