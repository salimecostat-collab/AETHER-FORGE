//! Procedural heightfield terrain generator with fractal noise and biome classification.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Biome {
    Water,
    Meadow,
    Rock,
    Snow,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TerrainParams {
    pub seed: u32,
    pub resolution: usize,
    pub size: f32,
    pub amplitude: f32,
    pub frequency: f32,
    pub octaves: u32,
    pub water_level: f32,
    pub snow_line: f32,
}

impl Default for TerrainParams {
    fn default() -> Self {
        Self {
            seed: 42,
            resolution: 64,
            size: 80.0,
            amplitude: 14.0,
            frequency: 0.05,
            octaves: 5,
            water_level: 0.5,
            snow_line: 8.5,
        }
    }
}

fn hash2(ix: i32, iz: i32, seed: u32) -> f32 {
    let mut n = (ix as u32).wrapping_mul(374_761_393)
        ^ (iz as u32).wrapping_mul(668_265_263)
        ^ seed.wrapping_mul(1_442_695_041);
    n = (n ^ (n >> 13)).wrapping_mul(1_274_126_177);
    ((n ^ (n >> 16)) & 0x00ff_ffff) as f32 / 16_777_215.0
}

pub fn sample_fbm(x: f32, z: f32, params: &TerrainParams) -> f32 {
    let mut sum = 0.0;
    let mut amp = 1.0;
    let mut freq = params.frequency;
    let mut norm = 0.0;
    for _ in 0..params.octaves {
        let sx = x * freq;
        let sz = z * freq;
        let ix = sx.floor() as i32;
        let iz = sz.floor() as i32;
        let fx = sx - ix as f32;
        let fz = sz - iz as f32;
        let ux = fx * fx * (3.0 - 2.0 * fx);
        let uz = fz * fz * (3.0 - 2.0 * fz);
        let a = hash2(ix, iz, params.seed);
        let b = hash2(ix + 1, iz, params.seed);
        let c = hash2(ix, iz + 1, params.seed);
        let d = hash2(ix + 1, iz + 1, params.seed);
        let val = a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
        sum += val * amp;
        norm += amp;
        amp *= 0.5;
        freq *= 2.02;
    }
    (sum / norm.max(1e-5)) * params.amplitude
}

pub fn classify_biome(height: f32, slope: f32, params: &TerrainParams) -> Biome {
    if height < params.water_level {
        Biome::Water
    } else if height >= params.snow_line && slope < 0.65 {
        Biome::Snow
    } else if slope > 0.45 {
        Biome::Rock
    } else {
        Biome::Meadow
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fbm_height_is_deterministic_and_bounded() {
        let p = TerrainParams::default();
        let h1 = sample_fbm(10.5, -4.2, &p);
        let h2 = sample_fbm(10.5, -4.2, &p);
        assert_eq!(h1, h2);
        assert!((0.0..=p.amplitude).contains(&h1));
    }
}
