//! Cross-platform wgpu backend abstraction (Vulkan, DirectX 12, Metal, WebGPU).

use af_core::{EngineError, EngineResult};

pub struct GpuContext {
    pub instance: wgpu::Instance,
    pub adapter: wgpu::Adapter,
    pub device: wgpu::Device,
    pub queue: wgpu::Queue,
    pub adapter_name: String,
    pub backend_name: String,
}

impl GpuContext {
    /// Initializes a headless or windowed wgpu device prioritizing high-performance GPUs.
    pub fn new_blocking(compatible_surface: Option<&wgpu::Surface<'_>>) -> EngineResult<Self> {
        pollster::block_on(Self::new_async(compatible_surface))
    }

    pub async fn new_async(compatible_surface: Option<&wgpu::Surface<'_>>) -> EngineResult<Self> {
        let instance = wgpu::Instance::new(wgpu::InstanceDescriptor {
            backends: wgpu::Backends::PRIMARY | wgpu::Backends::GL,
            ..Default::default()
        });

        let adapter = instance
            .request_adapter(&wgpu::RequestAdapterOptions {
                power_preference: wgpu::PowerPreference::HighPerformance,
                compatible_surface,
                force_fallback_adapter: false,
            })
            .await
            .ok_or_else(|| EngineError::GpuInit("no compatible GPU adapter found".into()))?;

        let info = adapter.get_info();
        let (device, queue) = adapter
            .request_device(
                &wgpu::DeviceDescriptor {
                    label: Some("aether_forge_device"),
                    required_features: wgpu::Features::empty(),
                    required_limits: wgpu::Limits::default(),
                    memory_hints: wgpu::MemoryHints::Performance,
                },
                None,
            )
            .await
            .map_err(|e| EngineError::GpuInit(e.to_string()))?;

        Ok(Self {
            instance,
            adapter,
            device,
            queue,
            adapter_name: info.name,
            backend_name: format!("{:?}", info.backend),
        })
    }
}
