import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  Aperture,
  Axis3D,
  Box,
  Camera,
  Clapperboard,
  Crosshair,
  Eye,
  Grid3X3,
  Magnet,
  MousePointer2,
  Move,
  Orbit,
  RotateCw,
  Scale,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import type {
  EngineSceneData,
  EngineStats,
  LightingPreset,
  QualityPreset,
  SceneObjectData,
  TransformMode,
  TransformSpace,
  Vec3,
} from '../types/engine';
import {
  applyTransformToGroup,
  buildAtmosphereMotes,
  buildHangarEnclosure,
  buildProceduralTerrain,
  buildSceneObjectGroup,
  createBrushedMetalTexture,
  type DeckPbrMaps,
  makeMaterialFromData,
} from '../engine/proceduralBuilders';
import type { CompiledShader } from '../engine/shaderCompiler';
import { createCompiledShaderMaterial } from '../engine/shaderCompiler';
import {
  CinematicGradeShader,
  COLOR_GRADE_PROFILES,
  type ColorGradePreset,
  createAtmosphericSkyDome,
  createDeckPbrMaps,
  SKY_PALETTES,
  updateSkyDomePalette,
} from '../engine/atmosphereShaders';
import type { ProductionScenario } from '../engine/productionWorkflows';

export interface Viewport3DHandle {
  captureScreenshot: () => string | null;
  focusSelected: () => void;
  resetCamera: () => void;
}

interface Viewport3DProps {
  sceneData: EngineSceneData;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onTransformChange: (id: string, pos: Vec3, rot: Vec3, scale: Vec3) => void;
  transformMode: TransformMode;
  onTransformModeChange: (m: TransformMode) => void;
  transformSpace: TransformSpace;
  onTransformSpaceChange: (s: TransformSpace) => void;
  snapEnabled: boolean;
  onToggleSnap: () => void;
  onToggleGrid: () => void;
  onToggleAxes: () => void;
  onLightingChange: (preset: LightingPreset) => void;
  quality: QualityPreset;
  onQualityChange: (q: QualityPreset) => void;
  isPlaying: boolean;
  timelineTime: number;
  customShaders: Record<string, CompiledShader>;
  onStats: (stats: EngineStats) => void;
  onImportClick: () => void;
  scenarios?: ProductionScenario[];
  onLoadScenario?: (scenario: ProductionScenario) => void;
  compact?: boolean;
}

const LIGHTING_CONFIGS: Record<
  LightingPreset,
  {
    bg: string;
    fog: string;
    fogDensity: number;
    hemiSky: string;
    hemiGround: string;
    hemiInt: number;
    keyColor: string;
    keyInt: number;
    keyPos: [number, number, number];
    rimColor: string;
    rimInt: number;
    exposure: number;
  }
> = {
  reactor: {
    bg: '#060a14',
    fog: '#0d192c',
    fogDensity: 0.013,
    hemiSky: '#5d9cec',
    hemiGround: '#3d160e',
    hemiInt: 0.62,
    keyColor: '#ff9e52',
    keyInt: 2.85,
    keyPos: [14, 18, 12],
    rimColor: '#22d3ee',
    rimInt: 1.9,
    exposure: 1.12,
  },
  alpine: {
    bg: '#3f76a8',
    fog: '#89b3d4',
    fogDensity: 0.0046,
    hemiSky: '#7ab5f0',
    hemiGround: '#1e2e1d',
    hemiInt: 0.56,
    keyColor: '#ffd9a8',
    keyInt: 3.15,
    keyPos: [34, 22, -24],
    rimColor: '#6cb2f5',
    rimInt: 0.85,
    exposure: 1.04,
  },
  studio: {
    bg: '#161b25',
    fog: '#161b25',
    fogDensity: 0.008,
    hemiSky: '#d4dfed',
    hemiGround: '#1f2836',
    hemiInt: 0.78,
    keyColor: '#fff2df',
    keyInt: 2.95,
    keyPos: [14, 18, 14],
    rimColor: '#60a5fa',
    rimInt: 1.45,
    exposure: 1.08,
  },
  dusk: {
    bg: '#231830',
    fog: '#6d414a',
    fogDensity: 0.0068,
    hemiSky: '#e87e45',
    hemiGround: '#181326',
    hemiInt: 0.54,
    keyColor: '#ff9d52',
    keyInt: 3.05,
    keyPos: [-28, 10, -22],
    rimColor: '#7c6cf0',
    rimInt: 1.45,
    exposure: 1.06,
  },
  night: {
    bg: '#040812',
    fog: '#091426',
    fogDensity: 0.011,
    hemiSky: '#3b6db8',
    hemiGround: '#070a10',
    hemiInt: 0.36,
    keyColor: '#a8cdfa',
    keyInt: 1.55,
    keyPos: [-16, 22, 14],
    rimColor: '#22d3ee',
    rimInt: 1.25,
    exposure: 1.18,
  },
};

type RenderViewMode = 'lit' | 'lighting' | 'metallic' | 'clay' | 'normals' | 'wireframe';

function interpolateKeyframes(obj: SceneObjectData, t: number): { pos: Vec3; rot: Vec3; scale: Vec3 } | null {
  const frames = obj.keyframes;
  if (!frames || frames.length === 0) return null;
  const sorted = [...frames].sort((a, b) => a.time - b.time);
  if (t <= sorted[0].time) return { pos: sorted[0].position, rot: sorted[0].rotation, scale: sorted[0].scale };
  if (t >= sorted[sorted.length - 1].time) {
    const last = sorted[sorted.length - 1];
    return { pos: last.position, rot: last.rotation, scale: last.scale };
  }
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (t >= a.time && t <= b.time) {
      const f = (t - a.time) / Math.max(0.0001, b.time - a.time);
      return {
        pos: {
          x: a.position.x + (b.position.x - a.position.x) * f,
          y: a.position.y + (b.position.y - a.position.y) * f,
          z: a.position.z + (b.position.z - a.position.z) * f,
        },
        rot: {
          x: a.rotation.x + (b.rotation.x - a.rotation.x) * f,
          y: a.rotation.y + (b.rotation.y - a.rotation.y) * f,
          z: a.rotation.z + (b.rotation.z - a.rotation.z) * f,
        },
        scale: {
          x: a.scale.x + (b.scale.x - a.scale.x) * f,
          y: a.scale.y + (b.scale.y - a.scale.y) * f,
          z: a.scale.z + (b.scale.z - a.scale.z) * f,
        },
      };
    }
  }
  return null;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _quatTmp = new THREE.Quaternion();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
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

export const Viewport3D = React.forwardRef<Viewport3DHandle, Viewport3DProps>(function Viewport3D(
  {
    sceneData,
    selectedId,
    onSelect,
    onTransformChange,
    transformMode,
    onTransformModeChange,
    transformSpace,
    onTransformSpaceChange,
    snapEnabled,
    onToggleSnap,
    onToggleGrid,
    onToggleAxes,
    onLightingChange,
    quality,
    onQualityChange,
    isPlaying,
    timelineTime,
    customShaders,
    onStats,
    onImportClick,
    scenarios,
    onLoadScenario,
    compact = false,
  },
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [viewMode, setViewMode] = useState<RenderViewMode>('lit');
  const [turntable, setTurntable] = useState<boolean>(false);
  const [showPostFx, setShowPostFx] = useState(false);
  const [showScenariosMenu, setShowScenariosMenu] = useState(false);
  const [fxExposure, setFxExposure] = useState<number>(1.08);
  const [fxFogScale, setFxFogScale] = useState<number>(1.0);
  const [fxWaveScale, setFxWaveScale] = useState<number>(1.15);
  const [fxSunElev, setFxSunElev] = useState<number>(28);
  const [fxBloom, setFxBloom] = useState<number>(0.36);
  const [fxSharpness, setFxSharpness] = useState<number>(0.32);
  const [fxHalation, setFxHalation] = useState<number>(0.16);
  const [fxGrade, setFxGrade] = useState<ColorGradePreset>('ue5_lumen');
  const [fxChromatic, setFxChromatic] = useState<number>(0.0012);
  const [fxGrain, setFxGrain] = useState<number>(0.012);
  const [fxVignette, setFxVignette] = useState<boolean>(true);
  const [simWalkerDist, setSimWalkerDist] = useState<number>(4.2);
  const [simAutoWalk, setSimAutoWalk] = useState<boolean>(true);
  const [simDangerPct, setSimDangerPct] = useState<number>(42);
  const [axisVectors, setAxisVectors] = useState<{
    x: [number, number];
    y: [number, number];
    z: [number, number];
  }>({ x: [18, 0], y: [0, -18], z: [-10, 10] });

  // Live refs so React updates never tear down WebGL
  const sceneDataRef = useRef(sceneData);
  sceneDataRef.current = sceneData;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const turntableRef = useRef(turntable);
  turntableRef.current = turntable;
  const timelineTimeRef = useRef(timelineTime);
  timelineTimeRef.current = timelineTime;
  const customShadersRef = useRef(customShaders);
  customShadersRef.current = customShaders;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onTransformChangeRef = useRef(onTransformChange);
  onTransformChangeRef.current = onTransformChange;
  const onStatsRef = useRef(onStats);
  onStatsRef.current = onStats;
  const fxRef = useRef({
    exposure: fxExposure,
    fogScale: fxFogScale,
    waveScale: fxWaveScale,
    sunElev: fxSunElev,
    sharpness: fxSharpness,
    halation: fxHalation,
    grade: fxGrade,
    chromatic: fxChromatic,
    grain: fxGrain,
    vignette: fxVignette,
  });
  fxRef.current = {
    exposure: fxExposure,
    fogScale: fxFogScale,
    waveScale: fxWaveScale,
    sunElev: fxSunElev,
    sharpness: fxSharpness,
    halation: fxHalation,
    grade: fxGrade,
    chromatic: fxChromatic,
    grain: fxGrain,
    vignette: fxVignette,
  };
  const transformModeRef = useRef(transformMode);
  transformModeRef.current = transformMode;
  const viewModeRef = useRef(viewMode);
  viewModeRef.current = viewMode;
  const simWalkerDistRef = useRef(simWalkerDist);
  simWalkerDistRef.current = simWalkerDist;
  const simAutoWalkRef = useRef(simAutoWalk);
  simAutoWalkRef.current = simAutoWalk;
  const camGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  // Imperative handles stored inside ref
  const engineRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    transformControls: TransformControls;
    objectMap: Map<string, THREE.Group>;
    gridHelper: THREE.GridHelper;
    axesHelper: THREE.AxesHelper;
    selectionBox: THREE.BoxHelper;
    skyDome: THREE.Mesh;
    skyMat: THREE.ShaderMaterial;
    waterMat: THREE.ShaderMaterial | null;
    hangarGroup: THREE.Group;
    planarReflector: Reflector | null;
    motes: THREE.Points;
    softboxes: THREE.Group;
    terrainGroup: THREE.Group | null;
    snowPoints: THREE.Points | null;
    composer: EffectComposer | null;
    outlinePass: OutlinePass | null;
    bloomPass: UnrealBloomPass | null;
    gradePass: ShaderPass | null;
    hemiLight: THREE.HemisphereLight;
    keyLight: THREE.DirectionalLight;
    rimLight: THREE.DirectionalLight;
    metalTex: THREE.CanvasTexture;
    deckMaps: DeckPbrMaps;
    maxAniso: number;
    isSoftwareGl: boolean;
    physicsState: Map<string, { y: number; vy: number }>;
    shaderMaterials: Set<THREE.ShaderMaterial>;
    overrideMats: {
      wire: THREE.MeshBasicMaterial;
      clay: THREE.MeshStandardMaterial;
      lighting: THREE.MeshStandardMaterial;
      metallic: THREE.MeshStandardMaterial;
      normals: THREE.MeshNormalMaterial;
    };
    bakeProbe: () => void;
    requestRender: () => void;
    terrainSignature: string;
    loadingModels: Set<string>;
  } | null>(null);

  const computeSunDir = () => {
    const sd = sceneDataRef.current;
    const cfg = LIGHTING_CONFIGS[sd.lightingPreset];
    const ov = sd.atmosphereOverride;
    if (ov?.sunElevation !== undefined || ov?.sunAzimuth !== undefined || sd.terrain.enabled) {
      const elevDeg = ov?.sunElevation ?? (sd.terrain.enabled ? fxRef.current.sunElev || sd.terrain.sunElevation : 28);
      const azDeg = ov?.sunAzimuth ?? sd.terrain.sunAzimuth ?? 138;
      const elev = THREE.MathUtils.degToRad(elevDeg);
      const az = THREE.MathUtils.degToRad(azDeg);
      return new THREE.Vector3(
        Math.cos(elev) * Math.sin(az),
        Math.max(0.10, Math.sin(elev)),
        Math.cos(elev) * Math.cos(az)
      ).normalize();
    }
    return new THREE.Vector3(...cfg.keyPos).normalize();
  };

  const syncTerrain = () => {
    const eng = engineRef.current;
    if (!eng) return;
    const tc = sceneDataRef.current.terrain;
    const sig = `${JSON.stringify(tc)}|${sceneDataRef.current.lightingPreset}`;
    if (sig === eng.terrainSignature) return;
    eng.terrainSignature = sig;
    eng.waterMat = null;

    if (eng.terrainGroup) {
      eng.scene.remove(eng.terrainGroup);
      eng.terrainGroup.traverse((c) => {
        const mesh = c as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          std.map?.dispose();
          std.normalMap?.dispose();
          std.roughnessMap?.dispose();
          m.dispose();
        });
      });
      eng.terrainGroup = null;
    }
    if (eng.snowPoints) {
      eng.scene.remove(eng.snowPoints);
      eng.snowPoints.geometry.dispose();
      eng.snowPoints = null;
    }

    if (tc.enabled) {
      const sunDir = computeSunDir();
      const grp = buildProceduralTerrain(
        tc,
        eng.isSoftwareGl,
        sceneDataRef.current.lightingPreset,
        sunDir,
        eng.maxAniso
      );
      grp.traverse((child) => {
        if ((child as THREE.Mesh).userData?.isWaterShader) {
          eng.waterMat = (child as THREE.Mesh).material as THREE.ShaderMaterial;
        }
      });
      eng.terrainGroup = grp;
      eng.scene.add(grp);

      if (tc.weather === 'snow') {
        const count = 780;
        const arr = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          arr[i * 3] = (Math.random() - 0.5) * tc.size * 0.72;
          arr[i * 3 + 1] = Math.random() * 28 + 2;
          arr[i * 3 + 2] = (Math.random() - 0.5) * tc.size * 0.72;
        }
        const pGeo = new THREE.BufferGeometry();
        pGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
        const pMat = new THREE.PointsMaterial({ color: '#e8f1fb', size: 0.24, transparent: true, opacity: 0.78 });
        const pts = new THREE.Points(pGeo, pMat);
        eng.snowPoints = pts;
        eng.scene.add(pts);
      }
    }
  };

  const syncLighting = () => {
    const eng = engineRef.current;
    if (!eng) return;
    const sd = sceneDataRef.current;
    const cfg = LIGHTING_CONFIGS[sd.lightingPreset];
    const pal = SKY_PALETTES[sd.lightingPreset];
    const ov = sd.atmosphereOverride;
    const sunDir = computeSunDir();

    eng.scene.background = new THREE.Color(ov?.skyHorizon ?? cfg.bg);
    const fogFactor = (sd.terrain.weather === 'mist' ? 2.1 : 1.0) * fxRef.current.fogScale;
    const baseFog = ov?.fogDensity ?? cfg.fogDensity;
    const density = Math.max(0, baseFog * fogFactor);
    eng.scene.fog = new THREE.FogExp2(ov?.fogColor ?? cfg.fog, density);

    eng.hemiLight.color.set(ov?.hemiSky ?? cfg.hemiSky);
    eng.hemiLight.groundColor.set(ov?.hemiGround ?? cfg.hemiGround);
    eng.hemiLight.intensity = cfg.hemiInt;
    eng.hangarGroup.visible = !sd.terrain.enabled;
    if (eng.planarReflector) {
      eng.planarReflector.visible = !sd.terrain.enabled && viewModeRef.current === 'lit';
    }
    eng.softboxes.visible = !sd.terrain.enabled;
    const motesMat = eng.motes.material as THREE.PointsMaterial;
    motesMat.color.set(
      sd.lightingPreset === 'reactor' ? '#ff9d52' : sd.lightingPreset === 'dusk' ? '#ffc08a' : '#bfe8ff'
    );
    motesMat.opacity = sd.lightingPreset === 'studio' ? 0.16 : 0.56;

    eng.keyLight.color.set(ov?.keyColor ?? cfg.keyColor);
    eng.keyLight.intensity = ov?.keyInt ?? cfg.keyInt;
    if (sd.terrain.enabled || ov?.sunElevation !== undefined) {
      eng.keyLight.position.copy(sunDir).multiplyScalar(56);
    } else {
      eng.keyLight.position.set(...cfg.keyPos);
    }

    eng.rimLight.color.set(cfg.rimColor);
    eng.rimLight.intensity = cfg.rimInt;
    eng.renderer.toneMappingExposure = ov?.exposure ?? (fxRef.current.exposure || sd.exposure || cfg.exposure);
    eng.gridHelper.visible = sd.showGrid && !sd.terrain.enabled;
    eng.axesHelper.visible = sd.showAxes;

    updateSkyDomePalette(eng.skyMat, sd.lightingPreset, sunDir, ov);
    if (eng.waterMat) {
      eng.waterMat.uniforms.uSunDir.value.copy(sunDir);
      eng.waterMat.uniforms.uSkyHorizon.value.set(ov?.skyHorizon ?? pal.horizon);
      eng.waterMat.uniforms.uSkyZenith.value.set(ov?.skyZenith ?? pal.zenith);
      eng.waterMat.uniforms.uSunColor.value.set(ov?.sunColor ?? pal.sunColor);
      eng.waterMat.uniforms.uFogColor.value.set(ov?.fogColor ?? cfg.fog);
      eng.waterMat.uniforms.uFogDensity.value = density;
      eng.waterMat.uniforms.uWaveScale.value = fxRef.current.waveScale;
    }
    if (eng.gradePass) {
      const profile = COLOR_GRADE_PROFILES[fxRef.current.grade];
      eng.gradePass.uniforms.uContrast.value = profile.contrast;
      eng.gradePass.uniforms.uSaturation.value = profile.saturation;
      eng.gradePass.uniforms.uShadowTint.value.set(...profile.shadowTint);
      eng.gradePass.uniforms.uHighlightTint.value.set(...profile.highlightTint);
      eng.gradePass.uniforms.uSharpness.value = fxRef.current.sharpness;
      eng.gradePass.uniforms.uHalation.value = fxRef.current.halation;
      eng.gradePass.uniforms.uChromatic.value = fxRef.current.chromatic;
      eng.gradePass.uniforms.uGrain.value = fxRef.current.grain;
      eng.gradePass.uniforms.uVignette.value = fxRef.current.vignette ? 0.34 : 0;
    }
  };

  const syncObjects = () => {
    const eng = engineRef.current;
    if (!eng) return;
    const objects = sceneDataRef.current.objects;
    const aliveIds = new Set(objects.map((o) => o.id));
    eng.shaderMaterials.clear();

    // Remove deleted objects
    for (const [id, group] of eng.objectMap.entries()) {
      if (!aliveIds.has(id)) {
        if (eng.transformControls.object === group) {
          eng.transformControls.detach();
        }
        eng.scene.remove(group);
        eng.objectMap.delete(id);
        eng.physicsState.delete(id);
      }
    }

    // Add or update objects (rebuild procedural PCG/VFX nodes automatically if structural tags changed)
    for (const obj of objects) {
      let group = eng.objectMap.get(obj.id);
      const isProceduralRebuildable =
        obj.type.startsWith('pcg_') ||
        obj.type === 'niagara_steam_vent' ||
        obj.type === 'warning_lamp_prop' ||
        obj.type === 'street_hazard_zone';
      const nextTagSig = obj.tags.join('|');
      if (group && isProceduralRebuildable && group.userData.buildTagSig !== nextTagSig) {
        if (eng.transformControls.object === group) eng.transformControls.detach();
        eng.scene.remove(group);
        eng.objectMap.delete(obj.id);
        group = undefined;
      }

      if (!group) {
        if (obj.type === 'imported_model' && obj.modelUrl) {
          if (!eng.loadingModels.has(obj.id)) {
            eng.loadingModels.add(obj.id);
            const onLoaded = (loadedObj: THREE.Object3D) => {
              const wrapper = new THREE.Group();
              wrapper.name = obj.name;
              wrapper.userData.sceneObjectId = obj.id;
              const box = new THREE.Box3().setFromObject(loadedObj);
              const size = box.getSize(new THREE.Vector3());
              const center = box.getCenter(new THREE.Vector3());
              const maxDim = Math.max(size.x, size.y, size.z, 0.001);
              const scaleNorm = 4.0 / maxDim;
              loadedObj.scale.setScalar(scaleNorm);
              loadedObj.position.set(-center.x * scaleNorm, -box.min.y * scaleNorm, -center.z * scaleNorm);
              loadedObj.traverse((child) => {
                if ((child as THREE.Mesh).isMesh) {
                  child.castShadow = true;
                  child.receiveShadow = true;
                  child.userData.sceneObjectId = obj.id;
                }
              });
              wrapper.add(loadedObj);
              applyTransformToGroup(wrapper, obj);
              eng.scene.add(wrapper);
              eng.objectMap.set(obj.id, wrapper);
              eng.loadingModels.delete(obj.id);
              eng.requestRender();
            };

            if (obj.modelFormat === 'obj') {
              new OBJLoader().load(obj.modelUrl, onLoaded, undefined, () => eng.loadingModels.delete(obj.id));
            } else {
              new GLTFLoader().load(
                obj.modelUrl,
                (gltf) => onLoaded(gltf.scene),
                undefined,
                () => eng.loadingModels.delete(obj.id)
              );
            }
          }
          continue;
        }
        group = buildSceneObjectGroup(obj, eng.metalTex, eng.deckMaps);
        eng.scene.add(group);
        eng.objectMap.set(obj.id, group);
      } else {
        group.name = obj.name;
        group.visible = obj.visible;
        if (!eng.transformControls.dragging) {
          applyTransformToGroup(group, obj);
        }

        // Sync light params
        const realLight = group.getObjectByName('real_light') as THREE.PointLight | THREE.DirectionalLight | THREE.SpotLight | undefined;
        if (realLight && obj.light) {
          realLight.color.set(obj.light.color);
          realLight.intensity = obj.light.intensity;
          if ('distance' in realLight) realLight.distance = obj.light.distance;
        }

        // Sync PBR material or custom node shader
        const shaderId = obj.material.shaderId;
        const compiled = shaderId ? customShadersRef.current[shaderId] : undefined;
        const customMat = compiled ? createCompiledShaderMaterial(compiled) : null;
        if (customMat) eng.shaderMaterials.add(customMat);

        group.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            if (mesh.userData.partRole === 'primary' || mesh.userData.partRole === 'emissive') {
              if (customMat && mesh.userData.partRole === 'primary') {
                mesh.material = customMat;
              } else if (mesh.userData.partRole === 'emissive') {
                const mat = mesh.material as THREE.MeshStandardMaterial;
                if (mat.emissive) {
                  mat.color.set(obj.material.emissive || '#ff6b1a');
                  mat.emissive.set(obj.material.emissive || '#ff6b1a');
                  mat.emissiveIntensity = Math.max(0.2, obj.material.emissiveIntensity);
                }
              } else if (mesh.userData.partRole === 'primary') {
                if (mesh.material instanceof THREE.ShaderMaterial && !customMat) {
                  mesh.material = makeMaterialFromData(obj, eng.metalTex);
                }
                const mat = mesh.material as THREE.MeshPhysicalMaterial;
                const isCompositeMetal =
                  obj.type === 'reactor_core' ||
                  obj.type === 'scout_mech' ||
                  obj.type === 'cryo_tower' ||
                  obj.type === 'pillar' ||
                  obj.type === 'crate';
                if (mat.color && obj.type !== 'platform') {
                  mat.color.set(obj.material.color);
                  mat.roughness = obj.material.roughness;
                  mat.metalness = obj.material.metalness;
                  if (isCompositeMetal) {
                    mat.emissive.set('#000000');
                    mat.emissiveIntensity = 0;
                  } else {
                    mat.emissive.set(obj.material.emissive);
                    mat.emissiveIntensity = obj.material.emissiveIntensity;
                  }
                  mat.clearcoat = obj.material.clearcoat;
                  mat.transparent = obj.material.opacity < 0.99;
                  mat.opacity = obj.material.opacity;
                  mat.wireframe = obj.material.wireframe;
                } else if (obj.type === 'platform' && mat.color) {
                  mat.color.set(obj.material.color);
                  mat.roughness = obj.material.roughness;
                  mat.metalness = obj.material.metalness;
                }
              }
            }
            if (mesh.userData.partRole === 'helper' && obj.light) {
              (mesh.material as THREE.MeshBasicMaterial).color.set(obj.light.color);
            }
          }
        });
      }
    }

    // Attach transform gizmo, selection outline silhouette & bounding helper
    const selId = selectedIdRef.current;
    const selGroup = selId ? eng.objectMap.get(selId) : undefined;
    if (eng.outlinePass) {
      eng.outlinePass.selectedObjects = selGroup && selGroup.visible ? [selGroup] : [];
    }
    if (selGroup && selGroup.visible && transformModeRef.current !== 'select') {
      eng.selectionBox.setFromObject(selGroup);
      eng.selectionBox.visible = true;
      eng.transformControls.attach(selGroup);
    } else {
      eng.selectionBox.visible = false;
      eng.transformControls.detach();
    }
  };

  useImperativeHandle(ref, () => ({
    captureScreenshot: () => {
      const eng = engineRef.current;
      if (!eng) return null;
      eng.renderer.render(eng.scene, eng.camera);
      return eng.renderer.domElement.toDataURL('image/png');
    },
    focusSelected: () => {
      const eng = engineRef.current;
      if (!eng) return;
      const selId = selectedIdRef.current;
      const obj = selId ? eng.objectMap.get(selId) : undefined;
      if (!obj) return;
      const box = new THREE.Box3().setFromObject(obj);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const dist = Math.max(4.5, Math.max(size.x, size.y, size.z) * 2.2);
      eng.controls.target.copy(center);
      eng.camera.position.copy(center).add(new THREE.Vector3(dist * 0.72, dist * 0.5, dist * 0.85));
      eng.controls.update();
      eng.requestRender();
    },
    resetCamera: () => {
      const eng = engineRef.current;
      if (!eng) return;
      if (sceneDataRef.current.terrain.enabled) {
        eng.camera.position.set(14, 15, 32);
        eng.controls.target.set(0, 5.5, -10);
      } else {
        eng.camera.position.set(10.5, 6.8, 12.8);
        eng.controls.target.set(0, 2.2, -0.5);
      }
      eng.controls.update();
      eng.requestRender();
    },
  }));

  // Initialize Three.js once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 500);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    let bakedEnvTex: THREE.Texture | null = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = bakedEnvTex;

    const cubeTarget = !isSoftwareGl
      ? new THREE.WebGLCubeRenderTarget(128, {
          type: THREE.HalfFloatType,
          generateMipmaps: true,
          minFilter: THREE.LinearMipmapLinearFilter,
        })
      : null;
    const cubeCamera = cubeTarget ? new THREE.CubeCamera(0.4, 240, cubeTarget) : null;

    const camera = new THREE.PerspectiveCamera(
      52,
      (container.clientWidth || 800) / Math.max(1, container.clientHeight || 500),
      0.1,
      420
    );
    const startWithTerrain = sceneDataRef.current.terrain.enabled;
    camera.position.set(
      startWithTerrain ? 14 : 10.5,
      startWithTerrain ? 15 : 6.8,
      startWithTerrain ? 32 : 12.8
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.autoRotateSpeed = 1.15;
    controls.target.set(0, startWithTerrain ? 5.5 : 2.2, startWithTerrain ? -10 : -0.5);
    controls.maxDistance = 160;
    controls.minDistance = 1.5;

    const transformControls = new TransformControls(camera, renderer.domElement);
    transformControls.setSize(0.68);
    scene.add(transformControls.getHelper());

    // Procedural Rayleigh/Mie Atmospheric Sky Dome
    const initialSunDir = new THREE.Vector3(0.55, 0.45, -0.7).normalize();
    const skyMat = createAtmosphericSkyDome(sceneDataRef.current.lightingPreset, initialSunDir);
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 20), skyMat);
    skyDome.frustumCulled = false;
    skyDome.name = 'aether_sky_dome';
    scene.add(skyDome);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const metalTex = createBrushedMetalTexture(maxAniso);
    const deckMaps = createDeckPbrMaps(maxAniso);

    // Architectural sci-fi hangar enclosure + planar reflection floor for indoor scenes
    const hangarGroup = buildHangarEnclosure(deckMaps);
    hangarGroup.visible = !startWithTerrain;
    scene.add(hangarGroup);

    const planarReflector = !isSoftwareGl
      ? new Reflector(new THREE.CircleGeometry(28, 48), {
          clipBias: 0.003,
          textureWidth: 512,
          textureHeight: 512,
          color: 0x263244,
        })
      : null;
    if (planarReflector) {
      planarReflector.rotation.x = -Math.PI / 2;
      planarReflector.position.y = -0.378;
      planarReflector.visible = !startWithTerrain;
      scene.add(planarReflector);
    }

    // Floating atmospheric dust / ember motes for spatial depth
    const motes = buildAtmosphereMotes('#ff9d52', isSoftwareGl ? 90 : 210, 44, 15);
    scene.add(motes);

    // Authentic Studio Softboxes (RectAreaLight) for metallic bevel highlights on hardware GPUs
    const softboxes = new THREE.Group();
    softboxes.visible = !startWithTerrain;
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const sbLeft = new THREE.RectAreaLight('#38bdf8', 5.2, 12, 3.2);
      sbLeft.position.set(-11, 10.5, 4);
      sbLeft.lookAt(0, 2.5, -1.5);
      softboxes.add(sbLeft);

      const sbRight = new THREE.RectAreaLight('#ff9b4a', 4.6, 10, 2.8);
      sbRight.position.set(11, 9.5, 5);
      sbRight.lookAt(0, 2.8, -1.8);
      softboxes.add(sbRight);
    }
    scene.add(softboxes);

    const hemiLight = new THREE.HemisphereLight('#7ab5f0', '#1e2e1d', 0.56);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#ffd9a8', 3.15);
    keyLight.position.set(34, 22, -24);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(isSoftwareGl ? 512 : 2048, isSoftwareGl ? 512 : 2048);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 140;
    const d = 46;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.03;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#6cb2f5', 0.85);
    rimLight.position.set(-18, 12, -16);
    scene.add(rimLight);

    const gridHelper = new THREE.GridHelper(32, 32, '#22d3ee', '#1e293b');
    gridHelper.position.y = 0.01;
    (gridHelper.material as THREE.Material).transparent = true;
    (gridHelper.material as THREE.Material).opacity = 0.34;
    scene.add(gridHelper);

    const axesHelper = new THREE.AxesHelper(6);
    axesHelper.visible = false;
    scene.add(axesHelper);

    const selectionBox = new THREE.BoxHelper(new THREE.Object3D(), '#22d3ee');
    selectionBox.visible = false;
    scene.add(selectionBox);

    const overrideMats = {
      wire: new THREE.MeshBasicMaterial({ color: '#22d3ee', wireframe: true }),
      clay: new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.78, metalness: 0.06 }),
      lighting: new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.88, metalness: 0.0 }),
      metallic: new THREE.MeshStandardMaterial({ color: '#d8e2ef', roughness: 0.14, metalness: 0.96, envMapIntensity: 1.5 }),
      normals: new THREE.MeshNormalMaterial({ flatShading: false }),
    };

    // Multi-pass HDR pipeline: RenderPass -> OutlinePass -> UnrealBloomPass -> CinematicGradeShader (CAS + Halation + LUT) -> OutputPass
    let composer: EffectComposer | null = null;
    let outlinePass: OutlinePass | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    let gradePass: ShaderPass | null = null;
    if (!isSoftwareGl) {
      const cw = Math.max(1, container.clientWidth || 800);
      const ch = Math.max(1, container.clientHeight || 500);
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      outlinePass = new OutlinePass(new THREE.Vector2(cw, ch), scene, camera);
      outlinePass.edgeStrength = 3.2;
      outlinePass.edgeGlow = 0.55;
      outlinePass.edgeThickness = 1.25;
      outlinePass.visibleEdgeColor.set('#22d3ee');
      outlinePass.hiddenEdgeColor.set('#0e7490');
      composer.addPass(outlinePass);
      bloomPass = new UnrealBloomPass(new THREE.Vector2(cw, ch), fxBloom, 0.5, 0.84);
      composer.addPass(bloomPass);
      gradePass = new ShaderPass(CinematicGradeShader);
      gradePass.uniforms.uResolution.value.set(cw, ch);
      composer.addPass(gradePass);
      composer.addPass(new OutputPass());
    }

    const glCtx = renderer.getContext();
    const dbgExt = glCtx.getExtension('WEBGL_debug_renderer_info');
    const rendererLabel = dbgExt ? String(glCtx.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL)) : 'WebGL2';

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    let fpsAccum = 0;
    let fpsFrames = 0;
    let lastStatsEmit = 0;

    const updateGizmoAxes = () => {
      _quatTmp.copy(camera.quaternion).invert();
      const proj = (x: number, y: number, z: number): [number, number] => {
        _vec3A.set(x, y, z).applyQuaternion(_quatTmp);
        return [_vec3A.x * 19, -_vec3A.y * 19];
      };
      setAxisVectors({ x: proj(1, 0, 0), y: proj(0, 1, 0), z: proj(0, 0, 1) });
    };

    const emitStats = (now: number, dt: number) => {
      fpsAccum += dt;
      fpsFrames += 1;
      if (now - lastStatsEmit > 450 && fpsFrames > 0) {
        const avgDt = fpsAccum / fpsFrames;
        const info = renderer.info;
        onStatsRef.current({
          fps: Math.min(240, Math.round(1 / Math.max(avgDt, 0.001))),
          frameTimeMs: Number((avgDt * 1000).toFixed(1)),
          drawCalls: info.render.calls,
          triangles: info.render.triangles,
          geometries: info.memory.geometries,
          textures: info.memory.textures,
          objectCount: sceneDataRef.current.objects.length,
          rendererLabel,
        });
        fpsAccum = 0;
        fpsFrames = 0;
        lastStatsEmit = now;
      }
    };

    const stepAnimatedScene = (now: number, dt: number) => {
      const elapsed = now * 0.001;
      const eng = engineRef.current;
      if (!eng) return;

      // Animate atmospheric clouds, water waves, motes, color grade grain & custom node shaders
      eng.skyMat.uniforms.uTime.value = elapsed;
      eng.motes.rotation.y = elapsed * 0.032;
      eng.motes.position.y = Math.sin(elapsed * 0.5) * 0.25;
      if (eng.gradePass) {
        eng.gradePass.uniforms.uTime.value = elapsed;
      }
      if (eng.waterMat) {
        eng.waterMat.uniforms.uTime.value = elapsed;
      }
      eng.shaderMaterials.forEach((mat) => {
        if (mat.uniforms.uTime) mat.uniforms.uTime.value = elapsed;
      });

      if (eng.snowPoints && isPlayingRef.current) {
        const attr = eng.snowPoints.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < attr.count; i++) {
          let y = attr.getY(i) - dt * 2.2;
          if (y < 0) y = 26;
          attr.setY(i, y);
        }
        attr.needsUpdate = true;
      }

      // Proximity Simulation + Warning Lamp Pulse + Steam-to-Fire Niagara FX
      const hasHazardZone = sceneDataRef.current.objects.some((o) => o.type === 'street_hazard_zone');
      const liveDist =
        hasHazardZone && simAutoWalkRef.current
          ? 1.6 + (0.5 + 0.5 * Math.sin(elapsed * 0.55)) * 5.2
          : simWalkerDistRef.current;
      const clampedAlpha = THREE.MathUtils.clamp(1.0 - (liveDist - 2.6) / (6.2 - 2.6), 0.0, 1.0);
      const nextDangerPct = Math.round(clampedAlpha * 100);
      if (hasHazardZone && Math.round(elapsed * 12) % 3 === 0) {
        setSimDangerPct((prev) => (prev === nextDangerPct ? prev : nextDangerPct));
        if (simAutoWalkRef.current) {
          setSimWalkerDist(Number(liveDist.toFixed(1)));
        }
      }

      for (const obj of sceneDataRef.current.objects) {
        const grp = eng.objectMap.get(obj.id);
        if (!grp) continue;

        if (obj.type === 'street_hazard_zone') {
          const walker = grp.getObjectByName('hazard_walker');
          if (walker) {
            walker.position.z = -0.8 + liveDist;
            walker.position.y = Math.abs(Math.sin(elapsed * 4.2)) * (simAutoWalkRef.current ? 0.06 : 0.0);
          }
          const innerRing = grp.getObjectByName('inner_trigger_ring') as THREE.Mesh | undefined;
          if (innerRing?.material) {
            (innerRing.material as THREE.MeshBasicMaterial).color.set(
              clampedAlpha >= 0.85 ? '#ef4444' : clampedAlpha > 0.15 ? '#f59e0b' : '#38bdf8'
            );
          }
        }

        if (obj.type === 'warning_lamp_prop') {
          // Sharp-attack exponential-decay pulse: pow(1 - fract(phase), sharpness) * intensity
          const rate = 0.8 + clampedAlpha * 1.9;
          const phase = (elapsed * rate) % 1.0;
          const sharpness = 3.2;
          const curve = Math.pow(1.0 - phase, sharpness);
          const pulseIntensity = (0.4 + clampedAlpha * 4.6) * curve + 0.25;
          const bulb = grp.getObjectByName('warning_lamp_bulb') as THREE.Mesh | undefined;
          const dome = grp.getObjectByName('warning_lamp_dome') as THREE.Mesh | undefined;
          const light = grp.getObjectByName('warning_lamp_light') as THREE.PointLight | undefined;
          if (bulb?.material) {
            (bulb.material as THREE.MeshStandardMaterial).emissiveIntensity = pulseIntensity * 1.4;
          }
          if (dome?.material) {
            (dome.material as THREE.MeshPhysicalMaterial).emissiveIntensity = pulseIntensity * 0.45;
          }
          if (light) {
            light.intensity = pulseIntensity * 3.8;
          }
        }

        if (obj.type === 'niagara_steam_vent') {
          const tagIntensity = Number(obj.tags.find((t) => t.startsWith('intensity:'))?.slice(10));
          const ventIntensity = Number.isFinite(tagIntensity)
            ? tagIntensity
            : hasHazardZone
              ? 0.35 + clampedAlpha * 0.65
              : 0.65;
          const fireBlend = THREE.MathUtils.smoothstep(ventIntensity, 0.78, 0.92);

          const steamGrp = grp.getObjectByName('steam_plume_group');
          if (steamGrp) {
            steamGrp.children.forEach((c) => {
              const mesh = c as THREE.Mesh;
              const seed = Number(mesh.userData.seed ?? 0);
              const cycle = ((elapsed * (0.48 + ventIntensity * 0.35) + seed / 20) % 1.0);
              mesh.position.y = 0.35 + cycle * (3.2 + ventIntensity * 1.6);
              mesh.position.x = Math.sin(elapsed * 2.1 + seed * 1.7) * (0.12 + cycle * 0.45);
              mesh.position.z = Math.cos(elapsed * 1.8 + seed * 1.3) * (0.12 + cycle * 0.45);
              const sc = 0.55 + cycle * 1.65;
              mesh.scale.setScalar(sc);
              const mat = mesh.material as THREE.MeshStandardMaterial;
              mat.opacity = Math.sin(cycle * Math.PI) * (0.42 - fireBlend * 0.24);
              mat.color.set(fireBlend > 0.5 ? '#78716c' : '#e2e8f0');
            });
          }

          const fireGrp = grp.getObjectByName('fire_plume_group');
          if (fireGrp) {
            fireGrp.visible = fireBlend > 0.02;
            fireGrp.children.forEach((c) => {
              const mesh = c as THREE.Mesh;
              const seed = Number(mesh.userData.seed ?? 0);
              const cycle = ((elapsed * 1.65 + seed / 16) % 1.0);
              mesh.position.y = 0.42 + cycle * (2.4 * fireBlend);
              mesh.position.x = Math.sin(elapsed * 6.5 + seed * 2.3) * 0.14 * (1 - cycle * 0.4);
              mesh.position.z = Math.cos(elapsed * 5.8 + seed * 1.9) * 0.14 * (1 - cycle * 0.4);
              const fScale = fireBlend * (1.25 - cycle * 0.85);
              mesh.scale.set(fScale, fScale * 1.5, fScale);
              const fMat = mesh.material as THREE.MeshBasicMaterial;
              fMat.opacity = fireBlend * Math.sin(cycle * Math.PI) * 0.92;
            });
          }

          const ventLight = grp.getObjectByName('vent_fire_light') as THREE.PointLight | undefined;
          if (ventLight) {
            ventLight.intensity = fireBlend * (16 + Math.sin(elapsed * 22) * 3.5);
          }
        }
      }

      if (isPlayingRef.current) {
        for (const obj of sceneDataRef.current.objects) {
          const grp = eng.objectMap.get(obj.id);
          if (!grp) continue;

          // Reactor core animated rings
          const ringA = grp.getObjectByName('animated_ring_a');
          const ringB = grp.getObjectByName('animated_ring_b');
          const core = grp.getObjectByName('animated_core');
          if (ringA) ringA.rotation.z += dt * 0.8;
          if (ringB) ringB.rotation.x += dt * 1.1;
          if (core) core.rotation.y += dt * 0.65;

          // Keyframe evaluation
          if (obj.keyframes && obj.keyframes.length > 0) {
            const k = interpolateKeyframes(obj, (elapsed * 1.0) % 10);
            if (k) {
              grp.position.set(k.pos.x, k.pos.y, k.pos.z);
              grp.rotation.set(
                THREE.MathUtils.degToRad(k.rot.x),
                THREE.MathUtils.degToRad(k.rot.y),
                THREE.MathUtils.degToRad(k.rot.z)
              );
              grp.scale.set(k.scale.x, k.scale.y, k.scale.z);
            }
          }

          // Basic dynamic rigid body drop test
          if (obj.physics.enabled && obj.physics.bodyType === 'dynamic') {
            let ps = eng.physicsState.get(obj.id);
            if (!ps) {
              ps = { y: obj.position.y + 3.2, vy: 0 };
              eng.physicsState.set(obj.id, ps);
            }
            ps.vy -= 9.81 * dt;
            ps.y += ps.vy * dt;
            if (ps.y < 0) {
              ps.y = 0;
              ps.vy = -ps.vy * obj.physics.restitution;
              if (Math.abs(ps.vy) < 0.15) ps.vy = 0;
            }
            grp.position.y = ps.y;
          }
        }
      } else {
        // Reset dynamic physics cache when paused
        if (eng.physicsState.size > 0) {
          eng.physicsState.clear();
          for (const obj of sceneDataRef.current.objects) {
            const grp = eng.objectMap.get(obj.id);
            if (grp) applyTransformToGroup(grp, obj);
          }
        }
        // Scrub timeline preview when paused
        for (const obj of sceneDataRef.current.objects) {
          if (obj.keyframes && obj.keyframes.length > 0 && timelineTimeRef.current > 0) {
            const grp = eng.objectMap.get(obj.id);
            const k = interpolateKeyframes(obj, timelineTimeRef.current);
            if (grp && k) {
              grp.position.set(k.pos.x, k.pos.y, k.pos.z);
              grp.rotation.set(
                THREE.MathUtils.degToRad(k.rot.x),
                THREE.MathUtils.degToRad(k.rot.y),
                THREE.MathUtils.degToRad(k.rot.z)
              );
            }
          }
        }
      }

      if (selectedIdRef.current && transformModeRef.current !== 'select') {
        const selGrp = eng.objectMap.get(selectedIdRef.current);
        if (selGrp && selGrp.visible) {
          eng.selectionBox.setFromObject(selGrp);
          eng.selectionBox.visible = true;
        }
      } else {
        eng.selectionBox.visible = false;
      }
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        renderDirty = false;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
        lastTime = now;
        if (camGoalRef.current) {
          const goal = camGoalRef.current;
          const k = 6.5;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.pos.x, k, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.pos.y, k, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.pos.z, k, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, goal.target.x, k, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, goal.target.y, k, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, goal.target.z, k, dt);
          if (
            camera.position.distanceTo(goal.pos) < 0.05 &&
            controls.target.distanceTo(goal.target) < 0.05
          ) {
            camera.position.copy(goal.pos);
            controls.target.copy(goal.target);
            camGoalRef.current = null;
          }
        }
        controls.update();
        stepAnimatedScene(now, dt);
        if (composer && viewModeRef.current === 'lit') {
          composer.render();
        } else {
          renderer.render(scene, camera);
        }
        emitStats(now, dt);
        const done = () => {
          renderBusy = false;
          const eng = engineRef.current;
          const hasLiveFx = sceneDataRef.current.objects.some(
            (o) =>
              o.type === 'niagara_steam_vent' ||
              o.type === 'warning_lamp_prop' ||
              o.type === 'street_hazard_zone'
          );
          const needsLoop =
            isPlayingRef.current ||
            hasLiveFx ||
            Boolean(camGoalRef.current) ||
            Boolean(eng && !eng.isSoftwareGl && turntableRef.current) ||
            Boolean(eng && (eng.shaderMaterials.size > 0 || (eng.waterMat && !eng.isSoftwareGl)));
          if (renderDirty || needsLoop) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    const bakeProbe = () => {
      if (!cubeCamera || !cubeTarget || isSoftwareGl) return;
      const helper = transformControls.getHelper();
      const prevHelper = helper.visible;
      const prevSel = selectionBox.visible;
      const prevGrid = gridHelper.visible;
      const prevAxes = axesHelper.visible;
      const prevReflector = planarReflector?.visible ?? false;
      helper.visible = false;
      selectionBox.visible = false;
      gridHelper.visible = false;
      axesHelper.visible = false;
      if (planarReflector) planarReflector.visible = false;

      cubeCamera.position.set(0, sceneDataRef.current.terrain.enabled ? 8 : 3.4, 0);
      cubeCamera.update(renderer, scene);
      const nextEnv = pmrem.fromCubemap(cubeTarget.texture).texture;
      if (bakedEnvTex) bakedEnvTex.dispose();
      bakedEnvTex = nextEnv;
      scene.environment = nextEnv;

      helper.visible = prevHelper;
      selectionBox.visible = prevSel;
      gridHelper.visible = prevGrid;
      axesHelper.visible = prevAxes;
      if (planarReflector) planarReflector.visible = prevReflector;
      requestRender();
    };

    engineRef.current = {
      renderer,
      scene,
      camera,
      controls,
      transformControls,
      objectMap: new Map(),
      gridHelper,
      axesHelper,
      selectionBox,
      skyDome,
      skyMat,
      waterMat: null,
      hangarGroup,
      planarReflector,
      motes,
      softboxes,
      terrainGroup: null,
      snowPoints: null,
      composer,
      outlinePass,
      bloomPass,
      gradePass,
      hemiLight,
      keyLight,
      rimLight,
      metalTex,
      deckMaps,
      maxAniso,
      isSoftwareGl,
      physicsState: new Map(),
      shaderMaterials: new Set(),
      overrideMats,
      bakeProbe,
      requestRender,
      terrainSignature: '',
      loadingModels: new Set(),
    };

    syncLighting();
    syncTerrain();
    syncObjects();
    updateGizmoAxes();

    let probeTimer = 0;
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
      probeTimer = window.setTimeout(() => bakeProbe(), 160);
    }
    requestRender();

    // OrbitControls listeners (cancel scripted camera glides on manual orbit)
    const handleOrbitStart = () => {
      camGoalRef.current = null;
    };
    const handleOrbitChange = () => {
      updateGizmoAxes();
      requestRender();
    };
    controls.addEventListener('start', handleOrbitStart);
    controls.addEventListener('change', handleOrbitChange);

    // TransformControls wiring
    const handleDraggingChanged = (event: { value: unknown }) => {
      controls.enabled = !event.value;
      if (!event.value && transformControls.object) {
        const obj = transformControls.object;
        const id = obj.userData.sceneObjectId as string | undefined;
        if (id) {
          onTransformChangeRef.current(
            id,
            { x: Number(obj.position.x.toFixed(2)), y: Number(obj.position.y.toFixed(2)), z: Number(obj.position.z.toFixed(2)) },
            {
              x: Number(THREE.MathUtils.radToDeg(obj.rotation.x).toFixed(1)),
              y: Number(THREE.MathUtils.radToDeg(obj.rotation.y).toFixed(1)),
              z: Number(THREE.MathUtils.radToDeg(obj.rotation.z).toFixed(1)),
            },
            { x: Number(obj.scale.x.toFixed(2)), y: Number(obj.scale.y.toFixed(2)), z: Number(obj.scale.z.toFixed(2)) }
          );
        }
      }
      requestRender();
    };
    const handleGizmoChange = () => {
      if (transformControls.object) {
        selectionBox.setFromObject(transformControls.object);
      }
      requestRender();
    };
    transformControls.addEventListener('dragging-changed', handleDraggingChanged);
    transformControls.addEventListener('change', handleGizmoChange);

    // Raycast click picking
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (transformControls.dragging) return;
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const eng = engineRef.current;
      if (!eng) return;
      const targets = Array.from(eng.objectMap.values()).filter((g) => g.visible);
      const hits = raycaster.intersectObjects(targets, true);
      if (hits.length > 0) {
        let cur: THREE.Object3D | null = hits[0].object;
        while (cur) {
          if (cur.userData.sceneObjectId) {
            onSelectRef.current(cur.userData.sceneObjectId as string);
            return;
          }
          cur = cur.parent;
        }
      } else {
        onSelectRef.current(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Context lost / restored
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // ResizeObserver for docked pane resizes
    const ro = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer?.setSize(w, h);
      outlinePass?.setSize(w, h);
      bloomPass?.setSize(w, h);
      if (gradePass) gradePass.uniforms.uResolution.value.set(w, h);
      requestRender();
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      clearTimeout(probeTimer);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.removeEventListener('start', handleOrbitStart);
      controls.removeEventListener('change', handleOrbitChange);
      transformControls.removeEventListener('dragging-changed', handleDraggingChanged);
      transformControls.removeEventListener('change', handleGizmoChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      transformControls.dispose();
      controls.dispose();
      outlinePass?.dispose();
      composer?.dispose();
      cubeTarget?.dispose();
      bakedEnvTex?.dispose();
      pmrem.dispose();
      planarReflector?.geometry.dispose();
      planarReflector?.dispose();
      hangarGroup.traverse((c) => {
        const mesh = c as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material && !Array.isArray(mesh.material)) mesh.material.dispose();
      });
      motes.geometry.dispose();
      (motes.material as THREE.Material).dispose();
      skyDome.geometry.dispose();
      skyMat.dispose();
      overrideMats.wire.dispose();
      overrideMats.clay.dispose();
      overrideMats.lighting.dispose();
      overrideMats.metallic.dispose();
      overrideMats.normals.dispose();
      metalTex.dispose();
      deckMaps.albedoMap.dispose();
      deckMaps.normalMap.dispose();
      deckMaps.roughnessMap.dispose();
      renderer.dispose();
      engineRef.current = null;
    };
  }, []);

  // Reactive syncs
  useEffect(() => {
    syncLighting();
    syncTerrain();
    syncObjects();
    engineRef.current?.requestRender();
  }, [sceneData, selectedId, customShaders, timelineTime]);

  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (transformMode === 'select') {
      eng.transformControls.detach();
    } else {
      eng.transformControls.setMode(transformMode);
      const grp = selectedId ? eng.objectMap.get(selectedId) : undefined;
      if (grp) eng.transformControls.attach(grp);
    }
    eng.transformControls.setSpace(transformSpace);
    eng.transformControls.setTranslationSnap(snapEnabled ? 0.5 : null);
    eng.transformControls.setRotationSnap(snapEnabled ? THREE.MathUtils.degToRad(15) : null);
    eng.transformControls.setScaleSnap(snapEnabled ? 0.25 : null);
    eng.requestRender();
  }, [transformMode, transformSpace, snapEnabled, selectedId]);

  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    const pr =
      eng.isSoftwareGl
        ? 1
        : quality === 'low'
          ? 0.85
          : quality === 'balanced'
            ? 1.0
            : Math.min(window.devicePixelRatio, quality === 'cinematic' ? 2 : 1.5);
    eng.renderer.setPixelRatio(pr);
    eng.renderer.shadowMap.enabled = !eng.isSoftwareGl && quality !== 'low';
    eng.requestRender();
  }, [quality]);

  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (viewMode === 'lit') {
      eng.scene.overrideMaterial = null;
      eng.skyDome.visible = true;
    } else if (viewMode === 'wireframe') {
      eng.scene.overrideMaterial = eng.overrideMats.wire;
      eng.skyDome.visible = false;
    } else if (viewMode === 'lighting') {
      eng.scene.overrideMaterial = eng.overrideMats.lighting;
      eng.skyDome.visible = true;
    } else if (viewMode === 'metallic') {
      eng.scene.overrideMaterial = eng.overrideMats.metallic;
      eng.skyDome.visible = true;
    } else if (viewMode === 'clay') {
      eng.scene.overrideMaterial = eng.overrideMats.clay;
      eng.skyDome.visible = true;
    } else {
      eng.scene.overrideMaterial = eng.overrideMats.normals;
      eng.skyDome.visible = false;
    }
    if (eng.planarReflector) {
      eng.planarReflector.visible = !sceneDataRef.current.terrain.enabled && viewMode === 'lit';
    }
    eng.requestRender();
  }, [viewMode]);

  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.controls.autoRotate = turntable && !eng.isSoftwareGl;
    eng.requestRender();
  }, [turntable]);

  useEffect(() => {
    syncLighting();
    const eng = engineRef.current;
    if (eng?.bloomPass) {
      eng.bloomPass.strength = fxBloom;
    }
    eng?.requestRender();
  }, [fxExposure, fxFogScale, fxWaveScale, fxSunElev, fxBloom, fxSharpness, fxHalation, fxGrade, fxChromatic, fxGrain, fxVignette]);

  useEffect(() => {
    setFxExposure(LIGHTING_CONFIGS[sceneData.lightingPreset].exposure);
    if (sceneData.lightingPreset === 'reactor') setFxGrade('ue5_lumen');
    else if (sceneData.lightingPreset === 'alpine') setFxGrade('alpine_crisp');
    else if (sceneData.lightingPreset === 'studio') setFxGrade('ue5_lumen');
    else if (sceneData.lightingPreset === 'dusk') setFxGrade('teal_orange');
    else if (sceneData.lightingPreset === 'night') setFxGrade('filmic');
    const eng = engineRef.current;
    if (eng && !eng.isSoftwareGl) {
      window.setTimeout(() => eng.bakeProbe(), 120);
    }
  }, [sceneData.lightingPreset]);

  useEffect(() => {
    engineRef.current?.requestRender();
  }, [isPlaying]);

  const applyCameraBookmark = (preset: 'hero' | 'aerial' | 'low' | 'horizon') => {
    const eng = engineRef.current;
    if (!eng) return;
    const isTerrain = sceneDataRef.current.terrain.enabled;
    const pos = new THREE.Vector3();
    const target = new THREE.Vector3();
    if (preset === 'hero') {
      pos.set(isTerrain ? 16 : 10.5, isTerrain ? 11.5 : 6.2, isTerrain ? 28 : 12.6);
      target.set(0, isTerrain ? 4.2 : 2.2, isTerrain ? -6 : -0.5);
    } else if (preset === 'aerial') {
      pos.set(isTerrain ? 0 : 12, isTerrain ? 44 : 18, isTerrain ? 48 : 16);
      target.set(0, 1.5, isTerrain ? -4 : 0);
    } else if (preset === 'low') {
      pos.set(isTerrain ? -10 : -7.5, isTerrain ? 5.2 : 2.4, isTerrain ? 16 : 8.5);
      target.set(0, isTerrain ? 5.8 : 2.8, isTerrain ? -8 : -0.5);
    } else {
      pos.set(isTerrain ? 32 : 16, isTerrain ? 13 : 4.5, isTerrain ? 18 : 10);
      target.set(0, isTerrain ? 6.5 : 2.4, isTerrain ? -14 : 0);
    }
    if (eng.isSoftwareGl) {
      eng.camera.position.copy(pos);
      eng.controls.target.copy(target);
      eng.controls.update();
    } else {
      camGoalRef.current = { pos, target };
    }
    eng.requestRender();
  };

  // Reframe camera gently when switching between Core Facility and Alpine Valley
  const prevTerrainEnabled = useRef(sceneData.terrain.enabled);
  useEffect(() => {
    if (prevTerrainEnabled.current !== sceneData.terrain.enabled) {
      prevTerrainEnabled.current = sceneData.terrain.enabled;
      applyCameraBookmark('hero');
    }
  }, [sceneData.terrain.enabled]);

  return (
    <div className="relative flex flex-col w-full h-full bg-[#0b0e14] overflow-hidden select-none">
      {/* Viewport Toolbar */}
      <div className="flex items-center justify-between gap-2 px-2.5 h-9 bg-[#121722] border-b border-[#222a3a] shrink-0 overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0">
          {(
            [
              { id: 'select', icon: MousePointer2, label: 'Select (Q)' },
              { id: 'translate', icon: Move, label: 'Move (W)' },
              { id: 'rotate', icon: RotateCw, label: 'Rotate (E)' },
              { id: 'scale', icon: Scale, label: 'Scale (R)' },
            ] as const
          ).map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              onClick={() => onTransformModeChange(id)}
              title={label}
              className={`flex items-center justify-center w-7 h-7 rounded transition-colors cursor-pointer ${
                transformMode === id
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'text-[#8b949e] hover:text-[#e6edf3] hover:bg-[#1c2331] border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          ))}

          <div className="w-px h-4 bg-[#262f40] mx-1" />

          <button
            onClick={() => onTransformSpaceChange(transformSpace === 'world' ? 'local' : 'world')}
            className="px-2 h-7 text-[11px] font-medium rounded bg-[#181f2c] hover:bg-[#222b3d] text-[#cbd5e1] border border-[#283244] whitespace-nowrap cursor-pointer"
            title="Toggle Local / World Space"
          >
            {transformSpace === 'world' ? 'World' : 'Local'}
          </button>

          <button
            onClick={onToggleSnap}
            title="Toggle Transform Snap"
            className={`flex items-center justify-center w-7 h-7 rounded border transition-colors cursor-pointer ${
              snapEnabled
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                : 'text-[#8b949e] hover:text-[#e6edf3] hover:bg-[#1c2331] border-transparent'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={onToggleGrid}
            title="Toggle Grid"
            className={`flex items-center justify-center w-7 h-7 rounded border transition-colors cursor-pointer ${
              sceneData.showGrid
                ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                : 'text-[#8b949e] hover:text-[#e6edf3] hover:bg-[#1c2331] border-transparent'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={onToggleAxes}
            title="Toggle World Axes"
            className={`flex items-center justify-center w-7 h-7 rounded border transition-colors cursor-pointer ${
              sceneData.showAxes
                ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                : 'text-[#8b949e] hover:text-[#e6edf3] hover:bg-[#1c2331] border-transparent'
            }`}
          >
            <Axis3D className="w-3.5 h-3.5" />
          </button>
        </div>

        {!compact && (
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex items-center gap-1 bg-[#0c111b] border border-[#24324a] rounded px-1.5 h-6">
              <Eye className="w-3 h-3 text-cyan-400 shrink-0" />
              <select
                value={viewMode}
                onChange={(e) => setViewMode(e.target.value as RenderViewMode)}
                className="bg-transparent text-[11px] text-[#e2e8f0] outline-none cursor-pointer"
                aria-label="Viewport shading mode"
              >
                <option value="lit" className="bg-[#0d111a]">Lit PBR + GI</option>
                <option value="lighting" className="bg-[#0d111a]">Lighting Only</option>
                <option value="metallic" className="bg-[#0d111a]">Metallic / Specular</option>
                <option value="clay" className="bg-[#0d111a]">Clay AO</option>
                <option value="normals" className="bg-[#0d111a]">World Normals</option>
                <option value="wireframe" className="bg-[#0d111a]">Wireframe</option>
              </select>
            </div>

            <button
              onClick={() => setTurntable((v) => !v)}
              title="Toggle Turntable Showcase Orbit"
              className={`flex items-center gap-1 px-2 h-6 text-[11px] font-medium rounded border whitespace-nowrap cursor-pointer ${
                turntable
                  ? 'bg-violet-500/20 text-violet-200 border-violet-500/50'
                  : 'bg-[#141c2c] hover:bg-[#1e2940] text-[#d6deea] border-[#24324a]'
              }`}
            >
              <Orbit className="w-3 h-3" />
              Orbit
            </button>

            <select
              value={sceneData.lightingPreset}
              onChange={(e) => onLightingChange(e.target.value as LightingPreset)}
              className="h-6 px-2 text-[11px] bg-[#141c2c] text-[#d6deea] border border-[#24324a] rounded outline-none cursor-pointer"
              aria-label="Lighting preset"
            >
              <option value="reactor">Reactor Lighting</option>
              <option value="alpine">Alpine Golden Hour</option>
              <option value="studio">Neutral Studio</option>
              <option value="dusk">Dusk Horizon</option>
              <option value="night">Night Facility</option>
            </select>

            <select
              value={quality}
              onChange={(e) => onQualityChange(e.target.value as QualityPreset)}
              className="h-6 px-2 text-[11px] bg-[#141c2c] text-[#d6deea] border border-[#24324a] rounded outline-none cursor-pointer"
              aria-label="Render quality preset"
            >
              <option value="low">Low</option>
              <option value="balanced">Balanced</option>
              <option value="high">High</option>
              <option value="cinematic">Cinematic</option>
            </select>

            {scenarios && onLoadScenario && (
              <button
                onClick={() => {
                  setShowScenariosMenu((v) => !v);
                  setShowPostFx(false);
                }}
                className={`flex items-center gap-1 px-2 h-6 text-[11px] font-medium rounded border whitespace-nowrap cursor-pointer ${
                  showScenariosMenu
                    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-500/50'
                    : 'bg-[#141c2c] hover:bg-[#1e2940] text-[#d6deea] border-[#24324a]'
                }`}
                title="Switch Production Scenario"
              >
                <Clapperboard className="w-3 h-3" />
                Scenarios
              </button>
            )}

            <button
              onClick={() => {
                setShowPostFx((v) => !v);
                setShowScenariosMenu(false);
              }}
              className={`flex items-center gap-1 px-2 h-6 text-[11px] font-medium rounded border whitespace-nowrap cursor-pointer ${
                showPostFx
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/50'
                  : 'bg-[#141c2c] hover:bg-[#1e2940] text-[#d6deea] border-[#24324a]'
              }`}
              title="Toggle Real-Time Post FX & Color Grading"
            >
              <SlidersHorizontal className="w-3 h-3" />
              Post FX
            </button>

            <button
              onClick={onImportClick}
              className="flex items-center gap-1 px-2 h-6 text-[11px] font-medium bg-[#141c2c] hover:bg-[#1e2940] text-[#d6deea] border border-[#24324a] rounded whitespace-nowrap cursor-pointer"
              title="Import GLB, GLTF, or OBJ 3D Model"
            >
              <Upload className="w-3 h-3" />
              Import 3D
            </button>

            <button
              onClick={() => {
                const eng = engineRef.current;
                if (!eng) return;
                const grp = selectedId ? eng.objectMap.get(selectedId) : undefined;
                if (grp) {
                  const box = new THREE.Box3().setFromObject(grp);
                  const center = box.getCenter(_vec3B);
                  eng.controls.target.copy(center);
                  eng.camera.position.copy(center).add(new THREE.Vector3(6, 4.5, 7));
                  eng.controls.update();
                  eng.requestRender();
                } else {
                  applyCameraBookmark('hero');
                }
              }}
              title="Focus Selected (F)"
              className="flex items-center justify-center w-6 h-6 rounded text-[#8b949e] hover:text-[#e6edf3] hover:bg-[#1c2331] cursor-pointer"
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

        {/* Dedicated WebGL Mount Container */}
      <div className="relative flex-1 min-h-0 w-full">
        <div ref={mountRef} className="w-full h-full" />

        {/* Subtle Cinema Vignette (no backdrop-blur!) */}
        {fxVignette && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(0,0,0,0) 58%, rgba(4,7,14,0.42) 100%)',
            }}
          />
        )}

        {/* Perspective label + Dynamic Atmosphere Badge */}
        <div className="pointer-events-none absolute top-2.5 left-3 flex items-center gap-2 text-[11px] font-medium text-[#e2e8f0] bg-[#0a0f18]/88 border border-[#24324a] px-2.5 py-1 rounded">
          <Camera className="w-3 h-3 text-cyan-400" />
          <span>Perspective</span>
          <span className="text-[#52627a]">·</span>
          <span className="text-[#94a3b8]">{sceneData.name}</span>
          {sceneData.atmosphereOverride?.label && (
            <>
              <span className="text-[#52627a]">·</span>
              <span className="text-amber-300 font-medium">{sceneData.atmosphereOverride.label}</span>
            </>
          )}
          <span className="text-[#52627a]">·</span>
          <span className="font-mono text-[10px] text-cyan-300 uppercase">{viewMode}</span>
        </div>

        {/* Live Proximity Simulation HUD & LED DANGER Matrix (BP_ProximityControl) */}
        {sceneData.objects.some((o) => o.type === 'street_hazard_zone' || o.type === 'niagara_steam_vent') && (
          <div className="absolute top-11 left-3 z-10 flex flex-col gap-1.5 max-w-[260px]">
            <div className="bg-[#090d14]/95 border-2 border-[#2a3345] rounded-md px-3 py-2 shadow-2xl">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[9.5px] font-mono uppercase tracking-wider text-slate-400">
                  BP_ProximityControl
                </span>
                <span
                  className={`font-mono text-[10px] tabular-nums font-semibold ${
                    simDangerPct >= 80 ? 'text-red-400' : simDangerPct >= 35 ? 'text-amber-400' : 'text-cyan-400'
                  }`}
                >
                  {simWalkerDist.toFixed(1)}m
                </span>
              </div>
              <div
                className="flex items-center justify-center gap-2 px-2.5 py-1.5 rounded bg-[#05070b] border border-[#1e293b] font-mono text-[14px] font-black tracking-[0.14em] tabular-nums"
                style={{
                  color: simDangerPct >= 80 ? '#ff3b1f' : simDangerPct >= 35 ? '#ff951c' : '#38bdf8',
                  textShadow:
                    simDangerPct >= 80
                      ? '0 0 10px rgba(255,59,31,0.75)'
                      : simDangerPct >= 35
                        ? '0 0 8px rgba(255,149,28,0.55)'
                        : '0 0 6px rgba(56,189,248,0.45)',
                }}
              >
                <span>▲</span>
                <span>DANGER {String(simDangerPct).padStart(3, ' ')}%</span>
                <span>▲</span>
              </div>
              <div className="mt-2 space-y-1">
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span>Walker Proximity</span>
                  <button
                    type="button"
                    onClick={() => setSimAutoWalk((v) => !v)}
                    className={`px-1.5 py-0.5 rounded text-[9.5px] border cursor-pointer ${
                      simAutoWalk
                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40'
                        : 'bg-[#121927] text-slate-300 border-[#26334a]'
                    }`}
                  >
                    {simAutoWalk ? 'Auto Patrol' : 'Manual'}
                  </button>
                </div>
                <input
                  type="range"
                  min={1.4}
                  max={6.8}
                  step={0.1}
                  value={simWalkerDist}
                  onChange={(e) => {
                    setSimAutoWalk(false);
                    const nextD = Number(e.target.value);
                    setSimWalkerDist(nextD);
                    const a = THREE.MathUtils.clamp(1 - (nextD - 2.6) / (6.2 - 2.6), 0, 1);
                    setSimDangerPct(Math.round(a * 100));
                  }}
                  className="w-full accent-orange-500 cursor-pointer"
                  aria-label="Walker proximity distance to NS_SteamVent"
                />
                <div className="flex justify-between text-[9px] font-mono text-slate-500">
                  <span>Inner (Fire)</span>
                  <span>Outer (Steam)</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* In-Editor Quick Scenarios Drawer (solid obsidian, zero backdrop-blur) */}
        {showScenariosMenu && scenarios && onLoadScenario && !compact && (
          <div className="absolute top-12 right-3 w-72 bg-[#0b1019] border border-[#24324a] rounded-lg p-2.5 shadow-2xl space-y-1.5 text-[11px] z-20 max-h-[75%] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#1c2638] pb-1.5 px-1">
              <span className="font-semibold text-[#eef2f8]">Production Scenarios</span>
              <span className="font-mono text-[10px] text-emerald-400 tabular-nums">{scenarios.length}</span>
            </div>
            {scenarios.map((sc) => (
              <button
                key={sc.id}
                onClick={() => {
                  onLoadScenario(sc);
                  setShowScenariosMenu(false);
                }}
                className="w-full text-left px-2.5 py-2 rounded hover:bg-[#141e30] border border-transparent hover:border-[#243652] transition-colors cursor-pointer"
              >
                <div className="font-semibold text-[#eef2f8] truncate">{sc.name}</div>
                <div className="text-[10px] text-[#8b98b2] truncate mt-0.5">
                  {sc.category} · {sc.lightingPreset} · {sc.targetFps}
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Real-Time Post FX & Atmosphere Drawer (solid obsidian, zero backdrop-blur) */}
        {showPostFx && !compact && (
          <div className="absolute top-12 right-3 w-64 bg-[#0b1019] border border-[#24324a] rounded-lg p-3 shadow-2xl space-y-2.5 text-[11px] z-20 max-h-[80%] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#1c2638] pb-1.5">
              <span className="font-semibold text-[#eef2f8]">Cinematic Post FX</span>
              <span className="font-mono text-[10px] text-cyan-400">ACES · LUT</span>
            </div>
            <div className="space-y-1">
              <span className="text-[#94a3b8]">Color Grade</span>
              <div className="grid grid-cols-2 gap-1">
                {(Object.keys(COLOR_GRADE_PROFILES) as ColorGradePreset[]).map((key) => (
                  <button
                    key={key}
                    onClick={() => setFxGrade(key)}
                    className={`px-2 py-1 text-[10.5px] rounded border transition-colors cursor-pointer truncate ${
                      fxGrade === key
                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/50'
                        : 'bg-[#121a28] text-[#94a3b8] border-[#1f2c42] hover:text-[#eef2f8]'
                    }`}
                  >
                    {COLOR_GRADE_PROFILES[key].label}
                  </button>
                ))}
              </div>
            </div>
            <label className="block space-y-1">
              <div className="flex justify-between text-[#94a3b8]">
                <span>Exposure</span>
                <span className="font-mono tabular-nums text-[#eef2f8]">{fxExposure.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.6}
                max={1.8}
                step={0.02}
                value={fxExposure}
                onChange={(e) => setFxExposure(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between text-[#94a3b8]">
                <span>HDR Bloom</span>
                <span className="font-mono tabular-nums text-[#eef2f8]">{fxBloom.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.2}
                step={0.02}
                value={fxBloom}
                onChange={(e) => setFxBloom(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between text-[#94a3b8]">
                <span>Sun Elevation</span>
                <span className="font-mono tabular-nums text-[#eef2f8]">{fxSunElev}°</span>
              </div>
              <input
                type="range"
                min={6}
                max={78}
                step={1}
                value={fxSunElev}
                onChange={(e) => setFxSunElev(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between text-[#94a3b8]">
                <span>Atmospheric Fog</span>
                <span className="font-mono tabular-nums text-[#eef2f8]">{Math.round(fxFogScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={2.4}
                step={0.05}
                value={fxFogScale}
                onChange={(e) => setFxFogScale(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between text-[#94a3b8]">
                <span>Water Wave Scale</span>
                <span className="font-mono tabular-nums text-[#eef2f8]">{fxWaveScale.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={2.4}
                step={0.05}
                value={fxWaveScale}
                onChange={(e) => setFxWaveScale(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between text-[#94a3b8]">
                <span>Lens Fringe</span>
                <span className="font-mono tabular-nums text-[#eef2f8]">{(fxChromatic * 1000).toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.005}
                step={0.0002}
                value={fxChromatic}
                onChange={(e) => setFxChromatic(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between text-[#94a3b8]">
                <span>Film Grain</span>
                <span className="font-mono tabular-nums text-[#eef2f8]">{Math.round(fxGrain * 1000)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.05}
                step={0.002}
                value={fxGrain}
                onChange={(e) => setFxGrain(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between text-[#94a3b8]">
                <span>CAS Sharpness</span>
                <span className="font-mono tabular-nums text-[#eef2f8]">{Math.round(fxSharpness * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.85}
                step={0.02}
                value={fxSharpness}
                onChange={(e) => setFxSharpness(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between text-[#94a3b8]">
                <span>Anamorphic Halation</span>
                <span className="font-mono tabular-nums text-[#eef2f8]">{fxHalation.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.45}
                step={0.02}
                value={fxHalation}
                onChange={(e) => setFxHalation(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </label>
            <label className="flex items-center justify-between pt-1 cursor-pointer text-[#cbd5e1]">
              <span>Cinema Vignette</span>
              <input
                type="checkbox"
                checked={fxVignette}
                onChange={(e) => setFxVignette(e.target.checked)}
                className="accent-cyan-400"
              />
            </label>
            <button
              type="button"
              onClick={() => engineRef.current?.bakeProbe()}
              className="w-full flex items-center justify-center gap-1.5 h-7 text-[11px] font-medium bg-[#141e30] hover:bg-cyan-500/20 text-cyan-200 border border-[#243652] rounded transition-colors cursor-pointer"
            >
              <Aperture className="w-3 h-3" />
              Re-Bake IBL Reflection Probe
            </button>
          </div>
        )}

        {/* Orientation Axis Gizmo */}
        <div className="pointer-events-none absolute top-2.5 right-3 w-12 h-12 rounded-full bg-[#0a0f18]/85 border border-[#24324a] flex items-center justify-center">
          <svg viewBox="-26 -26 52 52" className="w-10 h-10">
            <line x1="0" y1="0" x2={axisVectors.x[0]} y2={axisVectors.x[1]} stroke="#f43f5e" strokeWidth="2" />
            <circle cx={axisVectors.x[0]} cy={axisVectors.x[1]} r="5" fill="#f43f5e" />
            <text x={axisVectors.x[0]} y={axisVectors.x[1] + 2.8} textAnchor="middle" fill="#fff" fontSize="6.5" fontWeight="700">X</text>

            <line x1="0" y1="0" x2={axisVectors.y[0]} y2={axisVectors.y[1]} stroke="#10b981" strokeWidth="2" />
            <circle cx={axisVectors.y[0]} cy={axisVectors.y[1]} r="5" fill="#10b981" />
            <text x={axisVectors.y[0]} y={axisVectors.y[1] + 2.8} textAnchor="middle" fill="#fff" fontSize="6.5" fontWeight="700">Y</text>

            <line x1="0" y1="0" x2={axisVectors.z[0]} y2={axisVectors.z[1]} stroke="#38bdf8" strokeWidth="2" />
            <circle cx={axisVectors.z[0]} cy={axisVectors.z[1]} r="5" fill="#38bdf8" />
            <text x={axisVectors.z[0]} y={axisVectors.z[1] + 2.8} textAnchor="middle" fill="#fff" fontSize="6.5" fontWeight="700">Z</text>
          </svg>
        </div>

        {/* Viewport shortcut hint (bottom-left) */}
        <div className="pointer-events-none absolute bottom-2.5 left-3 hidden sm:flex items-center gap-2 text-[10.5px] text-[#94a3b8] bg-[#0a0f18]/85 border border-[#24324a] px-2.5 py-1 rounded">
          <span>Drag Orbit</span>
          <span className="text-[#475569]">·</span>
          <span>W/E/R Transform</span>
          <span className="text-[#475569]">·</span>
          <span className="font-mono text-cyan-300/90">ACES · CubeMap IBL · Planar Mirror · CAS · Bloom</span>
        </div>

        {/* Cinematic Camera Bookmarks (bottom-right) */}
        {!compact && (
          <div className="absolute bottom-2.5 right-3 flex items-center gap-1 bg-[#0a0f18]/88 border border-[#24324a] p-0.5 rounded">
            {([
              { id: 'hero', label: 'Hero' },
              { id: 'aerial', label: 'Aerial' },
              { id: 'low', label: 'Low' },
              { id: 'horizon', label: 'Horizon' },
            ] as const).map((cam) => (
              <button
                key={cam.id}
                onClick={() => applyCameraBookmark(cam.id)}
                className="px-2 h-6 text-[10.5px] font-medium text-[#94a3b8] hover:text-cyan-200 hover:bg-[#162032] rounded transition-colors cursor-pointer whitespace-nowrap"
              >
                {cam.label}
              </button>
            ))}
          </div>
        )}

        {contextLost && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0b0e14]/95 text-[#e6edf3] gap-2">
            <Box className="w-8 h-8 text-amber-400" />
            <p className="text-sm font-medium">WebGL context lost. Waiting for GPU recovery...</p>
          </div>
        )}
      </div>
    </div>
  );
});
