import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Box,
  CheckSquare,
  Code2,
  Command,
  FolderOpen,
  GitBranch,
  Globe,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  Mountain,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Puzzle,
  Redo2,
  Rocket,
  Save,
  Sparkles,
  Square,
  Undo2,
  Volume2,
  Wand2,
} from 'lucide-react';
import type {
  AssetItem,
  BuildHistoryEntry,
  EngineSceneData,
  EngineStats,
  GameTemplate,
  InstalledPluginRecord,
  LightingPreset,
  LogEntry,
  PrimitiveType,
  ProjectRecord,
  QualityPreset,
  SceneObjectData,
  SceneProposal,
  TerrainConfig,
  TransformMode,
  TransformSpace,
  Vec3,
  ViewportMode,
  WorkspaceTab,
} from './types/engine';
import {
  ALPINE_VALLEY_SCENE,
  CORE_FACILITY_SCENE,
  createDefaultSceneObject,
  createObjectId,
  SHADER_PRESETS,
} from './engine/presets';
import { compileShaderGraph, type CompiledShader } from './engine/shaderCompiler';
import { I18N, type Locale } from './engine/i18n';
import {
  PRODUCTION_SCENARIOS,
  type ProductionScenario,
  type ProductionWorkflow,
} from './engine/productionWorkflows';
import { Viewport3D, type Viewport3DHandle } from './components/Viewport3D';
import { Viewport2D } from './components/Viewport2D';
import { BottomDrawer, LeftDock, RightInspector } from './components/ScenePanels';
import { DashboardWorkspace } from './components/DashboardWorkspace';
import { WorldWorkspace } from './components/WorldWorkspace';
import { ShaderGraphWorkspace } from './components/ShaderGraphWorkspace';
import { VisualScriptingWorkspace } from './components/VisualScriptingWorkspace';
import { AudioStudioWorkspace } from './components/AudioStudioWorkspace';
import { UiDesignerWorkspace } from './components/UiDesignerWorkspace';
import { AiStudioWorkspace } from './components/AiStudioWorkspace';
import { PluginCenterWorkspace } from './components/PluginCenterWorkspace';
import { RustCodeWorkspace } from './components/RustCodeWorkspace';
import { QaDashboardWorkspace } from './components/QaDashboardWorkspace';
import { PublishWorkspace } from './components/PublishWorkspace';
import { CommandPalette, type PaletteCommand } from './components/CommandPalette';

const STORAGE_KEY = 'aether_forge_scene_v1';
const PREFABS_KEY = 'aether_forge_prefabs_v1';
const PROJECTS_KEY = 'aether_forge_projects_v1';
const PLUGINS_KEY = 'aether_forge_plugins_v1';
const BUILDS_KEY = 'aether_forge_builds_v1';

function nowStamp(): string {
  return new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function loadInitialScene(): EngineSceneData {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as EngineSceneData;
      if (parsed && Array.isArray(parsed.objects) && parsed.terrain) {
        return parsed;
      }
    }
  } catch {
    // ignore storage parse failure
  }
  return structuredClone(CORE_FACILITY_SCENE);
}

export default function App() {
  const [locale, setLocale] = useState<Locale>('en');
  const t = I18N[locale];

  const [workspace, setWorkspace] = useState<WorkspaceTab>('dashboard');
  const [viewportMode, setViewportMode] = useState<ViewportMode>('3d');
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [sceneData, setSceneData] = useState<EngineSceneData>(loadInitialScene);
  const [projects, setProjects] = useState<ProjectRecord[]>(() => {
    try {
      const saved = localStorage.getItem(PROJECTS_KEY);
      if (saved) return JSON.parse(saved) as ProjectRecord[];
    } catch {
      // ignore
    }
    return [
      {
        id: 'proj_core',
        name: 'Core Facility Demo',
        templateId: 'sci_fi',
        category: '3D Action',
        updatedAt: new Date().toLocaleDateString(),
        objectCount: CORE_FACILITY_SCENE.objects.length,
        scene: structuredClone(CORE_FACILITY_SCENE),
      },
      {
        id: 'proj_alpine',
        name: 'Alpine Valley World',
        templateId: 'open_world',
        category: 'Open World',
        updatedAt: new Date().toLocaleDateString(),
        objectCount: ALPINE_VALLEY_SCENE.objects.length,
        scene: structuredClone(ALPINE_VALLEY_SCENE),
      },
    ];
  });
  const [installedPlugins, setInstalledPlugins] = useState<InstalledPluginRecord[]>(() => {
    try {
      const saved = localStorage.getItem(PLUGINS_KEY);
      if (saved) return JSON.parse(saved) as InstalledPluginRecord[];
    } catch {
      // ignore
    }
    return [
      {
        manifest: {
          id: 'com.aether.procedural-worlds',
          name: 'Procedural Worlds',
          version: '1.0.0',
          latestVersion: '1.1.0',
          engine: 'aether-forge',
          minimum_engine_version: '1.0.0',
          runtime: 'wasm',
          capabilities: ['scene.read', 'scene.write', 'assets.read', 'terrain.generate'],
          entrypoint: 'plugin.wasm',
          category: 'World',
          author: 'Aether Official',
          description: 'FBM terrain sculpting, biome rules, erosion passes, and instanced foliage hooks.',
          source: 'official',
          signatureStatus: 'verified',
        },
        enabled: true,
        installedAt: new Date().toLocaleDateString(),
      },
    ];
  });
  const [buildHistory, setBuildHistory] = useState<BuildHistoryEntry[]>(() => {
    try {
      const saved = localStorage.getItem(BUILDS_KEY);
      if (saved) return JSON.parse(saved) as BuildHistoryEntry[];
    } catch {
      // ignore
    }
    return [];
  });
  const [undoStack, setUndoStack] = useState<EngineSceneData[]>([]);
  const [redoStack, setRedoStack] = useState<EngineSceneData[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const init = loadInitialScene();
    return init.objects[0]?.id ?? null;
  });
  const [transformMode, setTransformMode] = useState<TransformMode>('translate');
  const [transformSpace, setTransformSpace] = useState<TransformSpace>('world');
  const [snapEnabled, setSnapEnabled] = useState(false);
  const [quality, setQuality] = useState<QualityPreset>('high');
  const [isPlaying, setIsPlaying] = useState(false);
  const [timelineTime, setTimelineTime] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [importedAssets, setImportedAssets] = useState<AssetItem[]>(() => {
    try {
      const saved = localStorage.getItem(PREFABS_KEY);
      return saved ? (JSON.parse(saved) as AssetItem[]) : [];
    } catch {
      return [];
    }
  });
  const [rustRefreshToken, setRustRefreshToken] = useState(0);

  const [customShaders, setCustomShaders] = useState<Record<string, CompiledShader>>(() => {
    const init: Record<string, CompiledShader> = {};
    for (const p of SHADER_PRESETS) {
      init[p.id] = compileShaderGraph(p.nodes, p.edges);
    }
    return init;
  });
  const [shaderNames, setShaderNames] = useState<Array<{ id: string; name: string }>>(() =>
    SHADER_PRESETS.map((p) => ({ id: p.id, name: p.name }))
  );

  const [stats, setStats] = useState<EngineStats>({
    fps: 60,
    frameTimeMs: 16.6,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    objectCount: sceneData.objects.length,
    rendererLabel: 'WebGL2',
  });
  const [fpsHistory, setFpsHistory] = useState<number[]>(Array(32).fill(60));
  const [logs, setLogs] = useState<LogEntry[]>([
    {
      id: 'boot_1',
      timestamp: nowStamp(),
      level: 'info',
      source: 'Core',
      message: 'AETHER FORGE Studio initialized with WebGL2 PBR pipeline.',
    },
    {
      id: 'boot_2',
      timestamp: nowStamp(),
      level: 'success',
      source: 'Scene',
      message: `Loaded '${sceneData.name}' (${sceneData.objects.length} entities).`,
    },
  ]);

  const viewportRef = useRef<Viewport3DHandle | null>(null);
  const modelInputRef = useRef<HTMLInputElement | null>(null);
  const sceneFileInputRef = useRef<HTMLInputElement | null>(null);

  const addLog = useCallback((level: LogEntry['level'], source: string, message: string) => {
    setLogs((prev) => [
      { id: `${Date.now()}_${Math.random()}`, timestamp: nowStamp(), level, source, message },
      ...prev.slice(0, 120),
    ]);
  }, []);

  // Update HTML document dir for Arabic RTL
  useEffect(() => {
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    try {
      localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
    } catch {
      // ignore
    }
  }, [projects]);

  useEffect(() => {
    try {
      localStorage.setItem(PLUGINS_KEY, JSON.stringify(installedPlugins));
    } catch {
      // ignore
    }
  }, [installedPlugins]);

  useEffect(() => {
    try {
      localStorage.setItem(BUILDS_KEY, JSON.stringify(buildHistory));
    } catch {
      // ignore
    }
  }, [buildHistory]);

  const handleCreateProject = useCallback(
    (name: string, template: GameTemplate) => {
      const built = template.buildScene();
      built.name = name;
      const record: ProjectRecord = {
        id: `proj_${Date.now()}`,
        name,
        templateId: template.id,
        category: template.category,
        updatedAt: new Date().toLocaleDateString(),
        objectCount: built.objects.length,
        scene: built,
      };
      setProjects((prev) => [record, ...prev]);
      setSceneData(built);
      setSelectedId(built.objects[0]?.id ?? null);
      setUndoStack([]);
      setRedoStack([]);
      setWorkspace('scene');
      addLog('success', 'Project', `Created project '${name}' from template '${template.name}'.`);
    },
    [addLog]
  );

  const handleLoadScenario = useCallback(
    (scenario: ProductionScenario) => {
      const built = scenario.buildScene();
      setSceneData(built);
      setSelectedId(built.objects[0]?.id ?? null);
      setUndoStack([]);
      setRedoStack([]);
      setIsPlaying(false);
      addLog('success', 'Scenario', `Loaded scenario '${scenario.name}' (${built.objects.length} entities).`);
    },
    [addLog]
  );

  const handleRunWorkflow = useCallback(
    (wf: ProductionWorkflow) => {
      const scenario = PRODUCTION_SCENARIOS.find((s) => s.id === wf.scenarioId) ?? PRODUCTION_SCENARIOS[0];
      const built = scenario.buildScene();
      setSceneData(built);
      setSelectedId(built.objects[0]?.id ?? null);
      setUndoStack([]);
      setRedoStack([]);
      setQuality(wf.quality);
      setIsPlaying(wf.autoPlay);
      setWorkspace(wf.targetWorkspace);
      addLog('success', 'Workflow', `Executed '${wf.title}' -> ${scenario.name} (${wf.quality}).`);
    },
    [addLog]
  );

  const handleOpenProject = useCallback(
    (project: ProjectRecord) => {
      setSceneData(structuredClone(project.scene));
      setSelectedId(project.scene.objects[0]?.id ?? null);
      setUndoStack([]);
      setRedoStack([]);
      setWorkspace('scene');
      addLog('info', 'Project', `Opened '${project.name}'.`);
    },
    [addLog]
  );

  const handleDeleteProject = useCallback((id: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const recordBuild = useCallback((target: string, detail: string) => {
    setBuildHistory((prev) => [
      {
        id: `bld_${Date.now()}`,
        timestamp: nowStamp(),
        projectName: sceneData.name,
        target,
        status: 'exported',
        detail,
      },
      ...prev.slice(0, 19),
    ]);
  }, [sceneData.name]);

  // History-aware scene mutator
  const commitScene = useCallback((updater: (prev: EngineSceneData) => EngineSceneData) => {
    setSceneData((prev) => {
      const next = updater(prev);
      if (next !== prev) {
        setUndoStack((s) => [...s.slice(-24), structuredClone(prev)]);
        setRedoStack([]);
      }
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setSceneData((current) => {
        setRedoStack((r) => [...r.slice(-24), structuredClone(current)]);
        return previous;
      });
      addLog('info', 'History', 'Undid last scene action.');
      return stack.slice(0, -1);
    });
  }, [addLog]);

  const handleRedo = useCallback(() => {
    setRedoStack((stack) => {
      if (stack.length === 0) return stack;
      const next = stack[stack.length - 1];
      setSceneData((current) => {
        setUndoStack((u) => [...u.slice(-24), structuredClone(current)]);
        return next;
      });
      addLog('info', 'History', 'Redid scene action.');
      return stack.slice(0, -1);
    });
  }, [addLog]);

  // Persist scene safely
  useEffect(() => {
    try {
      const serializable: EngineSceneData = {
        ...sceneData,
        objects: sceneData.objects.filter((o) => !o.modelUrl?.startsWith('blob:')),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      // ignore storage quota errors
    }
  }, [sceneData]);

  // Persist saved prefabs
  useEffect(() => {
    try {
      const persistable = importedAssets.filter((a) => !a.modelUrl?.startsWith('blob:'));
      localStorage.setItem(PREFABS_KEY, JSON.stringify(persistable));
    } catch {
      // ignore
    }
  }, [importedAssets]);

  const handleStats = useCallback((next: EngineStats) => {
    setStats(next);
    setFpsHistory((prev) => [...prev.slice(-39), next.fps]);
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) * 0.001;
      last = now;
      setTimelineTime((tm) => (tm + dt) % 10);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying]);

  const selectedObject = useMemo(
    () => sceneData.objects.find((o) => o.id === selectedId) ?? null,
    [sceneData.objects, selectedId]
  );

  const updateObject = useCallback(
    (id: string, patch: Partial<SceneObjectData>) => {
      setSceneData((prev) => ({
        ...prev,
        objects: prev.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)),
      }));
    },
    []
  );

  const handleTransformChange = useCallback(
    (id: string, position: Vec3, rotation: Vec3, scale: Vec3) => {
      commitScene((prev) => ({
        ...prev,
        objects: prev.objects.map((o) => (o.id === id ? { ...o, position, rotation, scale } : o)),
      }));
    },
    [commitScene]
  );

  const addObject = useCallback(
    (type: PrimitiveType, name?: string, extra?: Partial<SceneObjectData>) => {
      const isLight = type.includes('light');
      const offset = (sceneData.objects.length % 5) * 1.4 - 2.8;
      const obj = createDefaultSceneObject({
        name: name ?? type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        type,
        position: extra?.position ?? { x: offset, y: isLight ? 4.2 : 0, z: 1.5 },
        rotation: extra?.rotation ?? { x: 0, y: 0, z: 0 },
        scale: extra?.scale ?? { x: 1, y: 1, z: 1 },
        material: extra?.material,
        light: isLight
          ? extra?.light ?? { color: '#ffecd1', intensity: 28, distance: 30, castShadow: false }
          : undefined,
        modelUrl: extra?.modelUrl,
        modelFormat: extra?.modelFormat,
        physics: extra?.physics,
      });
      commitScene((prev) => ({ ...prev, objects: [...prev.objects, obj] }));
      setSelectedId(obj.id);
      addLog('success', 'Scene', `Added '${obj.name}' (${obj.type})`);
    },
    [sceneData.objects.length, commitScene, addLog]
  );

  const deleteObject = useCallback(
    (id: string) => {
      commitScene((prev) => {
        const target = prev.objects.find((o) => o.id === id);
        if (target) addLog('info', 'Scene', `Removed '${target.name}'`);
        return { ...prev, objects: prev.objects.filter((o) => o.id !== id) };
      });
      setSelectedId((cur) => (cur === id ? null : cur));
    },
    [commitScene, addLog]
  );

  const duplicateObject = useCallback(
    (id: string) => {
      const src = sceneData.objects.find((o) => o.id === id);
      if (!src) return;
      const copy: SceneObjectData = {
        ...structuredClone(src),
        id: createObjectId(src.type),
        name: `${src.name} Copy`,
        position: { x: src.position.x + 1.8, y: src.position.y, z: src.position.z + 0.8 },
      };
      commitScene((prev) => ({ ...prev, objects: [...prev.objects, copy] }));
      setSelectedId(copy.id);
      addLog('info', 'Scene', `Duplicated '${src.name}'`);
    },
    [sceneData.objects, commitScene, addLog]
  );

  const saveSelectedAsPrefab = useCallback(() => {
    if (!selectedObject) return;
    const prefab: AssetItem = {
      id: `prefab_${Date.now()}`,
      name: `${selectedObject.name} Prefab`,
      category: 'prefab',
      type: selectedObject.type,
      format: 'Prefab',
      description: 'Saved reusable prefab snapshot',
      snapshot: structuredClone(selectedObject),
    };
    setImportedAssets((prev) => [prefab, ...prev]);
    addLog('success', 'Prefabs', `Saved '${prefab.name}' to Asset Browser.`);
  }, [selectedObject, addLog]);

  const saveBookmark = useCallback(() => {
    const bm = {
      id: `bm_${Date.now()}`,
      name: `View ${(sceneData.bookmarks?.length ?? 0) + 1}`,
      lightingPreset: sceneData.lightingPreset,
      showGrid: sceneData.showGrid,
    };
    setSceneData((prev) => ({ ...prev, bookmarks: [...(prev.bookmarks ?? []), bm] }));
    addLog('info', 'Scene', `Saved bookmark '${bm.name}' (${bm.lightingPreset}).`);
  }, [sceneData.bookmarks?.length, sceneData.lightingPreset, sceneData.showGrid, addLog]);

  const loadPresetScene = useCallback(
    (preset: 'core' | 'alpine') => {
      const next = structuredClone(preset === 'alpine' ? ALPINE_VALLEY_SCENE : CORE_FACILITY_SCENE);
      commitScene(() => next);
      setSelectedId(next.objects[0]?.id ?? null);
      setIsPlaying(false);
      setTimelineTime(0);
      addLog('success', 'Scene', `Switched to '${next.name}'`);
    },
    [commitScene, addLog]
  );

  const handleLoadTemplate = useCallback(
    (tpl: GameTemplate) => {
      const next = tpl.buildScene();
      commitScene(() => next);
      setSelectedId(next.objects[0]?.id ?? null);
      setWorkspace('scene');
      setIsPlaying(false);
      setTimelineTime(0);
      addLog('success', 'Templates', `Loaded template '${tpl.name}'`);
    },
    [commitScene, addLog]
  );

  const updateTerrain = useCallback((patch: Partial<TerrainConfig>) => {
    setSceneData((prev) => ({ ...prev, terrain: { ...prev.terrain, ...patch } }));
  }, []);

  const handleImportModelFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'glb' && ext !== 'gltf' && ext !== 'obj') {
      addLog('warn', 'Importer', `Unsupported 3D format: .${ext}. Use GLB, GLTF, or OBJ.`);
      return;
    }
    const url = URL.createObjectURL(file);
    const label = file.name.replace(/\.[^.]+$/, '');
    const asset: AssetItem = {
      id: `imp_${Date.now()}`,
      name: label,
      category: 'imported',
      type: 'imported_model',
      format: ext.toUpperCase(),
      description: `Imported local ${ext.toUpperCase()} model`,
      modelUrl: url,
      modelFormat: ext,
      sizeBytes: file.size,
    };
    setImportedAssets((prev) => [asset, ...prev]);
    addObject('imported_model', label, { modelUrl: url, modelFormat: ext, position: { x: 0, y: 0, z: 0 } });
    addLog('success', 'Importer', `Imported ${file.name} (${(file.size / 1024).toFixed(1)} KB)`);
    e.target.value = '';
  };

  const handleSpawnAsset = (asset: AssetItem) => {
    if (asset.snapshot) {
      addObject(asset.snapshot.type, asset.snapshot.name, {
        material: structuredClone(asset.snapshot.material),
        scale: { ...asset.snapshot.scale },
        rotation: { ...asset.snapshot.rotation },
        physics: { ...asset.snapshot.physics },
      });
    } else {
      addObject(asset.type, asset.name, {
        modelUrl: asset.modelUrl,
        modelFormat: asset.modelFormat,
      });
    }
  };

  const handleExportSceneJson = () => {
    const clean: EngineSceneData = {
      ...sceneData,
      objects: sceneData.objects.filter((o) => !o.modelUrl?.startsWith('blob:')),
    };
    const serializedScene = JSON.stringify(clean);
    // Deterministic FNV-1a 64-bit checksum matching crates/af_project_format
    let hash = 0xcbf29ce484222325n;
    for (let i = 0; i < serializedScene.length; i += 1) {
      hash ^= BigInt(serializedScene.charCodeAt(i));
      hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn;
    }
    const aetherProject = {
      format: 'aether-project',
      format_version: '1.0.0',
      engine_version: '1.0.0',
      metadata: {
        id: `proj_${Date.now()}`,
        name: sceneData.name,
        author: 'Aether Creator',
        template: sceneData.terrain.enabled ? 'open_world' : 'custom',
        created_utc: new Date().toISOString(),
        modified_utc: new Date().toISOString(),
      },
      settings: {
        default_scene: 'Scenes/Main.scene',
        lighting_preset: sceneData.lightingPreset,
        target_platforms: ['windows', 'linux'],
        offline_mode_enabled: true,
        ai_provider_mode: 'hybrid',
      },
      enabled_plugins: installedPlugins.filter((p) => p.enabled).map((p) => p.manifest.id),
      content_checksum: hash.toString(16).padStart(16, '0'),
      active_scene: clean,
    };
    const blob = new Blob([JSON.stringify(aetherProject, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sceneData.name.toLowerCase().replace(/\s+/g, '_')}.aether`;
    a.click();
    URL.revokeObjectURL(url);
    addLog('success', 'Project', `Exported versioned ${sceneData.name}.aether (checksum ${aetherProject.content_checksum.slice(0, 8)}...).`);
  };

  const handleLoadSceneJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = JSON.parse(String(reader.result));
        const migratedScene =
          raw && raw.format === 'aether-project' && raw.active_scene
            ? (raw.active_scene as EngineSceneData)
            : (raw as EngineSceneData);
        if (!Array.isArray(migratedScene?.objects)) {
          throw new Error('Expected a valid .aether project or legacy scene.json.');
        }
        const wasMigrated = raw?.format !== 'aether-project';
        commitScene(() => ({
          ...CORE_FACILITY_SCENE,
          ...migratedScene,
          terrain: { ...CORE_FACILITY_SCENE.terrain, ...(migratedScene.terrain ?? {}) },
        }));
        setSelectedId(migratedScene.objects[0]?.id ?? null);
        addLog(
          'success',
          'Project',
          wasMigrated
            ? `Migrated legacy '${migratedScene.name}' from ${file.name} to 1.0.0 schema.`
            : `Loaded .aether project '${raw.metadata?.name || migratedScene.name}' (v${raw.format_version || '1.0.0'}).`
        );
      } catch (err) {
        addLog('error', 'Scene', err instanceof Error ? err.message : 'Failed to parse JSON scene.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCapturePng = () => {
    const dataUrl = viewportRef.current?.captureScreenshot();
    if (!dataUrl) {
      addLog('warn', 'Capture', 'Switch to Scene, World, or AI Studio to capture the active 3D viewport.');
      return;
    }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${sceneData.name.toLowerCase().replace(/\s+/g, '_')}.png`;
    a.click();
    addLog('success', 'Capture', 'Saved live 3D viewport screenshot PNG.');
  };

  const handleApplyAiProposal = useCallback(
    (proposal: SceneProposal) => {
      commitScene((prev) => {
        const removeSet = new Set(proposal.removeObjectIds ?? []);
        let nextObjects = prev.objects.filter((o) => !removeSet.has(o.id));

        if (proposal.updateObjects && proposal.updateObjects.length > 0) {
          nextObjects = nextObjects.map((obj) => {
            const match = proposal.updateObjects!.find(
              (u) =>
                (u.id && u.id === obj.id) ||
                (u.nameMatch && obj.name.toLowerCase().includes(u.nameMatch.toLowerCase()))
            );
            if (!match) return obj;
            return {
              ...obj,
              position: match.position ?? obj.position,
              rotation: match.rotation ?? obj.rotation,
              scale: match.scale ?? obj.scale,
              ...(match.tags ? { tags: match.tags } : {}),
            };
          });
        }

        if (proposal.spawnObjects) {
          for (const sp of proposal.spawnObjects) {
            if (sp.id) {
              nextObjects = nextObjects.filter((o) => o.id !== sp.id);
            }
            nextObjects.push(
              createDefaultSceneObject({
                ...(sp.id ? { id: sp.id } : {}),
                name: sp.name,
                type: sp.type,
                position: sp.position,
                rotation: sp.rotation ?? { x: 0, y: 0, z: 0 },
                scale: sp.scale ?? { x: 1, y: 1, z: 1 },
                tags: sp.tags ?? [],
                material: {
                  color: sp.color ?? '#94a3b8',
                  roughness: sp.roughness ?? 0.45,
                  metalness: sp.metalness ?? 0.35,
                  emissive: sp.emissive ?? '#000000',
                  emissiveIntensity: sp.emissiveIntensity ?? 0,
                  clearcoat: 0,
                  opacity: sp.type === 'pcg_volume' ? 0.25 : 1,
                  wireframe: false,
                },
                light: sp.type.includes('light')
                  ? { color: sp.color ?? '#ffecd1', intensity: 30, distance: 32, castShadow: false }
                  : undefined,
              })
            );
          }
        }
        if (proposal.materialUpdate && selectedId) {
          const idx = nextObjects.findIndex((o) => o.id === selectedId);
          if (idx >= 0) {
            nextObjects[idx] = {
              ...nextObjects[idx],
              material: {
                ...nextObjects[idx].material,
                ...(proposal.materialUpdate.color ? { color: proposal.materialUpdate.color } : {}),
                ...(typeof proposal.materialUpdate.roughness === 'number'
                  ? { roughness: proposal.materialUpdate.roughness }
                  : {}),
                ...(typeof proposal.materialUpdate.metalness === 'number'
                  ? { metalness: proposal.materialUpdate.metalness }
                  : {}),
                ...(proposal.materialUpdate.emissive ? { emissive: proposal.materialUpdate.emissive } : {}),
                ...(typeof proposal.materialUpdate.emissiveIntensity === 'number'
                  ? { emissiveIntensity: proposal.materialUpdate.emissiveIntensity }
                  : {}),
              },
            };
          }
        }
        return {
          ...prev,
          name: proposal.sceneName ?? prev.name,
          lightingPreset: proposal.lightingPreset ?? prev.lightingPreset,
          atmosphereOverride:
            proposal.atmospherePatch === null
              ? null
              : proposal.atmospherePatch
                ? { ...(prev.atmosphereOverride ?? {}), ...proposal.atmospherePatch }
                : prev.atmosphereOverride,
          terrain: proposal.terrainPatch ? { ...prev.terrain, ...proposal.terrainPatch } : prev.terrain,
          objects: nextObjects,
        };
      });
      addLog('success', 'AI Studio', `Built proposal: ${proposal.title}`);
    },
    [selectedId, commitScene, addLog]
  );

  const pollMcpProposals = useCallback(async () => {
    try {
      const res = await fetch('/api/mcp/pending-proposals', {
        headers: { 'X-Requested-With': 'AetherForge' },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { proposals?: SceneProposal[] };
      if (Array.isArray(data.proposals) && data.proposals.length > 0) {
        for (const prop of data.proposals) {
          handleApplyAiProposal(prop);
        }
      }
    } catch {
      // Ignore transient poll failure during dev server restarts
    }
  }, [handleApplyAiProposal]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetch('/api/mcp/scene-sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'AetherForge',
        },
        body: JSON.stringify({
          name: sceneData.name,
          lightingPreset: sceneData.lightingPreset,
          terrain: sceneData.terrain,
          selectedId,
          selectedObjectName: selectedObject?.name ?? null,
          objectCount: sceneData.objects.length,
          stats,
          objects: sceneData.objects.slice(0, 40).map((o) => ({
            id: o.id,
            name: o.name,
            type: o.type,
            position: o.position,
            scale: o.scale,
            visible: o.visible,
            tags: o.tags,
          })),
        }),
      }).catch(() => {});
    }, 350);
    return () => window.clearTimeout(timer);
  }, [sceneData, selectedId, selectedObject?.name, stats]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void pollMcpProposals();
    }, 2500);
    return () => window.clearInterval(interval);
  }, [pollMcpProposals]);

  const handleSaveRustSnippet = async (fileName: string, code: string) => {
    try {
      const res = await fetch('/api/workspace/file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: fileName, content: code }),
      });
      if (!res.ok) throw new Error('Could not save generated Rust code.');
      setRustRefreshToken((v) => v + 1);
      addLog('success', 'Workspace', `Saved aether-forge/${fileName}`);
    } catch (err) {
      addLog('error', 'Workspace', err instanceof Error ? err.message : 'Save error');
    }
  };

  const handleRegisterShader = useCallback((id: string, name: string, compiled: CompiledShader) => {
    setCustomShaders((prev) => ({ ...prev, [id]: compiled }));
    setShaderNames((prev) => (prev.some((s) => s.id === id) ? prev : [...prev, { id, name }]));
  }, []);

  const handleApplyShader = useCallback(
    (shaderId: string, name: string, compiled: CompiledShader) => {
      handleRegisterShader(shaderId, name, compiled);
      if (!selectedId) {
        addLog('warn', 'Shaders', 'Select an object before applying a shader.');
        return;
      }
      commitScene((prev) => ({
        ...prev,
        objects: prev.objects.map((o) =>
          o.id === selectedId ? { ...o, material: { ...o.material, shaderId } } : o
        ),
      }));
      addLog('success', 'Shaders', `Applied '${name}' shader to '${selectedObject?.name ?? selectedId}'.`);
      setWorkspace('scene');
    },
    [selectedId, selectedObject?.name, handleRegisterShader, commitScene, addLog]
  );

  const handleAddKeyframe = () => {
    if (!selectedObject) return;
    const kf = {
      time: Number(timelineTime.toFixed(2)),
      position: { ...selectedObject.position },
      rotation: { ...selectedObject.rotation },
      scale: { ...selectedObject.scale },
    };
    const nextFrames = [...(selectedObject.keyframes ?? []).filter((f) => Math.abs(f.time - kf.time) > 0.05), kf].sort(
      (a, b) => a.time - b.time
    );
    updateObject(selectedObject.id, { keyframes: nextFrames });
    addLog('info', 'Animation', `Added keyframe @ ${kf.time.toFixed(2)}s on '${selectedObject.name}'`);
  };

  // Keyboard shortcuts including Undo / Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !inInput) {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y' && !inInput) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (inInput) return;

      switch (e.key.toLowerCase()) {
        case 'q':
          setTransformMode('select');
          break;
        case 'w':
          setTransformMode('translate');
          break;
        case 'e':
          setTransformMode('rotate');
          break;
        case 'r':
          setTransformMode('scale');
          break;
        case 'f':
          viewportRef.current?.focusSelected();
          break;
        case ' ':
          e.preventDefault();
          setIsPlaying((p) => !p);
          break;
        case 'delete':
        case 'backspace':
          if (selectedId) deleteObject(selectedId);
          break;
        case 'escape':
          setSelectedId(null);
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedId, deleteObject, handleUndo, handleRedo]);

  const commands: PaletteCommand[] = useMemo(
    () => [
      { id: 'ws_dash', label: 'Project Dashboard', group: 'Studio', run: () => setWorkspace('dashboard') },
      { id: 'ws_scene', label: 'Aether Editor (3D / 2D)', group: 'Studio', run: () => setWorkspace('scene') },
      { id: 'ws_world', label: 'World Forge (Terrain)', group: 'Studio', run: () => setWorkspace('world') },
      { id: 'ws_shaders', label: 'Material Lab (Shaders)', group: 'Studio', run: () => setWorkspace('shaders') },
      { id: 'ws_bp', label: 'Game Logic (Blueprints)', group: 'Studio', run: () => setWorkspace('blueprints') },
      { id: 'ws_audio', label: 'Audio Studio & Mixer', group: 'Studio', run: () => setWorkspace('audio') },
      { id: 'ws_ui', label: 'HUD Studio', group: 'Studio', run: () => setWorkspace('ui') },
      { id: 'ws_ai', label: 'Aether Core (Director & 22 Agents)', group: 'Studio', run: () => setWorkspace('ai') },
      { id: 'ws_plugins', label: 'Plugin Center (WASM)', group: 'Studio', run: () => setWorkspace('plugins') },
      { id: 'ws_code', label: 'Rust Core Workspace', group: 'Studio', run: () => setWorkspace('code') },
      { id: 'ws_qa', label: 'Performance Lab & QA', group: 'Studio', run: () => setWorkspace('qa') },
      { id: 'ws_pub', label: 'Publish Center', group: 'Studio', run: () => setWorkspace('publish') },
      { id: 'vp_3d', label: 'Switch Viewport to 3D', group: 'Viewport', run: () => { setWorkspace('scene'); setViewportMode('3d'); } },
      { id: 'vp_2d', label: 'Switch Viewport to 2D Top-Down', group: 'Viewport', run: () => { setWorkspace('scene'); setViewportMode('2d'); } },
      { id: 'act_undo', label: 'Undo Last Change', group: 'Edit', shortcut: 'Ctrl+Z', run: handleUndo },
      { id: 'act_redo', label: 'Redo Change', group: 'Edit', shortcut: 'Ctrl+Y', run: handleRedo },
      { id: 'act_prefab', label: 'Save Selected as Prefab', group: 'Scene', run: saveSelectedAsPrefab },
      { id: 'sc_core', label: 'Load Preset: Core Facility', group: 'Scenes', run: () => loadPresetScene('core') },
      { id: 'sc_alpine', label: 'Load Preset: Alpine Valley', group: 'Scenes', run: () => loadPresetScene('alpine') },
      { id: 'sp_reactor', label: 'Spawn Reactor Core', group: 'Create', run: () => addObject('reactor_core', 'Reactor Core') },
      { id: 'sp_mech', label: 'Spawn Scout Mech', group: 'Create', run: () => addObject('scout_mech', 'Scout Mech') },
      { id: 'act_save', label: 'Export scene.json', group: 'File', run: handleExportSceneJson },
      { id: 'act_png', label: 'Capture Viewport PNG', group: 'File', run: handleCapturePng },
    ],
    [addObject, handleUndo, handleRedo, loadPresetScene, saveSelectedAsPrefab]
  );

  const renderViewport = (compact = false) => (
    <Viewport3D
      ref={viewportRef}
      sceneData={sceneData}
      selectedId={selectedId}
      onSelect={setSelectedId}
      onTransformChange={handleTransformChange}
      transformMode={transformMode}
      onTransformModeChange={setTransformMode}
      transformSpace={transformSpace}
      onTransformSpaceChange={setTransformSpace}
      snapEnabled={snapEnabled}
      onToggleSnap={() => setSnapEnabled((v) => !v)}
      onToggleGrid={() => setSceneData((p) => ({ ...p, showGrid: !p.showGrid }))}
      onToggleAxes={() => setSceneData((p) => ({ ...p, showAxes: !p.showAxes }))}
      onLightingChange={(lightingPreset: LightingPreset) =>
        setSceneData((p) => ({ ...p, lightingPreset, atmosphereOverride: null }))
      }
      quality={quality}
      onQualityChange={setQuality}
      isPlaying={isPlaying}
      timelineTime={timelineTime}
      customShaders={customShaders}
      onStats={handleStats}
      onImportClick={() => modelInputRef.current?.click()}
      scenarios={PRODUCTION_SCENARIOS}
      onLoadScenario={handleLoadScenario}
      compact={compact}
    />
  );

  const navItems: Array<{ id: WorkspaceTab; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', icon: LayoutDashboard },
    { id: 'scene', icon: Box },
    { id: 'world', icon: Mountain },
    { id: 'shaders', icon: Sparkles },
    { id: 'blueprints', icon: GitBranch },
    { id: 'audio', icon: Volume2 },
    { id: 'ui', icon: LayoutTemplate },
    { id: 'ai', icon: Wand2 },
    { id: 'plugins', icon: Puzzle },
    { id: 'code', icon: Code2 },
    { id: 'qa', icon: CheckSquare },
    { id: 'publish', icon: Rocket },
  ];

  return (
    <div className="flex flex-col w-full h-full bg-[#07090f] text-[#eef2f8] overflow-hidden">
      <input ref={modelInputRef} type="file" accept=".glb,.gltf,.obj" onChange={handleImportModelFile} className="hidden" />
      <input ref={sceneFileInputRef} type="file" accept=".aether,.json" onChange={handleLoadSceneJson} className="hidden" />

      {/* Top AETHER FORGE 1.0 Header Bar (Clean 3-Zone) */}
      <header className="flex items-center justify-between gap-4 px-3 h-11 bg-[#0b0f18] border-b border-[#1e273a] shrink-0">
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          <button
            onClick={() => setRailCollapsed((v) => !v)}
            title="Toggle Studio Rail"
            className="flex items-center justify-center w-7 h-7 rounded text-[#8b98b2] hover:text-cyan-300 hover:bg-[#141c2c] shrink-0 cursor-pointer"
          >
            {railCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
          <button
            onClick={() => setWorkspace('dashboard')}
            className="flex items-center gap-2 font-display text-[13.5px] font-bold tracking-wider text-[#eef2f8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src="/src/assets/images/aether_forge_logo_1797966328375.jpg"
              alt="AETHER FORGE"
              referrerPolicy="no-referrer"
              className="w-6 h-6 rounded object-cover border border-[#2b3854]"
            />
            <span>AETHER FORGE</span>
          </button>
          <span className="hidden lg:inline text-[11px] text-[#64748b] truncate">
            {t.tabs[workspace]} · {sceneData.name}
          </span>
          <span className="hidden md:inline text-[11px] text-[#8b98b2] font-medium whitespace-nowrap shrink-0">
            · Developed by Slimani Salim
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setPaletteOpen(true)}
            title="Command Palette (Ctrl+K)"
            className="hidden sm:flex items-center gap-2 px-3 h-7 text-[11.5px] text-[#8b98b2] hover:text-[#eef2f8] bg-[#101624] border border-[#1e273a] rounded-md cursor-pointer"
          >
            <Command className="w-3.5 h-3.5 text-cyan-400" />
            <span>{t.search}</span>
            <span className="font-mono text-[10px] text-[#64748b]">Ctrl+K</span>
          </button>

          <button
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title={`${t.undo} (Ctrl+Z)`}
            className="flex items-center justify-center w-7 h-7 rounded text-[#8b98b2] hover:text-white disabled:opacity-30 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title={`${t.redo} (Ctrl+Y)`}
            className="flex items-center justify-center w-7 h-7 rounded text-[#8b98b2] hover:text-white disabled:opacity-30 cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setLocale((l) => (l === 'en' ? 'fr' : l === 'fr' ? 'ar' : 'en'))}
            title="Switch Language (EN / FR / AR RTL)"
            className="flex items-center gap-1 px-2 h-7 text-[10.5px] font-mono uppercase text-[#cbd5e1] hover:text-cyan-200 bg-[#101624] border border-[#1e273a] rounded-md cursor-pointer"
          >
            <Globe className="w-3 h-3 text-cyan-400" />
            {locale}
          </button>

          <button
            onClick={() => sceneFileInputRef.current?.click()}
            title={t.open}
            className="flex items-center justify-center w-7 h-7 rounded text-[#8b98b2] hover:text-white hover:bg-[#141c2c] cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => {
              handleExportSceneJson();
              recordBuild('scene.json', `${sceneData.objects.length} objects exported`);
            }}
            title={t.save}
            className="flex items-center justify-center w-7 h-7 rounded text-[#8b98b2] hover:text-white hover:bg-[#141c2c] cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => {
              if (workspace === 'dashboard') setWorkspace('scene');
              setIsPlaying((p) => !p);
            }}
            title={isPlaying ? t.pause : t.play}
            className={`flex items-center gap-1.5 px-3 h-7 text-[11.5px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isPlaying
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'bg-cyan-500 text-[#041016] hover:bg-cyan-400'
            }`}
          >
            {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{isPlaying ? t.pause : t.play}</span>
          </button>
          {isPlaying && (
            <button
              onClick={() => {
                setIsPlaying(false);
                setTimelineTime(0);
              }}
              title={t.stop}
              className="flex items-center justify-center w-7 h-7 rounded bg-[#161f31] hover:bg-[#222f48] text-[#cbd5e1] cursor-pointer"
            >
              <Square className="w-3 h-3" />
            </button>
          )}
        </div>
      </header>

      {/* Body: Left Studio Rail + Active Studio Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <aside
          className={`${
            railCollapsed ? 'w-12' : 'w-44'
          } shrink-0 flex flex-col justify-between bg-[#0a0e17] border-e border-[#1e273a] py-2 overflow-y-auto transition-[width] duration-150`}
        >
          <nav className="flex flex-col gap-0.5 px-1.5">
            {navItems.map(({ id, icon: Icon }) => {
              const active = workspace === id;
              return (
                <button
                  key={id}
                  onClick={() => setWorkspace(id)}
                  title={t.tabs[id]}
                  className={`flex items-center gap-2.5 h-8 px-2 rounded-md text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#141f33] text-cyan-300 border border-cyan-500/30'
                      : 'text-[#8b98b2] hover:text-[#eef2f8] hover:bg-[#111826] border border-transparent'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-cyan-400' : 'text-[#6e7d99]'}`} />
                  {!railCollapsed && <span className="truncate">{t.tabs[id]}</span>}
                </button>
              );
            })}
          </nav>

          {!railCollapsed && (
            <div className="px-3 pt-3 mt-2 border-t border-[#1e273a] text-[10px] text-[#55647d]">
              <div className="font-mono">AETHER FORGE 1.0</div>
              <div className="mt-0.5 truncate">{installedPlugins.filter((p) => p.enabled).length} WASM plugins enabled</div>
            </div>
          )}
        </aside>

        {/* Main Workspace */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {workspace === 'dashboard' && (
            <DashboardWorkspace
              locale={locale}
              activeScene={sceneData}
              stats={stats}
              projects={projects}
              installedPluginCount={installedPlugins.length}
              buildHistory={buildHistory}
              recentLogs={logs}
              onCreateProject={handleCreateProject}
              onRunWorkflow={handleRunWorkflow}
              onOpenProject={handleOpenProject}
              onDeleteProject={handleDeleteProject}
              onNavigate={setWorkspace}
            />
          )}

          {workspace === 'scene' && (
            <>
              <div className="flex-1 flex min-h-0 overflow-hidden">
                <LeftDock
                  objects={sceneData.objects}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  onAddObject={addObject}
                  onToggleVisibility={(id) => {
                    const obj = sceneData.objects.find((o) => o.id === id);
                    if (obj) updateObject(id, { visible: !obj.visible });
                  }}
                  onDuplicate={duplicateObject}
                  onDelete={deleteObject}
                  importedAssets={importedAssets}
                  onSpawnAsset={handleSpawnAsset}
                  onImportClick={() => modelInputRef.current?.click()}
                />

                <div className="flex-1 flex flex-col min-w-0 min-h-0">
                  <div className="flex items-center gap-1.5 px-2.5 h-8 bg-[#0b0f18] border-b border-[#1e273a] shrink-0 overflow-x-auto">
                    <div className="flex items-center p-0.5 bg-[#07090f] border border-[#1e273a] rounded shrink-0">
                      <button
                        onClick={() => setViewportMode('3d')}
                        className={`px-2 h-5 text-[10.5px] font-semibold rounded cursor-pointer ${
                          viewportMode === '3d' ? 'bg-cyan-500/20 text-cyan-200' : 'text-[#8b98b2] hover:text-white'
                        }`}
                      >
                        3D
                      </button>
                      <button
                        onClick={() => setViewportMode('2d')}
                        className={`px-2 h-5 text-[10.5px] font-semibold rounded cursor-pointer ${
                          viewportMode === '2d' ? 'bg-violet-500/20 text-violet-200' : 'text-[#8b98b2] hover:text-white'
                        }`}
                      >
                        2D
                      </button>
                    </div>

                    <Layers className="w-3.5 h-3.5 text-[#64748b] shrink-0 ms-1" />
                    <button
                      onClick={() => loadPresetScene('core')}
                      className={`px-2.5 h-6 text-[11px] font-medium rounded whitespace-nowrap cursor-pointer ${
                        sceneData.name === 'Core Facility' ? 'bg-[#1a2438] text-white' : 'text-[#8b98b2] hover:text-[#eef2f8]'
                      }`}
                    >
                      Core Facility
                    </button>
                    <button
                      onClick={() => loadPresetScene('alpine')}
                      className={`px-2.5 h-6 text-[11px] font-medium rounded whitespace-nowrap cursor-pointer ${
                        sceneData.name === 'Alpine Valley' ? 'bg-[#1a2438] text-white' : 'text-[#8b98b2] hover:text-[#eef2f8]'
                      }`}
                    >
                      Alpine Valley
                    </button>
                    <button
                      onClick={saveBookmark}
                      title="Save Lighting/Grid Bookmark"
                      className="flex items-center gap-1 px-2 h-6 text-[10.5px] text-[#8b98b2] hover:text-white rounded hover:bg-[#141c2c] whitespace-nowrap cursor-pointer"
                    >
                      <Bookmark className="w-3 h-3" />
                      Bookmark
                    </button>
                    {(sceneData.bookmarks ?? []).slice(-3).map((bm) => (
                      <button
                        key={bm.id}
                        onClick={() => setSceneData((p) => ({ ...p, lightingPreset: bm.lightingPreset, showGrid: bm.showGrid }))}
                        className="px-2 h-6 text-[10.5px] text-cyan-300/90 hover:text-cyan-200 bg-[#121926] rounded whitespace-nowrap cursor-pointer"
                      >
                        {bm.name}
                      </button>
                    ))}
                    {selectedObject && (
                      <button
                        onClick={saveSelectedAsPrefab}
                        className="ms-auto px-2 h-6 text-[10.5px] text-cyan-300 hover:text-cyan-200 bg-cyan-500/10 border border-cyan-500/30 rounded whitespace-nowrap cursor-pointer"
                      >
                        Save Prefab
                      </button>
                    )}
                  </div>
                  <div className="flex-1 min-h-0">
                    {viewportMode === '3d' ? (
                      renderViewport(false)
                    ) : (
                      <Viewport2D
                        sceneData={sceneData}
                        selectedId={selectedId}
                        onSelect={setSelectedId}
                        onMoveObject={(id, x, z) => {
                          const obj = sceneData.objects.find((o) => o.id === id);
                          if (obj) updateObject(id, { position: { ...obj.position, x, z } });
                        }}
                        onToggleGrid={() => setSceneData((p) => ({ ...p, showGrid: !p.showGrid }))}
                      />
                    )}
                  </div>
                </div>

                <RightInspector
                  selectedObject={selectedObject}
                  onUpdate={updateObject}
                  onOpenShaderGraph={() => setWorkspace('shaders')}
                  onDelete={deleteObject}
                  availableShaderIds={shaderNames}
                />
              </div>

              <BottomDrawer
                open={drawerOpen}
                onToggleOpen={() => setDrawerOpen((v) => !v)}
                logs={logs}
                onClearLogs={() => setLogs([])}
                stats={stats}
                fpsHistory={fpsHistory}
                timelineTime={timelineTime}
                onTimelineChange={setTimelineTime}
                isPlaying={isPlaying}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                selectedObject={selectedObject}
                onAddKeyframe={handleAddKeyframe}
              />
            </>
          )}

          {workspace === 'world' && (
            <WorldWorkspace
              terrain={sceneData.terrain}
              onChange={updateTerrain}
              onLoadAlpinePreset={() => loadPresetScene('alpine')}
              onLoadFacilityPreset={() => loadPresetScene('core')}
              viewportSlot={renderViewport(false)}
            />
          )}

          {workspace === 'shaders' && (
            <ShaderGraphWorkspace
              selectedObjectName={selectedObject?.name ?? null}
              onApplyShaderToSelected={handleApplyShader}
              onRegisterShader={handleRegisterShader}
            />
          )}

          {workspace === 'blueprints' && (
            <VisualScriptingWorkspace onSaveRust={handleSaveRustSnippet} onLog={addLog} />
          )}

          {workspace === 'audio' && <AudioStudioWorkspace />}

          {workspace === 'ui' && <UiDesignerWorkspace onLog={addLog} />}

          {workspace === 'ai' && (
            <AiStudioWorkspace
              sceneData={sceneData}
              stats={stats}
              selectedObjectName={selectedObject?.name ?? null}
              onApplyProposal={handleApplyAiProposal}
              onSaveRustSnippet={handleSaveRustSnippet}
              onUndo={handleUndo}
              onOpenPlugins={() => setWorkspace('plugins')}
              onOpenQa={() => setWorkspace('qa')}
              onOpenPublish={() => setWorkspace('publish')}
              onPollMcpProposals={pollMcpProposals}
              onLoadLivingRoomScenario={() => {
                const target =
                  PRODUCTION_SCENARIOS.find((s) => s.id === 'scenario_living_room_pcg') ??
                  PRODUCTION_SCENARIOS[PRODUCTION_SCENARIOS.length - 2];
                handleLoadScenario(target);
              }}
              onLoadCitySampleScenario={() => {
                const target =
                  PRODUCTION_SCENARIOS.find((s) => s.id === 'scenario_city_sample_pcg') ??
                  PRODUCTION_SCENARIOS[PRODUCTION_SCENARIOS.length - 1];
                handleLoadScenario(target);
              }}
              onLoadStreetHazardScenario={() => {
                const target =
                  PRODUCTION_SCENARIOS.find((s) => s.id === 'scenario_street_hazard_mcp') ??
                  PRODUCTION_SCENARIOS[PRODUCTION_SCENARIOS.length - 1];
                handleLoadScenario(target);
              }}
              onOpenShaders={() => setWorkspace('shaders')}
              onOpenBlueprints={() => setWorkspace('blueprints')}
              previewSlot={renderViewport(true)}
            />
          )}

          {workspace === 'plugins' && (
            <PluginCenterWorkspace
              installed={installedPlugins}
              onChangeInstalled={setInstalledPlugins}
              onLog={addLog}
            />
          )}

          {workspace === 'code' && (
            <RustCodeWorkspace onLog={addLog} refreshToken={rustRefreshToken} />
          )}

          {workspace === 'qa' && (
            <QaDashboardWorkspace
              sceneData={sceneData}
              stats={stats}
              onLoadTemplate={handleLoadTemplate}
              onLog={addLog}
            />
          )}

          {workspace === 'publish' && (
            <PublishWorkspace
              sceneData={sceneData}
              onExportSceneJson={() => {
                handleExportSceneJson();
                recordBuild('scene.json', `${sceneData.objects.length} entities exported`);
              }}
              onCapturePng={() => {
                handleCapturePng();
                recordBuild('viewport.png', `Captured from ${sceneData.name}`);
              }}
              onLog={addLog}
            />
          )}
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} commands={commands} />
    </div>
  );
}
