//! AETHER FORGE 0.2 scene runtime, camera separation, viewport picking, and serialization bridge.
//!
//! Architecture rules enforced here:
//! - Runs on the single Bevy 0.20.1 ECS world (no parallel ECS or second renderer).
//! - Separates [`EditorCamera`] (used for authoring) from [`GameCamera`] (the scene camera).
//! - Remains independent of `bevy_egui`; UI communicates via [`EditorState`] and [`EditorInputBlock`].
//! - Reuses `af-foundation` validation bounds for all transforms and serialized scenes.

use std::path::PathBuf;

use af_foundation::{
    AetherEntityId, ConsoleEntry, EditorTool, LogLevel, MAX_OBJECT_SCALE, MAX_WORLD_COORDINATE,
    MIN_OBJECT_SCALE, ObjectKind, ProjectDescriptor, SceneObjectData, TransformData,
};
use af_project::{
    AssetAuditReport, AssetRegistry, ImportPolicy, ProjectWorkspace, SCENE_SCHEMA_VERSION_V2,
    SceneDocumentV2, SceneEntityV2, import_model, load_scene_with_migration, save_scene_atomic,
};
use bevy::gltf::GltfAssetLabel;
use bevy::input::mouse::{MouseMotion, MouseScrollUnit, MouseWheel};
use bevy::prelude::*;
use bevy::window::PrimaryWindow;

pub struct AetherScenePlugin;

/// Component linking every editable scene entity to an AETHER-owned stable ID and metadata.
#[derive(Component, Debug, Clone)]
pub struct AetherObject {
    pub id: AetherEntityId,
    pub name: String,
    pub kind: ObjectKind,
    pub color_rgba: [f32; 4],
    pub dimensions: [f32; 3],
    pub intensity: f32,
    pub asset_path: Option<String>,
}

/// Marker preserved from 0.1 for the rotating hero monolith.
#[derive(Component)]
pub struct DemoCube;

/// Authoring camera strictly separated from [`GameCamera`].
#[derive(Component, Debug, Clone)]
pub struct EditorCamera {
    pub focus: Vec3,
    pub distance: f32,
    pub yaw: f32,
    pub pitch: f32,
}

impl Default for EditorCamera {
    fn default() -> Self {
        Self {
            focus: Vec3::new(0.0, 0.9, 0.0),
            distance: 18.0,
            yaw: 0.66,
            pitch: 0.44,
        }
    }
}

impl EditorCamera {
    pub fn apply_to(&self, transform: &mut Transform) {
        let cos_p = self.pitch.cos();
        let offset = Vec3::new(
            self.distance * cos_p * self.yaw.sin(),
            self.distance * self.pitch.sin(),
            self.distance * cos_p * self.yaw.cos(),
        );
        transform.translation = self.focus + offset;
        transform.look_at(self.focus, Vec3::Y);
    }
}

/// Scene/runtime game camera kept distinct from the authoring [`EditorCamera`].
#[derive(Component, Debug, Default, Clone, Copy)]
pub struct GameCamera;

/// Which camera is currently rendering to the primary window.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum ActiveCameraMode {
    #[default]
    Editor,
    Game,
}

/// Active bottom dock tab inside the editor shell.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum BottomTab {
    #[default]
    Console,
    Assets,
}

/// Input guard updated by the UI bridge each frame so viewport picking, dragging,
/// orbit controls, and shortcuts never hijack clicks or text typing inside panels.
#[derive(Resource, Debug, Default)]
pub struct EditorInputBlock {
    pub wants_pointer: bool,
    pub wants_keyboard: bool,
}

/// Central AETHER-owned editor state shared between the scene runtime and UI bridge.
#[derive(Resource)]
pub struct EditorState {
    pub project: ProjectDescriptor,
    pub active_project: Option<ProjectWorkspace>,
    pub asset_registry: AssetRegistry,
    pub asset_audit: AssetAuditReport,
    pub scene_name: String,
    pub scene_path: PathBuf,
    pub scene_schema_version: u32,
    pub selected: Option<Entity>,
    pub active_tool: EditorTool,
    pub camera_mode: ActiveCameraMode,
    pub playing: bool,
    pub sim_time: f64,
    pub dirty: bool,
    pub search_query: String,
    pub bottom_tab: BottomTab,
    pub show_grid: bool,
    pub spawn_counter: u32,
    pub console: Vec<ConsoleEntry>,
    pub status_message: String,
    pub validation_notice: Option<String>,
    pub focus_requested: bool,
    /// User-entered local path to a `.glb`/`.gltf` file for explicit import.
    pub import_path_input: String,
    /// Deferred actions queued by UI widgets so entity mutation happens in one system.
    pub pending_action: Option<EditorAction>,
}

/// Deferred scene/project actions queued by UI widgets.
#[derive(Debug, Clone)]
pub enum EditorAction {
    Spawn(ObjectKind),
    DeleteSelected,
    ResetSelectedTransform,
    SaveScene,
    LoadScene,
    NewDefaultScene,
    CreateProjectLayout,
    AuditAssets,
    ImportGltfModel(PathBuf),
    SpawnRegisteredModel {
        relative_path: String,
        display_name: String,
    },
}

impl Default for EditorState {
    fn default() -> Self {
        let example_manifest = PathBuf::from("examples/MyFirstWorld/MyFirstWorld.aether");
        let (active_project, project, scene_path, asset_registry, asset_audit, boot_note) =
            if example_manifest.is_file() {
                match ProjectWorkspace::open(&example_manifest) {
                    Ok(ws) => {
                        let reg = AssetRegistry::load(&ws.root_dir).unwrap_or_default();
                        let audit = reg.verify_integrity(&ws.root_dir);
                        let desc = ProjectDescriptor {
                            name: ws.manifest.name.clone(),
                            format_version: ws.manifest.schema_version,
                            active_scene: ws.manifest.default_scene.clone(),
                        };
                        let scene_p = ws.default_scene_path();
                        let msg = format!(
                            "Opened project '{}' ({}, {} assets).",
                            ws.manifest.name,
                            ws.manifest_path.display(),
                            reg.entries.len()
                        );
                        (Some(ws), desc, scene_p, reg, audit, msg)
                    }
                    Err(err) => {
                        let desc = ProjectDescriptor::new("MyFirstWorld");
                        let scene_p = PathBuf::from("examples/MyFirstWorld/Scenes/Main.scene.json");
                        (
                            None,
                            desc,
                            scene_p,
                            AssetRegistry::new(),
                            AssetAuditReport::default(),
                            format!("Could not open example .aether project: {err}"),
                        )
                    }
                }
            } else {
                let desc = ProjectDescriptor::new("MyFirstWorld");
                let scene_p = PathBuf::from("MyFirstWorld/Scenes/Main.scene.json");
                (
                    None,
                    desc,
                    scene_p,
                    AssetRegistry::new(),
                    AssetAuditReport::default(),
                    "No .aether project opened yet. Click 'Init Project' in Assets or Save to persist locally.".to_string(),
                )
            };

        let mut state = Self {
            project,
            active_project,
            asset_registry,
            asset_audit,
            scene_name: "Main Scene".to_string(),
            scene_path,
            scene_schema_version: SCENE_SCHEMA_VERSION_V2,
            selected: None,
            active_tool: EditorTool::Select,
            camera_mode: ActiveCameraMode::Editor,
            playing: true,
            sim_time: 0.0,
            dirty: false,
            search_query: String::new(),
            bottom_tab: BottomTab::Console,
            show_grid: true,
            spawn_counter: 1,
            console: Vec::new(),
            status_message: "Ready".to_string(),
            validation_notice: None,
            focus_requested: false,
            import_path_input: String::new(),
            pending_action: None,
        };
        state.log_info(
            "boot",
            "AETHER FORGE 0.5A initialized (Bevy 0.20.1, scene schema v2, GLB/glTF pipeline).",
        );
        state.log_info("project", boot_note);
        state.log_info(
            "controls",
            "Left-click (Select): Pick | Left-drag (Move/Rotate/Scale): Edit | Right-drag: Orbit | Middle/Shift+Right: Pan | Scroll: Zoom | F: Focus",
        );
        state
    }
}

impl EditorState {
    pub fn log_info(&mut self, source: &'static str, msg: impl Into<String>) {
        let text = msg.into();
        self.status_message = text.clone();
        self.push_log(ConsoleEntry::info(source, text));
    }

    pub fn log_warn(&mut self, source: &'static str, msg: impl Into<String>) {
        let text = msg.into();
        self.status_message = text.clone();
        self.push_log(ConsoleEntry::warn(source, text));
    }

    pub fn log_error(&mut self, source: &'static str, msg: impl Into<String>) {
        let text = msg.into();
        self.status_message = text.clone();
        self.push_log(ConsoleEntry::error(source, text));
    }

    fn push_log(&mut self, entry: ConsoleEntry) {
        const MAX_LOGS: usize = 250;
        if self.console.len() >= MAX_LOGS {
            self.console.remove(0);
        }
        self.console.push(entry);
    }

    pub fn error_count(&self) -> usize {
        self.console
            .iter()
            .filter(|e| e.level == LogLevel::Error)
            .count()
    }
}

impl Plugin for AetherScenePlugin {
    fn build(&self, app: &mut App) {
        app.insert_resource(ClearColor(Color::srgb(0.027, 0.039, 0.067)))
            // Bevy 0.18+/0.20 split AmbientLight: GlobalAmbientLight is the world resource.
            .insert_resource(GlobalAmbientLight {
                color: Color::srgb(0.55, 0.68, 0.90),
                brightness: 260.0,
                ..default()
            })
            .init_resource::<EditorState>()
            .init_resource::<EditorInputBlock>()
            .add_systems(Startup, build_first_world)
            .add_systems(
                Update,
                (
                    process_editor_actions,
                    prune_stale_selection,
                    sync_active_camera,
                    handle_editor_shortcuts,
                    handle_viewport_interaction,
                    update_editor_camera,
                    rotate_demo_cube,
                    draw_editor_gizmos,
                )
                    .chain(),
            );
    }
}

fn default_scene_objects() -> Vec<SceneObjectData> {
    let mut objects = vec![
        SceneObjectData {
            id: AetherEntityId::new(),
            name: "Ground Slab".to_string(),
            kind: ObjectKind::Ground,
            transform: TransformData::from_position(0.0, -0.15, 0.0),
            color_rgba: [0.055, 0.075, 0.11, 1.0],
            dimensions: [24.0, 0.2, 24.0],
            intensity: 0.0,
            asset_path: None,
        },
        SceneObjectData {
            id: AetherEntityId::new(),
            name: "Demo Cube".to_string(),
            kind: ObjectKind::DemoCube,
            transform: TransformData::from_position(0.0, 1.2, 0.0),
            color_rgba: [0.12, 0.72, 0.92, 1.0],
            dimensions: [1.8, 1.8, 1.8],
            intensity: 0.0,
            asset_path: None,
        },
    ];

    for (idx, (x, z, height)) in [
        (-4.0, -2.0, 2.5),
        (4.0, -2.0, 3.5),
        (-4.0, 3.0, 3.0),
        (4.0, 3.0, 2.0),
    ]
    .into_iter()
    .enumerate()
    {
        objects.push(SceneObjectData {
            id: AetherEntityId::new(),
            name: format!("Monolith {}", idx + 1),
            kind: ObjectKind::Block,
            transform: TransformData::from_position(x, height / 2.0, z),
            color_rgba: [0.22, 0.27, 0.37, 1.0],
            dimensions: [1.8, height, 1.8],
            intensity: 0.0,
            asset_path: None,
        });
    }

    objects.push(SceneObjectData {
        id: AetherEntityId::new(),
        name: "Key Directional Light".to_string(),
        kind: ObjectKind::DirectionalLight,
        transform: TransformData {
            position: [5.0, 9.0, 5.0],
            rotation_deg: [-52.0, 45.0, 0.0],
            scale: [1.0, 1.0, 1.0],
        },
        color_rgba: [0.95, 0.97, 1.0, 1.0],
        dimensions: [1.0, 1.0, 1.0],
        intensity: 12_000.0,
        asset_path: None,
    });

    objects
}

fn transform_from_data(data: &TransformData) -> Transform {
    let rotation = Quat::from_euler(
        EulerRot::YXZ,
        data.rotation_deg[1].to_radians(),
        data.rotation_deg[0].to_radians(),
        data.rotation_deg[2].to_radians(),
    );
    Transform {
        translation: Vec3::from_array(data.position),
        rotation,
        scale: Vec3::from_array(data.scale),
    }
}

pub fn data_from_transform(transform: &Transform) -> TransformData {
    let (y, x, z) = transform.rotation.to_euler(EulerRot::YXZ);
    TransformData {
        position: transform.translation.to_array(),
        rotation_deg: [x.to_degrees(), y.to_degrees(), z.to_degrees()],
        scale: transform.scale.to_array(),
    }
}

/// Validates and clamps a transform before applying it to the live Bevy world.
pub fn clamp_transform(transform: &mut Transform) {
    for component in [
        &mut transform.translation.x,
        &mut transform.translation.y,
        &mut transform.translation.z,
    ] {
        if !component.is_finite() {
            *component = 0.0;
        } else {
            *component = component.clamp(-MAX_WORLD_COORDINATE, MAX_WORLD_COORDINATE);
        }
    }
    for component in [
        &mut transform.scale.x,
        &mut transform.scale.y,
        &mut transform.scale.z,
    ] {
        if !component.is_finite() {
            *component = 1.0;
        } else {
            *component = component.clamp(MIN_OBJECT_SCALE, MAX_OBJECT_SCALE);
        }
    }
    if !transform.rotation.is_finite() {
        transform.rotation = Quat::IDENTITY;
    } else {
        transform.rotation = transform.rotation.normalize_or(Quat::IDENTITY);
    }
}

fn spawn_object_from_data(
    commands: &mut Commands,
    meshes: &mut Assets<Mesh>,
    materials: &mut Assets<StandardMaterial>,
    asset_server: &AssetServer,
    data: &SceneObjectData,
) -> Entity {
    let color = Color::srgba(
        data.color_rgba[0],
        data.color_rgba[1],
        data.color_rgba[2],
        data.color_rgba[3],
    );
    let mut transform = transform_from_data(&data.transform);
    clamp_transform(&mut transform);
    let metadata = AetherObject {
        id: data.id,
        name: data.name.clone(),
        kind: data.kind,
        color_rgba: data.color_rgba,
        dimensions: data.dimensions,
        intensity: data.intensity,
        asset_path: data.asset_path.clone(),
    };

    match data.kind {
        ObjectKind::Ground | ObjectKind::Cube | ObjectKind::Block => commands
            .spawn((
                metadata,
                Name::new(data.name.clone()),
                Mesh3d(meshes.add(Cuboid::new(
                    data.dimensions[0],
                    data.dimensions[1],
                    data.dimensions[2],
                ))),
                MeshMaterial3d(materials.add(StandardMaterial {
                    base_color: color,
                    perceptual_roughness: if data.kind == ObjectKind::Ground {
                        0.72
                    } else {
                        0.42
                    },
                    metallic: if data.kind == ObjectKind::Ground {
                        0.12
                    } else {
                        0.28
                    },
                    ..default()
                })),
                transform,
            ))
            .id(),

        ObjectKind::DemoCube => commands
            .spawn((
                metadata,
                DemoCube,
                Name::new(data.name.clone()),
                Mesh3d(meshes.add(Cuboid::new(
                    data.dimensions[0],
                    data.dimensions[1],
                    data.dimensions[2],
                ))),
                MeshMaterial3d(materials.add(StandardMaterial {
                    base_color: color,
                    perceptual_roughness: 0.28,
                    metallic: 0.65,
                    ..default()
                })),
                transform,
            ))
            .id(),

        ObjectKind::Sphere => commands
            .spawn((
                metadata,
                Name::new(data.name.clone()),
                Mesh3d(
                    meshes.add(
                        Sphere::new(data.dimensions[0] * 0.5)
                            .mesh()
                            .ico(4)
                            .expect("valid icosphere subdivisions"),
                    ),
                ),
                MeshMaterial3d(materials.add(StandardMaterial {
                    base_color: color,
                    perceptual_roughness: 0.30,
                    metallic: 0.55,
                    ..default()
                })),
                transform,
            ))
            .id(),

        ObjectKind::Cylinder => commands
            .spawn((
                metadata,
                Name::new(data.name.clone()),
                Mesh3d(meshes.add(Cylinder::new(
                    data.dimensions[0] * 0.5,
                    data.dimensions[1],
                ))),
                MeshMaterial3d(materials.add(StandardMaterial {
                    base_color: color,
                    perceptual_roughness: 0.38,
                    metallic: 0.45,
                    ..default()
                })),
                transform,
            ))
            .id(),

        ObjectKind::DirectionalLight => commands
            .spawn((
                metadata,
                Name::new(data.name.clone()),
                DirectionalLight {
                    color,
                    illuminance: data.intensity,
                    // Bevy 0.19+/0.20 renamed `shadows_enabled` to `shadow_maps_enabled`.
                    shadow_maps_enabled: true,
                    ..default()
                },
                transform,
            ))
            .id(),

        ObjectKind::PointLight => commands
            .spawn((
                metadata,
                Name::new(data.name.clone()),
                PointLight {
                    color,
                    intensity: data.intensity,
                    range: 28.0,
                    shadow_maps_enabled: true,
                    ..default()
                },
                transform,
            ))
            .id(),

        ObjectKind::Model => {
            if let Some(rel_path) = &data.asset_path {
                // Bevy 0.19+/0.20 renamed SceneRoot -> WorldAssetRoot.
                let scene_handle: Handle<WorldAsset> =
                    asset_server.load(GltfAssetLabel::Scene(0).from_asset(rel_path.clone()));
                commands
                    .spawn((
                        metadata,
                        Name::new(data.name.clone()),
                        WorldAssetRoot(scene_handle),
                        transform,
                    ))
                    .id()
            } else {
                // Safe fallback placeholder if a model entity lacks an asset_path.
                commands
                    .spawn((
                        metadata,
                        Name::new(data.name.clone()),
                        Mesh3d(meshes.add(Cuboid::new(1.0, 1.0, 1.0))),
                        MeshMaterial3d(materials.add(StandardMaterial {
                            base_color: Color::srgb(0.95, 0.35, 0.35),
                            ..default()
                        })),
                        transform,
                    ))
                    .id()
            }
        }
    }
}

fn build_first_world(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
    asset_server: Res<AssetServer>,
    mut state: ResMut<EditorState>,
) {
    let mut initial_selected = None;
    for obj in default_scene_objects() {
        let entity = spawn_object_from_data(
            &mut commands,
            &mut meshes,
            &mut materials,
            &asset_server,
            &obj,
        );
        if obj.kind == ObjectKind::DemoCube {
            initial_selected = Some(entity);
        }
    }
    state.selected = initial_selected;

    // 1. Editor Camera (active by default; never saved as gameplay camera).
    let editor_cam = EditorCamera::default();
    let mut editor_transform = Transform::default();
    editor_cam.apply_to(&mut editor_transform);
    commands.spawn((
        Name::new("Editor Camera"),
        Camera3d::default(),
        Camera {
            is_active: true,
            ..default()
        },
        editor_cam,
        editor_transform,
    ));

    // 2. Game Camera (strictly separate entity, inactive while authoring in Editor view).
    commands.spawn((
        Name::new("Game Camera"),
        Camera3d::default(),
        Camera {
            is_active: false,
            ..default()
        },
        GameCamera,
        Transform::from_xyz(0.0, 2.8, 10.5).looking_at(Vec3::new(0.0, 1.1, 0.0), Vec3::Y),
    ));
}

/// Ensures despawned entities can never leave stale selection/inspector state.
fn prune_stale_selection(
    mut state: ResMut<EditorState>,
    objects: Query<Entity, With<AetherObject>>,
) {
    if let Some(selected) = state.selected
        && objects.get(selected).is_err()
    {
        state.selected = None;
        state.validation_notice = None;
        state.log_warn("scene", "Cleared stale selection after entity despawn.");
    }
}

/// Keeps `EditorCamera` and `GameCamera` mutually exclusive on the primary viewport.
fn sync_active_camera(
    state: Res<EditorState>,
    mut editor_cams: Query<&mut Camera, (With<EditorCamera>, Without<GameCamera>)>,
    mut game_cams: Query<&mut Camera, (With<GameCamera>, Without<EditorCamera>)>,
) {
    let show_editor = state.camera_mode == ActiveCameraMode::Editor;
    for mut cam in &mut editor_cams {
        cam.is_active = show_editor;
    }
    for mut cam in &mut game_cams {
        cam.is_active = !show_editor;
    }
}

fn process_editor_actions(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
    asset_server: Res<AssetServer>,
    mut state: ResMut<EditorState>,
    mut objects: Query<(Entity, &AetherObject, &mut Transform)>,
) {
    let Some(action) = state.pending_action.take() else {
        return;
    };

    match action {
        EditorAction::Spawn(kind) => {
            let idx = state.spawn_counter;
            state.spawn_counter += 1;
            let offset_x = ((idx as f32 * 1.9) % 8.0) - 4.0;
            let offset_z = ((idx as f32 * 2.3) % 6.0) - 3.0;
            let (name, y, color, dims, intensity) = match kind {
                ObjectKind::Cube => (
                    format!("Cube {idx}"),
                    0.75,
                    [0.24, 0.76, 0.94, 1.0],
                    [1.5, 1.5, 1.5],
                    0.0,
                ),
                ObjectKind::Sphere => (
                    format!("Sphere {idx}"),
                    0.9,
                    [0.54, 0.44, 0.96, 1.0],
                    [1.4, 1.4, 1.4],
                    0.0,
                ),
                ObjectKind::Cylinder => (
                    format!("Cylinder {idx}"),
                    0.9,
                    [0.32, 0.62, 0.85, 1.0],
                    [1.2, 1.8, 1.2],
                    0.0,
                ),
                ObjectKind::Block => (
                    format!("Block {idx}"),
                    1.25,
                    [0.22, 0.27, 0.37, 1.0],
                    [1.8, 2.5, 1.8],
                    0.0,
                ),
                ObjectKind::PointLight => (
                    format!("Point Light {idx}"),
                    3.2,
                    [0.45, 0.88, 1.0, 1.0],
                    [0.5, 0.5, 0.5],
                    850_000.0,
                ),
                ObjectKind::DirectionalLight => (
                    format!("Directional Light {idx}"),
                    8.0,
                    [0.95, 0.97, 1.0, 1.0],
                    [1.0, 1.0, 1.0],
                    10_000.0,
                ),
                ObjectKind::DemoCube | ObjectKind::Ground | ObjectKind::Model => (
                    format!("{} {idx}", kind.label()),
                    1.0,
                    [0.12, 0.72, 0.92, 1.0],
                    [1.8, 1.8, 1.8],
                    0.0,
                ),
            };

            let data = SceneObjectData {
                id: AetherEntityId::new(),
                name: name.clone(),
                kind,
                transform: TransformData::from_position(offset_x, y, offset_z),
                color_rgba: color,
                dimensions: dims,
                intensity,
                asset_path: None,
            };

            let entity = spawn_object_from_data(
                &mut commands,
                &mut meshes,
                &mut materials,
                &asset_server,
                &data,
            );
            state.selected = Some(entity);
            state.dirty = true;
            state.log_info("scene", format!("Spawned {name} ({}).", kind.label()));
        }

        EditorAction::DeleteSelected => {
            if let Some(selected) = state.selected.take() {
                if let Ok((_, meta, _)) = objects.get(selected) {
                    let removed = meta.name.clone();
                    commands.entity(selected).despawn();
                    state.dirty = true;
                    state.validation_notice = None;
                    state.log_info("scene", format!("Deleted object: {removed}."));
                } else {
                    state.log_warn("scene", "Selected entity no longer exists.");
                }
            }
        }

        EditorAction::ResetSelectedTransform => {
            if let Some(selected) = state.selected
                && let Ok((_, meta, mut transform)) = objects.get_mut(selected)
            {
                let name = meta.name.clone();
                let y = if meta.kind == ObjectKind::Ground {
                    -0.15
                } else {
                    meta.dimensions[1] * 0.5
                };
                transform.translation = Vec3::new(0.0, y, 0.0);
                transform.rotation = Quat::IDENTITY;
                transform.scale = Vec3::ONE;
                state.dirty = true;
                state.log_info("transform", format!("Reset transform for {name}."));
            }
        }

        EditorAction::SaveScene => {
            let mut doc = capture_scene_document_v2(&state, &objects);
            let backups_dir = state.active_project.as_ref().map(|ws| ws.backups_dir());
            match save_scene_atomic(&state.scene_path, &mut doc, backups_dir.as_deref()) {
                Ok(()) => {
                    if let Some(ws) = state.active_project.as_mut()
                        && let Err(err) = ws.touch_and_save_manifest()
                    {
                        state.log_warn("project", format!("Scene saved, manifest touch failed: {err}"));
                    }
                    state.dirty = false;
                    state.scene_schema_version = doc.schema_version;
                    let path_display = state.scene_path.display().to_string();
                    state.log_info(
                        "io",
                        format!(
                            "Saved scene v{} ({} entities) to {path_display}.",
                            doc.schema_version,
                            doc.entities.len()
                        ),
                    );
                }
                Err(err) => {
                    state.log_error("io", format!("Failed to save scene: {err}"));
                }
            }
        }

        EditorAction::LoadScene => match load_scene_with_migration(&state.scene_path) {
            Ok(loaded) => {
                for (entity, _, _) in &objects {
                    commands.entity(entity).despawn();
                }
                let mut first = None;
                for entity_v2 in &loaded.document.entities {
                    let obj = SceneObjectData {
                        id: entity_v2.entity_id,
                        name: entity_v2.name.clone(),
                        kind: entity_v2.kind,
                        transform: entity_v2.transform,
                        color_rgba: entity_v2.color_rgba,
                        dimensions: entity_v2.dimensions,
                        intensity: entity_v2.intensity,
                        asset_path: entity_v2.asset_path.clone(),
                    };
                    let entity = spawn_object_from_data(
                        &mut commands,
                        &mut meshes,
                        &mut materials,
                        &asset_server,
                        &obj,
                    );
                    if first.is_none() {
                        first = Some(entity);
                    }
                }
                state.scene_name = loaded.document.scene_name;
                state.scene_schema_version = loaded.document.schema_version;
                state.selected = first;
                state.dirty = loaded.migrated_from.is_some();
                state.validation_notice = None;
                let path_display = state.scene_path.display().to_string();
                if let Some(old_ver) = loaded.migrated_from {
                    state.log_warn(
                        "migration",
                        format!(
                            "Migrated scene v{old_ver} -> v{} in memory from {path_display}. Save to persist upgraded format.",
                            loaded.document.schema_version
                        ),
                    );
                } else {
                    state.log_info(
                        "io",
                        format!(
                            "Loaded {} entities (v{}) from {path_display}.",
                            loaded.document.entities.len(),
                            loaded.document.schema_version
                        ),
                    );
                }
            }
            Err(err) => {
                state.log_error("io", format!("Failed to load scene: {err}"));
            }
        },

        EditorAction::CreateProjectLayout => {
            let root = PathBuf::from(&state.project.name);
            match ProjectWorkspace::create(&root, &state.project.name) {
                Ok(ws) => {
                    let mut doc = capture_scene_document_v2(&state, &objects);
                    let scene_path = ws.default_scene_path();
                    if let Err(err) = save_scene_atomic(&scene_path, &mut doc, Some(&ws.backups_dir())) {
                        state.log_error("project", format!("Created project, failed to save initial scene: {err}"));
                    }
                    let reg = AssetRegistry::new();
                    let _ = reg.save_atomic(&ws.root_dir, Some(&ws.backups_dir()));
                    state.scene_path = scene_path;
                    state.asset_audit = reg.verify_integrity(&ws.root_dir);
                    state.asset_registry = reg;
                    state.dirty = false;
                    let manifest_display = ws.manifest_path.display().to_string();
                    state.active_project = Some(ws);
                    state.log_info(
                        "project",
                        format!("Initialized .aether project layout at {manifest_display}."),
                    );
                }
                Err(err) => {
                    state.log_error("project", format!("Failed to initialize project: {err}"));
                }
            }
        }

        EditorAction::AuditAssets => {
            if let Some(ws) = &state.active_project {
                match AssetRegistry::load(&ws.root_dir) {
                    Ok(reg) => {
                        let report = reg.verify_integrity(&ws.root_dir);
                        let summary = format!(
                            "Asset audit: {} entries, {} missing, {} modified, {} duplicate IDs.",
                            report.total_entries,
                            report.missing_paths.len(),
                            report.hash_mismatches.len(),
                            report.duplicate_ids.len()
                        );
                        if report.is_clean() {
                            state.log_info("assets", summary);
                        } else {
                            state.log_warn("assets", summary);
                        }
                        state.asset_registry = reg;
                        state.asset_audit = report;
                    }
                    Err(err) => state.log_error("assets", format!("Failed to load asset registry: {err}")),
                }
            } else {
                state.log_warn("assets", "Open or initialize a .aether project to audit registered assets.");
            }
        }

        EditorAction::ImportGltfModel(source_path) => {
            if let Some(ws) = &state.active_project {
                match import_model(ws, &source_path, ImportPolicy::CopyIntoProject, None, None) {
                    Ok(outcome) => {
                        let rel = outcome.manifest.source.relative_path.clone();
                        let display = outcome.manifest.display_name.clone();
                        let mut msg = format!(
                            "Imported '{display}' -> {rel} (license: {}, review_required: {}).",
                            outcome.manifest.license.identifier,
                            outcome.manifest.license.review_required
                        );
                        if !outcome.missing_dependencies.is_empty() {
                            msg.push_str(&format!(
                                " Missing deps: {}.",
                                outcome.missing_dependencies.join(", ")
                            ));
                        }
                        if outcome.missing_dependencies.is_empty() {
                            state.log_info("import", msg);
                        } else {
                            state.log_warn("import", msg);
                        }
                        for warning in outcome.warnings {
                            state.log_warn("import", warning);
                        }
                        if let Ok(reg) = AssetRegistry::load(&ws.root_dir) {
                            state.asset_audit = reg.verify_integrity(&ws.root_dir);
                            state.asset_registry = reg;
                        }
                        state.import_path_input.clear();
                    }
                    Err(err) => {
                        state.log_error("import", format!("GLB/glTF import failed: {err}"));
                    }
                }
            } else {
                state.log_warn(
                    "import",
                    "Open or initialize a .aether project before importing GLB/glTF models.",
                );
            }
        }

        EditorAction::SpawnRegisteredModel {
            relative_path,
            display_name,
        } => {
            let full_asset_path = if let Some(ws) = &state.active_project {
                ws.root_dir
                    .join(&relative_path)
                    .to_string_lossy()
                    .replace('\\', "/")
            } else {
                relative_path.clone()
            };
            let data = SceneObjectData {
                id: AetherEntityId::new(),
                name: display_name.clone(),
                kind: ObjectKind::Model,
                transform: TransformData::from_position(0.0, 0.0, 0.0),
                color_rgba: [1.0, 1.0, 1.0, 1.0],
                dimensions: [1.5, 1.5, 1.5],
                intensity: 0.0,
                asset_path: Some(full_asset_path.clone()),
            };
            let entity = spawn_object_from_data(
                &mut commands,
                &mut meshes,
                &mut materials,
                &asset_server,
                &data,
            );
            state.selected = Some(entity);
            state.dirty = true;
            state.log_info(
                "scene",
                format!("Spawned GLB/glTF model '{display_name}' ({full_asset_path})."),
            );
        }

        EditorAction::NewDefaultScene => {
            for (entity, _, _) in &objects {
                commands.entity(entity).despawn();
            }
            let mut hero = None;
            for obj in default_scene_objects() {
                let entity = spawn_object_from_data(
                    &mut commands,
                    &mut meshes,
                    &mut materials,
                    &asset_server,
                    &obj,
                );
                if obj.kind == ObjectKind::DemoCube {
                    hero = Some(entity);
                }
            }
            state.selected = hero;
            state.scene_name = "Main Scene".to_string();
            state.dirty = false;
            state.sim_time = 0.0;
            state.validation_notice = None;
            state.log_info("scene", "Reset scene to AETHER FORGE default layout.");
        }
    }
}

fn capture_scene_document_v2(
    state: &EditorState,
    objects: &Query<(Entity, &AetherObject, &mut Transform)>,
) -> SceneDocumentV2 {
    let mut entities = Vec::new();
    for (_entity, meta, transform) in objects {
        entities.push(SceneEntityV2 {
            entity_id: meta.id,
            name: meta.name.clone(),
            kind: meta.kind,
            transform: data_from_transform(transform),
            color_rgba: meta.color_rgba,
            dimensions: meta.dimensions,
            intensity: meta.intensity,
            tags: Vec::new(),
            asset_path: meta.asset_path.clone(),
        });
    }
    entities.sort_by(|a, b| a.name.cmp(&b.name));
    SceneDocumentV2::new(&state.scene_name, entities)
}

fn handle_editor_shortcuts(
    keys: Res<ButtonInput<KeyCode>>,
    input_block: Res<EditorInputBlock>,
    mut state: ResMut<EditorState>,
) {
    if input_block.wants_keyboard {
        return;
    }

    if keys.just_pressed(KeyCode::KeyQ) {
        state.active_tool = EditorTool::Select;
    } else if keys.just_pressed(KeyCode::KeyW) {
        state.active_tool = EditorTool::Move;
    } else if keys.just_pressed(KeyCode::KeyE) {
        state.active_tool = EditorTool::Rotate;
    } else if keys.just_pressed(KeyCode::KeyR) {
        state.active_tool = EditorTool::Scale;
    } else if keys.just_pressed(KeyCode::Space) {
        state.playing = !state.playing;
        let mode = if state.playing { "Playing" } else { "Paused" };
        state.log_info("sim", format!("Simulation {mode}."));
    } else if keys.just_pressed(KeyCode::KeyF) {
        state.focus_requested = true;
    } else if keys.just_pressed(KeyCode::KeyC) {
        state.camera_mode = match state.camera_mode {
            ActiveCameraMode::Editor => ActiveCameraMode::Game,
            ActiveCameraMode::Game => ActiveCameraMode::Editor,
        };
    } else if keys.just_pressed(KeyCode::Delete) {
        state.pending_action = Some(EditorAction::DeleteSelected);
    }
}

/// Pure ray vs oriented-radius proxy intersection used for reliable zero-extra-dep picking.
fn ray_intersects_sphere(origin: Vec3, dir: Vec3, center: Vec3, radius: f32) -> Option<f32> {
    let oc = origin - center;
    let b = oc.dot(dir);
    let c = oc.length_squared() - radius * radius;
    let discriminant = b * b - c;
    if discriminant < 0.0 {
        return None;
    }
    let t = -b - discriminant.sqrt();
    if t >= 0.0 { Some(t) } else { None }
}

/// Pure picking helper separated for headless unit testing.
fn pick_closest_hit(
    ray_origin: Vec3,
    ray_dir: Vec3,
    candidates: impl IntoIterator<Item = (Entity, Vec3, f32)>,
) -> Option<Entity> {
    let dir = ray_dir.normalize_or_zero();
    if dir == Vec3::ZERO {
        return None;
    }
    let mut best: Option<(f32, Entity)> = None;
    for (entity, center, radius) in candidates {
        if let Some(t) = ray_intersects_sphere(ray_origin, dir, center, radius.max(0.25))
            && best.is_none_or(|(best_t, _)| t < best_t)
        {
            best = Some((t, entity));
        }
    }
    best.map(|(_, e)| e)
}

/// Handles real viewport picking (`Select`) and live transform editing (`Move`/`Rotate`/`Scale`).
fn handle_viewport_interaction(
    mouse_buttons: Res<ButtonInput<MouseButton>>,
    mut motion_reader: MessageReader<MouseMotion>,
    input_block: Res<EditorInputBlock>,
    windows: Query<&Window, With<PrimaryWindow>>,
    editor_cams: Query<(&Camera, &GlobalTransform, &EditorCamera)>,
    mut state: ResMut<EditorState>,
    mut objects: Query<(Entity, &AetherObject, &mut Transform)>,
) {
    let mut drag_delta = Vec2::ZERO;
    for msg in motion_reader.read() {
        drag_delta += msg.delta;
    }

    if state.camera_mode != ActiveCameraMode::Editor || input_block.wants_pointer {
        return;
    }

    let Ok((camera, cam_global, editor_cam)) = editor_cams.single() else {
        return;
    };

    match state.active_tool {
        EditorTool::Select => {
            if mouse_buttons.just_pressed(MouseButton::Left)
                && let Ok(window) = windows.single()
                && let Some(cursor_pos) = window.cursor_position()
                && let Ok(ray) = camera.viewport_to_world(cam_global, cursor_pos)
            {
                let picked = pick_closest_hit(
                    ray.origin,
                    ray.direction.as_vec3(),
                    objects
                        .iter()
                        .filter(|(_, meta, _)| meta.kind != ObjectKind::Ground)
                        .map(|(entity, meta, transform)| {
                            let max_dim = meta
                                .dimensions
                                .into_iter()
                                .fold(0.5_f32, f32::max)
                                * transform.scale.max_element();
                            (entity, transform.translation, max_dim * 0.65)
                        }),
                );
                if let Some(entity) = picked {
                    state.selected = Some(entity);
                }
            }
        }

        EditorTool::Move | EditorTool::Rotate | EditorTool::Scale => {
            if mouse_buttons.pressed(MouseButton::Left)
                && drag_delta.length_squared() > f32::EPSILON
                && let Some(selected) = state.selected
                && let Ok((_, _, mut transform)) = objects.get_mut(selected)
            {
                match state.active_tool {
                    EditorTool::Move => {
                        let right = cam_global.right().as_vec3();
                        let up = cam_global.up().as_vec3();
                        let speed = editor_cam.distance * 0.0016;
                        transform.translation += (right * drag_delta.x - up * drag_delta.y) * speed;
                    }
                    EditorTool::Rotate => {
                        transform.rotate_y(drag_delta.x * 0.01);
                        transform.rotate_x(drag_delta.y * 0.01);
                    }
                    EditorTool::Scale => {
                        let factor = (1.0 + (drag_delta.x - drag_delta.y) * 0.005).clamp(0.5, 1.5);
                        transform.scale *= Vec3::splat(factor);
                    }
                    EditorTool::Select => {}
                }
                clamp_transform(&mut transform);
                state.dirty = true;
            }
        }
    }
}

fn update_editor_camera(
    mouse_buttons: Res<ButtonInput<MouseButton>>,
    keys: Res<ButtonInput<KeyCode>>,
    mut motion_reader: MessageReader<MouseMotion>,
    mut wheel_reader: MessageReader<MouseWheel>,
    input_block: Res<EditorInputBlock>,
    mut state: ResMut<EditorState>,
    mut cameras: Query<(&mut EditorCamera, &mut Transform)>,
    targets: Query<&Transform, (With<AetherObject>, Without<EditorCamera>)>,
) {
    let Ok((mut cam, mut cam_transform)) = cameras.single_mut() else {
        return;
    };

    let mut motion_delta = Vec2::ZERO;
    for msg in motion_reader.read() {
        motion_delta += msg.delta;
    }

    let mut scroll_delta = 0.0;
    for msg in wheel_reader.read() {
        scroll_delta += match msg.unit {
            MouseScrollUnit::Line => msg.y * 1.4,
            MouseScrollUnit::Pixel => msg.y * 0.025,
        };
    }

    if state.focus_requested {
        state.focus_requested = false;
        state.camera_mode = ActiveCameraMode::Editor;
        if let Some(selected) = state.selected
            && let Ok(target_transform) = targets.get(selected)
        {
            cam.focus = target_transform.translation;
            cam.distance = 9.0;
        }
    }

    if state.camera_mode != ActiveCameraMode::Editor || input_block.wants_pointer {
        cam.apply_to(&mut cam_transform);
        return;
    }

    let shift = keys.pressed(KeyCode::ShiftLeft) || keys.pressed(KeyCode::ShiftRight);
    let panning = mouse_buttons.pressed(MouseButton::Middle)
        || (mouse_buttons.pressed(MouseButton::Right) && shift);
    let orbiting = mouse_buttons.pressed(MouseButton::Right) && !shift;

    if orbiting {
        cam.yaw -= motion_delta.x * 0.006;
        cam.pitch = (cam.pitch + motion_delta.y * 0.006).clamp(-1.42, 1.42);
    } else if panning {
        let right = cam_transform.right().as_vec3();
        let up = cam_transform.up().as_vec3();
        let pan_scale = cam.distance * 0.0014;
        cam.focus += (-right * motion_delta.x + up * motion_delta.y) * pan_scale;
    }

    if scroll_delta.abs() > f32::EPSILON {
        cam.distance = (cam.distance - scroll_delta * (cam.distance * 0.1)).clamp(2.0, 120.0);
    }

    cam.apply_to(&mut cam_transform);
}

fn rotate_demo_cube(
    time: Res<Time>,
    mut state: ResMut<EditorState>,
    mut cubes: Query<&mut Transform, With<DemoCube>>,
) {
    if !state.playing {
        return;
    }
    let dt = time.delta_secs();
    state.sim_time += dt as f64;
    for mut transform in &mut cubes {
        transform.rotate_y(dt * 0.45);
        transform.rotate_x(dt * 0.12);
    }
}

fn draw_editor_gizmos(
    mut gizmos: Gizmos,
    state: Res<EditorState>,
    objects: Query<(&AetherObject, &Transform)>,
    game_cameras: Query<&Transform, With<GameCamera>>,
) {
    if state.camera_mode != ActiveCameraMode::Editor {
        return;
    }

    if state.show_grid {
        let grid_color = Color::srgba(0.14, 0.21, 0.31, 0.55);
        let half = 12;
        for i in -half..=half {
            let v = i as f32;
            let color = if i == 0 {
                Color::srgba(0.13, 0.83, 0.93, 0.45)
            } else {
                grid_color
            };
            gizmos.line(Vec3::new(v, 0.0, -12.0), Vec3::new(v, 0.0, 12.0), color);
            gizmos.line(Vec3::new(-12.0, 0.0, v), Vec3::new(12.0, 0.0, v), color);
        }
        gizmos.axes(Transform::from_xyz(0.0, 0.01, 0.0), 1.8);
    }

    // Visualize the separated Game Camera inside the Editor viewport.
    for cam_transform in &game_cameras {
        gizmos.sphere(
            Isometry3d::from_translation(cam_transform.translation),
            0.35,
            Color::srgb(0.49, 0.36, 1.0),
        );
        let forward = cam_transform.forward().as_vec3();
        gizmos.line(
            cam_transform.translation,
            cam_transform.translation + forward * 1.8,
            Color::srgb(0.49, 0.36, 1.0),
        );
    }

    if let Some(selected) = state.selected
        && let Ok((meta, transform)) = objects.get(selected)
    {
        let highlight = Color::srgb(0.13, 0.83, 0.93);
        if meta.kind.is_light() {
            gizmos.sphere(
                Isometry3d::from_translation(transform.translation),
                0.6,
                highlight,
            );
        } else {
            let mut box_transform = *transform;
            box_transform.scale *= Vec3::from_array(meta.dimensions) * 1.04;
            gizmos.cube(box_transform, highlight);
        }
        gizmos.axes(*transform, 1.5);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_scene_contains_required_demo_entities() {
        let objects = default_scene_objects();
        assert!(objects.iter().any(|o| o.name == "Ground Slab"));
        assert!(objects.iter().any(|o| o.kind == ObjectKind::DemoCube));
        assert!(objects.iter().any(|o| o.kind == ObjectKind::DirectionalLight));
        assert_eq!(objects.iter().filter(|o| o.kind == ObjectKind::Block).count(), 4);
    }

    #[test]
    fn prune_stale_selection_clears_despawned_entity() {
        let mut app = App::new();
        app.add_plugins(MinimalPlugins)
            .init_resource::<EditorState>()
            .add_systems(Update, prune_stale_selection);

        let entity = app
            .world_mut()
            .spawn((
                AetherObject {
                    id: AetherEntityId::new(),
                    name: "Temp".to_string(),
                    kind: ObjectKind::Cube,
                    color_rgba: [1.0, 1.0, 1.0, 1.0],
                    dimensions: [1.0, 1.0, 1.0],
                    intensity: 0.0,
                    asset_path: None,
                },
                Transform::default(),
            ))
            .id();

        app.world_mut().resource_mut::<EditorState>().selected = Some(entity);
        app.world_mut().despawn(entity);
        app.update();

        assert_eq!(app.world().resource::<EditorState>().selected, None);
    }

    #[test]
    fn sync_active_camera_separates_editor_and_game_cameras() {
        let mut app = App::new();
        app.add_plugins(MinimalPlugins)
            .init_resource::<EditorState>()
            .add_systems(Update, sync_active_camera);

        let editor_cam = app
            .world_mut()
            .spawn((
                Camera {
                    is_active: true,
                    ..default()
                },
                EditorCamera::default(),
            ))
            .id();
        let game_cam = app
            .world_mut()
            .spawn((
                Camera {
                    is_active: false,
                    ..default()
                },
                GameCamera,
            ))
            .id();

        app.world_mut().resource_mut::<EditorState>().camera_mode = ActiveCameraMode::Game;
        app.update();

        assert!(!app.world().get::<Camera>(editor_cam).unwrap().is_active);
        assert!(app.world().get::<Camera>(game_cam).unwrap().is_active);

        app.world_mut().resource_mut::<EditorState>().camera_mode = ActiveCameraMode::Editor;
        app.update();

        assert!(app.world().get::<Camera>(editor_cam).unwrap().is_active);
        assert!(!app.world().get::<Camera>(game_cam).unwrap().is_active);
    }

    #[test]
    fn pick_closest_hit_selects_nearest_entity() {
        let mut world = World::new();
        let near = world.spawn_empty().id();
        let far = world.spawn_empty().id();

        let hit = pick_closest_hit(
            Vec3::new(0.0, 0.0, 10.0),
            Vec3::new(0.0, 0.0, -1.0),
            [
                (far, Vec3::new(0.0, 0.0, -5.0), 1.0),
                (near, Vec3::new(0.0, 0.0, 2.0), 1.0),
            ],
        );
        assert_eq!(hit, Some(near));
    }

    #[test]
    fn clamp_transform_sanitizes_invalid_values() {
        let mut t = Transform {
            translation: Vec3::new(f32::NAN, 99_999.0, -99_999.0),
            rotation: Quat::from_xyzw(f32::NAN, 0.0, 0.0, 1.0),
            scale: Vec3::new(0.0, f32::INFINITY, 9_999.0),
        };
        clamp_transform(&mut t);

        assert_eq!(t.translation.x, 0.0);
        assert_eq!(t.translation.y, MAX_WORLD_COORDINATE);
        assert_eq!(t.translation.z, -MAX_WORLD_COORDINATE);
        assert_eq!(t.rotation, Quat::IDENTITY);
        assert_eq!(t.scale.x, MIN_OBJECT_SCALE);
        assert_eq!(t.scale.y, 1.0);
        assert_eq!(t.scale.z, MAX_OBJECT_SCALE);
    }
}
