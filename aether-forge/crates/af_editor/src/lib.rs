//! Editor state container separating UI layout from rendering and simulation crates.

use af_ai::{builtin_agents, AgentDescriptor};
use af_render::OrbitCamera;
use af_scene::Scene;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TransformTool {
    Select,
    Translate,
    Rotate,
    Scale,
}

pub struct EditorState {
    pub scene: Scene,
    pub selected_node: Option<Uuid>,
    pub tool: TransformTool,
    pub camera: OrbitCamera,
    pub playing: bool,
    pub show_grid: bool,
    pub agents: Vec<AgentDescriptor>,
}

impl Default for EditorState {
    fn default() -> Self {
        let mut scene = Scene::new("Core Facility");
        let core = scene.add_node("Reactor Core", "reactor_core");
        scene.add_node("Scout Mech", "scout_mech");
        Self {
            scene,
            selected_node: Some(core),
            tool: TransformTool::Translate,
            camera: OrbitCamera::default(),
            playing: false,
            show_grid: true,
            agents: builtin_agents(),
        }
    }
}
