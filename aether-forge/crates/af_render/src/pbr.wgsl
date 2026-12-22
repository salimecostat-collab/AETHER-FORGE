// AETHER FORGE — Minimal Metallic-Roughness PBR Shader (WGSL)

struct CameraUniform {
    view_proj: mat4x4<f32>,
    eye_position: vec4<f32>,
};

struct MaterialUniform {
    base_color: vec4<f32>,
    emissive: vec4<f32>,
    metallic_roughness: vec4<f32>,
};

@group(0) @binding(0) var<uniform> camera: CameraUniform;
@group(1) @binding(0) var<uniform> material: MaterialUniform;

struct VertexIn {
    @location(0) position: vec3<f32>,
    @location(1) normal: vec3<f32>,
};

struct VertexOut {
    @builtin(position) clip_pos: vec4<f32>,
    @location(0) world_pos: vec3<f32>,
    @location(1) world_normal: vec3<f32>,
};

@vertex
fn vs_main(in: VertexIn) -> VertexOut {
    var out: VertexOut;
    out.clip_pos = camera.view_proj * vec4<f32>(in.position, 1.0);
    out.world_pos = in.position;
    out.world_normal = normalize(in.normal);
    return out;
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4<f32> {
    let n = normalize(in.world_normal);
    let v = normalize(camera.eye_position.xyz - in.world_pos);
    let l = normalize(vec3<f32>(0.55, 0.78, 0.42));
    let h = normalize(v + l);

    let ndl = max(dot(n, l), 0.0);
    let ndh = max(dot(n, h), 0.0);
    let roughness = clamp(material.metallic_roughness.y, 0.04, 1.0);
    let metalness = clamp(material.metallic_roughness.x, 0.0, 1.0);

    let spec_pow = exp2(10.0 * (1.0 - roughness) + 1.0);
    let spec = pow(ndh, spec_pow) * (0.04 + 0.96 * metalness);
    let diffuse = material.base_color.rgb * (1.0 - metalness) * (ndl * 0.85 + 0.15);
    let color = diffuse + vec3<f32>(spec) + material.emissive.rgb;

    // Simple ACES-inspired filmic rolloff
    let mapped = (color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14);
    return vec4<f32>(clamp(mapped, vec3<f32>(0.0), vec3<f32>(1.0)), material.base_color.a);
}
