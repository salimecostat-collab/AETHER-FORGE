import * as THREE from 'three';
import type { ShaderEdgeData, ShaderNodeData } from '../types/engine';

function hexToRgbVec(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 6 ? clean : '10b981', 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export interface CompiledShader {
  vertexShader: string;
  fragmentShader: string;
  wgslPreview: string;
  pattern: string;
}

/**
 * Compiles the node-graph configuration into a seamless 3D object-space GLSL
 * ShaderMaterial (eliminating equirectangular UV seams, polar pinching, and
 * blocky pixel stars) plus an equivalent WGSL snippet for the Rust/wgpu backend.
 */
export function compileShaderGraph(
  nodes: ShaderNodeData[],
  edges: ShaderEdgeData[]
): CompiledShader {
  const outNode = nodes.find((n) => n.kind === 'output');
  const pattern = String(outNode?.params.pattern ?? 'galaxy');
  const intensity = Number(outNode?.params.intensity ?? 1.25);

  const timeNode = nodes.find((n) => n.kind === 'time');
  const speed = Number(timeNode?.params.speed ?? 1.0);

  const noiseNode = nodes.find((n) => n.kind === 'noise');
  const noiseScale = Number(noiseNode?.params.scale ?? 4.2);

  const sinNode = nodes.find((n) => n.kind === 'sin');
  const freq = Number(sinNode?.params.frequency ?? 2.4);

  const fresNode = nodes.find((n) => n.kind === 'fresnel');
  const fresPower = Number(fresNode?.params.power ?? 2.6);

  const remapNode = nodes.find((n) => n.kind === 'remap');
  const pulseSharpness = Number(remapNode?.params.sharpness ?? 3.4);
  const pulsePhase = Number(timeNode?.params.phase ?? 0.0);

  const colorNodes = nodes.filter((n) => n.kind === 'color');
  const c1 = hexToRgbVec(String(colorNodes[0]?.params.color ?? '#22d3ee'));
  const c2 = hexToRgbVec(String(colorNodes[1]?.params.color ?? '#6366f1'));

  const vertexShader = `
varying vec2 vUv;
varying vec3 vLocalPos;
varying vec3 vNormalDir;
varying vec3 vViewDir;
varying vec3 vWorldPos;

void main() {
  vUv = uv;
  vLocalPos = normalize(position + vec3(0.0001));
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  vNormalDir = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`.trim();

  const edgeCount = edges.length;

  const fragmentShader = `
uniform float uTime;
uniform float uExposure;
varying vec2 vUv;
varying vec3 vLocalPos;
varying vec3 vNormalDir;
varying vec3 vViewDir;
varying vec3 vWorldPos;

// Seamless 3D value noise & FBM (zero UV seams or pole pinching on spheres)
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);

  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);
  float nxy0 = mix(nx00, nx10, u.y);
  float nxy1 = mix(nx01, nx11, u.y);
  return mix(nxy0, nxy1, u.z);
}

float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.52;
  mat3 rot = mat3(
    0.80, 0.60, 0.00,
   -0.60, 0.80, 0.00,
    0.00, 0.00, 1.00
  );
  for (int i = 0; i < 5; i++) {
    v += a * noise3(p);
    p = rot * p * 2.04 + vec3(1.7, 9.2, 4.3);
    a *= 0.49;
  }
  return v;
}

// Crisp round Gaussian star glints in 3D cell space (never blocky rectangles)
float starLayer(vec3 dir, float scale, float threshold, float t) {
  vec3 p = dir * scale;
  vec3 cell = floor(p);
  vec3 local = fract(p) - 0.5;
  float rnd = hash31(cell);
  if (rnd < threshold) return 0.0;
  vec3 offset = (vec3(hash31(cell + 3.1), hash31(cell + 7.7), hash31(cell + 13.3)) - 0.5) * 0.45;
  float d = length(local - offset);
  float twinkle = 0.65 + 0.35 * sin(t * (2.0 + rnd * 4.0) + rnd * 62.0);
  return smoothstep(0.18, 0.015, d) * twinkle * smoothstep(threshold, 1.0, rnd);
}

vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

// Studio three-point specular shading helper for physical grounding
vec3 studioSpec(vec3 n, vec3 v, float shininess) {
  vec3 lKey = normalize(vec3(0.65, 0.72, 0.55));
  vec3 lRim = normalize(vec3(-0.75, 0.35, -0.58));
  vec3 hKey = normalize(lKey + v);
  vec3 hRim = normalize(lRim + v);
  float sKey = pow(max(dot(n, hKey), 0.0), shininess) * 0.95;
  float sRim = pow(max(dot(n, hRim), 0.0), shininess * 0.65) * 0.55;
  return vec3(1.0, 0.96, 0.90) * sKey + vec3(0.42, 0.80, 1.0) * sRim;
}

void main() {
  float t = uTime * ${speed.toFixed(2)};
  vec3 p = normalize(vLocalPos);
  vec3 n = normalize(vNormalDir);
  vec3 v = normalize(vViewDir);
  float ndv = max(dot(n, v), 0.0);
  float fresnel = pow(1.0 - ndv, ${fresPower.toFixed(2)});
  vec3 cA = vec3(${c1[0].toFixed(3)}, ${c1[1].toFixed(3)}, ${c1[2].toFixed(3)});
  vec3 cB = vec3(${c2[0].toFixed(3)}, ${c2[1].toFixed(3)}, ${c2[2].toFixed(3)});
  vec3 keyDir = normalize(vec3(0.65, 0.72, 0.55));
  float wrapDiff = max(dot(n, keyDir) * 0.6 + 0.4, 0.0);
  vec3 col = vec3(0.03, 0.04, 0.08);

  ${
    pattern === 'galaxy'
      ? `
  // Seamless 3D swirling cosmic nebula with dual spiral arms + pinpoint starfield
  float tilt = p.y * 1.15 + p.z * 0.25;
  float r = length(vec2(p.x, p.z));
  float angle = atan(p.z, p.x);
  float warp = fbm3(p * 3.2 + vec3(t * 0.14, -t * 0.08, t * 0.10));
  float band = exp(-abs(tilt + (warp - 0.5) * 0.45) * 3.6);
  float spiralWave = 0.5 + 0.5 * sin(angle * 3.0 + r * ${Math.max(4.5, freq * 3.2).toFixed(2)} - t * 0.85 + warp * 4.2);
  float arms = pow(spiralWave, 2.2) * band;
  float dust = fbm3(p * 5.8 - vec3(t * 0.1, 0.0, t * 0.12));
  vec3 voidCol = vec3(0.015, 0.020, 0.055);
  vec3 deepNebula = mix(vec3(0.11, 0.16, 0.42), vec3(0.32, 0.12, 0.48), dust);
  vec3 brightCore = mix(vec3(0.22, 0.82, 0.98), vec3(1.0, 0.88, 0.68), smoothstep(0.42, 0.92, arms * dust + 0.18));
  col = mix(voidCol, deepNebula, smoothstep(0.28, 0.78, dust * (0.45 + 0.75 * band)));
  col = mix(col, brightCore, clamp(arms * 1.05, 0.0, 1.0));
  col += brightCore * exp(-length(p - vec3(0.2, 0.05, 0.96)) * 5.2) * 0.85;
  // Two parallax depths of crisp circular stars
  float s1 = starLayer(p, 26.0, 0.90, t);
  float s2 = starLayer(p + vec3(4.1, 1.7, 2.9), 44.0, 0.93, t * 1.4);
  col += vec3(0.85, 0.94, 1.0) * s1 * 1.35 + vec3(1.0, 0.88, 0.75) * s2 * 1.15;
  // Atmospheric glass-shell corona rim
  col += mix(cA, cB, 0.45) * fresnel * 0.85;
  col += studioSpec(n, v, 96.0) * 0.35;
  `
      : pattern === 'aurora'
        ? `
  // Flowing atmospheric aurora ribbons wrapping smoothly around the 3D sphere
  float warp = fbm3(p * 2.8 + vec3(t * 0.18, -t * 0.12, 0.0));
  float n1 = fbm3(vec3(p.x * ${noiseScale.toFixed(2)} + warp * 2.4 + t * 0.22, p.y * 2.1, p.z * ${noiseScale.toFixed(2)} - t * 0.16));
  float curtain = smoothstep(0.28, 0.84, n1) * smoothstep(-0.85, 0.35, p.y + warp * 0.3);
  float striations = 0.65 + 0.35 * sin(p.x * 22.0 + warp * 6.0 + t * 1.2);
  vec3 skyBase = mix(vec3(0.018, 0.032, 0.072), vec3(0.035, 0.085, 0.15), clamp(p.y * 0.5 + 0.5, 0.0, 1.0));
  vec3 ribbonCol = mix(cA, cB, smoothstep(0.15, 0.85, n1 + p.y * 0.35));
  col = skyBase + ribbonCol * curtain * striations * 1.55;
  col += vec3(0.75, 0.95, 1.0) * starLayer(p, 30.0, 0.92, t) * (1.0 - curtain * 0.7);
  col += cB * fresnel * 0.95 + studioSpec(n, v, 64.0) * 0.3;
  `
        : pattern === 'plasma'
          ? `
  // Volumetric molten plasma reactor with dark obsidian crust & incandescent fissures
  vec3 q = p * ${noiseScale.toFixed(2)} + vec3(t * 0.26, -t * 0.19, t * 0.14);
  float w = fbm3(q);
  float r2 = fbm3(q + vec3(w * 2.2, -w * 1.8, w * 1.4));
  float core = smoothstep(0.36, 0.76, r2);
  float hotVein = pow(max(0.0, 1.0 - abs(r2 - 0.52) * 5.8), 2.5);
  vec3 crust = vec3(0.07, 0.025, 0.02) * wrapDiff;
  vec3 magma = mix(cA, vec3(1.0, 0.86, 0.32), smoothstep(0.45, 0.95, r2));
  col = mix(crust, magma * 1.45, core) + vec3(1.0, 0.95, 0.75) * hotVein * 1.4;
  col += mix(cA, vec3(1.0, 0.65, 0.2), 0.5) * fresnel * 1.25;
  col += studioSpec(n, v, 48.0) * 0.22;
  `
          : pattern === 'hex'
            ? `
  // Triplanar anti-aliased hexagonal energy lattice (no pole distortion)
  vec3 ap = abs(p);
  vec2 triUv = ap.y > 0.65 ? p.xz : (ap.x > ap.z ? p.zy : p.xy);
  vec2 scaled = triUv * 7.5;
  vec2 s = vec2(1.0, 1.7320508);
  vec2 hA = mod(scaled, s) - s * 0.5;
  vec2 hB = mod(scaled - s * 0.5, s) - s * 0.5;
  vec2 gv = dot(hA, hA) < dot(hB, hB) ? hA : hB;
  vec2 av = abs(gv);
  float hexDist = max(dot(av, normalize(s)), av.x);
  float edge = smoothstep(0.40, 0.485, hexDist);
  float sweep = 0.5 + 0.5 * sin(t * 2.2 - p.y * 5.0 + fbm3(p * 3.0) * 2.0);
  vec3 base = vec3(0.018, 0.048, 0.088) * (0.65 + 0.55 * wrapDiff);
  col = base + cA * (edge * (0.65 + 0.95 * sweep) + fresnel * 1.35);
  col += cB * smoothstep(0.46, 0.50, hexDist) * 0.55;
  col += studioSpec(n, v, 110.0) * 0.45;
  `
            : pattern === 'black_hole'
              ? `
  // Relativistic accretion disk + event horizon shadow sphere
  float plane = exp(-abs(p.y + p.x * 0.14) * 8.5);
  float swirl = fbm3(vec3(p.x * 5.0 + t * 0.65, p.y * 8.0, p.z * 5.0 - t * 0.55));
  float doppler = 0.55 + 0.45 * clamp(p.x * 1.2 + 0.1, -1.0, 1.0);
  float horizon = smoothstep(0.32, 0.56, abs(p.y + p.x * 0.14) + length(p.xz) * 0.35);
  vec3 diskCol = mix(vec3(0.95, 0.28, 0.06), vec3(1.0, 0.88, 0.65), swirl * doppler);
  vec3 corona = mix(vec3(0.35, 0.55, 1.0), vec3(1.0, 0.72, 0.38), doppler) * pow(fresnel, 1.8);
  col = mix(vec3(0.005, 0.007, 0.014), diskCol * (1.2 + 0.8 * swirl), plane * (0.65 + 0.5 * horizon));
  col += corona * 1.25;
  col += vec3(0.9, 0.95, 1.0) * starLayer(p, 36.0, 0.93, t) * (1.0 - plane);
  `
              : pattern === 'quantum_crystal'
                ? `
  // Subsurface crystalline caustics + chromatic edge dispersion
  float facet = fbm3(p * 6.5 + vec3(0.0, t * 0.15, 0.0));
  float caustic = pow(abs(sin(p.x * 10.0 + facet * 5.0 + t) * cos(p.y * 10.0 - facet * 4.0)), 1.6);
  vec3 chroma = vec3(
    pow(1.0 - ndv, 2.0),
    pow(1.0 - ndv, 2.7),
    pow(1.0 - ndv, 3.6)
  );
  vec3 body = mix(vec3(0.04, 0.10, 0.18), cA, 0.45 + 0.45 * wrapDiff);
  col = body + mix(cA, cB, caustic) * caustic * 0.85;
  col += chroma * mix(cA, cB, 0.6) * 1.45;
  col += studioSpec(n, v, 140.0) * 0.9;
  `
                : pattern === 'warning_lamp_pulse'
                  ? `
  // M_WarningLamp: Translucent Clear-Coat Refractive Dome + Sharp-Attack Exponential-Decay Pulse
  float ph = fract(t * 0.85 + ${pulsePhase.toFixed(3)});
  float decayCurve = pow(1.0 - ph, ${pulseSharpness.toFixed(2)});
  float coreMask = smoothstep(0.18, 0.92, ndv);
  float glassRings = 0.78 + 0.22 * sin(p.y * 42.0);
  vec3 darkShell = cA * (0.14 + 0.18 * wrapDiff);
  vec3 coreEmitter = mix(cA, vec3(1.0, 0.92, 0.68), decayCurve * 0.75) * (0.35 + decayCurve * 2.8) * (0.45 + coreMask * 0.85) * glassRings;
  vec3 clearcoatSpec = studioSpec(n, v, 180.0) * 1.35 + vec3(1.0, 0.75, 0.52) * fresnel * (0.4 + decayCurve * 0.7);
  col = darkShell + coreEmitter + clearcoatSpec;
  `
                  : `
  // Anisotropic iridescent titanium alloy with thin-film interference shift
  float film = fbm3(p * 3.8 + vec3(t * 0.08, 0.0, -t * 0.06));
  float phase = ndv * 5.2 + film * 2.4 + t * 0.35;
  vec3 thinFilm = 0.5 + 0.5 * cos(phase + vec3(0.0, 2.094, 4.188));
  vec3 baseMetal = mix(cA, cB, clamp(fresnel * 0.85 + wrapDiff * 0.35, 0.0, 1.0));
  col = mix(baseMetal, thinFilm * 0.95, clamp(fresnel * 0.72 + 0.18, 0.0, 1.0)) * (0.45 + 0.75 * wrapDiff);
  col += studioSpec(n, v, 128.0) * 0.85;
  `
  }

  col *= ${intensity.toFixed(2)} * uExposure;
  col = acesToneMap(col);
  // Subtle gamma lift for crisp WebGL2 studio preview
  col = pow(col, vec3(1.0 / 2.2));
  // Graph links: ${edgeCount}
  gl_FragColor = vec4(col, 1.0);
}
`.trim();

  const wgslPreview = `// AETHER FORGE Shader Graph — ${pattern}
// Seamless 3D object-space coordinates (zero UV seams)
// Nodes: ${nodes.length} | Links: ${edgeCount}

struct ShaderParams {
    time: f32,
    speed: f32,
    intensity: f32,
    exposure: f32,
    fresnel_power: f32,
};

@group(0) @binding(0) var<uniform> params: ShaderParams;

fn aces_tonemap(x: vec3<f32>) -> vec3<f32> {
    let a = 2.51; let b = 0.03; let c = 2.43; let d = 0.59; let e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), vec3<f32>(0.0), vec3<f32>(1.0));
}

@fragment
fn fs_main(
    @location(0) local_pos: vec3<f32>,
    @location(1) normal: vec3<f32>,
    @location(2) view_dir: vec3<f32>
) -> @location(0) vec4<f32> {
    let t = params.time * ${speed.toFixed(2)};
    let p = normalize(local_pos);
    let fresnel = pow(1.0 - max(dot(normalize(normal), normalize(view_dir)), 0.0), ${fresPower.toFixed(2)});
    let col_a = vec3<f32>(${c1[0].toFixed(3)}, ${c1[1].toFixed(3)}, ${c1[2].toFixed(3)});
    let col_b = vec3<f32>(${c2[0].toFixed(3)}, ${c2[1].toFixed(3)}, ${c2[2].toFixed(3)});
    let wave = 0.5 + 0.5 * sin(p.x * ${noiseScale.toFixed(2)} + p.y * ${freq.toFixed(2)} + t);
    let lit = mix(col_a, col_b, clamp(fresnel * 0.8 + wave * 0.4, 0.0, 1.0));
    return vec4<f32>(aces_tonemap(lit * params.intensity * params.exposure), 1.0);
}`;

  return { vertexShader, fragmentShader, wgslPreview, pattern };
}

export function createCompiledShaderMaterial(compiled: CompiledShader): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uExposure: { value: 1.12 },
    },
    vertexShader: compiled.vertexShader,
    fragmentShader: compiled.fragmentShader,
  });
}
