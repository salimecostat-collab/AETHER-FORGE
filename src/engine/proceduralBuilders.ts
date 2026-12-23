import * as THREE from 'three';
import type { LightingPreset, PrimitiveType, SceneObjectData, TerrainConfig } from '../types/engine';
import {
  createCinematicWaterMaterial,
  createTerrainDetailTextures,
  enhanceTerrainPbrMaterial,
} from './atmosphereShaders';

export interface DeckPbrMaps {
  albedoMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

// Deterministic fast hash for terrain generation
function hash2(ix: number, iz: number, seed: number): number {
  let n = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function sampleTerrainHeight(x: number, z: number, config: TerrainConfig): number {
  let sum = 0;
  let amp = 1;
  let freq = config.frequency;
  let norm = 0;
  for (let i = 0; i < config.octaves; i++) {
    const n = valueNoise(x * freq, z * freq, config.seed + i * 31);
    const ridged = config.biome === 'canyon' ? 1 - Math.abs(n * 2 - 1) : n;
    sum += ridged * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  const base = sum / Math.max(norm, 1e-5);
  // Natural valley basin in foreground + dramatic distant ridge backdrop
  const radial = Math.hypot(x, z) / (config.size * 0.5);
  const ridgeBoost = Math.max(0, Math.min(1.25, radial * 1.15 - 0.15));
  const rearPeak = Math.max(0, (-z / (config.size * 0.5)) * 0.85);
  const shaped = Math.pow(base, config.biome === 'canyon' ? 1.1 : 1.45) * (0.45 + ridgeBoost + rearPeak);
  let h = shaped * config.amplitude;
  if (config.biome === 'canyon') {
    // Terraced sandstone strata
    h = Math.floor(h / 2.2) * 2.2 + (h % 2.2) * 0.35;
  }
  if (config.biome === 'archipelago') {
    h -= Math.pow(radial, 1.8) * config.amplitude * 0.9;
  }
  return h;
}

export function createBrushedMetalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#c4cbd6';
  ctx.fillRect(0, 0, 512, 512);
  // Fine horizontal brushed anisotropy streaks
  for (let y = 0; y < 512; y++) {
    const tone = 186 + Math.floor(Math.sin(y * 1.15) * 12 + (hash2(y, 7, 11) - 0.5) * 28);
    ctx.fillStyle = `rgb(${tone},${tone + 3},${tone + 8})`;
    ctx.fillRect(0, y, 512, 1);
  }
  // Subtle micro-wear blotches
  for (let i = 0; i < 60; i++) {
    const rx = hash2(i, 1, 9) * 512;
    const ry = hash2(i, 2, 9) * 512;
    const rad = 16 + hash2(i, 3, 9) * 44;
    const grad = ctx.createRadialGradient(rx, ry, 2, rx, ry, rad);
    grad.addColorStop(0, i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(20,28,42,0.09)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(rx - rad, ry - rad, rad * 2, rad * 2);
  }
  // Beveled armor panel seams & corner rivets
  ctx.strokeStyle = 'rgba(14, 20, 32, 0.48)';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, 500, 500);
  ctx.beginPath();
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 512);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(9, 9, 494, 494);

  const rivets = [
    [24, 24], [232, 24], [280, 24], [488, 24],
    [24, 232], [232, 232], [280, 232], [488, 232],
    [24, 280], [232, 280], [280, 280], [488, 280],
    [24, 488], [232, 488], [280, 488], [488, 488],
  ];
  for (const [rx, ry] of rivets) {
    ctx.fillStyle = 'rgba(18, 24, 34, 0.52)';
    ctx.beginPath();
    ctx.arc(rx, ry, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(235, 242, 252, 0.35)';
    ctx.beginPath();
    ctx.arc(rx - 1, ry - 1, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export function createDeckGridTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#121824';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle brushed steel tiles with alternating value
  for (let ty = 0; ty < 4; ty++) {
    for (let tx = 0; tx < 4; tx++) {
      const shade = (tx + ty) % 2 === 0 ? '#182030' : '#131926';
      ctx.fillStyle = shade;
      ctx.fillRect(tx * 128 + 3, ty * 128 + 3, 122, 122);
      // Inner chamfer bevel highlight
      ctx.strokeStyle = 'rgba(148, 178, 224, 0.12)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(tx * 128 + 8, ty * 128 + 8, 112, 112);
    }
  }

  ctx.strokeStyle = 'rgba(34, 211, 238, 0.24)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, 509, 509);

  // Subtle hazard diagonal corner ticks
  ctx.fillStyle = 'rgba(245, 158, 11, 0.28)';
  ctx.fillRect(10, 10, 26, 4);
  ctx.fillRect(476, 498, 26, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(2, 6, 14, 0.62)');
  grad.addColorStop(0.55, 'rgba(2, 6, 14, 0.24)');
  grad.addColorStop(1, 'rgba(2, 6, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

let cachedContactTex: THREE.CanvasTexture | null = null;
function addGroundContactShadow(group: THREE.Group, radius: number, opacity = 0.55) {
  if (!cachedContactTex) cachedContactTex = createContactShadowTexture();
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2.2, radius * 2.2),
    new THREE.MeshBasicMaterial({
      map: cachedContactTex,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.025;
  plane.userData.partRole = 'contact_shadow';
  group.add(plane);
}

const COMPOSITE_METALLIC_TYPES = new Set<PrimitiveType>([
  'reactor_core',
  'scout_mech',
  'cryo_tower',
  'pillar',
  'crate',
  'platform',
]);

export function makeMaterialFromData(
  data: SceneObjectData,
  metalTex?: THREE.Texture
): THREE.MeshPhysicalMaterial {
  // Keep emissive strictly on dedicated glow coils/cores/visors for composite assets
  // so titanium armor, steel struts & pillars retain crisp metallic PBR shading!
  const applyBodyEmissive = !COMPOSITE_METALLIC_TYPES.has(data.type);
  const isMetalAsset = COMPOSITE_METALLIC_TYPES.has(data.type);
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(data.material.color),
    roughness: data.material.roughness,
    metalness: data.material.metalness,
    emissive: applyBodyEmissive ? new THREE.Color(data.material.emissive) : new THREE.Color('#000000'),
    emissiveIntensity: applyBodyEmissive ? data.material.emissiveIntensity : 0,
    clearcoat: data.material.clearcoat,
    clearcoatRoughness: 0.12,
    anisotropy: isMetalAsset ? 0.85 : 0,
    anisotropyRotation: 0.25,
    reflectivity: 0.92,
    envMapIntensity: 1.35,
    iridescence: data.type === 'crystal' ? 0.85 : 0,
    iridescenceIOR: 1.45,
    transparent: data.material.opacity < 0.99,
    opacity: data.material.opacity,
    wireframe: data.material.wireframe,
    map: metalTex && (data.type === 'pillar' || data.type === 'reactor_core' || data.type === 'cryo_tower') ? metalTex : null,
    bumpMap: metalTex && (data.type === 'pillar' || data.type === 'reactor_core' || data.type === 'crate') ? metalTex : null,
    bumpScale: 0.032,
  });
}

function tagMesh(mesh: THREE.Mesh, objectId: string, role: string = 'primary') {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.sceneObjectId = objectId;
  mesh.userData.partRole = role;
  return mesh;
}

/**
 * Builds composite 3-16 part procedural THREE.Group objects pivoted at bottom-center (y = 0).
 */
export function buildSceneObjectGroup(
  data: SceneObjectData,
  metalTex?: THREE.Texture,
  deckTexOrMaps?: THREE.Texture | DeckPbrMaps
): THREE.Group {
  const group = new THREE.Group();
  group.name = data.name;
  group.userData.sceneObjectId = data.id;
  group.userData.objectType = data.type;

  const primaryMat = makeMaterialFromData(data, metalTex);
  const darkMetal = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#202736'),
    roughness: 0.36,
    metalness: 0.88,
    clearcoat: 0.25,
    clearcoatRoughness: 0.22,
    anisotropy: 0.6,
    envMapIntensity: 1.3,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(data.material.emissive || '#ff6b1a'),
    emissive: new THREE.Color(data.material.emissive || '#ff6b1a'),
    emissiveIntensity: Math.max(0.55, data.material.emissiveIntensity || 1.75),
    roughness: 0.2,
    metalness: 0.05,
  });

  switch (data.type as PrimitiveType) {
    case 'reactor_core': {
      // Layered chamfered octagonal plinth with perimeter caution ring
      const plinthOuter = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(3.55, 4.15, 0.36, 12), darkMetal), data.id, 'secondary');
      plinthOuter.position.y = 0.18;
      group.add(plinthOuter);
      const plinthInner = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(2.85, 3.2, 0.28, 12), primaryMat), data.id, 'primary');
      plinthInner.position.y = 0.5;
      group.add(plinthInner);
      const floorRing = tagMesh(new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.06, 10, 48), glowMat), data.id, 'emissive');
      floorRing.rotation.x = Math.PI / 2;
      floorRing.position.y = 0.65;
      group.add(floorRing);

      // Glowing multi-layered fusion plasma core orb + inner filament cage
      const innerCoreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(data.material.emissive || '#ff6b1a').lerp(new THREE.Color('#fff7d6'), 0.48) });
      const innerCore = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(0.88, 32, 24), innerCoreMat), data.id, 'emissive');
      innerCore.position.y = 3.2;
      innerCore.name = 'animated_core';
      group.add(innerCore);

      const coreShell = tagMesh(
        new THREE.Mesh(
          new THREE.IcosahedronGeometry(1.18, 2),
          new THREE.MeshBasicMaterial({
            color: data.material.emissive || '#ff6b1a',
            wireframe: true,
            transparent: true,
            opacity: 0.42,
          })
        ),
        data.id,
        'emissive'
      );
      coreShell.position.y = 3.2;
      coreShell.name = 'animated_core';
      group.add(coreShell);

      // Precision gimbal containment rings with magnetic brackets
      const ringA = tagMesh(new THREE.Mesh(new THREE.TorusGeometry(1.98, 0.13, 14, 56), darkMetal), data.id, 'secondary');
      ringA.position.y = 3.2;
      ringA.rotation.x = Math.PI / 3;
      ringA.name = 'animated_ring_a';
      group.add(ringA);

      const ringAGlow = tagMesh(new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.045, 10, 56), glowMat), data.id, 'emissive');
      ringA.add(ringAGlow);

      const ringB = tagMesh(new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.09, 12, 56), primaryMat), data.id, 'primary');
      ringB.position.y = 3.2;
      ringB.rotation.y = Math.PI / 4;
      ringB.name = 'animated_ring_b';
      group.add(ringB);

      const ringBGlow = tagMesh(new THREE.Mesh(new THREE.TorusGeometry(2.29, 0.038, 8, 56), glowMat), data.id, 'emissive');
      ringB.add(ringBGlow);

      // 4 sculpted steel containment pylons with hydraulic ribs & coolant conduits
      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2 + Math.PI / 4;
        const armGroup = new THREE.Group();
        armGroup.rotation.y = angle;

        const lowerStrut = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.56, 3.65, 0.68), primaryMat), data.id, 'primary');
        lowerStrut.position.set(2.42, 1.88, 0);
        lowerStrut.rotation.z = 0.34;
        armGroup.add(lowerStrut);

        const armorFlange = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.3, 0.88), darkMetal), data.id, 'secondary');
        armorFlange.position.set(2.68, 1.85, 0);
        armorFlange.rotation.z = 0.34;
        armGroup.add(armorFlange);

        const emitter = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 0.72, 12), darkMetal), data.id, 'secondary');
        emitter.position.set(1.7, 3.2, 0);
        emitter.rotation.z = Math.PI / 2;
        armGroup.add(emitter);

        const emitterLens = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 12), glowMat), data.id, 'emissive');
        emitterLens.position.set(1.36, 3.2, 0);
        emitterLens.rotation.z = Math.PI / 2;
        armGroup.add(emitterLens);

        const upperArm = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.75, 0.6), darkMetal), data.id, 'secondary');
        upperArm.position.set(2.26, 4.92, 0);
        upperArm.rotation.z = -0.35;
        armGroup.add(upperArm);

        const coil = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.1, 0.11), glowMat), data.id, 'emissive');
        coil.position.set(2.05, 1.98, 0.36);
        coil.rotation.z = 0.34;
        armGroup.add(coil);
        const coilB = coil.clone();
        coilB.position.z = -0.36;
        armGroup.add(coilB);

        group.add(armGroup);
      }

      // Iridescent magnetic plasma containment torus
      const containmentMat = new THREE.MeshPhysicalMaterial({
        color: '#38bdf8',
        roughness: 0.08,
        metalness: 0.15,
        iridescence: 0.88,
        iridescenceIOR: 1.5,
        transmission: 0.45,
        transparent: true,
        opacity: 0.52,
        clearcoat: 1.0,
      });
      const containmentField = tagMesh(new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.065, 14, 56), containmentMat), data.id, 'secondary');
      containmentField.position.y = 3.2;
      containmentField.rotation.y = Math.PI / 6;
      containmentField.name = 'animated_ring_b';
      group.add(containmentField);

      // 4 swept curved plasma coolant conduits (plinth -> outer arc -> crown)
      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2;
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(c * 2.95, 0.55, s * 2.95),
          new THREE.Vector3(c * 3.55, 1.9, s * 3.55),
          new THREE.Vector3(c * 3.35, 4.45, s * 3.35),
          new THREE.Vector3(c * 2.25, 5.98, s * 2.25),
        ]);
        const pipe = tagMesh(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.11, 10, false), darkMetal), data.id, 'secondary');
        group.add(pipe);
        const pipeRing = tagMesh(new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 8, 18), glowMat), data.id, 'emissive');
        pipeRing.position.set(c * 3.48, 3.2, s * 3.48);
        pipeRing.rotation.x = Math.PI / 2;
        group.add(pipeRing);
      }

      // Stepped upper magnetic crown collar
      const crown = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(2.55, 1.82, 0.56, 12), primaryMat), data.id, 'primary');
      crown.position.y = 6.18;
      group.add(crown);
      const crownCap = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 0.24, 12), darkMetal), data.id, 'secondary');
      crownCap.position.y = 6.56;
      group.add(crownCap);
      const crownGlow = tagMesh(new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.055, 8, 48), glowMat), data.id, 'emissive');
      crownGlow.rotation.x = Math.PI / 2;
      crownGlow.position.y = 5.9;
      group.add(crownGlow);

      // Warm amber floor bounce light simulating Lumen GI bounce
      const floorBounce = new THREE.PointLight('#ff7b29', 14, 15, 1.8);
      floorBounce.position.set(0, 0.78, 0);
      floorBounce.castShadow = false;
      floorBounce.name = 'reactor_floor_bounce';
      group.add(floorBounce);

      addGroundContactShadow(group, 4.35, 0.65);
      break;
    }

    case 'scout_mech': {
      // Sleek sculpted bipedal mecha unit with beveled armor carapace, chrome pistons & plasma carbine
      const carbonMat = new THREE.MeshStandardMaterial({ color: '#141922', roughness: 0.44, metalness: 0.85 });
      const armorTrim = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.28, metalness: 0.82 });
      const chromeMat = new THREE.MeshPhysicalMaterial({ color: '#e2e8f0', roughness: 0.1, metalness: 0.96, clearcoat: 0.6 });

      for (const side of [-1, 1]) {
        const foot = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.16, 6), armorTrim), data.id, 'secondary');
        foot.scale.set(0.95, 1, 1.65);
        foot.position.set(side * 0.4, 0.08, 0.08);
        group.add(foot);

        const shin = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.76, 8), primaryMat), data.id, 'primary');
        shin.position.set(side * 0.4, 0.5, -0.02);
        shin.rotation.x = 0.06;
        group.add(shin);

        // Chrome hydraulic shin piston
        const piston = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.58, 10), chromeMat), data.id, 'secondary');
        piston.position.set(side * 0.4, 0.52, -0.2);
        piston.rotation.x = 0.08;
        group.add(piston);

        const knee = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.32, 16), carbonMat), data.id, 'secondary');
        knee.rotation.z = Math.PI / 2;
        knee.position.set(side * 0.4, 0.9, 0.05);
        group.add(knee);

        const kneeCap = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.18), primaryMat), data.id, 'primary');
        kneeCap.position.set(side * 0.4, 0.92, 0.15);
        group.add(kneeCap);

        const thigh = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.62, 8), carbonMat), data.id, 'secondary');
        thigh.position.set(side * 0.4, 1.22, 0);
        group.add(thigh);
      }

      // Tapered armored pelvis + chest torso
      const pelvis = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.5, 0.32, 6), carbonMat), data.id, 'secondary');
      pelvis.position.y = 1.54;
      pelvis.scale.set(1.15, 1, 0.78);
      group.add(pelvis);

      const torso = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.44, 0.88, 8), primaryMat), data.id, 'primary');
      torso.position.y = 2.08;
      torso.scale.set(1.16, 1, 0.8);
      group.add(torso);

      // Beveled extruded angular chest carapace
      const chestShape = new THREE.Shape();
      chestShape.moveTo(-0.42, 0.22);
      chestShape.lineTo(0.42, 0.22);
      chestShape.lineTo(0.32, -0.24);
      chestShape.lineTo(0, -0.32);
      chestShape.lineTo(-0.32, -0.24);
      chestShape.closePath();
      const chestCarapace = tagMesh(
        new THREE.Mesh(
          new THREE.ExtrudeGeometry(chestShape, {
            depth: 0.16,
            bevelEnabled: true,
            bevelThickness: 0.04,
            bevelSize: 0.035,
            bevelSegments: 2,
          }),
          armorTrim
        ),
        data.id,
        'secondary'
      );
      chestCarapace.position.set(0, 2.18, 0.26);
      group.add(chestCarapace);

      const chestCore = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 20), glowMat), data.id, 'emissive');
      chestCore.rotation.x = Math.PI / 2;
      chestCore.position.set(0, 2.16, 0.46);
      group.add(chestCore);

      // Thruster backpack + angled stabilizer fins + dual glowing ion vents
      const pack = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.64, 0.36), armorTrim), data.id, 'secondary');
      pack.position.set(0, 2.14, -0.46);
      group.add(pack);
      for (const side of [-1, 1]) {
        const fin = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.3), primaryMat), data.id, 'primary');
        fin.position.set(side * 0.38, 2.38, -0.62);
        fin.rotation.set(-0.28, 0, side * 0.22);
        group.add(fin);

        const nozzle = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.22, 12), chromeMat), data.id, 'secondary');
        nozzle.position.set(side * 0.2, 1.84, -0.56);
        nozzle.rotation.x = 0.25;
        group.add(nozzle);
        const jet = tagMesh(new THREE.Mesh(new THREE.CircleGeometry(0.075, 12), glowMat), data.id, 'emissive');
        jet.rotation.x = Math.PI / 2 + 0.25;
        jet.position.set(side * 0.2, 1.73, -0.59);
        group.add(jet);
      }

      // Sculpted helmet dome + V-crest + panoramic glowing cyan visor slit + twin antennae
      const head = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 14), primaryMat), data.id, 'primary');
      head.scale.set(1.08, 0.82, 0.94);
      head.position.set(0, 2.74, 0.04);
      group.add(head);

      const crest = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.44), armorTrim), data.id, 'secondary');
      crest.position.set(0, 2.98, 0.04);
      group.add(crest);

      const visor = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.365, 0.365, 0.11, 20, 1, true, -0.78, 1.56), glowMat), data.id, 'emissive');
      visor.position.set(0, 2.74, 0.05);
      group.add(visor);

      for (const side of [-1, 1]) {
        const ant = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.024, 0.42, 6), chromeMat), data.id, 'secondary');
        ant.position.set(side * 0.28, 3.06, -0.05);
        ant.rotation.z = -side * 0.18;
        group.add(ant);
      }

      // Beveled shoulder pauldrons + articulated forearms + carbine + kinetic shield
      const pauldronShape = new THREE.Shape();
      pauldronShape.moveTo(-0.24, -0.14);
      pauldronShape.lineTo(0.24, -0.14);
      pauldronShape.lineTo(0.18, 0.18);
      pauldronShape.lineTo(-0.18, 0.18);
      pauldronShape.closePath();
      const pauldronGeo = new THREE.ExtrudeGeometry(pauldronShape, {
        depth: 0.38,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.03,
        bevelSegments: 2,
      });
      pauldronGeo.center();

      for (const side of [-1, 1]) {
        const pauldron = tagMesh(new THREE.Mesh(pauldronGeo, primaryMat), data.id, 'primary');
        pauldron.position.set(side * 0.74, 2.34, 0);
        pauldron.rotation.z = -side * 0.26;
        group.add(pauldron);

        const joint = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), chromeMat), data.id, 'secondary');
        joint.position.set(side * 0.74, 2.02, 0);
        group.add(joint);

        const forearm = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.64, 8), armorTrim), data.id, 'secondary');
        forearm.position.set(side * 0.78, 1.72, side === 1 ? 0.24 : 0.08);
        forearm.rotation.x = side === 1 ? -0.95 : -0.18;
        group.add(forearm);
      }

      // Right arm plasma carbine + barrel coil
      const carbine = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.92), carbonMat), data.id, 'secondary');
      carbine.position.set(0.82, 1.62, 0.74);
      group.add(carbine);
      const carbineCoil = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.64), glowMat), data.id, 'emissive');
      carbineCoil.position.set(0.82, 1.66, 0.88);
      group.add(carbineCoil);

      // Left arm kinetic shield plate
      const shield = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.78, 0.44), primaryMat), data.id, 'primary');
      shield.position.set(-0.92, 1.72, 0.16);
      shield.rotation.y = 0.22;
      group.add(shield);

      addGroundContactShadow(group, 1.25, 0.58);
      break;
    }

    case 'cryo_tower': {
      const chromeMat = new THREE.MeshPhysicalMaterial({ color: '#dbe4f0', roughness: 0.12, metalness: 0.95, clearcoat: 0.5 });
      const base = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.42, 0.68, 24), darkMetal), data.id, 'secondary');
      base.position.y = 0.34;
      group.add(base);
      const baseRing = tagMesh(new THREE.Mesh(new THREE.TorusGeometry(2.08, 0.055, 8, 40), glowMat), data.id, 'emissive');
      baseRing.rotation.x = Math.PI / 2;
      baseRing.position.y = 0.68;
      group.add(baseRing);

      // Outer frosted containment glass cylinder + glowing inner plasma coolant rod
      const innerRod = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 6.2, 20), glowMat), data.id, 'emissive');
      innerRod.position.y = 3.7;
      group.add(innerRod);

      const glassMat = new THREE.MeshPhysicalMaterial({
        color: '#0e7490',
        emissive: data.material.emissive || '#06b6d4',
        emissiveIntensity: 0.28,
        roughness: 0.06,
        metalness: 0.1,
        iridescence: 0.55,
        transparent: true,
        opacity: 0.38,
        clearcoat: 1.0,
      });
      const glassTank = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.16, 6.1, 24), glassMat), data.id, 'secondary');
      glassTank.position.y = 3.7;
      group.add(glassTank);

      for (let i = 0; i < 4; i++) {
        const ring = tagMesh(new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.12, 12, 36), primaryMat), data.id, 'primary');
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 1.45 + i * 1.48;
        group.add(ring);

        const clamp = tagMesh(new THREE.Mesh(new THREE.TorusGeometry(1.39, 0.045, 8, 36), chromeMat), data.id, 'secondary');
        clamp.rotation.x = Math.PI / 2;
        clamp.position.y = 1.45 + i * 1.48;
        group.add(clamp);
      }

      // Helical external spiral coolant pipe
      const helixPts: THREE.Vector3[] = [];
      const steps = 42;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const ang = t * Math.PI * 4.5;
        helixPts.push(new THREE.Vector3(Math.cos(ang) * 1.54, 0.9 + t * 5.6, Math.sin(ang) * 1.54));
      }
      const helixGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPts), 64, 0.065, 8, false);
      group.add(tagMesh(new THREE.Mesh(helixGeo, chromeMat), data.id, 'secondary'));

      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const rib = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.24, 6.9, 0.34), darkMetal), data.id, 'secondary');
        rib.position.set(Math.cos(a) * 1.4, 3.72, Math.sin(a) * 1.4);
        rib.rotation.y = -a;
        group.add(rib);
      }

      const cap = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.98, 0.68, 24), primaryMat), data.id, 'primary');
      cap.position.y = 7.05;
      group.add(cap);
      const capCrown = tagMesh(new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.055, 8, 36), glowMat), data.id, 'emissive');
      capCrown.rotation.x = Math.PI / 2;
      capCrown.position.y = 7.36;
      group.add(capCrown);

      const cryoBounce = new THREE.PointLight('#22d3ee', 10, 12, 1.8);
      cryoBounce.position.set(0, 1.4, 0);
      cryoBounce.castShadow = false;
      group.add(cryoBounce);

      addGroundContactShadow(group, 2.75, 0.62);
      break;
    }

    case 'platform': {
      const maps =
        deckTexOrMaps && 'albedoMap' in deckTexOrMaps
          ? deckTexOrMaps
          : deckTexOrMaps
            ? { albedoMap: deckTexOrMaps, normalMap: null, roughnessMap: null }
            : null;
      const mat = maps
        ? new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(data.material.color),
            map: maps.albedoMap,
            normalMap: maps.normalMap,
            normalScale: new THREE.Vector2(0.75, 0.75),
            roughnessMap: maps.roughnessMap,
            roughness: 0.42,
            metalness: 0.82,
            clearcoat: 0.35,
            clearcoatRoughness: 0.24,
            envMapIntensity: 1.4,
          })
        : primaryMat;
      const slab = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat), data.id, 'primary');
      slab.position.y = 0.5;
      group.add(slab);
      break;
    }

    case 'pillar': {
      const plinth = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.48, 1.68), darkMetal), data.id, 'secondary');
      plinth.position.y = 0.24;
      group.add(plinth);
      const shaft = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(1.12, 6.0, 1.12), primaryMat), data.id, 'primary');
      shaft.position.y = 3.48;
      group.add(shaft);
      // Structural corner steel gussets
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const trim = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.16, 6.02, 0.16), darkMetal), data.id, 'secondary');
          trim.position.set(sx * 0.54, 3.48, sz * 0.54);
          group.add(trim);
        }
      }
      const strip = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.12, 4.9, 1.18), glowMat), data.id, 'emissive');
      strip.position.y = 3.48;
      group.add(strip);
      const cap = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.48, 1.76), darkMetal), data.id, 'secondary');
      cap.position.y = 6.72;
      group.add(cap);
      break;
    }

    case 'crate': {
      const body = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.2, 1.5), primaryMat), data.id, 'primary');
      body.position.y = 0.6;
      group.add(body);
      const bandTop = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.14, 1.58), darkMetal), data.id, 'secondary');
      bandTop.position.y = 1.06;
      group.add(bandTop);
      const bandBot = bandTop.clone();
      bandBot.position.y = 0.14;
      group.add(bandBot);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const post = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.24, 0.14), darkMetal), data.id, 'secondary');
          post.position.set(sx * 0.72, 0.6, sz * 0.72);
          group.add(post);
        }
      }
      const latch = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.08), glowMat), data.id, 'emissive');
      latch.position.set(0, 0.66, 0.76);
      group.add(latch);
      addGroundContactShadow(group, 1.25, 0.52);
      break;
    }

    case 'crystal': {
      const basaltMat = new THREE.MeshStandardMaterial({
        color: '#1b2029',
        roughness: 0.88,
        metalness: 0.12,
      });
      const baseRock = tagMesh(new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), basaltMat), data.id, 'secondary');
      baseRock.scale.set(1.25, 0.42, 1.15);
      baseRock.position.y = 0.18;
      group.add(baseRock);

      const crystalCoreMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(data.material.color || '#38bdf8'),
        emissive: new THREE.Color(data.material.emissive || '#0ea5e9'),
        emissiveIntensity: Math.max(0.9, data.material.emissiveIntensity || 1.4),
        roughness: 0.06,
        metalness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        iridescence: 0.88,
        iridescenceIOR: 1.48,
        ior: 1.55,
        transmission: 0.42,
        thickness: 1.2,
      });
      const shards = [
        { pos: [0, 1.45, 0], rot: [0.06, 0.25, 0.04], s: [0.44, 2.55, 0.44], mat: crystalCoreMat },
        { pos: [0.52, 0.96, 0.22], rot: [0.22, 0.5, -0.35], s: [0.3, 1.65, 0.3], mat: primaryMat },
        { pos: [-0.46, 0.92, -0.18], rot: [-0.2, 0.3, 0.38], s: [0.32, 1.55, 0.32], mat: crystalCoreMat },
        { pos: [0.16, 0.68, -0.48], rot: [-0.38, 0.1, -0.15], s: [0.25, 1.25, 0.25], mat: primaryMat },
        { pos: [-0.22, 0.55, 0.44], rot: [0.34, 0.8, 0.26], s: [0.22, 1.05, 0.22], mat: primaryMat },
      ];
      for (const sh of shards) {
        const m = tagMesh(new THREE.Mesh(new THREE.ConeGeometry(1, 1, 6), sh.mat), data.id, 'primary');
        m.position.set(sh.pos[0], sh.pos[1], sh.pos[2]);
        m.rotation.set(sh.rot[0], sh.rot[1], sh.rot[2]);
        m.scale.set(sh.s[0], sh.s[1], sh.s[2]);
        group.add(m);
      }
      // Bright plasma core spire inside primary crystal
      const innerSpire = tagMesh(
        new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.9, 6), glowMat),
        data.id,
        'emissive'
      );
      innerSpire.position.set(0, 1.35, 0);
      group.add(innerSpire);
      addGroundContactShadow(group, 1.65, 0.52);
      break;
    }

    case 'pine_tree': {
      const trunk = tagMesh(
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.25, 1.9, 8),
          new THREE.MeshStandardMaterial({ color: '#332218', roughness: 0.96, metalness: 0 })
        ),
        data.id,
        'secondary'
      );
      trunk.position.y = 0.95;
      group.add(trunk);
      const canopyGeo = buildTieredConiferGeometry();
      const foliageMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.86,
        metalness: 0.02,
      });
      const canopy = tagMesh(new THREE.Mesh(canopyGeo, foliageMat), data.id, 'primary');
      group.add(canopy);
      break;
    }

    case 'cube': {
      const m = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 1.6), primaryMat), data.id, 'primary');
      m.position.y = 0.8;
      group.add(m);
      break;
    }
    case 'sphere': {
      const m = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(1, 36, 24), primaryMat), data.id, 'primary');
      m.position.y = 1;
      group.add(m);
      break;
    }
    case 'cylinder': {
      const m = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 2, 24), primaryMat), data.id, 'primary');
      m.position.y = 1;
      group.add(m);
      break;
    }
    case 'torus': {
      const m = tagMesh(new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.32, 20, 40), primaryMat), data.id, 'primary');
      m.position.y = 1.25;
      group.add(m);
      break;
    }
    case 'cone': {
      const m = tagMesh(new THREE.Mesh(new THREE.ConeGeometry(1, 2.2, 24), primaryMat), data.id, 'primary');
      m.position.y = 1.1;
      group.add(m);
      break;
    }
    case 'plane': {
      const m = tagMesh(new THREE.Mesh(new THREE.PlaneGeometry(6, 6), primaryMat), data.id, 'primary');
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.02;
      primaryMat.side = THREE.DoubleSide;
      group.add(m);
      break;
    }

    case 'point_light':
    case 'directional_light':
    case 'spot_light': {
      const bulbColor = data.light?.color ?? '#ffd580';
      const markerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(bulbColor) });
      const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), markerMat);
      marker.userData.sceneObjectId = data.id;
      marker.userData.partRole = 'helper';
      group.add(marker);

      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.5, 20),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(bulbColor), side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
      );
      halo.userData.sceneObjectId = data.id;
      halo.userData.partRole = 'helper';
      group.add(halo);

      if (data.type === 'point_light') {
        const light = new THREE.PointLight(bulbColor, data.light?.intensity ?? 25, data.light?.distance ?? 28, 1.5);
        light.name = 'real_light';
        group.add(light);
      } else if (data.type === 'spot_light') {
        const light = new THREE.SpotLight(bulbColor, data.light?.intensity ?? 35, data.light?.distance ?? 32, Math.PI / 5, 0.35);
        light.name = 'real_light';
        group.add(light);
      } else {
        const light = new THREE.DirectionalLight(bulbColor, data.light?.intensity ?? 2.2);
        light.name = 'real_light';
        group.add(light);
      }
      break;
    }

    case 'arch_room': {
      // Sunlit Modern Apartment Living Room (ArchInteriors style)
      const woodCanvas = document.createElement('canvas');
      woodCanvas.width = 512;
      woodCanvas.height = 512;
      const wctx = woodCanvas.getContext('2d')!;
      wctx.fillStyle = '#d7cfc2';
      wctx.fillRect(0, 0, 512, 512);
      for (let py = 0; py < 8; py++) {
        const y0 = py * 64;
        const tone = 205 + ((py * 19) % 18);
        wctx.fillStyle = `rgb(${tone}, ${tone - 8}, ${tone - 20})`;
        wctx.fillRect(0, y0, 512, 62);
        wctx.fillStyle = 'rgba(110, 96, 78, 0.28)';
        wctx.fillRect(0, y0 + 62, 512, 2);
        const seamX = ((py * 173) % 400) + 56;
        wctx.fillRect(seamX, y0, 2, 62);
      }
      const floorTex = new THREE.CanvasTexture(woodCanvas);
      floorTex.colorSpace = THREE.SRGBColorSpace;
      floorTex.wrapS = THREE.RepeatWrapping;
      floorTex.wrapT = THREE.RepeatWrapping;
      floorTex.repeat.set(4, 4);

      const floorMat = new THREE.MeshStandardMaterial({
        map: floorTex,
        color: '#dfd8cc',
        roughness: 0.44,
        metalness: 0.04,
      });
      const floor = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.16, 10.2), floorMat), data.id, 'floor');
      floor.position.set(0, -0.08, 0);
      floor.receiveShadow = true;
      group.add(floor);

      const wallMat = new THREE.MeshStandardMaterial({ color: '#eceee9', roughness: 0.86, metalness: 0.02 });
      const moldingMat = new THREE.MeshStandardMaterial({ color: '#e2e5df', roughness: 0.72, metalness: 0.04 });
      const steelMat = new THREE.MeshStandardMaterial({ color: '#1a1f28', roughness: 0.35, metalness: 0.82 });

      // Ceiling
      const ceiling = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.16, 10.2), wallMat), data.id, 'ceiling');
      ceiling.position.set(0, 4.18, 0);
      group.add(ceiling);

      // Back Wall (-Z) with two wide casement window openings
      const backLeft = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(2.6, 4.1, 0.22), wallMat), data.id, 'wall');
      backLeft.position.set(-4.8, 2.05, -5.0);
      const backMid = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(1.4, 4.1, 0.22), wallMat), data.id, 'wall');
      backMid.position.set(0, 2.05, -5.0);
      const backRight = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(2.6, 4.1, 0.22), wallMat), data.id, 'wall');
      backRight.position.set(4.8, 2.05, -5.0);
      const backHeader = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.75, 0.22), wallMat), data.id, 'wall');
      backHeader.position.set(0, 3.72, -5.0);
      const backSill = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.95, 0.22), wallMat), data.id, 'wall');
      backSill.position.set(0, 0.475, -5.0);
      group.add(backLeft, backMid, backRight, backHeader, backSill);

      // Window daylight glass glow & vertical/horizontal mullions + radiators
      const windowGlowMat = new THREE.MeshBasicMaterial({ color: '#f3f8ff' });
      for (const wx of [-2.1, 2.1]) {
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.4), windowGlowMat);
        pane.position.set(wx, 2.15, -5.08);
        group.add(pane);

        const frameTop = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.08, 0.16), moldingMat);
        frameTop.position.set(wx, 3.35, -4.96);
        const frameBot = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.08, 0.24), moldingMat);
        frameBot.position.set(wx, 0.95, -4.93);
        const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.4, 0.1), moldingMat);
        mullionV.position.set(wx, 2.15, -4.96);
        const mullionH = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.05, 0.1), moldingMat);
        mullionH.position.set(wx, 2.35, -4.96);
        group.add(frameTop, frameBot, mullionV, mullionH);

        // Radiator below window
        const radiator = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.65, 0.14), moldingMat);
        radiator.position.set(wx, 0.42, -4.82);
        group.add(radiator);
      }

      // Soft sunlight floor patches cast from windows
      const sunPatchMat = new THREE.MeshBasicMaterial({
        color: '#fff9eb',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      });
      for (const wx of [-2.1, 2.1]) {
        const patch = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.2), sunPatchMat);
        patch.rotation.x = -Math.PI / 2;
        patch.position.set(wx - 0.35, 0.015, -1.8);
        group.add(patch);
      }

      // Right Gallery Wall (+X) + crown molding
      const rightWall = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.1, 10.2), wallMat), data.id, 'wall');
      rightWall.position.set(6.0, 2.05, 0);
      const crownRight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 10.0), moldingMat);
      crownRight.position.set(5.86, 4.02, 0);
      group.add(rightWall, crownRight);

      // Left Partition Wall (-X) with Steel-Framed French Glass Double Doors to Dining Alcove
      const leftBack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.1, 2.6), wallMat);
      leftBack.position.set(-6.0, 2.05, -3.7);
      const leftFront = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.1, 2.6), wallMat);
      leftFront.position.set(-6.0, 2.05, 3.7);
      const leftHeader = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.65, 4.8), wallMat);
      leftHeader.position.set(-6.0, 3.78, 0);
      group.add(leftBack, leftFront, leftHeader);

      // Glass door frames & slight open French door leaf
      const doorFrameTop = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 4.8), steelMat);
      doorFrameTop.position.set(-6.0, 3.44, 0);
      group.add(doorFrameTop);
      for (const dz of [-2.35, 0.0, 2.35]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.26, 3.44, 0.07), steelMat);
        post.position.set(-6.0, 1.72, dz);
        group.add(post);
      }
      const openDoorLeaf = new THREE.Group();
      openDoorLeaf.position.set(-6.0, 0, -1.2);
      openDoorLeaf.rotation.y = 0.72;
      const leafBorderV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.36, 0.06), steelMat);
      leafBorderV.position.set(0, 1.68, 1.15);
      const leafGlass = new THREE.Mesh(
        new THREE.PlaneGeometry(1.12, 3.25),
        new THREE.MeshPhysicalMaterial({ color: '#dbeafe', transparent: true, opacity: 0.22, roughness: 0.1, side: THREE.DoubleSide })
      );
      leafGlass.rotation.y = Math.PI / 2;
      leafGlass.position.set(0, 1.68, 0.58);
      openDoorLeaf.add(leafBorderV, leafGlass);
      group.add(openDoorLeaf);

      // Dining Alcove beyond left glass door (-X)
      const alcoveFloor = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 7.6), floorMat);
      alcoveFloor.position.set(-8.1, -0.07, 0);
      const diningTableTop = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.08, 2.4),
        new THREE.MeshStandardMaterial({ color: '#bfa17c', roughness: 0.52 })
      );
      diningTableTop.position.set(-8.1, 0.78, -0.3);
      const pendant = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), windowGlowMat);
      pendant.position.set(-8.1, 2.35, -0.3);
      group.add(alcoveFloor, diningTableTop, pendant);

      // Warm interior daylight fill
      const ceilingLight = new THREE.PointLight('#fff8ed', 28, 22, 1.4);
      ceilingLight.position.set(0, 3.6, -0.5);
      group.add(ceilingLight);
      break;
    }

    case 'sofa_modern': {
      const fabricMat = primaryMat;
      const darkLegMat = new THREE.MeshStandardMaterial({ color: '#1b2029', roughness: 0.35, metalness: 0.8 });
      const pillowMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.75, metalness: 0.05 });

      const base = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.26, 1.05), fabricMat), data.id, 'primary');
      base.position.y = 0.28;
      const back = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.62, 0.22), fabricMat), data.id, 'back');
      back.position.set(0, 0.64, -0.41);
      const armL = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.48, 1.05), fabricMat), data.id, 'arm');
      armL.position.set(-1.31, 0.52, 0);
      const armR = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.48, 1.05), fabricMat), data.id, 'arm');
      armR.position.set(1.31, 0.52, 0);
      group.add(base, back, armL, armR);

      for (const cx of [-0.76, 0, 0.76]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.16, 0.78), fabricMat);
        seat.position.set(cx, 0.46, 0.06);
        const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.14), pillowMat);
        cushion.position.set(cx, 0.65, -0.2);
        cushion.rotation.x = -0.18;
        group.add(seat, cushion);
      }
      for (const [lx, lz] of [[-1.3, -0.42], [1.3, -0.42], [-1.3, 0.42], [1.3, 0.42]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.18, 10), darkLegMat);
        leg.position.set(lx, 0.09, lz);
        group.add(leg);
      }
      break;
    }

    case 'armchair': {
      const woodMat = new THREE.MeshStandardMaterial({ color: '#9c7853', roughness: 0.62, metalness: 0.05 });
      const seat = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 0.68), primaryMat), data.id, 'primary');
      seat.position.y = 0.44;
      const backrest = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.1), primaryMat), data.id, 'back');
      backrest.position.set(0, 0.72, -0.29);
      backrest.rotation.x = -0.14;
      group.add(seat, backrest);
      for (const [lx, lz] of [[-0.3, -0.28], [0.3, -0.28], [-0.3, 0.28], [0.3, 0.28]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.02, 0.44, 10), woodMat);
        leg.position.set(lx, 0.22, lz);
        group.add(leg);
      }
      break;
    }

    case 'coffee_table': {
      const frameMat = new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.32, metalness: 0.85 });
      const top = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.05, 32), primaryMat), data.id, 'primary');
      top.position.y = 0.42;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.02, 8, 36), frameMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.42;
      const base = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.02, 8, 32), frameMat);
      base.rotation.x = Math.PI / 2;
      base.position.y = 0.04;
      group.add(top, rim, base);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 8), frameMat);
        post.position.set(Math.cos(a) * 0.48, 0.22, Math.sin(a) * 0.48);
        group.add(post);
      }
      break;
    }

    case 'floor_lamp': {
      const brassMat = new THREE.MeshStandardMaterial({ color: '#c49b56', roughness: 0.28, metalness: 0.88 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.04, 24), brassMat);
      base.position.y = 0.02;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.65, 12), brassMat);
      stem.position.y = 0.84;
      const shade = tagMesh(
        new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 0.28, 24, 1, true), primaryMat),
        data.id,
        'primary'
      );
      shade.material = primaryMat.clone();
      (shade.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
      (shade.material as THREE.MeshStandardMaterial).emissive = new THREE.Color('#ffdca8');
      (shade.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.85;
      shade.position.y = 1.68;
      const bulbLight = new THREE.PointLight('#ffe4b5', 14, 9, 1.8);
      bulbLight.position.set(0, 1.62, 0);
      group.add(base, stem, shade, bulbLight);
      break;
    }

    case 'bookshelf_stack': {
      const colors = ['#cbd5e1', '#334155', '#94a3b8', '#475569', '#e2e8f0'];
      for (let i = 0; i < 5; i++) {
        const bookMat = new THREE.MeshStandardMaterial({
          color: colors[i % colors.length],
          roughness: 0.72,
          metalness: 0.06,
        });
        const w = 0.24 - i * 0.015;
        const d = 0.32 - i * 0.015;
        const book = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(w, 0.052, d), bookMat), data.id, `book_${i}`);
        book.position.set((i % 2 === 0 ? 1 : -1) * 0.01, 0.026 + i * 0.052, 0);
        book.rotation.y = (i - 2) * 0.14;
        group.add(book);
      }
      break;
    }

    case 'rug_area': {
      const rugCanvas = document.createElement('canvas');
      rugCanvas.width = 512;
      rugCanvas.height = 512;
      const rctx = rugCanvas.getContext('2d')!;
      rctx.fillStyle = '#e7e5e0';
      rctx.fillRect(0, 0, 512, 512);
      rctx.strokeStyle = '#252932';
      rctx.lineWidth = 10;
      for (let y = 18; y < 512; y += 34) {
        rctx.beginPath();
        for (let x = 0; x <= 512; x += 32) {
          const wave = Math.sin(x * 0.06 + y * 0.12) * 9;
          if (x === 0) rctx.moveTo(x, y + wave);
          else rctx.lineTo(x, y + wave);
        }
        rctx.stroke();
      }
      const rugTex = new THREE.CanvasTexture(rugCanvas);
      rugTex.colorSpace = THREE.SRGBColorSpace;
      const rugMat = new THREE.MeshStandardMaterial({
        map: rugTex,
        color: data.material.color || '#ffffff',
        roughness: 0.94,
        metalness: 0.02,
      });
      const rug = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.025, 2.7), rugMat), data.id, 'primary');
      rug.position.y = 0.014;
      rug.receiveShadow = true;
      group.add(rug);
      break;
    }

    case 'wall_frame': {
      const frameMat = new THREE.MeshStandardMaterial({ color: '#141820', roughness: 0.35, metalness: 0.72 });
      const matBoard = new THREE.MeshStandardMaterial({ color: '#f3f4f6', roughness: 0.9 });
      const artMat = primaryMat;
      const border = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.05, 0.045), frameMat), data.id, 'frame');
      const paper = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.95, 0.05), matBoard);
      const art = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.72, 0.055), artMat);
      group.add(border, paper, art);
      break;
    }

    case 'pcg_volume': {
      // Translucent emerald/cyan procedural generation volume box matching Unreal PCG Volume bounds
      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
        new THREE.LineBasicMaterial({ color: '#22d3ee' })
      );
      wire.position.y = 0.5;
      wire.userData.sceneObjectId = data.id;
      wire.userData.partRole = 'primary';
      const inner = tagMesh(
        new THREE.Mesh(
          new THREE.BoxGeometry(1, 1, 1),
          new THREE.MeshBasicMaterial({
            color: '#0ea5e9',
            transparent: true,
            opacity: 0.07,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        ),
        data.id,
        'volume'
      );
      inner.position.y = 0.5;
      group.add(wire, inner);
      break;
    }

    case 'pcg_city_districts':
    case 'pcg_city_lots':
    case 'pcg_city_extrude':
    case 'pcg_city_buildings':
    case 'pcg_highway_spline':
    case 'pcg_forest_scatter': {
      const cityContourR = (ang: number) => {
        const rx = 12.8 * (1 + 0.08 * Math.cos(ang * 2 - 0.4) + 0.04 * Math.sin(ang * 3));
        const rz = 10.6 * (1 + 0.06 * Math.sin(ang * 2 + 0.5));
        return 1 / Math.hypot(Math.cos(ang) / rx, Math.sin(ang) / rz);
      };

      const hwCurveA = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-25, 0.85, -16),
        new THREE.Vector3(-12, 0.52, -7.2),
        new THREE.Vector3(-2.6, 0.38, -1.8),
        new THREE.Vector3(3.8, 0.38, 4.6),
        new THREE.Vector3(17, 0.92, 18.5),
      ]);
      const hwCurveB = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-22, 0.85, -19.5),
        new THREE.Vector3(-9.5, 0.52, -9.2),
        new THREE.Vector3(-0.3, 0.38, -3.2),
        new THREE.Vector3(6.2, 0.38, 3.0),
        new THREE.Vector3(20.5, 0.95, 16.0),
      ]);

      const hwSamplesA = hwCurveA.getPoints(48);
      const hwSamplesB = hwCurveB.getPoints(48);
      const distToHighways = (px: number, pz: number) => {
        let minD = Infinity;
        for (const pt of hwSamplesA) {
          const d = Math.hypot(px - pt.x, pz - pt.z);
          if (d < minD) minD = d;
        }
        for (const pt of hwSamplesB) {
          const d = Math.hypot(px - pt.x, pz - pt.z);
          if (d < minD) minD = d;
        }
        return minD;
      };

      // Parse configurable district thresholds from tags if provided (default 32 / 64)
      const cutoffTag = data.tags.find((t) => t.startsWith('cutoff:'));
      let smallKm = 32;
      let medKm = 64;
      if (cutoffTag) {
        const parts = cutoffTag.slice(7).split(',').map(Number);
        if (Number.isFinite(parts[0])) smallKm = parts[0];
        if (Number.isFinite(parts[1])) medKm = parts[1];
      }

      const classifyZone = (px: number, pz: number): 'small' | 'medium' | 'large' => {
        // Core downtown & diagonal NE/SE sector => large (Blue) unless cutoff raised high
        const radial = Math.hypot(px * 0.85, pz) / 12.2;
        const sector = (Math.atan2(pz, px) + Math.PI) / (Math.PI * 2);
        const pseudoArea =
          radial < 0.42
            ? 84
            : sector < 0.28 || (sector > 0.56 && sector < 0.72)
              ? 48
              : radial > 0.74
                ? 22
                : 72;
        if (pseudoArea < smallKm) return 'small';
        if (pseudoArea < medKm) return 'medium';
        return 'large';
      };

      const ZONE_COLORS = {
        small: '#ef4444',
        medium: '#22c55e',
        large: '#6366f1',
      };

      if (data.type === 'pcg_city_districts') {
        // Grounded peninsula base skirt so districts read crisply
        const islandPts: THREE.Vector2[] = [];
        for (let i = 0; i < 64; i++) {
          const a = (i / 64) * Math.PI * 2;
          const r = cityContourR(a);
          islandPts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
        }
        const shape = new THREE.Shape(islandPts);
        const baseGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.28, bevelEnabled: false });
        baseGeo.rotateX(Math.PI / 2);
        const basePad = tagMesh(
          new THREE.Mesh(baseGeo, new THREE.MeshStandardMaterial({ color: '#2b303a', roughness: 0.85, metalness: 0.1 })),
          data.id,
          'base'
        );
        basePad.position.y = 0.24;
        group.add(basePad);

        // White glowing perimeter City Shape Spline + 3 cross-cutting artery splines
        const ringPts: THREE.Vector3[] = [];
        for (let i = 0; i <= 72; i++) {
          const a = (i / 72) * Math.PI * 2;
          const r = cityContourR(a);
          ringPts.push(new THREE.Vector3(Math.cos(a) * r, 0.34, Math.sin(a) * r));
        }
        const ringLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(ringPts),
          new THREE.LineBasicMaterial({ color: '#f8fafc' })
        );
        group.add(ringLine);

        const arteries: Array<[number, number, number, number]> = [
          [-26, -15, 26, 15],
          [-18, 22, 18, -22],
          [-26, 3, 25, -4],
        ];
        for (const [x1, z1, x2, z2] of arteries) {
          const line = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([
              new THREE.Vector3(x1, 0.36, z1),
              new THREE.Vector3(0, 0.36, 0),
              new THREE.Vector3(x2, 0.36, z2),
            ]),
            new THREE.LineBasicMaterial({ color: '#cbd5e1', transparent: true, opacity: 0.72 })
          );
          group.add(line);
        }

        // Color-coded district cells
        const step = 1.8;
        const cells: Array<{ x: number; z: number; zone: 'small' | 'medium' | 'large' }> = [];
        for (let gx = -12; gx <= 12; gx += step) {
          for (let gz = -10; gz <= 10; gz += step) {
            const r = Math.hypot(gx, gz);
            const maxR = cityContourR(Math.atan2(gz, gx));
            if (r < maxR - 0.55) {
              cells.push({ x: gx, z: gz, zone: classifyZone(gx, gz) });
            }
          }
        }
        const cellGeo = new THREE.BoxGeometry(step * 0.94, 0.06, step * 0.94);
        const dummy = new THREE.Object3D();
        for (const zoneKey of ['small', 'medium', 'large'] as const) {
          const subset = cells.filter((c) => c.zone === zoneKey);
          if (subset.length === 0) continue;
          const mesh = new THREE.InstancedMesh(
            cellGeo,
            new THREE.MeshStandardMaterial({
              color: ZONE_COLORS[zoneKey],
              emissive: ZONE_COLORS[zoneKey],
              emissiveIntensity: 0.16,
              roughness: 0.65,
              transparent: true,
              opacity: 0.84,
            }),
            subset.length
          );
          subset.forEach((c, idx) => {
            dummy.position.set(c.x, 0.28, c.z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            mesh.setMatrixAt(idx, dummy.matrix);
          });
          mesh.instanceMatrix.needsUpdate = true;
          mesh.userData.sceneObjectId = data.id;
          group.add(mesh);
        }
      }

      if (data.type === 'pcg_city_lots' || data.type === 'pcg_city_extrude' || data.type === 'pcg_city_buildings') {
        const parcels: Array<{
          x: number;
          z: number;
          w: number;
          d: number;
          h: number;
          rotY: number;
          zone: 'small' | 'medium' | 'large';
          seedVal: number;
        }> = [];
        const spacingX = 1.9;
        const spacingZ = 1.45;
        let idxCount = 0;
        for (let gx = -12.2; gx <= 12.2; gx += spacingX) {
          for (let gz = -10.0; gz <= 10.0; gz += spacingZ) {
            idxCount++;
            const ang = Math.atan2(gz, gx);
            const maxR = cityContourR(ang);
            if (Math.hypot(gx, gz) > maxR - 0.8) continue;
            if (data.type !== 'pcg_city_lots' && distToHighways(gx, gz) < 1.35) continue;

            const jx = (hash2(idxCount, 3, 91) - 0.5) * 0.22;
            const jz = (hash2(idxCount, 7, 91) - 0.5) * 0.18;
            const px = gx + jx;
            const pz = gz + jz;
            const zone = classifyZone(px, pz);
            const hBase =
              zone === 'large'
                ? 2.8 + hash2(idxCount, 11, 44) * 3.4
                : zone === 'medium'
                  ? 1.15 + hash2(idxCount, 11, 44) * 1.4
                  : 0.48 + hash2(idxCount, 11, 44) * 0.58;
            parcels.push({
              x: px,
              z: pz,
              w: 1.18 + hash2(idxCount, 13, 44) * 0.36,
              d: 0.82 + hash2(idxCount, 17, 44) * 0.32,
              h: data.type === 'pcg_city_lots' ? 0.08 : hBase,
              rotY: (hash2(idxCount, 19, 44) - 0.5) * 0.28,
              zone,
              seedVal: hash2(idxCount, 23, 44),
            });
          }
        }

        const dummy = new THREE.Object3D();
        const boxGeo = new THREE.BoxGeometry(1, 1, 1);
        boxGeo.translate(0, 0.5, 0);

        if (data.type === 'pcg_city_lots' || data.type === 'pcg_city_extrude') {
          for (const zoneKey of ['small', 'medium', 'large'] as const) {
            const subset = parcels.filter((p) => p.zone === zoneKey);
            if (subset.length === 0) continue;
            const mat = new THREE.MeshStandardMaterial({
              color: ZONE_COLORS[zoneKey],
              emissive: ZONE_COLORS[zoneKey],
              emissiveIntensity: data.type === 'pcg_city_lots' ? 0.22 : 0.08,
              roughness: 0.52,
              metalness: 0.12,
            });
            const mesh = new THREE.InstancedMesh(boxGeo, mat, subset.length);
            subset.forEach((p, idx) => {
              dummy.position.set(p.x, 0.28, p.z);
              dummy.rotation.set(0, p.rotY, 0);
              dummy.scale.set(p.w, p.h, p.d);
              dummy.updateMatrix();
              mesh.setMatrixAt(idx, dummy.matrix);
            });
            mesh.instanceMatrix.needsUpdate = true;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.userData.sceneObjectId = data.id;
            group.add(mesh);
          }
        } else {
          // pcg_city_buildings: CitySample architectural palette + Hero Skyscraper Spire + distant skyline
          const matPalette = ['#d6cfc4', '#9e8f80', '#4d5563', '#27313f', '#b5a795'];
          const tint = new THREE.Color();
          const bldgMat = new THREE.MeshStandardMaterial({
            color: '#ffffff',
            roughness: 0.58,
            metalness: 0.24,
          });
          const bodyMesh = new THREE.InstancedMesh(boxGeo, bldgMat, parcels.length);
          const crownMat = new THREE.MeshStandardMaterial({
            color: '#93c5fd',
            emissive: '#38bdf8',
            emissiveIntensity: 0.18,
            roughness: 0.25,
            metalness: 0.72,
          });
          const roofMesh = new THREE.InstancedMesh(boxGeo, crownMat, parcels.length);

          parcels.forEach((p, idx) => {
            dummy.position.set(p.x, 0.26, p.z);
            dummy.rotation.set(0, p.rotY, 0);
            dummy.scale.set(p.w, p.h, p.d);
            dummy.updateMatrix();
            bodyMesh.setMatrixAt(idx, dummy.matrix);

            const colHex =
              p.zone === 'large' && p.seedVal > 0.45
                ? '#334155'
                : matPalette[Math.floor(p.seedVal * matPalette.length) % matPalette.length];
            tint.set(colHex);
            bodyMesh.setColorAt(idx, tint);

            // Upper setback penthouse / skylight tier
            dummy.position.set(p.x, 0.26 + p.h, p.z);
            dummy.scale.set(p.w * 0.68, p.zone === 'large' ? 0.35 : 0.14, p.d * 0.68);
            dummy.updateMatrix();
            roofMesh.setMatrixAt(idx, dummy.matrix);
          });
          bodyMesh.instanceMatrix.needsUpdate = true;
          if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;
          roofMesh.instanceMatrix.needsUpdate = true;
          bodyMesh.castShadow = true;
          bodyMesh.receiveShadow = true;
          bodyMesh.userData.sceneObjectId = data.id;
          group.add(bodyMesh, roofMesh);

          // Stepped Hero Skyscraper Landmark (Subgraph_66 / Subgraph_6,8 / Subgraph_40..64)
          const towerTag = data.tags.find((t) => t.startsWith('towerScale:'));
          const towerScale = Math.min(4.0, Math.max(0.75, Number(towerTag?.slice(11) || 1) || 1));
          const heroGlassMat = new THREE.MeshPhysicalMaterial({
            color: '#1b2432',
            roughness: 0.18,
            metalness: 0.85,
            clearcoat: 0.85,
            clearcoatRoughness: 0.12,
          });
          const heroTrimMat = new THREE.MeshStandardMaterial({
            color: '#334155',
            emissive: '#fbbf24',
            emissiveIntensity: 0.14,
            roughness: 0.4,
            metalness: 0.82,
          });
          const towerGroup = new THREE.Group();
          towerGroup.name = 'hero_landmark_tower';
          const tx = 1.4;
          const tz = -1.6;
          const tiers = [
            { dx: 0, dz: 0, w: 2.1, d: 1.85, h: 3.1 * towerScale, y: 0.28 },
            { dx: -0.22, dz: 0.14, w: 1.48, d: 1.42, h: 2.8 * towerScale, y: 0.28 + 3.1 * towerScale },
            { dx: 0.16, dz: -0.1, w: 1.02, d: 1.05, h: 2.35 * towerScale, y: 0.28 + 5.9 * towerScale },
            { dx: 0.16, dz: -0.1, w: 0.62, d: 0.68, h: 1.55 * towerScale, y: 0.28 + 8.25 * towerScale },
          ];
          tiers.forEach((tr, tIdx) => {
            const shaft = tagMesh(new THREE.Mesh(boxGeo, heroGlassMat), data.id, 'primary');
            shaft.position.set(tx + tr.dx, tr.y, tz + tr.dz);
            shaft.scale.set(tr.w, tr.h, tr.d);
            shaft.castShadow = true;
            shaft.receiveShadow = true;
            towerGroup.add(shaft);

            const collar = tagMesh(new THREE.Mesh(boxGeo, heroTrimMat), data.id, 'trim');
            collar.position.set(tx + tr.dx, tr.y + tr.h - 0.08, tz + tr.dz);
            collar.scale.set(tr.w + 0.06, 0.1, tr.d + 0.06);
            towerGroup.add(collar);

            if (tIdx === tiers.length - 1) {
              const spire = new THREE.Mesh(
                new THREE.CylinderGeometry(0.03, 0.07, 1.4 * Math.min(2.2, towerScale), 8),
                heroTrimMat
              );
              spire.position.set(tx + tr.dx, tr.y + tr.h + 0.7 * Math.min(2.2, towerScale), tz + tr.dz);
              towerGroup.add(spire);
            }
          });
          group.add(towerGroup);

          // Distant bay skyline silhouettes for waterfront depth
          const farMat = new THREE.MeshStandardMaterial({
            color: '#4b5b70',
            roughness: 0.85,
            metalness: 0.15,
          });
          const farCount = 34;
          const farMesh = new THREE.InstancedMesh(boxGeo, farMat, farCount);
          for (let fi = 0; fi < farCount; fi++) {
            const ang = -Math.PI * 0.85 + (fi / farCount) * Math.PI * 1.45;
            const rad = 28 + hash2(fi, 4, 811) * 7.5;
            const fh = 1.4 + hash2(fi, 9, 811) * 4.6;
            const fw = 0.9 + hash2(fi, 11, 811) * 1.4;
            dummy.position.set(Math.cos(ang) * rad, 0.0, Math.sin(ang) * rad);
            dummy.rotation.set(0, ang, 0);
            dummy.scale.set(fw, fh, fw * 0.85);
            dummy.updateMatrix();
            farMesh.setMatrixAt(fi, dummy.matrix);
          }
          farMesh.instanceMatrix.needsUpdate = true;
          group.add(farMesh);
        }
      }

      if (data.type === 'pcg_highway_spline') {
        const roadMat = new THREE.MeshStandardMaterial({ color: '#1f2530', roughness: 0.72, metalness: 0.14 });
        const stripeMat = new THREE.MeshBasicMaterial({ color: '#e2e8f0' });
        const pierMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85, metalness: 0.1 });

        for (const curve of [hwCurveA, hwCurveB]) {
          const pts = curve.getPoints(44);
          // Extrude wide flat highway ribbon along curve
          for (let i = 0; i < pts.length - 1; i++) {
            const p0 = pts[i];
            const p1 = pts[i + 1];
            const segLen = p0.distanceTo(p1);
            const mid = p0.clone().add(p1).multiplyScalar(0.5);
            const yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);

            const deck = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.14, segLen + 0.08), roadMat);
            deck.position.copy(mid);
            deck.rotation.y = yaw;
            deck.castShadow = true;
            deck.receiveShadow = true;
            group.add(deck);

            const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.15, segLen * 0.65), stripeMat);
            stripe.position.copy(mid);
            stripe.rotation.y = yaw;
            group.add(stripe);

            if (i % 5 === 0) {
              const pier = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.2, 0.32), pierMat);
              pier.position.set(mid.x, mid.y - 1.1, mid.z);
              group.add(pier);
            }
          }
        }
      }

      if (data.type === 'pcg_forest_scatter') {
        const excludeCityAndHighway = data.tags.includes('exclude_city');
        const densityScale = Number(data.tags.find((t) => t.startsWith('density:'))?.slice(8) || 1) || 1;
        const species: Array<{ color: string; r: number }> = [
          { color: '#4d7c2b', r: 0.42 }, // Common Hazel
          { color: '#b47b2b', r: 0.36 }, // Black Alder (amber foliage)
          { color: '#2b5828', r: 0.48 }, // European Beech
        ];
        const trees: Array<{ x: number; y: number; z: number; s: number; sp: number; rot: number }> = [];
        const totalTries = Math.round(640 * Math.min(2.0, Math.max(0.4, densityScale)));
        for (let i = 0; i < totalTries; i++) {
          const rx = (hash2(i, 5, 503) - 0.5) * 48;
          const rz = (hash2(i, 9, 503) - 0.5) * 42;
          const ang = Math.atan2(rz, rx);
          const dist = Math.hypot(rx, rz);
          const cityEdge = cityContourR(ang);

          // Coastal cliff / ocean water exclusion (-X / -Z shoreline)
          if (rx < -14 && rz < 4) continue;
          if (rz < -13 && rx < 6) continue;
          if (dist > 25) continue;

          if (excludeCityAndHighway) {
            if (dist < cityEdge + 1.15) continue;
            if (distToHighways(rx, rz) < 1.35) continue;
          }

          const hillY =
            dist < cityEdge + 0.8
              ? 0.28
              : Math.max(
                  0.05,
                  0.3 +
                    Math.sin(rx * 0.16 + 0.5) * Math.cos(rz * 0.14 - 0.2) * 1.15 +
                    Math.max(0, (rx + rz) * 0.04)
                );

          trees.push({
            x: rx,
            y: hillY,
            z: rz,
            s: 0.68 + hash2(i, 15, 503) * 0.72,
            sp: Math.floor(hash2(i, 21, 503) * 3) % 3,
            rot: hash2(i, 29, 503) * Math.PI * 2,
          });
        }

        const dummy = new THREE.Object3D();
        if (trees.length > 0) {
          const trunkGeo = new THREE.CylinderGeometry(0.05, 0.09, 0.55, 6);
          trunkGeo.translate(0, 0.27, 0);
          const trunkMesh = new THREE.InstancedMesh(
            trunkGeo,
            new THREE.MeshStandardMaterial({ color: '#3b281c', roughness: 0.94 }),
            trees.length
          );
          trees.forEach((t, idx) => {
            dummy.position.set(t.x, t.y, t.z);
            dummy.rotation.set(0, t.rot, 0);
            dummy.scale.setScalar(t.s);
            dummy.updateMatrix();
            trunkMesh.setMatrixAt(idx, dummy.matrix);
          });
          trunkMesh.instanceMatrix.needsUpdate = true;
          trunkMesh.userData.sceneObjectId = data.id;
          group.add(trunkMesh);

          for (let spIdx = 0; spIdx < species.length; spIdx++) {
            const sub = trees.filter((t) => t.sp === spIdx);
            if (sub.length === 0) continue;
            const crownGeo = new THREE.DodecahedronGeometry(species[spIdx].r, 1);
            crownGeo.translate(0, 0.72, 0);
            const crownMesh = new THREE.InstancedMesh(
              crownGeo,
              new THREE.MeshStandardMaterial({
                color: species[spIdx].color,
                roughness: 0.86,
                metalness: 0.02,
              }),
              sub.length
            );
            sub.forEach((t, idx) => {
              dummy.position.set(t.x, t.y, t.z);
              dummy.rotation.set(0, t.rot, 0);
              dummy.scale.set(t.s, t.s * 1.18, t.s);
              dummy.updateMatrix();
              crownMesh.setMatrixAt(idx, dummy.matrix);
            });
            crownMesh.instanceMatrix.needsUpdate = true;
            crownMesh.castShadow = true;
            crownMesh.receiveShadow = true;
            crownMesh.userData.sceneObjectId = data.id;
            group.add(crownMesh);
          }
        }
      }

      break;
    }

    case 'warning_lamp_prop': {
      // Industrial Clear-Coat Pulsing Warning Lamp (M_WarningLamp)
      const baseMat = new THREE.MeshStandardMaterial({
        color: '#252c36',
        roughness: 0.42,
        metalness: 0.85,
      });
      const base = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.18, 12), baseMat), data.id, 'primary');
      base.position.y = 0.09;
      base.castShadow = true;

      const collar = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.12, 16), baseMat), data.id, 'trim');
      collar.position.y = 0.22;

      const bulbMat = new THREE.MeshStandardMaterial({
        color: '#ff6a1a',
        emissive: data.material.emissive || '#ff4d00',
        emissiveIntensity: Math.max(0.8, data.material.emissiveIntensity || 2.8),
        roughness: 0.2,
        metalness: 0.1,
      });
      const bulb = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 16), bulbMat), data.id, 'emissive');
      bulb.name = 'warning_lamp_bulb';
      bulb.position.y = 0.42;

      const glassMat = new THREE.MeshPhysicalMaterial({
        color: '#ff964f',
        roughness: 0.08,
        metalness: 0.05,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        transparent: true,
        opacity: 0.68,
        emissive: '#ff5100',
        emissiveIntensity: 0.45,
      });
      const dome = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.34, 24), glassMat), data.id, 'glass');
      dome.name = 'warning_lamp_dome';
      dome.position.y = 0.44;

      const cap = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(0.19, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), glassMat), data.id, 'glass');
      cap.position.y = 0.61;

      const ringGuard = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 8, 24), baseMat);
      ringGuard.rotation.x = Math.PI / 2;
      ringGuard.position.y = 0.48;

      const lampLight = new THREE.PointLight('#ff5a14', 8, 12, 1.6);
      lampLight.name = 'warning_lamp_light';
      lampLight.position.y = 0.55;

      group.add(base, collar, bulb, dome, cap, ringGuard, lampLight);
      break;
    }

    case 'niagara_steam_vent': {
      // Niagara NS_SteamVent procedural manhole stack (Steam -> Fire transition by Intensity)
      const ironMat = new THREE.MeshStandardMaterial({ color: '#1e242d', roughness: 0.58, metalness: 0.88 });
      const flange = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.14, 20), ironMat), data.id, 'primary');
      flange.position.y = 0.07;
      flange.receiveShadow = true;

      const pipe = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.26, 20), ironMat), data.id, 'trim');
      pipe.position.y = 0.2;

      const nozzle = new THREE.Mesh(
        new THREE.TorusGeometry(0.37, 0.045, 8, 24),
        new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.4, metalness: 0.86 })
      );
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.y = 0.32;

      const fxRoot = new THREE.Group();
      fxRoot.name = 'vent_fx_root';

      // Steam cloud puffs (rendered in all intensities, scaled gently during fire)
      const steamGroup = new THREE.Group();
      steamGroup.name = 'steam_plume_group';
      for (let i = 0; i < 20; i++) {
        const sMat = new THREE.MeshStandardMaterial({
          color: '#dce5f2',
          roughness: 0.96,
          metalness: 0.0,
          transparent: true,
          opacity: 0.36,
          depthWrite: false,
        });
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 1), sMat);
        puff.userData.seed = i;
        puff.position.set(
          Math.cos(i * 1.9) * 0.14,
          0.4 + (i / 20) * 3.8,
          Math.sin(i * 1.9) * 0.14
        );
        steamGroup.add(puff);
      }

      // Additive volumetric flame & embers (ignites when Intensity >= 0.82)
      const fireGroup = new THREE.Group();
      fireGroup.name = 'fire_plume_group';
      for (let i = 0; i < 16; i++) {
        const isCore = i % 3 === 0;
        const fMat = new THREE.MeshBasicMaterial({
          color: isCore ? '#ffe89c' : i % 2 === 0 ? '#ff7b1c' : '#ff3800',
          transparent: true,
          opacity: 0.82,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const tongue = new THREE.Mesh(new THREE.ConeGeometry(isCore ? 0.22 : 0.34, 0.95, 8), fMat);
        tongue.userData.seed = i;
        tongue.position.set(0, 0.55 + (i / 16) * 2.2, 0);
        fireGroup.add(tongue);
      }

      const fireLight = new THREE.PointLight('#ff6a14', 0, 18, 1.5);
      fireLight.name = 'vent_fire_light';
      fireLight.position.y = 1.4;

      fxRoot.add(steamGroup, fireGroup, fireLight);
      group.add(flange, pipe, nozzle, fxRoot);
      break;
    }

    case 'street_hazard_zone': {
      // Wet asphalt street hazard corridor + Orange Cones + Barriers + Inner/Outer Trigger Spheres + Hazard Walker
      const asphaltMat = new THREE.MeshPhysicalMaterial({
        color: '#11161f',
        roughness: 0.24,
        metalness: 0.15,
        clearcoat: 0.65,
        clearcoatRoughness: 0.18,
      });
      const road = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(24, 0.16, 16), asphaltMat), data.id, 'primary');
      road.position.y = -0.08;
      road.receiveShadow = true;
      group.add(road);

      // Sidewalk curbs + dashed lane stripes
      const curbMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.84 });
      for (const cz of [-7.4, 7.4]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(24, 0.24, 1.2), curbMat);
        curb.position.set(0, 0.08, cz);
        curb.receiveShadow = true;
        group.add(curb);
      }
      const lineMat = new THREE.MeshBasicMaterial({ color: '#fbbf24' });
      for (let lx = -10; lx <= 10; lx += 2.6) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.02, 0.14), lineMat);
        dash.position.set(lx, 0.01, 0.6);
        group.add(dash);
      }

      // Orange safety cones around the work zone
      const coneMat = new THREE.MeshStandardMaterial({ color: '#ff5514', roughness: 0.42, metalness: 0.05 });
      const stripeMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
      const coneCoords: Array<[number, number]> = [
        [-3.6, -2.5],
        [-1.8, -3.2],
        [1.9, -3.2],
        [3.6, -2.4],
        [-3.8, 2.8],
        [3.8, 2.8],
      ];
      coneCoords.forEach(([cx, cz]) => {
        const cBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.46), coneMat);
        cBase.position.set(cx, 0.03, cz);
        const cBody = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.64, 12), coneMat);
        cBody.position.set(cx, 0.35, cz);
        cBody.castShadow = true;
        const cBand = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.125, 0.12, 12), stripeMat);
        cBand.position.set(cx, 0.42, cz);
        group.add(cBase, cBody, cBand);
      });

      // Striped hazard barriers
      const barrierMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 });
      for (const bx of [-4.4, 4.4]) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 2.2), barrierMat);
        plank.position.set(bx, 0.68, -0.4);
        plank.castShadow = true;
        const legA = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.85, 0.1), curbMat);
        legA.position.set(bx, 0.42, -1.2);
        const legB = legA.clone();
        legB.position.z = 0.4;
        group.add(plank, legA, legB);
      }

      // OuterSphere (R=6.2) and InnerSphere (R=2.8) collision trigger boundaries (Images 19-22)
      const outerRing = new THREE.Mesh(
        new THREE.RingGeometry(6.14, 6.26, 64),
        new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.62, side: THREE.DoubleSide })
      );
      outerRing.name = 'outer_trigger_ring';
      outerRing.rotation.x = -Math.PI / 2;
      outerRing.position.set(0, 0.03, -0.8);

      const outerDome = new THREE.Mesh(
        new THREE.SphereGeometry(6.2, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshBasicMaterial({
          color: '#38bdf8',
          wireframe: true,
          transparent: true,
          opacity: 0.12,
        })
      );
      outerDome.name = 'outer_trigger_dome';
      outerDome.position.set(0, 0, -0.8);

      const innerRing = new THREE.Mesh(
        new THREE.RingGeometry(2.74, 2.86, 64),
        new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.78, side: THREE.DoubleSide })
      );
      innerRing.name = 'inner_trigger_ring';
      innerRing.rotation.x = -Math.PI / 2;
      innerRing.position.set(0, 0.04, -0.8);

      // Controllable Hazard Scout Walker mannequin (BP_ProximityControl actor)
      const walker = new THREE.Group();
      walker.name = 'hazard_walker';
      walker.position.set(0, 0, 5.4);
      const vestMat = new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.45, metalness: 0.18 });
      const suitMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65 });
      const visorMat = new THREE.MeshStandardMaterial({
        color: '#22d3ee',
        emissive: '#38bdf8',
        emissiveIntensity: 1.5,
      });
      const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.56, 6, 10), suitMat);
      legL.position.set(-0.14, 0.42, 0);
      const legR = legL.clone();
      legR.position.x = 0.14;
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.56, 8, 12), vestMat);
      torso.position.set(0, 1.15, 0);
      torso.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), suitMat);
      head.position.set(0, 1.66, 0);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.08), visorMat);
      visor.position.set(0, 1.67, -0.13);
      walker.add(legL, legR, torso, head, visor);

      group.add(outerRing, outerDome, innerRing, walker);
      break;
    }

    default:
      break;
  }

  group.userData.buildTagSig = data.tags.join('|');
  applyTransformToGroup(group, data);
  group.visible = data.visible;
  return group;
}

export function applyTransformToGroup(group: THREE.Group, data: SceneObjectData) {
  group.position.set(data.position.x, data.position.y, data.position.z);
  group.rotation.set(
    THREE.MathUtils.degToRad(data.rotation.x),
    THREE.MathUtils.degToRad(data.rotation.y),
    THREE.MathUtils.degToRad(data.rotation.z)
  );
  group.scale.set(data.scale.x, data.scale.y, data.scale.z);
}

export function buildHangarEnclosure(deckMaps?: DeckPbrMaps): THREE.Group {
  const g = new THREE.Group();
  g.name = 'AetherHangarEnclosure';

  // Reflective brushed steel floor apron blending cleanly with planar mirror underneath
  const floorMat = new THREE.MeshPhysicalMaterial({
    color: '#0e1626',
    map: deckMaps?.albedoMap ?? null,
    normalMap: deckMaps?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: deckMaps?.roughnessMap ?? null,
    roughness: 0.32,
    metalness: 0.86,
    clearcoat: 0.4,
    clearcoatRoughness: 0.2,
    transparent: true,
    opacity: 0.82,
    envMapIntensity: 1.35,
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(76, 64), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.37;
  floor.receiveShadow = true;
  g.add(floor);

  // Concentric deck safety rings
  const ringMat = new THREE.MeshBasicMaterial({ color: '#0ea5e9', transparent: true, opacity: 0.42 });
  const rInner = new THREE.Mesh(new THREE.RingGeometry(13.2, 13.42, 64), ringMat);
  rInner.rotation.x = -Math.PI / 2;
  rInner.position.y = -0.35;
  g.add(rInner);

  const rMid = new THREE.Mesh(
    new THREE.RingGeometry(17.8, 17.92, 64),
    new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.2 })
  );
  rMid.rotation.x = -Math.PI / 2;
  rMid.position.y = -0.35;
  g.add(rMid);

  const rOuter = new THREE.Mesh(
    new THREE.RingGeometry(21.4, 21.62, 64),
    new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.22 })
  );
  rOuter.rotation.x = -Math.PI / 2;
  rOuter.position.y = -0.35;
  g.add(rOuter);

  // Distant curved containment ribs + upper gantry truss ring for cinematic depth
  const ribMat = new THREE.MeshStandardMaterial({ color: '#101827', roughness: 0.46, metalness: 0.88 });
  const accentMat = new THREE.MeshBasicMaterial({ color: '#22d3ee' });
  const warmAccentMat = new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.72 });
  const ribCount = 12;
  const radius = 29;
  for (let i = 0; i < ribCount; i++) {
    const a = (i / ribCount) * Math.PI * 2;
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.45, 24, 2.3), ribMat);
    pillar.position.set(Math.cos(a) * radius, 11.4, Math.sin(a) * radius);
    pillar.rotation.y = -a + Math.PI / 2;
    g.add(pillar);

    // Lower collar brace
    const brace = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.9, 2.8), ribMat);
    brace.position.set(Math.cos(a) * (radius - 0.35), 0.1, Math.sin(a) * (radius - 0.35));
    brace.rotation.y = -a + Math.PI / 2;
    g.add(brace);

    const lightBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 13, 0.14), i % 3 === 0 ? warmAccentMat : accentMat);
    lightBar.position.set(Math.cos(a) * (radius - 1.16), 8.2, Math.sin(a) * (radius - 1.16));
    lightBar.rotation.y = -a + Math.PI / 2;
    g.add(lightBar);

    // Slanted overhead truss rib arching toward center skylight
    const arch = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.9, 13), ribMat);
    arch.position.set(Math.cos(a) * (radius - 5.2), 21.8, Math.sin(a) * (radius - 5.2));
    arch.rotation.y = -a + Math.PI / 2;
    arch.rotation.x = 0.28;
    g.add(arch);
  }

  // Elevated containment catwalk ring & glowing skylight halo
  const catwalk = new THREE.Mesh(new THREE.TorusGeometry(radius - 1.5, 0.65, 8, 64), ribMat);
  catwalk.rotation.x = Math.PI / 2;
  catwalk.position.y = 14.5;
  g.add(catwalk);

  const upperHalo = new THREE.Mesh(
    new THREE.TorusGeometry(14.5, 0.14, 8, 64),
    new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.55 })
  );
  upperHalo.rotation.x = Math.PI / 2;
  upperHalo.position.y = 22.4;
  g.add(upperHalo);

  // Subtle volumetric light shaft cones (additive atmospheric god rays)
  const shaftMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.045,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const shaftCenter = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 8.2, 22, 24, 1, true), shaftMat);
  shaftCenter.position.set(0, 11.2, -2.0);
  g.add(shaftCenter);

  const warmShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(2.0, 5.4, 19, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#ff9040',
      transparent: true,
      opacity: 0.032,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  warmShaft.position.set(0, 9.2, -2.2);
  g.add(warmShaft);

  return g;
}

export function buildAtmosphereMotes(
  color: string,
  count: number,
  spread: number,
  height: number
): THREE.Points {
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = (hash2(i, 7, 301) - 0.5) * spread;
    arr[i * 3 + 1] = 0.6 + hash2(i, 13, 301) * height;
    arr[i * 3 + 2] = (hash2(i, 19, 301) - 0.5) * spread;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const mat = new THREE.PointsMaterial({
    color,
    size: 0.16,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.name = 'aether_atmosphere_motes';
  return pts;
}

/**
 * Builds a single multi-tiered scalloped conifer canopy BufferGeometry with baked
 * per-vertex vertical ambient occlusion (deep shaded underside, sunlit upper tips).
 */
function buildTieredConiferGeometry(frostTop = false): THREE.BufferGeometry {
  const tiers = [
    { r: 1.48, h: 1.65, y: 1.85, rot: 0.1 },
    { r: 1.24, h: 1.55, y: 2.75, rot: 0.72 },
    { r: 1.0, h: 1.45, y: 3.55, rot: 1.34 },
    { r: 0.74, h: 1.32, y: 4.3, rot: 2.1 },
    { r: 0.45, h: 1.15, y: 5.02, rot: 2.85 },
  ];
  const positions: number[] = [];
  const colors: number[] = [];
  const darkBase = new THREE.Color('#0c2116');
  const midNeedle = new THREE.Color('#1d4429');
  const tipLight = new THREE.Color(frostTop ? '#c8dae8' : '#326338');
  const tmp = new THREE.Color();

  tiers.forEach((tier, tIdx) => {
    const segs = 10;
    const raw = new THREE.ConeGeometry(tier.r, tier.h, segs, 2);
    const p = raw.attributes.position as THREE.BufferAttribute;
    // Organic scalloped bough droop + radial asymmetry
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i);
      let y = p.getY(i);
      let z = p.getZ(i);
      const r = Math.hypot(x, z);
      const angle = Math.atan2(z, x);
      const scallop = 0.84 + 0.24 * Math.sin(angle * 5.0 + tier.rot);
      const droop = r / Math.max(0.01, tier.r);
      x *= scallop;
      z *= scallop;
      y -= droop * droop * 0.26 * (1 - (y + tier.h * 0.5) / tier.h);
      p.setXYZ(i, x, y + tier.y, z);
    }
    const nonIdx = raw.toNonIndexed();
    const np = nonIdx.attributes.position as THREE.BufferAttribute;
    const tierHeightBoost = tIdx / (tiers.length - 1);
    for (let i = 0; i < np.count; i++) {
      const vy = np.getY(i);
      const localT = Math.min(1, Math.max(0, (vy - (tier.y - tier.h * 0.55)) / tier.h));
      positions.push(np.getX(i), vy, np.getZ(i));
      const ao = 0.45 + 0.55 * localT;
      if (frostTop && tierHeightBoost > 0.55 && localT > 0.58) {
        tmp.copy(midNeedle).lerp(tipLight, Math.min(1, (localT - 0.5) * 1.8));
      } else {
        tmp.copy(darkBase).lerp(midNeedle, localT * 0.85 + tierHeightBoost * 0.25).multiplyScalar(ao + 0.16);
      }
      colors.push(tmp.r, tmp.g, tmp.b);
    }
    raw.dispose();
    nonIdx.dispose();
  });

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  merged.computeVertexNormals();
  return merged;
}

function buildBoulderGeometry(): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(0.95, 1);
  const p = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const n = 0.78 + 0.32 * hash2(Math.round(x * 13), Math.round(z * 17 + y * 11), 77);
    p.setXYZ(i, x * n, y * n * 0.68, z * n);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildGrassTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const blades = 5;
  for (let b = 0; b < blades; b++) {
    const ang = (b / blades) * Math.PI * 2 + 0.3;
    const tilt = 0.18 + (b % 2) * 0.14;
    const cx = Math.cos(ang) * 0.14;
    const cz = Math.sin(ang) * 0.14;
    const wx = -Math.sin(ang) * 0.09;
    const wz = Math.cos(ang) * 0.09;
    const h = 0.55 + (b % 3) * 0.16;
    const tx = cx + Math.cos(ang) * tilt;
    const tz = cz + Math.sin(ang) * tilt;
    positions.push(
      cx - wx, 0, cz - wz,
      cx + wx, 0, cz + wz,
      tx, h, tz
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates AAA procedural FBM terrain with tiled normal/roughness PBR maps,
 * baked height/slope ambient occlusion, animated Fresnel water, multi-tiered
 * scalloped conifer forest, frosted high-altitude pines, boulders & grass tufts.
 */
export function buildProceduralTerrain(
  config: TerrainConfig,
  isSoftwareGl: boolean,
  lightingPreset: LightingPreset = 'alpine',
  sunDir: THREE.Vector3 = new THREE.Vector3(0.55, 0.45, -0.7),
  maxAnisotropy: number = 4
): THREE.Group {
  const root = new THREE.Group();
  root.name = 'AetherProceduralTerrain';

  const geo = new THREE.PlaneGeometry(config.size, config.size, config.segments, config.segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const heights = new Float32Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    heights[i] = sampleTerrainHeight(x, z, config);
  }

  // Hydraulic erosion smoothing passes
  const stride = config.segments + 1;
  for (let pass = 0; pass < config.erosionPasses; pass++) {
    const copy = new Float32Array(heights);
    for (let z = 1; z < stride - 1; z++) {
      for (let x = 1; x < stride - 1; x++) {
        const idx = z * stride + x;
        const avg = (copy[idx - 1] + copy[idx + 1] + copy[idx - stride] + copy[idx + stride]) * 0.25;
        heights[idx] = copy[idx] * 0.62 + avg * 0.38;
      }
    }
  }

  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, heights[i]);
  }
  geo.computeVertexNormals();

  // Rich saturated biome palette + concavity AO baking
  const normals = geo.attributes.normal as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cWaterBed = new THREE.Color('#18242b');
  const cWetShore = new THREE.Color('#2d2e29');
  const cGrassLow =
    config.biome === 'canyon'
      ? new THREE.Color('#8f4c2f')
      : config.biome === 'tundra'
        ? new THREE.Color('#5a6d73')
        : new THREE.Color('#274423');
  const cGrassHigh =
    config.biome === 'canyon'
      ? new THREE.Color('#a6633c')
      : config.biome === 'tundra'
        ? new THREE.Color('#74878f')
        : new THREE.Color('#3b5629');
  const cRockDark =
    config.biome === 'canyon'
      ? new THREE.Color('#542d20')
      : new THREE.Color('#2e333c');
  const cRockLight =
    config.biome === 'canyon'
      ? new THREE.Color('#875037')
      : new THREE.Color('#515864');
  const cSnow =
    config.biome === 'canyon'
      ? new THREE.Color('#c89c78')
      : new THREE.Color('#d2e0ee');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const h = heights[i];
    const slope = 1 - Math.abs(normals.getY(i));
    const ix = i % stride;
    const iz = Math.floor(i / stride);

    // Local cavity / ridge ambient occlusion approximation
    let neighborAvg = h;
    if (ix > 0 && ix < stride - 1 && iz > 0 && iz < stride - 1) {
      neighborAvg = (heights[i - 1] + heights[i + 1] + heights[i - stride] + heights[i + stride]) * 0.25;
    }
    const cavityAo = Math.min(1.08, Math.max(0.68, 1.0 + (h - neighborAvg) * 0.35));

    // Macro noise patch variation to eliminate uniform bands
    const macro = valueNoise(pos.getX(i) * 0.08, pos.getZ(i) * 0.08, config.seed + 53);

    if (h < config.waterLevel - 0.15) {
      tmp.copy(cWaterBed);
    } else if (h < config.waterLevel + 0.55) {
      const st = Math.max(0, (h - (config.waterLevel - 0.15)) / 0.7);
      tmp.copy(cWetShore).lerp(cGrassLow, st * 0.65);
    } else if (h >= config.snowLine && slope < 0.44) {
      const snowBlend = Math.min(1, (h - config.snowLine) / 2.2);
      tmp.copy(cRockLight).lerp(cSnow, snowBlend * (1 - slope * 0.9));
    } else if (slope > config.rockSlope * 0.46) {
      const rt = Math.min(1, (slope - config.rockSlope * 0.46) / 0.28);
      tmp.copy(cRockLight).lerp(cRockDark, rt * 0.68 + (1 - macro) * 0.22);
    } else {
      const elevT = Math.min(1, Math.max(0, (h - config.waterLevel) / Math.max(1, config.snowLine - config.waterLevel)));
      tmp.copy(cGrassLow).lerp(cGrassHigh, macro * 0.7 + elevT * 0.3);
      tmp.lerp(cRockDark, elevT * 0.32 + slope * 0.55);
    }

    tmp.multiplyScalar(cavityAo);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const detail = createTerrainDetailTextures(maxAnisotropy);
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: detail.albedoMap,
    normalMap: detail.normalMap,
    normalScale: new THREE.Vector2(0.82, 0.82),
    roughnessMap: detail.roughnessMap,
    roughness: 0.88,
    metalness: 0.03,
    flatShading: false,
  });
  enhanceTerrainPbrMaterial(terrainMat, config.waterLevel, config.snowLine);

  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = !isSoftwareGl;
  terrainMesh.name = 'terrain_surface';
  root.add(terrainMesh);

  // Animated Depth-Aware Fresnel Water Plane (uses exact smoothed terrain height for UE5 shoreline foam)
  const waterGeo = new THREE.PlaneGeometry(config.size * 0.99, config.size * 0.99, 64, 64);
  waterGeo.rotateX(-Math.PI / 2);
  const wPos = waterGeo.attributes.position as THREE.BufferAttribute;
  const depths = new Float32Array(wPos.count);
  const halfSize = config.size * 0.5;
  for (let i = 0; i < wPos.count; i++) {
    const wx = wPos.getX(i);
    const wz = wPos.getZ(i);
    const u = Math.min(config.segments, Math.max(0, ((wx + halfSize) / config.size) * config.segments));
    const v = Math.min(config.segments, Math.max(0, ((wz + halfSize) / config.size) * config.segments));
    const x0 = Math.floor(u);
    const z0 = Math.floor(v);
    const x1 = Math.min(config.segments, x0 + 1);
    const z1 = Math.min(config.segments, z0 + 1);
    const fx = u - x0;
    const fz = v - z0;
    const h00 = heights[z0 * stride + x0];
    const h10 = heights[z0 * stride + x1];
    const h01 = heights[z1 * stride + x0];
    const h11 = heights[z1 * stride + x1];
    const terrH = (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
    depths[i] = config.waterLevel - terrH;
  }
  waterGeo.setAttribute('aWaterDepth', new THREE.BufferAttribute(depths, 1));
  const waterMat = createCinematicWaterMaterial(config.biome, lightingPreset, sunDir, 0.0046);
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.y = config.waterLevel;
  water.name = 'terrain_water';
  water.userData.isWaterShader = true;
  root.add(water);

  // Multi-tiered conifer forest + snow-frosted high-altitude pines
  if (config.treeDensity > 0 && config.biome !== 'canyon') {
    const trees: Array<{ x: number; y: number; z: number; s: number; rot: number; frosted: boolean }> = [];
    const targetCount = Math.min(260, Math.round(config.treeDensity * 1.35));
    const maxAttempts = targetCount * 8;
    for (let i = 0; i < maxAttempts && trees.length < targetCount; i++) {
      const rx = (hash2(i, 1, config.seed + 91) - 0.5) * config.size * 0.82;
      const rz = (hash2(i, 2, config.seed + 91) - 0.5) * config.size * 0.82;
      // Keep tiny hero clearing around origin so the hero object stays framed cleanly
      if (Math.hypot(rx, rz - 4) < 7.2) continue;
      const h = sampleTerrainHeight(rx, rz, config);
      if (h > config.waterLevel + 0.65 && h < config.snowLine + 0.8) {
        const s = 0.72 + hash2(i, 3, config.seed) * 0.78;
        const rot = hash2(i, 4, config.seed) * Math.PI * 2;
        trees.push({ x: rx, y: h - 0.22, z: rz, s, rot, frosted: h > config.snowLine - 1.9 });
      }
    }

    const normalTrees = trees.filter((t) => !t.frosted);
    const frostedTrees = trees.filter((t) => t.frosted);
    const trunkGeo = new THREE.CylinderGeometry(0.11, 0.24, 2.0, 6);
    trunkGeo.translate(0, 1.0, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#2b1d14', roughness: 0.96, metalness: 0 });
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();

    if (trees.length > 0) {
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
      trees.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.setScalar(p.s);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
      });
      trunks.instanceMatrix.needsUpdate = true;
      trunks.computeBoundingSphere();
      trunks.castShadow = !isSoftwareGl;
      trunks.receiveShadow = true;
      root.add(trunks);
    }

    const addCrownSet = (subset: typeof trees, frosted: boolean) => {
      if (subset.length === 0) return;
      const crownGeo = buildTieredConiferGeometry(frosted);
      const crownMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        color: '#ffffff',
        roughness: 0.88,
        metalness: 0.02,
      });
      const mesh = new THREE.InstancedMesh(crownGeo, crownMat, subset.length);
      subset.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.setScalar(p.s);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        const lum = 0.78 + hash2(i, 9, config.seed) * 0.34;
        const warm = (hash2(i, 13, config.seed) - 0.5) * 0.08;
        tint.setRGB(Math.min(1, lum * (1 + warm)), Math.min(1, lum * 1.02), Math.min(1, lum * (1 - warm * 0.5)));
        mesh.setColorAt(i, tint);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = true;
      root.add(mesh);
    };

    addCrownSet(normalTrees, false);
    addCrownSet(frostedTrees, true);
  }

  // Instanced Shoreline & Ridge Boulders
  const rockPositions: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }> = [];
  for (let i = 0; i < 64; i++) {
    const rx = (hash2(i, 21, config.seed + 19) - 0.5) * config.size * 0.76;
    const rz = (hash2(i, 22, config.seed + 19) - 0.5) * config.size * 0.76;
    const h = sampleTerrainHeight(rx, rz, config);
    if (h > config.waterLevel - 0.3 && h < config.snowLine + 2.5) {
      const s = 0.45 + hash2(i, 23, config.seed) * 1.35;
      rockPositions.push({
        x: rx,
        y: h - s * 0.25,
        z: rz,
        sx: s * (0.9 + hash2(i, 24, config.seed) * 0.45),
        sy: s * (0.55 + hash2(i, 25, config.seed) * 0.35),
        sz: s * (0.85 + hash2(i, 26, config.seed) * 0.45),
        ry: hash2(i, 27, config.seed) * Math.PI * 2,
      });
    }
  }
  if (rockPositions.length > 0) {
    const rockGeo = buildBoulderGeometry();
    const rockMat = new THREE.MeshStandardMaterial({
      color: config.biome === 'canyon' ? '#703d29' : '#3e4652',
      roughness: 0.88,
      metalness: 0.08,
    });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockPositions.length);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    rockPositions.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.ry, 0);
      dummy.scale.set(p.sx, p.sy, p.sz);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
      const shade = 0.72 + hash2(i, 31, config.seed) * 0.4;
      tint.setRGB(shade, shade * 1.01, shade * 1.04);
      rocks.setColorAt(i, tint);
    });
    rocks.instanceMatrix.needsUpdate = true;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    rocks.computeBoundingSphere();
    rocks.castShadow = !isSoftwareGl;
    rocks.receiveShadow = true;
    root.add(rocks);
  }

  // Instanced Meadow Grass Tufts for foreground detail richness
  if (config.biome !== 'canyon' && config.biome !== 'tundra') {
    const grassCount = isSoftwareGl ? 140 : 320;
    const gPos: Array<{ x: number; y: number; z: number; s: number; ry: number }> = [];
    for (let i = 0; i < grassCount * 4 && gPos.length < grassCount; i++) {
      const rx = (hash2(i, 41, config.seed + 37) - 0.5) * config.size * 0.58;
      const rz = (hash2(i, 42, config.seed + 37) - 0.5) * config.size * 0.58;
      const h = sampleTerrainHeight(rx, rz, config);
      if (h > config.waterLevel + 0.55 && h < config.snowLine - 2.2) {
        gPos.push({
          x: rx,
          y: h - 0.05,
          z: rz,
          s: 0.75 + hash2(i, 43, config.seed) * 0.9,
          ry: hash2(i, 44, config.seed) * Math.PI * 2,
        });
      }
    }
    if (gPos.length > 0) {
      const tuftGeo = buildGrassTuftGeometry();
      const tuftMat = new THREE.MeshStandardMaterial({
        color: '#345e2b',
        roughness: 0.9,
        metalness: 0,
        side: THREE.DoubleSide,
      });
      const grass = new THREE.InstancedMesh(tuftGeo, tuftMat, gPos.length);
      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      gPos.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.ry, 0);
        dummy.scale.setScalar(p.s);
        dummy.updateMatrix();
        grass.setMatrixAt(i, dummy.matrix);
        tint.setHSL(0.27 + (hash2(i, 47, config.seed) - 0.5) * 0.05, 0.42, 0.24 + hash2(i, 49, config.seed) * 0.14);
        grass.setColorAt(i, tint);
      });
      grass.instanceMatrix.needsUpdate = true;
      if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
      grass.computeBoundingSphere();
      root.add(grass);
    }
  }

  // Far-horizon layered mountain silhouette ring fading smoothly into horizon fog
  const ringSegs = 96;
  const innerR = config.size * 0.56;
  const outerR = config.size * 1.15;
  const ringGeo = new THREE.RingGeometry(innerR, outerR, ringSegs, 3);
  ringGeo.rotateX(-Math.PI / 2);
  const rPos = ringGeo.attributes.position as THREE.BufferAttribute;
  const rCols = new Float32Array(rPos.count * 3);
  const mtnRock = new THREE.Color(config.biome === 'canyon' ? '#633728' : '#3a4659');
  const mtnPeak = new THREE.Color(config.biome === 'canyon' ? '#bd8f6a' : '#dce8f5');
  const mtnTmp = new THREE.Color();
  for (let i = 0; i < rPos.count; i++) {
    const x = rPos.getX(i);
    const z = rPos.getZ(i);
    const rad = Math.hypot(x, z);
    const t = Math.min(1, Math.max(0, (rad - innerR) / (outerR - innerR)));
    const ang = Math.atan2(z, x);
    const ridgeNoise =
      Math.abs(Math.sin(ang * 7.0 + config.seed * 0.3)) * 0.55 +
      Math.abs(Math.cos(ang * 13.0 - config.seed * 0.7)) * 0.3 +
      valueNoise(x * 0.035, z * 0.035, config.seed + 141) * 0.45;
    const envelope = Math.sin(t * Math.PI);
    const peakY = envelope * (config.amplitude * 1.45 * ridgeNoise + 6.0) - 2.2;
    rPos.setY(i, peakY);
    const snowMix = Math.min(1, Math.max(0, (peakY - config.snowLine * 1.15) / 8.0));
    mtnTmp.copy(mtnRock).lerp(mtnPeak, snowMix);
    rCols[i * 3] = mtnTmp.r;
    rCols[i * 3 + 1] = mtnTmp.g;
    rCols[i * 3 + 2] = mtnTmp.b;
  }
  ringGeo.setAttribute('color', new THREE.BufferAttribute(rCols, 3));
  ringGeo.computeVertexNormals();
  const horizonMesh = new THREE.Mesh(
    ringGeo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );
  horizonMesh.name = 'horizon_mountain_ring';
  root.add(horizonMesh);

  return root;
}
