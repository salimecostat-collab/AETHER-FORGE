//! glTF / GLB metadata inspection and asset import entry point.

use af_core::{EngineError, EngineResult};
use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssetMetadata {
    pub path: String,
    pub format: String,
    pub mesh_count: usize,
    pub material_count: usize,
    pub node_count: usize,
}

/// Inspects a glTF or GLB file on disk and extracts mesh, material, and node counts.
pub fn inspect_gltf(path: impl AsRef<Path>) -> EngineResult<AssetMetadata> {
    let p = path.as_ref();
    let doc = gltf::Gltf::open(p).map_err(|e| EngineError::AssetImport {
        path: p.display().to_string(),
        reason: e.to_string(),
    })?;
    Ok(AssetMetadata {
        path: p.display().to_string(),
        format: p
            .extension()
            .and_then(|s| s.to_str())
            .unwrap_or("gltf")
            .to_lowercase(),
        mesh_count: doc.meshes().count(),
        material_count: doc.materials().count(),
        node_count: doc.nodes().count(),
    })
}
