//! Configurable AI provider abstraction, AETHER CORE Director, and specialized agent registry.

pub mod director;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ProviderKind {
    Ollama { endpoint: String, model: String },
    LlamaCpp { endpoint: String, model: String },
    HuggingFace { model: String },
    RemoteGateway { endpoint: String, model: String },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentDescriptor {
    pub id: &'static str,
    pub name: &'static str,
    pub role: &'static str,
}

/// Returns all 10 built-in AI Studio specialized agent descriptors.
pub fn builtin_agents() -> Vec<AgentDescriptor> {
    vec![
        AgentDescriptor { id: "world_architect", name: "AI World Architect", role: "Biomes & environments" },
        AgentDescriptor { id: "assistant_3d", name: "AI 3D Assistant", role: "Mesh creation & layout" },
        AgentDescriptor { id: "material_designer", name: "AI Material Designer", role: "PBR & shaders" },
        AgentDescriptor { id: "character_creator", name: "AI Character Creator", role: "Rigs & avatars" },
        AgentDescriptor { id: "animation_director", name: "AI Animation Director", role: "Motion & state graphs" },
        AgentDescriptor { id: "level_designer", name: "AI Level Designer", role: "Arenas & spatial flow" },
        AgentDescriptor { id: "programmer", name: "AI Programmer", role: "Rust & ECS scripting" },
        AgentDescriptor { id: "game_designer", name: "AI Game Designer", role: "Mechanics & loops" },
        AgentDescriptor { id: "optimization_agent", name: "AI Optimization Agent", role: "Profiling & draw calls" },
        AgentDescriptor { id: "audio_designer", name: "AI Audio Designer", role: "Spatial audio & mixing" },
    ]
}
