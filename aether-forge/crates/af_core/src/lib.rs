//! Core engine types, math wrappers, error taxonomy, and frame timing.

use glam::{Mat4, Quat, Vec3};
use serde::{Deserialize, Serialize};
use thiserror::Error;
use uuid::Uuid;

/// Unified engine error type used across Aether Forge crates.
#[derive(Debug, Error)]
pub enum EngineError {
    #[error("scene serialization error: {0}")]
    Serialization(String),
    #[error("asset import failed for '{path}': {reason}")]
    AssetImport { path: String, reason: String },
    #[error("GPU initialization error: {0}")]
    GpuInit(String),
    #[error("entity not found: {0}")]
    EntityNotFound(Uuid),
}

pub type EngineResult<T> = Result<T, EngineError>;

/// TRS spatial transform matching right-handed Y-up coordinates.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Transform {
    pub position: Vec3,
    pub rotation_deg: Vec3,
    pub scale: Vec3,
}

impl Default for Transform {
    fn default() -> Self {
        Self {
            position: Vec3::ZERO,
            rotation_deg: Vec3::ZERO,
            scale: Vec3::ONE,
        }
    }
}

impl Transform {
    pub fn from_position(x: f32, y: f32, z: f32) -> Self {
        Self {
            position: Vec3::new(x, y, z),
            ..Default::default()
        }
    }

    pub fn quaternion(&self) -> Quat {
        Quat::from_euler(
            glam::EulerRot::XYZ,
            self.rotation_deg.x.to_radians(),
            self.rotation_deg.y.to_radians(),
            self.rotation_deg.z.to_radians(),
        )
    }

    pub fn matrix(&self) -> Mat4 {
        Mat4::from_scale_rotation_translation(self.scale, self.quaternion(), self.position)
    }
}

/// High-resolution frame timer tracking delta time and frame counts.
#[derive(Debug, Clone)]
pub struct FrameClock {
    pub elapsed_secs: f64,
    pub delta_secs: f32,
    pub frame_index: u64,
}

impl Default for FrameClock {
    fn default() -> Self {
        Self {
            elapsed_secs: 0.0,
            delta_secs: 1.0 / 60.0,
            frame_index: 0,
        }
    }
}

impl FrameClock {
    pub fn step(&mut self, dt_secs: f32) {
        let clamped = dt_secs.clamp(0.0, 0.25);
        self.delta_secs = clamped;
        self.elapsed_secs += clamped as f64;
        self.frame_index += 1;
    }

    pub fn fps(&self) -> f32 {
        if self.delta_secs <= f32::EPSILON {
            0.0
        } else {
            1.0 / self.delta_secs
        }
    }
}

/// Global engine boot configuration.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EngineConfig {
    pub app_name: String,
    pub width: u32,
    pub height: u32,
    pub vsync: bool,
    pub hdr: bool,
}

impl Default for EngineConfig {
    fn default() -> Self {
        Self {
            app_name: "AETHER FORGE".into(),
            width: 1440,
            height: 900,
            vsync: true,
            hdr: true,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn transform_matrix_preserves_translation() {
        let t = Transform::from_position(3.0, 5.0, -2.0);
        let m = t.matrix();
        assert_eq!(m.transform_point3(Vec3::ZERO), Vec3::new(3.0, 5.0, -2.0));
    }

    #[test]
    fn clock_clamps_huge_delta() {
        let mut clock = FrameClock::default();
        clock.step(10.0);
        assert_eq!(clock.delta_secs, 0.25);
        assert_eq!(clock.frame_index, 1);
    }
}
