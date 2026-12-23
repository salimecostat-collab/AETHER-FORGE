import * as THREE from 'three';
import type { AtmosphereOverride, LightingPreset } from '../types/engine';

export interface SkyPalette {
  zenith: string;
  horizon: string;
  ground: string;
  sunColor: string;
  cloudLit: string;
  cloudShadow: string;
  cloudAmount: number;
  starIntensity: number;
  sunIntensity: number;
}

export const SKY_PALETTES: Record<LightingPreset, SkyPalette> = {
  alpine: {
    zenith: '#123e75',
    horizon: '#94c5e8',
    ground: '#223326',
    sunColor: '#ffe9c2',
    cloudLit: '#fffaf0',
    cloudShadow: '#587494',
    cloudAmount: 0.5,
    starIntensity: 0.0,
    sunIntensity: 1.55,
  },
  dusk: {
    zenith: '#161736',
    horizon: '#ec7c45',
    ground: '#1a121d',
    sunColor: '#ffb05e',
    cloudLit: '#ffc996',
    cloudShadow: '#3e2c4e',
    cloudAmount: 0.58,
    starIntensity: 0.28,
    sunIntensity: 1.95,
  },
  reactor: {
    zenith: '#050a16',
    horizon: '#0e2038',
    ground: '#0a1220',
    sunColor: '#38bdf8',
    cloudLit: '#172e4c',
    cloudShadow: '#070f1c',
    cloudAmount: 0.16,
    starIntensity: 0.35,
    sunIntensity: 0.38,
  },
  studio: {
    zenith: '#171f2e',
    horizon: '#33425c',
    ground: '#111620',
    sunColor: '#f8fafc',
    cloudLit: '#cbd5e1',
    cloudShadow: '#1e293b',
    cloudAmount: 0.0,
    starIntensity: 0.0,
    sunIntensity: 0.5,
  },
  night: {
    zenith: '#02050d',
    horizon: '#0b1d3a',
    ground: '#03060c',
    sunColor: '#a8cdfa',
    cloudLit: '#1c3252',
    cloudShadow: '#050a14',
    cloudAmount: 0.4,
    starIntensity: 1.0,
    sunIntensity: 0.9,
  },
};

const SKY_VERT = /* glsl */ `
varying vec3 vWorldDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSunColor;
uniform vec3 uCloudLit;
uniform vec3 uCloudShadow;
uniform vec3 uSunDir;
uniform float uTime;
uniform float uCloudAmount;
uniform float uStarIntensity;
uniform float uSunIntensity;

varying vec3 vWorldDir;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbmClouds(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise2(p);
    p = rot * p * 2.08 + vec2(7.3, -4.1);
    a *= 0.5;
  }
  return v;
}

float starField(vec3 dir) {
  vec3 p = dir * 185.0;
  vec3 id = floor(p);
  vec3 f = fract(p) - 0.5;
  float h = hash21(id.xy + id.z * 37.1);
  if (h < 0.992) return 0.0;
  float d = length(f);
  float twinkle = 0.65 + 0.35 * sin(uTime * 1.8 + h * 62.8);
  return smoothstep(0.28, 0.02, d) * twinkle;
}

void main() {
  vec3 dir = normalize(vWorldDir);
  vec3 sunDir = normalize(uSunDir);
  float h = dir.y;

  // Rayleigh vertical scattering curve
  float upT = pow(clamp(h, 0.0, 1.0), 0.5);
  vec3 sky = mix(uHorizon, uZenith, upT);

  // Subtle horizon atmospheric scatter glow band + azimuth sun blush
  float sunCos = max(dot(dir, sunDir), 0.0);
  float horizonBand = exp(-abs(h) * 6.2);
  float azScatter = pow(sunCos, 3.0) * exp(-abs(h) * 4.5);
  sky = mix(sky, uSunColor * 0.72 + uHorizon * 0.42, horizonBand * 0.32);
  sky += uSunColor * azScatter * 0.24 * uSunIntensity;

  // Below horizon grounding bounce
  if (h < 0.0) {
    float gT = pow(clamp(-h, 0.0, 1.0), 0.45);
    sky = mix(uHorizon * 0.62, uGround, gT);
  }

  // Mie forward scattering sun corona + crisp solar disc
  float mieGlow = pow(sunCos, 7.0) * 0.24 + pow(sunCos, 54.0) * 0.45;
  float sunDisc = smoothstep(0.9986, 0.9996, sunCos) * 2.5;
  sky += uSunColor * (mieGlow + sunDisc) * uSunIntensity * smoothstep(-0.1, 0.06, h);

  // Dual-layer clouds: high-altitude cirrus wisps + lower self-shadowed cumulus deck
  if (h > 0.01 && uCloudAmount > 0.01) {
    // High cirrus streak layer
    vec2 cirrusUv = dir.xz / (h + 0.35) * vec2(0.8, 2.2) + vec2(uTime * 0.005, 0.0);
    float cirrus = smoothstep(0.56, 0.88, fbmClouds(cirrusUv * 1.4));
    sky = mix(sky, mix(uCloudShadow, uCloudLit, 0.78), cirrus * 0.28 * smoothstep(0.02, 0.28, h));

    // Primary volumetric cumulus layer (scales cleanly to full overcast deck above 0.75)
    vec2 cloudUv = dir.xz / (h + 0.19) * 1.35 + vec2(uTime * 0.012, uTime * 0.006);
    float n = fbmClouds(cloudUv);
    float detail = fbmClouds(cloudUv * 2.6 - vec2(uTime * 0.008, 0.0));
    float lowThresh = max(0.06, 0.56 - uCloudAmount * 0.52);
    float density = smoothstep(lowThresh, 0.88 - min(0.24, uCloudAmount * 0.2), n * 0.78 + detail * 0.28);

    // Self-shadowing along sun vector
    vec2 sunStep = sunDir.xz / max(0.25, sunDir.y + 0.25) * 0.16;
    float nLit = fbmClouds(cloudUv + sunStep);
    float shade = clamp(1.0 - (nLit - n) * 2.5, 0.15, 1.0);
    float silverLining = pow(sunCos, 10.0) * (1.0 - density * 0.55) * 0.72;

    vec3 cCol = mix(uCloudShadow, uCloudLit, shade);
    cCol += uSunColor * silverLining * uSunIntensity * 0.46;

    float fadeHorizon = smoothstep(0.01, 0.20, h);
    float cloudOpacity = clamp(0.86 + max(0.0, uCloudAmount - 0.65) * 0.45, 0.0, 0.98);
    sky = mix(sky, cCol, density * fadeHorizon * cloudOpacity);
  }

  // Stars at dusk / night / reactor
  if (h > 0.02 && uStarIntensity > 0.01) {
    sky += vec3(0.84, 0.91, 1.0) * starField(dir) * uStarIntensity * smoothstep(0.02, 0.35, h);
  }

  gl_FragColor = vec4(sky, 1.0);
}
`;

export function createAtmosphericSkyDome(
  preset: LightingPreset,
  sunDir: THREE.Vector3
): THREE.ShaderMaterial {
  const pal = SKY_PALETTES[preset];
  return new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color(pal.zenith) },
      uHorizon: { value: new THREE.Color(pal.horizon) },
      uGround: { value: new THREE.Color(pal.ground) },
      uSunColor: { value: new THREE.Color(pal.sunColor) },
      uCloudLit: { value: new THREE.Color(pal.cloudLit) },
      uCloudShadow: { value: new THREE.Color(pal.cloudShadow) },
      uSunDir: { value: sunDir.clone().normalize() },
      uTime: { value: 0 },
      uCloudAmount: { value: pal.cloudAmount },
      uStarIntensity: { value: pal.starIntensity },
      uSunIntensity: { value: pal.sunIntensity },
    },
  });
}

export function updateSkyDomePalette(
  mat: THREE.ShaderMaterial,
  preset: LightingPreset,
  sunDir: THREE.Vector3,
  override?: AtmosphereOverride | null
) {
  const pal = SKY_PALETTES[preset];
  mat.uniforms.uZenith.value.set(override?.skyZenith ?? pal.zenith);
  mat.uniforms.uHorizon.value.set(override?.skyHorizon ?? pal.horizon);
  mat.uniforms.uGround.value.set(override?.groundColor ?? pal.ground);
  mat.uniforms.uSunColor.value.set(override?.sunColor ?? pal.sunColor);
  mat.uniforms.uCloudLit.value.set(override?.cloudLit ?? pal.cloudLit);
  mat.uniforms.uCloudShadow.value.set(override?.cloudShadow ?? pal.cloudShadow);
  mat.uniforms.uSunDir.value.copy(sunDir).normalize();
  mat.uniforms.uCloudAmount.value = override?.cloudAmount ?? pal.cloudAmount;
  mat.uniforms.uStarIntensity.value = override?.starIntensity ?? pal.starIntensity;
  mat.uniforms.uSunIntensity.value = override?.sunIntensity ?? pal.sunIntensity;
}

const WATER_VERT = /* glsl */ `
uniform float uTime;
uniform float uWaveScale;
attribute float aWaterDepth;
varying vec3 vWorldPos;
varying vec2 vUv;
varying float vDepth;

void main() {
  vUv = uv;
  vDepth = aWaterDepth;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float shoreDamp = smoothstep(0.0, 1.4, max(0.0, aWaterDepth));
  float w1 = sin(wp.x * 0.42 + uTime * 1.15) * 0.042;
  float w2 = cos(wp.z * 0.56 - uTime * 0.92 + wp.x * 0.21) * 0.03;
  wp.y += (w1 + w2) * uWaveScale * shoreDamp;
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const WATER_FRAG = /* glsl */ `
uniform float uTime;
uniform float uWaveScale;
uniform vec3 uDeepColor;
uniform vec3 uShallowColor;
uniform vec3 uSkyHorizon;
uniform vec3 uSkyZenith;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform float uFogDensity;

varying vec3 vWorldPos;
varying vec2 vUv;
varying float vDepth;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float waveHeight(vec2 p) {
  float t = uTime * 0.65;
  float h = 0.0;
  h += vnoise(p * 0.45 + vec2(t * 0.85, -t * 0.42)) * 0.55;
  h += vnoise(p * 1.15 + vec2(-t * 0.62, t * 0.95)) * 0.28;
  h += vnoise(p * 2.75 + vec2(t * 1.25, t * 0.72)) * 0.14;
  return h * uWaveScale;
}

void main() {
  if (vDepth < -0.18) discard;

  vec2 p = vWorldPos.xz;
  float e = 0.22;
  float hC = waveHeight(p);
  float hX = waveHeight(p + vec2(e, 0.0));
  float hZ = waveHeight(p + vec2(0.0, e));
  vec3 N = normalize(vec3((hC - hX) * 1.35, 1.0, (hC - hZ) * 1.35));

  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);
  vec3 R = reflect(-V, N);
  vec3 H = normalize(L + V);

  // Depth-based Beer-Lambert optical absorption + subtle subsurface scatter
  float depthT = clamp(vDepth / 3.4, 0.0, 1.0);
  float causticNoise = vnoise(p * 1.85 + vec2(uTime * 0.38, -uTime * 0.28));
  float caustic = smoothstep(0.48, 0.88, causticNoise) * (1.0 - depthT) * 0.34;
  float sss = pow(max(dot(-L, V), 0.0), 3.0) * (1.0 - depthT * 0.4) * 0.22;

  // Schlick Fresnel sky reflection
  float NoV = max(dot(N, V), 0.0);
  float fresnel = 0.05 + 0.68 * pow(1.0 - NoV, 3.6);

  // Reflected sky dome gradient (kept subtle so water reads deep and wet)
  float reflUp = clamp(R.y * 1.2 + 0.12, 0.0, 1.0);
  vec3 reflCol = mix(uSkyHorizon * 0.92, uSkyZenith * 1.15, pow(reflUp, 0.7));

  vec3 baseWater = mix(uShallowColor * 1.08, uDeepColor, pow(depthT, 0.72));
  baseWater += uShallowColor * (caustic + sss);

  vec3 col = mix(baseWater, reflCol, clamp(fresnel * 0.56 + 0.08, 0.0, 0.78));

  // Calibrated specular sun sparkle (tight highlight without clipped yellow blotches)
  float NoH = max(dot(N, H), 0.0);
  float specTight = pow(NoH, 240.0) * 0.78;
  float specSoft = pow(NoH, 42.0) * 0.09;
  col += uSunColor * (specTight + specSoft);

  // Soft animated shoreline lapping foam band
  float shoreZone = 1.0 - smoothstep(0.0, 0.95, max(0.0, vDepth));
  float foamRipple = sin(vDepth * 14.0 - uTime * 2.2 + hC * 4.0) * 0.5 + 0.5;
  float foamNoise = vnoise(p * 2.4 + vec2(uTime * 0.25, -uTime * 0.22));
  float shoreFoam = shoreZone * smoothstep(0.34, 0.86, foamRipple * 0.65 + foamNoise * 0.55) * 0.72;
  float crestFoam = smoothstep(0.8, 0.98, hC / max(0.45, uWaveScale)) * 0.1;
  col = mix(col, vec3(0.86, 0.94, 0.99), clamp(shoreFoam + crestFoam, 0.0, 0.78));

  // Exponential distance fog matching scene atmosphere
  float dist = length(cameraPosition - vWorldPos);
  float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
  col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

  // Soft feathered shoreline alpha so water never cuts sharply into terrain
  float alpha = smoothstep(-0.04, 0.58, vDepth) * (0.76 + fresnel * 0.18 + depthT * 0.12);
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
}
`;

export function createCinematicWaterMaterial(
  biome: string,
  preset: LightingPreset,
  sunDir: THREE.Vector3,
  fogDensity: number
): THREE.ShaderMaterial {
  const pal = SKY_PALETTES[preset];
  const deep = biome === 'canyon' ? '#125a6e' : biome === 'tundra' ? '#124c6b' : '#105475';
  const shallow = biome === 'canyon' ? '#2c96a6' : biome === 'tundra' ? '#2b88ad' : '#2699b8';
  return new THREE.ShaderMaterial({
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uWaveScale: { value: 1.0 },
      uDeepColor: { value: new THREE.Color(deep) },
      uShallowColor: { value: new THREE.Color(shallow) },
      uSkyHorizon: { value: new THREE.Color(pal.horizon) },
      uSkyZenith: { value: new THREE.Color(pal.zenith) },
      uSunColor: { value: new THREE.Color(pal.sunColor) },
      uSunDir: { value: sunDir.clone().normalize() },
      uFogColor: { value: new THREE.Color(pal.horizon) },
      uFogDensity: { value: fogDensity },
    },
  });
}

export function createTerrainDetailTextures(maxAnisotropy: number): {
  albedoMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const hData = new Float32Array(size * size);

  const hash = (x: number, y: number) => {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  };
  const smoothNoise = (x: number, y: number, period: number) => {
    const ix = Math.floor(x) % period;
    const iy = Math.floor(y) % period;
    const ix1 = (ix + 1) % period;
    const iy1 = (iy + 1) % period;
    const fx = x - Math.floor(x);
    const fy = y - Math.floor(y);
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy);
    const b = hash(ix1, iy);
    const c = hash(ix, iy1);
    const d = hash(ix1, iy1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const n1 = smoothNoise(u * 8, v * 8, 8) * 0.45;
      const n2 = smoothNoise(u * 16, v * 16, 16) * 0.28;
      const n3 = smoothNoise(u * 32, v * 32, 32) * 0.16;
      const n4 = smoothNoise(u * 64, v * 64, 64) * 0.11;
      hData[y * size + x] = n1 + n2 + n3 + n4;
    }
  }

  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);

  const nCanvas = document.createElement('canvas');
  nCanvas.width = size;
  nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const strength = 1.75;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const h = hData[idx];
      const hL = hData[y * size + ((x - 1 + size) % size)];
      const hR = hData[y * size + ((x + 1) % size)];
      const hU = hData[((y - 1 + size) % size) * size + x];
      const hD = hData[((y + 1) % size) * size + x];

      const p = idx * 4;
      const shade = Math.round(220 + (h - 0.5) * 48);
      aImg.data[p] = Math.min(255, Math.max(175, shade));
      aImg.data[p + 1] = Math.min(255, Math.max(178, shade + 2));
      aImg.data[p + 2] = Math.min(255, Math.max(175, shade - 1));
      aImg.data[p + 3] = 255;

      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const dz = 1.0;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
      nImg.data[p] = Math.round((dx * inv * 0.5 + 0.5) * 255);
      nImg.data[p + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      nImg.data[p + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
      nImg.data[p + 3] = 255;

      const rVal = Math.round(180 + (0.5 - h) * 70);
      rImg.data[p] = rVal;
      rImg.data[p + 1] = rVal;
      rImg.data[p + 2] = rVal;
      rImg.data[p + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const setup = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(18, 18);
    t.anisotropy = Math.min(8, maxAnisotropy);
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  return {
    albedoMap: setup(aCanvas, true),
    normalMap: setup(nCanvas, false),
    roughnessMap: setup(rCanvas, false),
  };
}

/**
 * Extends MeshStandardMaterial via onBeforeCompile to add physically realistic
 * wet-shore specular glossiness near waterLevel and crisp snow micro-glint above snowLine.
 */
export function enhanceTerrainPbrMaterial(
  mat: THREE.MeshStandardMaterial,
  waterLevel: number,
  snowLine: number
) {
  mat.customProgramCacheKey = () => `aether_terrain_pbr_${waterLevel.toFixed(1)}_${snowLine.toFixed(1)}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterLevel = { value: waterLevel };
    shader.uniforms.uSnowLine = { value: snowLine };

    shader.vertexShader =
      `varying vec3 vTerrainWorld;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvec4 twPos = modelMatrix * vec4(transformed, 1.0);\nvTerrainWorld = twPos.xyz;`
      );

    shader.fragmentShader =
      `uniform float uWaterLevel;\nuniform float uSnowLine;\nvarying vec3 vTerrainWorld;\n` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float wetBand = 1.0 - smoothstep(uWaterLevel - 0.15, uWaterLevel + 0.65, vTerrainWorld.y);
           diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.56, wetBand * 0.72);
          `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           float wetGloss = 1.0 - smoothstep(uWaterLevel - 0.1, uWaterLevel + 0.68, vTerrainWorld.y);
           float snowGloss = smoothstep(uSnowLine, uSnowLine + 2.4, vTerrainWorld.y);
           roughnessFactor = mix(roughnessFactor, 0.14, wetGloss * 0.85);
           roughnessFactor = mix(roughnessFactor, 0.44, snowGloss * 0.55);
          `
        );
  };
}

export function createDeckPbrMaps(maxAnisotropy: number): {
  albedoMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const hData = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tx = x % 128;
      const ty = y % 128;
      const edge = tx < 4 || ty < 4 || tx > 123 || ty > 123;
      const chamfer = !edge && (tx < 8 || ty < 8 || tx > 119 || ty > 119);
      const streak = Math.sin(x * 0.35 + y * 0.08) * 0.04;
      hData[y * size + x] = edge ? 0.12 : chamfer ? 0.45 : 0.78 + streak;
    }
  }

  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext('2d')!;
  aCtx.fillStyle = '#141c2b';
  aCtx.fillRect(0, 0, size, size);

  for (let ty = 0; ty < 4; ty++) {
    for (let tx = 0; tx < 4; tx++) {
      aCtx.fillStyle = (tx + ty) % 2 === 0 ? '#1b2436' : '#151d2c';
      aCtx.fillRect(tx * 128 + 3, ty * 128 + 3, 122, 122);
      aCtx.strokeStyle = 'rgba(148, 178, 224, 0.14)';
      aCtx.lineWidth = 1.5;
      aCtx.strokeRect(tx * 128 + 8, ty * 128 + 8, 112, 112);
    }
  }
  aCtx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
  aCtx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 128) {
    aCtx.beginPath();
    aCtx.moveTo(i, 0);
    aCtx.lineTo(i, 512);
    aCtx.stroke();
    aCtx.beginPath();
    aCtx.moveTo(0, i);
    aCtx.lineTo(512, i);
    aCtx.stroke();
  }
  aCtx.fillStyle = 'rgba(245, 158, 11, 0.34)';
  aCtx.fillRect(10, 10, 28, 4);
  aCtx.fillRect(474, 498, 28, 4);

  const nCanvas = document.createElement('canvas');
  nCanvas.width = size;
  nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const strength = 2.4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const h = hData[idx];
      const hL = hData[y * size + ((x - 1 + size) % size)];
      const hR = hData[y * size + ((x + 1) % size)];
      const hU = hData[((y - 1 + size) % size) * size + x];
      const hD = hData[((y + 1) % size) * size + x];
      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const p = idx * 4;
      nImg.data[p] = Math.round((dx * inv * 0.5 + 0.5) * 255);
      nImg.data[p + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      nImg.data[p + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      nImg.data[p + 3] = 255;

      // Grooves rough, steel plates sleek semi-polished wet metal
      const rough = Math.round(h < 0.35 ? 210 : h < 0.6 ? 120 : 62 + (Math.sin(x * 0.25) * 0.5 + 0.5) * 32);
      rImg.data[p] = rough;
      rImg.data[p + 1] = rough;
      rImg.data[p + 2] = rough;
      rImg.data[p + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const setup = (c: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(4, 3);
    t.anisotropy = Math.min(8, maxAnisotropy);
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  return {
    albedoMap: setup(aCanvas, true),
    normalMap: setup(nCanvas, false),
    roughnessMap: setup(rCanvas, false),
  };
}

export type ColorGradePreset = 'ue5_lumen' | 'filmic' | 'teal_orange' | 'alpine_crisp' | 'noir';

export const COLOR_GRADE_PROFILES: Record<
  ColorGradePreset,
  {
    label: string;
    shadowTint: [number, number, number];
    highlightTint: [number, number, number];
    contrast: number;
    saturation: number;
  }
> = {
  ue5_lumen: {
    label: 'UE5 Lumen',
    shadowTint: [0.95, 0.99, 1.05],
    highlightTint: [1.05, 1.02, 0.96],
    contrast: 1.08,
    saturation: 1.12,
  },
  filmic: {
    label: 'Aether Filmic',
    shadowTint: [0.97, 0.99, 1.03],
    highlightTint: [1.03, 1.01, 0.97],
    contrast: 1.06,
    saturation: 1.08,
  },
  teal_orange: {
    label: 'Teal & Amber',
    shadowTint: [0.89, 1.02, 1.1],
    highlightTint: [1.1, 0.99, 0.88],
    contrast: 1.11,
    saturation: 1.14,
  },
  alpine_crisp: {
    label: 'Alpine Gold',
    shadowTint: [0.92, 0.98, 1.08],
    highlightTint: [1.06, 1.02, 0.93],
    contrast: 1.07,
    saturation: 1.16,
  },
  noir: {
    label: 'Cinema Noir',
    shadowTint: [0.94, 0.96, 1.02],
    highlightTint: [1.02, 1.0, 0.98],
    contrast: 1.22,
    saturation: 0.28,
  },
};

export const CinematicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uTime: { value: 0 },
    uChromatic: { value: 0.0014 },
    uGrain: { value: 0.012 },
    uVignette: { value: 0.32 },
    uSharpness: { value: 0.32 },
    uHalation: { value: 0.16 },
    uContrast: { value: 1.08 },
    uSaturation: { value: 1.12 },
    uShadowTint: { value: new THREE.Vector3(0.95, 0.99, 1.05) },
    uHighlightTint: { value: new THREE.Vector3(1.05, 1.02, 0.96) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uChromatic;
    uniform float uGrain;
    uniform float uVignette;
    uniform float uSharpness;
    uniform float uHalation;
    uniform float uContrast;
    uniform float uSaturation;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    varying vec2 vUv;

    float randGrain(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233)) + fract(uTime) * 43.1) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));

      // Subtle optical chromatic aberration at frame periphery
      vec2 offset = centered * uChromatic * (dist * 2.1);
      float r = texture2D(tDiffuse, clamp(vUv + offset, 0.0, 1.0)).r;
      vec4 base = texture2D(tDiffuse, vUv);
      float b = texture2D(tDiffuse, clamp(vUv - offset, 0.0, 1.0)).b;
      vec3 col = vec3(r, base.g, b);

      // Contrast Adaptive Sharpening (CAS) so metals, foliage & seams stay razor-crisp
      if (uSharpness > 0.005) {
        vec3 cN = texture2D(tDiffuse, clamp(vUv + vec2(0.0, texel.y), 0.0, 1.0)).rgb;
        vec3 cS = texture2D(tDiffuse, clamp(vUv - vec2(0.0, texel.y), 0.0, 1.0)).rgb;
        vec3 cE = texture2D(tDiffuse, clamp(vUv + vec2(texel.x, 0.0), 0.0, 1.0)).rgb;
        vec3 cW = texture2D(tDiffuse, clamp(vUv - vec2(texel.x, 0.0), 0.0, 1.0)).rgb;
        vec3 neighbors = (cN + cS + cE + cW) * 0.25;
        vec3 detail = clamp(col - neighbors, vec3(-0.08), vec3(0.08));
        col += detail * (uSharpness * 1.65);
      }

      // Subtle anamorphic highlight halation on ultra-bright emissives & glints
      if (uHalation > 0.005) {
        vec3 h1 = texture2D(tDiffuse, clamp(vUv + vec2(texel.x * 5.0, 0.0), 0.0, 1.0)).rgb;
        vec3 h2 = texture2D(tDiffuse, clamp(vUv - vec2(texel.x * 5.0, 0.0), 0.0, 1.0)).rgb;
        vec3 h3 = texture2D(tDiffuse, clamp(vUv + vec2(texel.x * 11.0, 0.0), 0.0, 1.0)).rgb;
        vec3 h4 = texture2D(tDiffuse, clamp(vUv - vec2(texel.x * 11.0, 0.0), 0.0, 1.0)).rgb;
        vec3 flare = max((h1 + h2) * 0.35 + (h3 + h4) * 0.2 - vec3(0.75), vec3(0.0));
        col += flare * uHalation;
      }

      // Split-tone lift / highlight color grading
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 tint = mix(uShadowTint, uHighlightTint, smoothstep(0.08, 0.85, luma));
      col *= tint;

      // S-curve contrast around mid-gray
      col = (col - 0.18) * uContrast + 0.18;
      col = max(col, vec3(0.0));

      // Saturation control
      float gLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(gLuma), col, uSaturation);

      // Subtle radial cinema lens vignette
      float vig = 1.0 - smoothstep(0.42, 0.92, dist) * uVignette;
      col *= vig;

      // Fine organic film grain
      if (uGrain > 0.0005) {
        col += (randGrain(vUv * 1280.0) - 0.5) * uGrain;
      }

      gl_FragColor = vec4(max(col, vec3(0.0)), base.a);
    }
  `,
};
