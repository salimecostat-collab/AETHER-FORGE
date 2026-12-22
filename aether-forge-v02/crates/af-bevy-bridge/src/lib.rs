//! The single integration boundary between AETHER runtime/editor services and Bevy.
//!
//! All `bevy_egui` editor chrome is encapsulated here so `af-foundation` and
//! `af-scene` remain free of UI framework dependencies. No second renderer or
//! parallel ECS is created: panels frame the single live Bevy 3D viewport.

use af_foundation::{
    AETHER_PRODUCT_NAME, AETHER_VERSION, EditorTool, LogLevel, MAX_OBJECT_NAME_LEN,
    MAX_OBJECT_SCALE, MAX_WORLD_COORDINATE, MIN_OBJECT_SCALE, ObjectKind,
};
use af_scene::{
    ActiveCameraMode, AetherObject, AetherScenePlugin, BottomTab, EditorAction, EditorInputBlock,
    EditorState, clamp_transform,
};
use bevy::prelude::*;
use bevy_egui::{EguiContexts, EguiPlugin, EguiPrimaryContextPass, egui};

/// Installs the core AETHER runtime scene systems without editor UI chrome.
pub struct AetherRuntimePlugin;

impl Plugin for AetherRuntimePlugin {
    fn build(&self, app: &mut App) {
        app.add_plugins(AetherScenePlugin);
    }
}

/// Installs the native dark futuristic AETHER FORGE 0.2 desktop editor shell.
pub struct AetherEditorUiPlugin;

#[derive(Resource, Default)]
struct ThemeApplied(bool);

impl Plugin for AetherEditorUiPlugin {
    fn build(&self, app: &mut App) {
        app.add_plugins(EguiPlugin::default())
            .init_resource::<ThemeApplied>()
            .add_systems(EguiPrimaryContextPass, render_editor_shell);
    }
}

// AETHER FORGE visual palette (graphite dark + restrained electric cyan + subtle violet).
const BG_SHELL: egui::Color32 = egui::Color32::from_rgb(10, 14, 23);
const BG_SURFACE: egui::Color32 = egui::Color32::from_rgb(15, 21, 34);
const BG_ELEVATED: egui::Color32 = egui::Color32::from_rgb(22, 31, 48);
const BORDER_SUBTLE: egui::Color32 = egui::Color32::from_rgb(35, 48, 72);
const TEXT_PRIMARY: egui::Color32 = egui::Color32::from_rgb(232, 238, 248);
const TEXT_MUTED: egui::Color32 = egui::Color32::from_rgb(142, 158, 184);
const ACCENT_CYAN: egui::Color32 = egui::Color32::from_rgb(34, 211, 238);
const ACCENT_VIOLET: egui::Color32 = egui::Color32::from_rgb(124, 92, 255);
const COLOR_OK: egui::Color32 = egui::Color32::from_rgb(52, 211, 153);
const COLOR_WARN: egui::Color32 = egui::Color32::from_rgb(250, 204, 21);
const COLOR_ERROR: egui::Color32 = egui::Color32::from_rgb(248, 113, 113);

fn apply_aether_theme(ctx: &egui::Context) {
    let mut visuals = egui::Visuals::dark();
    visuals.window_fill = BG_SURFACE;
    visuals.panel_fill = BG_SHELL;
    visuals.faint_bg_color = BG_SURFACE;
    visuals.extreme_bg_color = egui::Color32::from_rgb(6, 9, 15);

    visuals.widgets.noninteractive.bg_fill = BG_SURFACE;
    visuals.widgets.noninteractive.bg_stroke = egui::Stroke::new(1.0, BORDER_SUBTLE);
    visuals.widgets.noninteractive.fg_stroke = egui::Stroke::new(1.0, TEXT_PRIMARY);

    visuals.widgets.inactive.bg_fill = BG_ELEVATED;
    visuals.widgets.inactive.bg_stroke = egui::Stroke::new(1.0, BORDER_SUBTLE);
    visuals.widgets.inactive.fg_stroke = egui::Stroke::new(1.0, TEXT_PRIMARY);

    visuals.widgets.hovered.bg_fill = egui::Color32::from_rgb(29, 43, 66);
    visuals.widgets.hovered.bg_stroke = egui::Stroke::new(1.0, ACCENT_CYAN);
    visuals.widgets.hovered.fg_stroke = egui::Stroke::new(1.0, TEXT_PRIMARY);

    visuals.widgets.active.bg_fill = egui::Color32::from_rgb(16, 62, 78);
    visuals.widgets.active.bg_stroke = egui::Stroke::new(1.0, ACCENT_CYAN);
    visuals.widgets.active.fg_stroke = egui::Stroke::new(1.0, TEXT_PRIMARY);

    visuals.selection.bg_fill = egui::Color32::from_rgba_unmultiplied(34, 211, 238, 52);
    visuals.selection.stroke = egui::Stroke::new(1.0, ACCENT_CYAN);

    ctx.set_visuals(visuals);
}

fn render_editor_shell(
    mut contexts: EguiContexts,
    mut theme_applied: ResMut<ThemeApplied>,
    mut state: ResMut<EditorState>,
    mut input_block: ResMut<EditorInputBlock>,
    mut objects: Query<(Entity, &mut AetherObject, &mut Transform)>,
) -> Result {
    let ctx = contexts.ctx_mut()?;
    if !theme_applied.0 {
        apply_aether_theme(ctx);
        theme_applied.0 = true;
    }

    // Defensive check in case an entity was despawned after Update's prune system ran.
    if let Some(selected) = state.selected
        && objects.get(selected).is_err()
    {
        state.selected = None;
        state.validation_notice = None;
    }

    render_top_toolbar(ctx, &mut state);
    render_bottom_dock(ctx, &mut state);
    render_hierarchy_panel(ctx, &mut state, &objects);
    render_inspector_panel(ctx, &mut state, &mut objects);

    // Intentionally omit `egui::CentralPanel` so the live Bevy 3D viewport renders
    // unobstructed inside the remaining central rectangle.
    input_block.wants_pointer = ctx.wants_pointer_input() || ctx.is_pointer_over_area();
    input_block.wants_keyboard = ctx.wants_keyboard_input();

    Ok(())
}

fn render_top_toolbar(ctx: &egui::Context, state: &mut EditorState) {
    let frame = egui::Frame::default()
        .fill(BG_SHELL)
        .stroke(egui::Stroke::new(1.0, BORDER_SUBTLE))
        .inner_margin(egui::Margin::symmetric(10, 6));

    egui::Panel::top("aether_top_toolbar")
        .frame(frame)
        .resizable(false)
        .show(ctx, |ui| {
            ui.horizontal_wrapped(|ui| {
                // Brand identity
                ui.colored_label(
                    ACCENT_CYAN,
                    egui::RichText::new(format!("{AETHER_PRODUCT_NAME} {AETHER_VERSION}")).strong(),
                );
                ui.separator();

                // Project name + explicit clean/dirty save indicator
                ui.label(egui::RichText::new(&state.project.name).color(TEXT_PRIMARY));
                ui.label(egui::RichText::new(format!("/ {}", state.scene_name)).color(TEXT_MUTED));
                let (save_label, save_color) = if state.dirty {
                    ("● Unsaved *", COLOR_WARN)
                } else {
                    ("● Saved", COLOR_OK)
                };
                ui.colored_label(save_color, egui::RichText::new(save_label).small());

                ui.separator();

                // Active viewport tool selector (all 4 tools drive live viewport interaction)
                for tool in [
                    EditorTool::Select,
                    EditorTool::Move,
                    EditorTool::Rotate,
                    EditorTool::Scale,
                ] {
                    let selected = state.active_tool == tool;
                    let label = format!("{} [{}]", tool.label(), tool.shortcut());
                    if ui.selectable_label(selected, label).clicked() {
                        state.active_tool = tool;
                    }
                }

                ui.separator();

                // Separated Editor Camera vs Game Camera switcher
                if ui
                    .selectable_label(
                        state.camera_mode == ActiveCameraMode::Editor,
                        "Editor Cam",
                    )
                    .clicked()
                {
                    state.camera_mode = ActiveCameraMode::Editor;
                }
                if ui
                    .selectable_label(state.camera_mode == ActiveCameraMode::Game, "Game Cam [C]")
                    .clicked()
                {
                    state.camera_mode = ActiveCameraMode::Game;
                }

                ui.separator();

                // Simulation play/pause toggle + live readout
                let sim_label = if state.playing { "Pause" } else { "Play" };
                let sim_color = if state.playing {
                    ACCENT_CYAN
                } else {
                    ACCENT_VIOLET
                };
                if ui
                    .button(egui::RichText::new(sim_label).color(sim_color).strong())
                    .clicked()
                {
                    state.playing = !state.playing;
                    let status = if state.playing { "Playing" } else { "Paused" };
                    state.log_info("sim", format!("Simulation {status}."));
                }
                ui.label(
                    egui::RichText::new(format!("{:.1}s", state.sim_time))
                        .color(TEXT_MUTED)
                        .monospace()
                        .small(),
                );
                ui.checkbox(&mut state.show_grid, "Grid");

                ui.separator();

                // Spawn menu (menus auto-close on click in egui 0.32+)
                ui.menu_button("+ Spawn", |ui| {
                    for kind in [
                        ObjectKind::Cube,
                        ObjectKind::Sphere,
                        ObjectKind::Cylinder,
                        ObjectKind::Block,
                        ObjectKind::PointLight,
                    ] {
                        if ui.button(kind.label()).clicked() {
                            state.pending_action = Some(EditorAction::Spawn(kind));
                        }
                    }
                });

                ui.separator();

                // Local JSON scene persistence
                if ui.button("Save").clicked() {
                    state.pending_action = Some(EditorAction::SaveScene);
                }
                if ui.button("Load").clicked() {
                    state.pending_action = Some(EditorAction::LoadScene);
                }
                if ui.button("Reset Scene").clicked() {
                    state.pending_action = Some(EditorAction::NewDefaultScene);
                }
            });
        });
}

fn render_hierarchy_panel(
    ctx: &egui::Context,
    state: &mut EditorState,
    objects: &Query<(Entity, &mut AetherObject, &mut Transform)>,
) {
    let frame = egui::Frame::default()
        .fill(BG_SHELL)
        .stroke(egui::Stroke::new(1.0, BORDER_SUBTLE))
        .inner_margin(egui::Margin::symmetric(10, 8));

    egui::Panel::left("aether_hierarchy_panel")
        .frame(frame)
        .resizable(true)
        .default_size(240.0)
        .show(ctx, |ui| {
            ui.horizontal(|ui| {
                ui.colored_label(ACCENT_CYAN, egui::RichText::new("SCENE HIERARCHY").strong());
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    ui.label(
                        egui::RichText::new(format!("{}", objects.iter().count()))
                            .color(TEXT_MUTED)
                            .small(),
                    );
                });
            });
            ui.add_space(4.0);

            ui.add(
                egui::TextEdit::singleline(&mut state.search_query)
                    .hint_text("Filter objects...")
                    .desired_width(f32::INFINITY),
            );
            ui.add_space(6.0);

            let needle = state.search_query.trim().to_ascii_lowercase();
            let mut entries: Vec<(Entity, String, ObjectKind)> = objects
                .iter()
                .map(|(e, meta, _)| (e, meta.name.clone(), meta.kind))
                .filter(|(_, name, kind)| {
                    needle.is_empty()
                        || name.to_ascii_lowercase().contains(&needle)
                        || kind.label().to_ascii_lowercase().contains(&needle)
                })
                .collect();
            entries.sort_by(|a, b| a.1.cmp(&b.1));

            egui::ScrollArea::vertical()
                .id_salt("hierarchy_scroll")
                .show(ui, |ui| {
                    for (entity, name, kind) in entries {
                        let is_selected = state.selected == Some(entity);
                        let prefix = if kind.is_light() { "☀ " } else { "▪ " };
                        let row_label = format!("{prefix}{name}");
                        let response = ui.selectable_label(is_selected, row_label);
                        if response.clicked() {
                            state.selected = Some(entity);
                            state.validation_notice = None;
                        }
                        if response.double_clicked() {
                            state.selected = Some(entity);
                            state.focus_requested = true;
                        }
                    }

                    ui.add_space(8.0);
                    ui.separator();
                    ui.label(egui::RichText::new("CAMERAS").color(TEXT_MUTED).small());
                    let edit_active = state.camera_mode == ActiveCameraMode::Editor;
                    if ui.selectable_label(edit_active, "🎥 Editor Camera").clicked() {
                        state.camera_mode = ActiveCameraMode::Editor;
                    }
                    if ui.selectable_label(!edit_active, "🎬 Game Camera").clicked() {
                        state.camera_mode = ActiveCameraMode::Game;
                    }
                });

            ui.add_space(8.0);
            ui.separator();
            ui.horizontal(|ui| {
                let has_selection = state.selected.is_some();
                if ui
                    .add_enabled(has_selection, egui::Button::new("Focus [F]"))
                    .clicked()
                {
                    state.focus_requested = true;
                }
                if ui
                    .add_enabled(has_selection, egui::Button::new("Delete"))
                    .clicked()
                {
                    state.pending_action = Some(EditorAction::DeleteSelected);
                }
            });
        });
}

fn render_inspector_panel(
    ctx: &egui::Context,
    state: &mut EditorState,
    objects: &mut Query<(Entity, &mut AetherObject, &mut Transform)>,
) {
    let frame = egui::Frame::default()
        .fill(BG_SHELL)
        .stroke(egui::Stroke::new(1.0, BORDER_SUBTLE))
        .inner_margin(egui::Margin::symmetric(10, 8));

    egui::Panel::right("aether_inspector_panel")
        .frame(frame)
        .resizable(true)
        .default_size(276.0)
        .show(ctx, |ui| {
            ui.colored_label(ACCENT_CYAN, egui::RichText::new("INSPECTOR").strong());
            ui.add_space(6.0);

            let Some(selected) = state.selected else {
                ui.label(egui::RichText::new("No object selected.").color(TEXT_MUTED));
                ui.add_space(6.0);
                ui.label(
                    egui::RichText::new(
                        "Click an object in the 3D viewport (Select [Q]) or in Scene Hierarchy.",
                    )
                    .color(TEXT_MUTED)
                    .small(),
                );
                return;
            };

            let Ok((_, mut meta, mut transform)) = objects.get_mut(selected) else {
                state.selected = None;
                ui.label(egui::RichText::new("No object selected.").color(TEXT_MUTED));
                return;
            };

            let mut changed = false;

            // Validated name editing (prevents committing empty or overlong names)
            ui.label(egui::RichText::new("Name").color(TEXT_MUTED).small());
            let mut draft_name = meta.name.clone();
            if ui
                .add(egui::TextEdit::singleline(&mut draft_name).desired_width(f32::INFINITY))
                .changed()
            {
                let trimmed = draft_name.trim();
                if trimmed.is_empty() {
                    state.validation_notice =
                        Some("Object name cannot be empty (kept previous name).".to_string());
                } else if trimmed.len() > MAX_OBJECT_NAME_LEN {
                    state.validation_notice = Some(format!(
                        "Object name must be at most {MAX_OBJECT_NAME_LEN} bytes."
                    ));
                } else {
                    meta.name = draft_name;
                    state.validation_notice = None;
                    changed = true;
                }
            }

            if let Some(notice) = &state.validation_notice {
                ui.colored_label(COLOR_WARN, egui::RichText::new(notice).small());
            }

            ui.add_space(4.0);
            ui.horizontal(|ui| {
                ui.label(egui::RichText::new("Type:").color(TEXT_MUTED).small());
                ui.label(egui::RichText::new(meta.kind.label()).small());
            });
            ui.horizontal(|ui| {
                ui.label(egui::RichText::new("ID:").color(TEXT_MUTED).small());
                ui.monospace(meta.id.short());
            });

            ui.add_space(8.0);
            ui.separator();
            ui.label(
                egui::RichText::new("TRANSFORM (LIVE)")
                    .color(TEXT_MUTED)
                    .strong()
                    .small(),
            );
            ui.add_space(4.0);

            // Position (bounded to af-foundation world limits)
            let pos_range = -MAX_WORLD_COORDINATE..=MAX_WORLD_COORDINATE;
            ui.label(egui::RichText::new("Position (m)").color(TEXT_MUTED).small());
            ui.horizontal(|ui| {
                changed |= ui
                    .add(
                        egui::DragValue::new(&mut transform.translation.x)
                            .speed(0.05)
                            .range(pos_range.clone())
                            .prefix("X "),
                    )
                    .changed();
                changed |= ui
                    .add(
                        egui::DragValue::new(&mut transform.translation.y)
                            .speed(0.05)
                            .range(pos_range.clone())
                            .prefix("Y "),
                    )
                    .changed();
                changed |= ui
                    .add(
                        egui::DragValue::new(&mut transform.translation.z)
                            .speed(0.05)
                            .range(pos_range)
                            .prefix("Z "),
                    )
                    .changed();
            });

            // Rotation (degrees, YXZ order matching af-scene serialization)
            ui.add_space(4.0);
            ui.label(
                egui::RichText::new("Rotation (deg)")
                    .color(TEXT_MUTED)
                    .small(),
            );
            let (mut ry, mut rx, mut rz) = transform.rotation.to_euler(EulerRot::YXZ);
            rx = rx.to_degrees();
            ry = ry.to_degrees();
            rz = rz.to_degrees();
            let mut rot_changed = false;
            ui.horizontal(|ui| {
                rot_changed |= ui
                    .add(
                        egui::DragValue::new(&mut rx)
                            .speed(0.5)
                            .range(-360.0..=360.0)
                            .prefix("X "),
                    )
                    .changed();
                rot_changed |= ui
                    .add(
                        egui::DragValue::new(&mut ry)
                            .speed(0.5)
                            .range(-360.0..=360.0)
                            .prefix("Y "),
                    )
                    .changed();
                rot_changed |= ui
                    .add(
                        egui::DragValue::new(&mut rz)
                            .speed(0.5)
                            .range(-360.0..=360.0)
                            .prefix("Z "),
                    )
                    .changed();
            });
            if rot_changed {
                transform.rotation = Quat::from_euler(
                    EulerRot::YXZ,
                    ry.to_radians(),
                    rx.to_radians(),
                    rz.to_radians(),
                );
                changed = true;
            }

            // Scale (matches af-foundation MIN_OBJECT_SCALE..=MAX_OBJECT_SCALE)
            let scale_range = MIN_OBJECT_SCALE..=MAX_OBJECT_SCALE;
            ui.add_space(4.0);
            ui.label(egui::RichText::new("Scale").color(TEXT_MUTED).small());
            ui.horizontal(|ui| {
                changed |= ui
                    .add(
                        egui::DragValue::new(&mut transform.scale.x)
                            .speed(0.02)
                            .range(scale_range.clone())
                            .prefix("X "),
                    )
                    .changed();
                changed |= ui
                    .add(
                        egui::DragValue::new(&mut transform.scale.y)
                            .speed(0.02)
                            .range(scale_range.clone())
                            .prefix("Y "),
                    )
                    .changed();
                changed |= ui
                    .add(
                        egui::DragValue::new(&mut transform.scale.z)
                            .speed(0.02)
                            .range(scale_range)
                            .prefix("Z "),
                    )
                    .changed();
            });

            if changed {
                clamp_transform(&mut transform);
                state.dirty = true;
            }

            ui.add_space(10.0);
            ui.horizontal(|ui| {
                if ui.button("Reset Transform").clicked() {
                    state.pending_action = Some(EditorAction::ResetSelectedTransform);
                }
                if ui.button("Focus").clicked() {
                    state.focus_requested = true;
                }
            });

            ui.add_space(10.0);
            ui.separator();
            ui.label(
                egui::RichText::new(format!("Scene File (schema v{})", state.scene_schema_version))
                    .color(TEXT_MUTED)
                    .small(),
            );
            ui.monospace(state.scene_path.display().to_string());
        });
}

fn render_bottom_dock(ctx: &egui::Context, state: &mut EditorState) {
    let frame = egui::Frame::default()
        .fill(BG_SHELL)
        .stroke(egui::Stroke::new(1.0, BORDER_SUBTLE))
        .inner_margin(egui::Margin::symmetric(10, 6));

    egui::Panel::bottom("aether_bottom_dock")
        .frame(frame)
        .resizable(true)
        .default_size(164.0)
        .show(ctx, |ui| {
            ui.horizontal(|ui| {
                let err_count = state.error_count();
                let console_label = if err_count > 0 {
                    format!("Console ({err_count} err)")
                } else {
                    "Console".to_string()
                };
                if ui
                    .selectable_label(state.bottom_tab == BottomTab::Console, console_label)
                    .clicked()
                {
                    state.bottom_tab = BottomTab::Console;
                }
                if ui
                    .selectable_label(state.bottom_tab == BottomTab::Assets, "Assets")
                    .clicked()
                {
                    state.bottom_tab = BottomTab::Assets;
                }

                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    ui.label(
                        egui::RichText::new(&state.status_message)
                            .color(TEXT_MUTED)
                            .small(),
                    );
                });
            });
            ui.separator();

            match state.bottom_tab {
                BottomTab::Console => {
                    ui.horizontal(|ui| {
                        if ui.small_button("Clear").clicked() {
                            state.console.clear();
                        }
                        ui.label(
                            egui::RichText::new(format!("{} entries", state.console.len()))
                                .color(TEXT_MUTED)
                                .small(),
                        );
                    });
                    egui::ScrollArea::vertical()
                        .id_salt("console_scroll")
                        .stick_to_bottom(true)
                        .show(ui, |ui| {
                            for entry in &state.console {
                                let (badge, color) = match entry.level {
                                    LogLevel::Info => ("INFO", ACCENT_CYAN),
                                    LogLevel::Warn => ("WARN", COLOR_WARN),
                                    LogLevel::Error => ("ERR ", COLOR_ERROR),
                                };
                                ui.horizontal(|ui| {
                                    ui.colored_label(
                                        color,
                                        egui::RichText::new(badge).monospace().small(),
                                    );
                                    ui.label(
                                        egui::RichText::new(format!("[{}]", entry.source))
                                            .color(TEXT_MUTED)
                                            .monospace()
                                            .small(),
                                    );
                                    ui.label(
                                        egui::RichText::new(&entry.message).monospace().small(),
                                    );
                                });
                            }
                        });
                }

                BottomTab::Assets => {
                    ui.horizontal(|ui| {
                        if let Some(ws) = &state.active_project {
                            ui.colored_label(
                                COLOR_OK,
                                egui::RichText::new(format!("Project: {}", ws.manifest.name)).small(),
                            );
                            ui.label(
                                egui::RichText::new(format!(
                                    "{} registered | {} missing | {} modified",
                                    state.asset_registry.entries.len(),
                                    state.asset_audit.missing_paths.len(),
                                    state.asset_audit.hash_mismatches.len()
                                ))
                                .color(TEXT_MUTED)
                                .small(),
                            );
                            if ui.small_button("Audit Registry").clicked() {
                                state.pending_action = Some(EditorAction::AuditAssets);
                            }
                        } else {
                            ui.label(
                                egui::RichText::new("No .aether project opened.")
                                    .color(COLOR_WARN)
                                    .small(),
                            );
                            if ui.small_button("Init .aether Project").clicked() {
                                state.pending_action = Some(EditorAction::CreateProjectLayout);
                            }
                        }
                    });

                    ui.add_space(4.0);
                    ui.horizontal_wrapped(|ui| {
                        ui.label(egui::RichText::new("Built-in primitives:").color(TEXT_MUTED).small());
                        for kind in [
                            ObjectKind::Cube,
                            ObjectKind::Sphere,
                            ObjectKind::Cylinder,
                            ObjectKind::Block,
                            ObjectKind::PointLight,
                        ] {
                            if ui.small_button(format!("+ {}", kind.label())).clicked() {
                                state.pending_action = Some(EditorAction::Spawn(kind));
                            }
                        }
                    });

                    ui.add_space(4.0);
                    ui.horizontal(|ui| {
                        ui.label(egui::RichText::new("Import GLB/glTF:").color(TEXT_MUTED).small());
                        ui.add(
                            egui::TextEdit::singleline(&mut state.import_path_input)
                                .hint_text("Path to .glb or .gltf file...")
                                .desired_width(260.0),
                        );
                        let can_import = !state.import_path_input.trim().is_empty()
                            && state.active_project.is_some();
                        if ui
                            .add_enabled(can_import, egui::Button::new("Import (Copy)"))
                            .clicked()
                        {
                            let path = std::path::PathBuf::from(state.import_path_input.trim());
                            state.pending_action = Some(EditorAction::ImportGltfModel(path));
                        }
                    });

                    ui.add_space(4.0);
                    if state.asset_registry.entries.is_empty() {
                        ui.label(
                            egui::RichText::new(
                                "Asset registry empty. Enter a local .glb or .gltf path above to import.",
                            )
                            .color(TEXT_MUTED)
                            .small(),
                        );
                    } else {
                        egui::ScrollArea::vertical()
                            .id_salt("asset_registry_scroll")
                            .show(ui, |ui| {
                                for entry in &state.asset_registry.entries {
                                    let missing = state.asset_audit.missing_paths.contains(&entry.relative_path);
                                    let drifted = state.asset_audit.hash_mismatches.contains(&entry.relative_path);
                                    let (badge, color) = if missing {
                                        ("MISSING", COLOR_ERROR)
                                    } else if drifted {
                                        ("MODIFIED", COLOR_WARN)
                                    } else {
                                        ("OK", COLOR_OK)
                                    };
                                    ui.horizontal(|ui| {
                                        ui.colored_label(color, egui::RichText::new(badge).monospace().small());
                                        ui.label(egui::RichText::new(format!("[{}]", entry.asset_type.label())).color(TEXT_MUTED).small());
                                        ui.monospace(&entry.relative_path);
                                        ui.label(
                                            egui::RichText::new(format!("sha256:{}", &entry.sha256[..8.min(entry.sha256.len())]))
                                                .color(TEXT_MUTED)
                                                .monospace()
                                                .small(),
                                        );
                                        if entry.asset_type.label() == "Model" && !missing {
                                            if ui.small_button("Spawn").clicked() {
                                                let display = std::path::Path::new(&entry.relative_path)
                                                    .file_stem()
                                                    .map(|s| s.to_string_lossy().replace('_', " "))
                                                    .unwrap_or_else(|| "Model".to_string());
                                                state.pending_action = Some(EditorAction::SpawnRegisteredModel {
                                                    relative_path: entry.relative_path.clone(),
                                                    display_name: display,
                                                });
                                            }
                                        }
                                    });
                                }
                            });
                    }
                }
            }
        });
}
