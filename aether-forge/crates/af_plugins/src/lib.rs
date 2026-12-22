//! AETHER EXTENSIONS (`af_plugins`)
//! Defines the capability-gated WASM plugin manifest format and authorization rules.
//! Note: Actual Wasmtime/WASI host execution is planned for Milestone 5.

use serde::{Deserialize, Serialize};
use thiserror::Error;

pub const ENGINE_ID: &str = "aether-forge";
pub const CURRENT_ENGINE_VERSION: &str = "1.0.0";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct PluginManifest {
    pub id: String,
    pub name: String,
    pub version: String,
    pub engine: String,
    pub minimum_engine_version: String,
    pub runtime: String,
    pub capabilities: Vec<String>,
    pub entrypoint: String,
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum PluginError {
    #[error("Plugin targets unsupported engine '{0}', expected '{ENGINE_ID}'")]
    WrongEngine(String),
    #[error("Untrusted runtime '{0}' rejected; external plugins must use 'wasm'")]
    UnsupportedRuntime(String),
    #[error("Entrypoint '{0}' must end with '.wasm'")]
    InvalidEntrypoint(String),
    #[error("Plugin id '{0}' must use reverse-DNS notation")]
    InvalidId(String),
    #[error("Plugin '{plugin_id}' lacks required capability '{capability}'")]
    MissingCapability { plugin_id: String, capability: String },
    #[error("Plugin requires engine version >= {required}, current is {current}")]
    IncompatibleVersion { required: String, current: String },
}

pub fn validate_manifest(manifest: &PluginManifest, engine_version: &str) -> Result<(), PluginError> {
    if !manifest.id.contains('.') {
        return Err(PluginError::InvalidId(manifest.id.clone()));
    }
    if manifest.engine != ENGINE_ID {
        return Err(PluginError::WrongEngine(manifest.engine.clone()));
    }
    if manifest.runtime != "wasm" {
        return Err(PluginError::UnsupportedRuntime(manifest.runtime.clone()));
    }
    if !manifest.entrypoint.ends_with(".wasm") {
        return Err(PluginError::InvalidEntrypoint(manifest.entrypoint.clone()));
    }
    if !is_version_compatible(engine_version, &manifest.minimum_engine_version) {
        return Err(PluginError::IncompatibleVersion {
            required: manifest.minimum_engine_version.clone(),
            current: engine_version.to_string(),
        });
    }
    Ok(())
}

pub fn authorize(manifest: &PluginManifest, capability: &str) -> Result<(), PluginError> {
    if manifest.runtime != "wasm" {
        return Err(PluginError::UnsupportedRuntime(manifest.runtime.clone()));
    }
    if manifest.capabilities.iter().any(|c| c == capability) {
        Ok(())
    } else {
        Err(PluginError::MissingCapability {
            plugin_id: manifest.id.clone(),
            capability: capability.to_string(),
        })
    }
}

fn parse_major_minor_patch(v: &str) -> (u32, u32, u32) {
    let mut parts = v.split('.').map(|p| p.parse::<u32>().unwrap_or(0));
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

pub fn is_version_compatible(current: &str, minimum: &str) -> bool {
    parse_major_minor_patch(current) >= parse_major_minor_patch(minimum)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> PluginManifest {
        PluginManifest {
            id: "com.aether.procedural-worlds".into(),
            name: "Procedural Worlds".into(),
            version: "1.0.0".into(),
            engine: "aether-forge".into(),
            minimum_engine_version: "1.0.0".into(),
            runtime: "wasm".into(),
            capabilities: vec!["scene.read".into(), "terrain.generate".into()],
            entrypoint: "plugin.wasm".into(),
        }
    }

    #[test]
    fn validates_valid_wasm_manifest() {
        let m = sample();
        assert_eq!(validate_manifest(&m, "1.0.0"), Ok(()));
        assert_eq!(authorize(&m, "terrain.generate"), Ok(()));
        assert!(authorize(&m, "network.connect").is_err());
    }

    #[test]
    fn rejects_native_runtime() {
        let mut m = sample();
        m.runtime = "native_dll".into();
        assert!(matches!(
            validate_manifest(&m, "1.0.0"),
            Err(PluginError::UnsupportedRuntime(_))
        ));
    }
}
