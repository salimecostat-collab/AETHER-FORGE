//! Minimal generational Entity Component System designed for cache-friendly storage.

use serde::{Deserialize, Serialize};
use std::any::{Any, TypeId};
use std::collections::HashMap;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct Entity {
    pub index: u32,
    pub generation: u32,
}

struct Storage {
    data: HashMap<u32, Box<dyn Any + Send + Sync>>,
}

impl Storage {
    fn new() -> Self {
        Self {
            data: HashMap::new(),
        }
    }
}

/// ECS World owning entity generations and typed component pools.
#[derive(Default)]
pub struct World {
    generations: Vec<u32>,
    alive: Vec<bool>,
    free_list: Vec<u32>,
    storages: HashMap<TypeId, Storage>,
}

impl World {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn spawn(&mut self) -> Entity {
        if let Some(index) = self.free_list.pop() {
            self.alive[index as usize] = true;
            Entity {
                index,
                generation: self.generations[index as usize],
            }
        } else {
            let index = self.generations.len() as u32;
            self.generations.push(0);
            self.alive.push(true);
            Entity {
                index,
                generation: 0,
            }
        }
    }

    pub fn is_alive(&self, entity: Entity) -> bool {
        self.alive
            .get(entity.index as usize)
            .copied()
            .unwrap_or(false)
            && self.generations.get(entity.index as usize).copied() == Some(entity.generation)
    }

    pub fn despawn(&mut self, entity: Entity) -> bool {
        if !self.is_alive(entity) {
            return false;
        }
        let idx = entity.index as usize;
        self.alive[idx] = false;
        self.generations[idx] += 1;
        self.free_list.push(entity.index);
        for storage in self.storages.values_mut() {
            storage.data.remove(&entity.index);
        }
        true
    }

    pub fn insert<T: Any + Send + Sync>(&mut self, entity: Entity, component: T) {
        if !self.is_alive(entity) {
            return;
        }
        let storage = self
            .storages
            .entry(TypeId::of::<T>())
            .or_insert_with(Storage::new);
        storage.data.insert(entity.index, Box::new(component));
    }

    pub fn get<T: Any + Send + Sync>(&self, entity: Entity) -> Option<&T> {
        if !self.is_alive(entity) {
            return None;
        }
        self.storages
            .get(&TypeId::of::<T>())
            .and_then(|s| s.data.get(&entity.index))
            .and_then(|b| b.downcast_ref::<T>())
    }

    pub fn alive_count(&self) -> usize {
        self.alive.iter().filter(|&&a| a).count()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Debug, PartialEq)]
    struct Name(&'static str);

    #[test]
    fn spawn_despawn_recycles_with_new_generation() {
        let mut world = World::new();
        let e1 = world.spawn();
        world.insert(e1, Name("Core"));
        assert_eq!(world.get::<Name>(e1), Some(&Name("Core")));
        assert!(world.despawn(e1));
        assert!(!world.is_alive(e1));
        let e2 = world.spawn();
        assert_eq!(e1.index, e2.index);
        assert_ne!(e1.generation, e2.generation);
        assert_eq!(world.get::<Name>(e2), None);
    }
}
