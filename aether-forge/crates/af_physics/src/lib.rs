//! Modular physics backend interface prepared for Rapier3D integration.

use glam::Vec3;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum BodyKind {
    Static,
    Dynamic,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RigidBody {
    pub id: u64,
    pub kind: BodyKind,
    pub position: Vec3,
    pub velocity: Vec3,
    pub mass: f32,
    pub restitution: f32,
}

/// Replaceable physics solver trait allowing Rapier3D or custom solvers.
pub trait PhysicsBackend {
    fn step(&mut self, dt_secs: f32);
    fn bodies(&self) -> &[RigidBody];
}

#[derive(Debug, Default)]
pub struct BasicGravitySolver {
    pub gravity: f32,
    bodies: Vec<RigidBody>,
}

impl BasicGravitySolver {
    pub fn new(gravity: f32) -> Self {
        Self {
            gravity,
            bodies: Vec::new(),
        }
    }

    pub fn add_body(&mut self, body: RigidBody) {
        self.bodies.push(body);
    }
}

impl PhysicsBackend for BasicGravitySolver {
    fn step(&mut self, dt_secs: f32) {
        for body in &mut self.bodies {
            if body.kind == BodyKind::Dynamic {
                body.velocity.y += self.gravity * dt_secs;
                body.position += body.velocity * dt_secs;
                if body.position.y < 0.0 {
                    body.position.y = 0.0;
                    body.velocity.y = -body.velocity.y * body.restitution;
                }
            }
        }
    }

    fn bodies(&self) -> &[RigidBody] {
        &self.bodies
    }
}
