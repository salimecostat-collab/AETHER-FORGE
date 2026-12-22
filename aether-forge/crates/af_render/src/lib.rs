//! Camera math, PBR uniform structs, lighting descriptors, and WGSL shader source.

use bytemuck::{Pod, Zeroable};
use glam::{Mat4, Vec3};
use serde::{Deserialize, Serialize};

pub const PBR_WGSL: &str = include_str!("pbr.wgsl");

#[repr(C)]
#[derive(Debug, Clone, Copy, Pod, Zeroable)]
pub struct CameraUniform {
    pub view_proj: [[f32; 4]; 4],
    pub eye_position: [f32; 4],
}

#[repr(C)]
#[derive(Debug, Clone, Copy, Pod, Zeroable)]
pub struct MaterialUniform {
    pub base_color: [f32; 4],
    pub emissive: [f32; 4],
    pub metallic_roughness: [f32; 4], // x=metalness, y=roughness, z=clearcoat, w=exposure
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrbitCamera {
    pub target: Vec3,
    pub yaw: f32,
    pub pitch: f32,
    pub distance: f32,
    pub fov_deg: f32,
    pub near: f32,
    pub far: f32,
}

impl Default for OrbitCamera {
    fn default() -> Self {
        Self {
            target: Vec3::new(0.0, 1.5, 0.0),
            yaw: 0.65,
            pitch: 0.35,
            distance: 16.0,
            fov_deg: 50.0,
            near: 0.1,
            far: 500.0,
        }
    }
}

impl OrbitCamera {
    pub fn eye_position(&self) -> Vec3 {
        let cp = self.pitch.cos();
        Vec3::new(
            self.target.x + self.distance * cp * self.yaw.sin(),
            self.target.y + self.distance * self.pitch.sin(),
            self.target.z + self.distance * cp * self.yaw.cos(),
        )
    }

    pub fn view_proj(&self, aspect: f32) -> Mat4 {
        let eye = self.eye_position();
        let view = Mat4::look_at_rh(eye, self.target, Vec3::Y);
        let proj = Mat4::perspective_rh(self.fov_deg.to_radians(), aspect.max(0.01), self.near, self.far);
        proj * view
    }

    pub fn uniform(&self, aspect: f32) -> CameraUniform {
        let eye = self.eye_position();
        CameraUniform {
            view_proj: self.view_proj(aspect).to_cols_array_2d(),
            eye_position: [eye.x, eye.y, eye.z, 1.0],
        }
    }
}
