import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Box,
  Cpu,
  Eye,
  FolderPlus,
  Layers,
  Play,
  Puzzle,
  Rocket,
  ShieldCheck,
  Sparkles,
  Trash2,
  Workflow,
} from 'lucide-react';
import type {
  BuildHistoryEntry,
  EngineSceneData,
  EngineStats,
  GameTemplate,
  LogEntry,
  ProjectRecord,
  WorkspaceTab,
} from '../types/engine';
import { GAME_TEMPLATES } from '../engine/toolchainData';
import { PRODUCTION_SCENARIOS, READY_WORKFLOWS, type ProductionWorkflow } from '../engine/productionWorkflows';
import type { Locale } from '../engine/i18n';

interface DashboardWorkspaceProps {
  locale: Locale;
  activeScene: EngineSceneData;
  stats: EngineStats;
  projects: ProjectRecord[];
  installedPluginCount: number;
  buildHistory: BuildHistoryEntry[];
  recentLogs: LogEntry[];
  onCreateProject: (name: string, template: GameTemplate) => void;
  onRunWorkflow: (workflow: ProductionWorkflow) => void;
  onOpenProject: (project: ProjectRecord) => void;
  onDeleteProject: (id: string) => void;
  onNavigate: (tab: WorkspaceTab) => void;
}

export const DashboardWorkspace: React.FC<DashboardWorkspaceProps> = ({
  locale,
  activeScene,
  stats,
  projects,
  installedPluginCount,
  buildHistory,
  recentLogs,
  onCreateProject,
  onRunWorkflow,
  onOpenProject,
  onDeleteProject,
  onNavigate,
}) => {
  const [creating, setCreating] = useState(false);
  const [projectName, setProjectName] = useState('Nova Frontier');
  const [selectedTemplateId, setSelectedTemplateId] = useState(GAME_TEMPLATES[0].id);
  const [scenarioFilter, setScenarioFilter] = useState<'all' | 'scifi' | 'open_world' | 'cinematic' | 'tactical'>('all');

  const selectedTemplate = GAME_TEMPLATES.find((t) => t.id === selectedTemplateId) ?? GAME_TEMPLATES[0];
  const filteredScenarios =
    scenarioFilter === 'all'
      ? PRODUCTION_SCENARIOS
      : PRODUCTION_SCENARIOS.filter((s) => s.scenarioGroup === scenarioFilter);

  const handleSubmitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = projectName.trim();
    if (!clean) return;
    onCreateProject(clean, selectedTemplate);
    setCreating(false);
    setProjectName('');
  };

  const isAr = locale === 'ar';

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[#07090f]">
      <div className="max-w-[1360px] mx-auto px-6 py-6 space-y-6">
        {/* Hero Brand Anchor */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch bg-[#0d111a] border border-[#1e273a] rounded-xl overflow-hidden">
          <div className="lg:col-span-7 p-6 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <img
                  src="/src/assets/images/aether_forge_logo_1797966328375.jpg"
                  alt="AETHER FORGE Official Logo"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-lg object-cover border border-[#2b3854]"
                />
                <div className="text-[12px] text-[#8b98b2]">
                  <span className="text-cyan-300 font-semibold">AETHER FORGE 1.0</span>
                  <span aria-hidden="true" className="mx-2 text-[#2b3854]">
                    ·
                  </span>
                  <span>{isAr ? 'بيئة التطوير المتكاملة بـ Rust' : 'Rust + wgpu + Aether Core'}</span>
                  <span aria-hidden="true" className="mx-2 text-[#2b3854]">
                    ·
                  </span>
                  <span className="text-[#cbd5e1] font-medium">Developed by Slimani Salim</span>
                </div>
              </div>

              <div className="space-y-1">
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#eef2f8] text-balance">
                  {isAr ? 'اصنع عوالم بلا حدود.' : 'Forge Worlds Beyond Limits.'}
                </h1>
                <p className="text-[12.5px] font-medium tracking-wide text-cyan-300/90">
                  {isAr
                    ? 'اصنع العالم. شكّل المستقبل — سرعة Rust الأصلية بقوة الذكاء الاصطناعي'
                    : 'Build the World. Shape the Future. — Native Rust Speed Meets AI 3D Creation'}
                </p>
              </div>

              <p className="text-[14px] leading-relaxed text-[#94a3b8] max-w-2xl">
                {isAr
                  ? 'بيئة إنتاج متكاملة تجمع محرر المشاهد ثنائي وثلاثي الأبعاد، توليد العوالم، مختبر الخامات، نظام الإضافات WASM، والوكيل المركزي AETHER CORE للتحكم المنظم بأدوات المحرك.'
                  : 'Create 3D and 2D worlds, design procedural PBR shaders, author visual logic compiling to Rust, manage sandboxed WASM extensions, and orchestrate builds through Aether Core with explicit approval gates.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => onNavigate('scene')}
                className="flex items-center gap-2 px-4 py-2 text-[12.5px] font-semibold bg-cyan-500 text-[#041016] hover:bg-cyan-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                {isAr ? 'فتح محرر Aether' : 'Open Aether Editor'}
              </button>
              <button
                onClick={() => setCreating(true)}
                className="flex items-center gap-2 px-4 py-2 text-[12.5px] font-medium bg-[#141c2c] hover:bg-[#1c263b] text-[#eef2f8] border border-[#2b3854] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5 text-cyan-400" />
                {isAr ? 'مشروع جديد' : 'Create Project'}
              </button>
              <button
                onClick={() => onNavigate('ai')}
                className="flex items-center gap-2 px-4 py-2 text-[12.5px] font-medium bg-violet-500/15 hover:bg-violet-500/25 text-violet-200 border border-violet-500/35 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-violet-300" />
                {isAr ? 'تشغيل Aether Core' : 'Launch Aether Core'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[220px] bg-[#090c14] overflow-hidden">
            <img
              src="/src/assets/images/aether_forge_banner_1797966330212.jpg"
              alt="AETHER FORGE Hero Banner"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center opacity-95"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0d111a] via-[#0d111a]/20 to-transparent" />
            <div className="absolute bottom-3 inset-x-4 flex items-center justify-between text-[11.5px] text-[#cbd5e1]">
              <span>{activeScene.name}</span>
              <span className="font-mono text-cyan-300 tabular-nums">
                {activeScene.objects.length} nodes · {stats.fps > 0 ? `${stats.fps} FPS` : 'WebGL Ready'}
              </span>
            </div>
          </div>
        </section>

        {/* 4-Column Metric Strip (Tabular Figures, Single Level) */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#0d111a] border border-[#1e273a] rounded-lg p-4">
            <div className="text-[11.5px] text-[#8b98b2]">{isAr ? 'المشاريع المحفوظة' : 'Saved Projects'}</div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-2xl font-bold font-mono tabular-nums text-[#eef2f8]">{projects.length}</span>
              <span className="text-[11px] text-cyan-400">localStorage</span>
            </div>
          </div>

          <div className="bg-[#0d111a] border border-[#1e273a] rounded-lg p-4">
            <div className="text-[11.5px] text-[#8b98b2]">{isAr ? 'عناصر المشهد النشط' : 'Active Scene Nodes'}</div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-2xl font-bold font-mono tabular-nums text-[#eef2f8]">
                {activeScene.objects.length}
              </span>
              <span className="text-[11px] text-[#8b98b2]">{activeScene.lightingPreset}</span>
            </div>
          </div>

          <div className="bg-[#0d111a] border border-[#1e273a] rounded-lg p-4">
            <div className="text-[11.5px] text-[#8b98b2]">{isAr ? 'الإضافات المثبتة' : 'Installed Extensions'}</div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-2xl font-bold font-mono tabular-nums text-[#eef2f8]">{installedPluginCount}</span>
              <span className="text-[11px] text-violet-300">WASM Spec</span>
            </div>
          </div>

          <div className="bg-[#0d111a] border border-[#1e273a] rounded-lg p-4">
            <div className="text-[11.5px] text-[#8b98b2]">{isAr ? 'سجل التصدير والبناء' : 'Export & Build Runs'}</div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-2xl font-bold font-mono tabular-nums text-[#eef2f8]">{buildHistory.length}</span>
              <span className="text-[11px] text-sky-300">{isAr ? 'محلي' : 'Local Manifests'}</span>
            </div>
          </div>
        </section>

        {/* Inline New Project Creator */}
        {creating && (
          <form
            onSubmit={handleSubmitCreate}
            className="bg-[#0d111a] border border-cyan-500/40 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[15px] font-semibold text-[#eef2f8]">
                {isAr ? 'إنشاء مشروع جديد من قالب' : 'Create New Project from Template'}
              </h2>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="text-[12px] text-[#8b98b2] hover:text-white cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="block space-y-1.5 md:col-span-1">
                <span className="text-[11.5px] text-[#94a3b8]">{isAr ? 'اسم المشروع' : 'Project Name'}</span>
                <input
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="e.g. Echoes of Orion"
                  required
                  className="w-full h-9 px-3 text-[12.5px] bg-[#07090f] border border-[#2b3854] rounded-md text-[#eef2f8]"
                />
              </label>

              <div className="md:col-span-2 space-y-1.5">
                <span className="text-[11.5px] text-[#94a3b8]">{isAr ? 'قالب البداية' : 'Starter Template'}</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {GAME_TEMPLATES.map((tpl) => (
                    <button
                      type="button"
                      key={tpl.id}
                      onClick={() => setSelectedTemplateId(tpl.id)}
                      className={`text-left px-2.5 py-2 rounded-md border text-[11.5px] transition-colors cursor-pointer ${
                        selectedTemplateId === tpl.id
                          ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200'
                          : 'bg-[#07090f] border-[#1e273a] text-[#94a3b8] hover:text-[#eef2f8]'
                      }`}
                    >
                      <div className="font-medium truncate">{tpl.name}</div>
                      <div className="text-[10px] text-[#64748b] truncate">{tpl.category}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#1e273a]">
              <p className="text-[11.5px] text-[#8b98b2]">{selectedTemplate.description}</p>
              <button
                type="submit"
                className="px-4 py-1.5 text-[12px] font-semibold bg-cyan-500 text-[#041016] hover:bg-cyan-400 rounded-md whitespace-nowrap cursor-pointer"
              >
                {isAr ? 'إنشاء وفتح' : 'Create & Open'}
              </button>
            </div>
          </form>
        )}

        {/* Main 2-Column Content */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Recent Projects + Quick Studio Launch */}
          <div className="lg:col-span-8 space-y-5">
            <section className="bg-[#0d111a] border border-[#1e273a] rounded-xl overflow-hidden">
              <div className="flex items-center justify-between px-4 h-11 border-b border-[#1e273a]">
                <h2 className="font-display text-[13.5px] font-semibold text-[#eef2f8]">
                  {isAr ? 'المشاريع الحديثة' : 'Recent Projects'}
                </h2>
                <button
                  onClick={() => setCreating(true)}
                  className="text-[11.5px] text-cyan-400 hover:text-cyan-300 cursor-pointer"
                >
                  + {isAr ? 'مشروع جديد' : 'New Project'}
                </button>
              </div>

              {projects.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <p className="text-[13px] text-[#94a3b8]">
                    {isAr ? 'لا توجد مشاريع محفوظة بعد.' : 'No saved projects yet.'}
                  </p>
                  <button
                    onClick={() => setCreating(true)}
                    className="px-3 py-1.5 text-[12px] bg-[#141c2c] text-cyan-300 border border-[#2b3854] rounded-md cursor-pointer"
                  >
                    {isAr ? 'إنشاء أول مشروع' : 'Create First Project'}
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#1e273a]">
                  {projects.map((proj) => (
                    <div
                      key={proj.id}
                      className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-[#121826] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[#eef2f8] truncate">{proj.name}</div>
                        <div className="text-[11px] text-[#8b98b2] tabular-nums">
                          {proj.category} · {proj.objectCount} objects · Updated {proj.updatedAt}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => onOpenProject(proj)}
                          className="px-3 py-1 text-[11.5px] font-medium bg-[#161f31] hover:bg-cyan-500/20 text-cyan-300 border border-[#2b3854] rounded cursor-pointer"
                        >
                          {isAr ? 'فتح' : 'Open'}
                        </button>
                        {projects.length > 1 && (
                          <button
                            onClick={() => onDeleteProject(proj.id)}
                            title="Delete Project"
                            className="p-1.5 text-[#64748b] hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Ready-Made Executable Workflows */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-[13.5px] font-semibold text-[#eef2f8]">
                  {isAr ? 'مسارات عمل جاهزة (تشغيل بنقرة واحدة)' : 'Ready-Made Production Workflows'}
                </h2>
                <span className="text-[11px] font-mono text-[#64748b] tabular-nums">
                  {READY_WORKFLOWS.length} {isAr ? 'مسارات' : 'pipelines'}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {READY_WORKFLOWS.map((wf) => {
                  const accentClass =
                    wf.accent === 'amber'
                      ? 'text-amber-300 border-amber-500/35 hover:bg-amber-500 hover:text-[#1a0f04]'
                      : wf.accent === 'emerald'
                        ? 'text-emerald-300 border-emerald-500/35 hover:bg-emerald-500 hover:text-[#04160e]'
                        : wf.accent === 'violet'
                          ? 'text-violet-300 border-violet-500/35 hover:bg-violet-500 hover:text-[#120720]'
                          : 'text-cyan-200 border-cyan-500/40 hover:bg-cyan-500 hover:text-[#041016]';
                  return (
                    <div
                      key={wf.id}
                      className="flex flex-col justify-between bg-[#0d111a] border border-[#1e273a] hover:border-[#2e3e5e] rounded-lg p-3.5 transition-colors"
                    >
                      <div className="space-y-1.5">
                        <div className="text-[13px] font-semibold text-[#eef2f8] truncate">
                          {isAr ? wf.titleAr : wf.title}
                        </div>
                        <div className="text-[10.5px] text-[#7c8aa0] tabular-nums">
                          {wf.quality} · {wf.targetWorkspace} {wf.autoPlay ? '· Auto Play' : ''}
                        </div>
                        <p className="text-[11.5px] text-[#94a3b8] leading-snug">
                          {isAr ? wf.summaryAr : wf.summary}
                        </p>
                      </div>
                      <button
                        onClick={() => onRunWorkflow(wf)}
                        className={`mt-3 w-full flex items-center justify-center gap-1.5 h-8 text-[11.5px] font-semibold bg-[#131b2b] border rounded transition-colors whitespace-nowrap cursor-pointer ${accentClass}`}
                      >
                        <Play className="w-3 h-3" />
                        {isAr ? 'تشغيل المسار' : 'Run Workflow'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Production-Ready Playable Scenarios */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-[13.5px] font-semibold text-[#eef2f8]">
                  {isAr ? 'سيناريوهات جاهزة للإنتاج' : 'Production-Ready Scenarios'}
                </h2>
                <div className="flex items-center gap-1 p-0.5 bg-[#0d111a] border border-[#1e273a] rounded-md">
                  {(
                    [
                      { id: 'all', en: 'All', ar: 'الكل' },
                      { id: 'scifi', en: 'Sci-Fi', ar: 'خيال علمي' },
                      { id: 'open_world', en: 'Open World', ar: 'عالم مفتوح' },
                      { id: 'cinematic', en: 'Cinematic', ar: 'سينمائي' },
                      { id: 'tactical', en: 'Tactical', ar: 'تكتيكي' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setScenarioFilter(tab.id)}
                      className={`px-2 py-1 text-[10.5px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                        scenarioFilter === tab.id
                          ? 'bg-[#1a2538] text-cyan-200'
                          : 'text-[#7c8aa0] hover:text-[#cbd5e1]'
                      }`}
                    >
                      {isAr ? tab.ar : tab.en}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredScenarios.map((sc) => (
                  <div
                    key={sc.id}
                    className="flex flex-col justify-between bg-[#0d111a] border border-[#1e273a] hover:border-cyan-500/40 rounded-lg p-4 transition-colors"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-semibold text-[#eef2f8] truncate">{sc.name}</div>
                          <div className="text-[11px] text-[#8b98b2] mt-0.5 tabular-nums">
                            {sc.category} · {sc.targetFps}
                          </div>
                        </div>
                        <button
                          onClick={() => onCreateProject(sc.name, sc)}
                          className="flex items-center gap-1 px-2.5 h-7 text-[11px] font-semibold bg-cyan-500/15 hover:bg-cyan-500 hover:text-[#041016] text-cyan-200 border border-cyan-500/40 rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          {isAr ? 'تشغيل' : 'Launch'}
                        </button>
                      </div>
                      <p className="mt-2 text-[11.5px] text-[#94a3b8] leading-snug">{sc.description}</p>
                      <div className="mt-2.5 pt-2.5 border-t border-[#1c2638] space-y-1">
                        {sc.workflowSteps.slice(0, 3).map((step, i) => (
                          <div key={i} className="text-[10.5px] text-[#7c8aa0] flex items-center gap-1.5 truncate">
                            <span className="font-mono text-cyan-400/80 tabular-nums">{i + 1}.</span>
                            <span className="truncate">{step}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="mt-2.5 text-[10.5px] font-mono text-[#64748b] truncate">
                      {sc.estimatedTime} · {sc.tags.join(' · ')}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Studio Directory Grid */}
            <section className="space-y-3">
              <h2 className="font-display text-[13.5px] font-semibold text-[#eef2f8]">
                {isAr ? 'الاستوديوهات المتخصصة' : 'Production Studios'}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {[
                  {
                    tab: 'world' as WorkspaceTab,
                    icon: Layers,
                    title: isAr ? 'World Forge' : 'World Forge',
                    desc: isAr ? 'توليد التضاريس، المناخ، والغابات.' : 'Procedural FBM terrain, biomes, water & foliage.',
                  },
                  {
                    tab: 'shaders' as WorkspaceTab,
                    icon: Box,
                    title: isAr ? 'مختبر الخامات' : 'Material Lab',
                    desc: isAr ? 'محرر عقدي يولّد GLSL وWGSL.' : 'Node shader graph compiling live GLSL & WGSL.',
                  },
                  {
                    tab: 'plugins' as WorkspaceTab,
                    icon: Puzzle,
                    title: isAr ? 'مركز الإضافات' : 'Plugin Center',
                    desc: isAr ? 'إدارة إضافات WASM وصلاحياتها.' : 'Manage sandboxed WASM manifests & capabilities.',
                  },
                  {
                    tab: 'code' as WorkspaceTab,
                    icon: Cpu,
                    title: isAr ? 'نواة Rust' : 'Rust Core',
                    desc: isAr ? 'تصفح وتحرير ملفات Cargo workspace.' : 'Edit real Rust crates on disk under aether-forge/.',
                  },
                  {
                    tab: 'qa' as WorkspaceTab,
                    icon: ShieldCheck,
                    title: isAr ? 'مختبر الأداء' : 'Performance Lab',
                    desc: isAr ? 'تشخيص المشهد ومصفوفة الحالة.' : 'Diagnostics, bug tracker & honest feature matrix.',
                  },
                  {
                    tab: 'publish' as WorkspaceTab,
                    icon: Rocket,
                    title: isAr ? 'مركز النشر' : 'Publish Center',
                    desc: isAr ? 'تصدير المشاهد والصور وملفات البناء.' : 'Export scene JSON, PNG renders & build manifests.',
                  },
                ].map(({ tab, icon: Icon, title, desc }) => (
                  <button
                    key={tab}
                    onClick={() => onNavigate(tab)}
                    className="group text-left bg-[#0d111a] hover:bg-[#121826] border border-[#1e273a] hover:border-cyan-500/40 rounded-lg p-4 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <Icon className="w-4 h-4 text-cyan-400" />
                      <ArrowRight className="w-3.5 h-3.5 text-[#475569] group-hover:text-cyan-300 transition-colors" />
                    </div>
                    <div className="mt-2.5 text-[13px] font-semibold text-[#eef2f8]">{title}</div>
                    <p className="mt-1 text-[11.5px] text-[#8b98b2] leading-snug">{desc}</p>
                  </button>
                ))}
              </div>
            </section>

            {/* Signature Engine Architecture & Rendering Capabilities */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-[13.5px] font-semibold text-[#eef2f8]">
                  {isAr ? 'قدرات المحرك وتقنيات المعالجة ثلاثية الأبعاد' : 'Aether Engine Architecture & Render Pipeline'}
                </h2>
                <span className="text-[11px] font-mono text-cyan-400">
                  ACES · PMREM IBL · GLSL/WGSL · Rust
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {[
                  {
                    tab: 'scene' as WorkspaceTab,
                    icon: Eye,
                    metric: 'HDR + CAS + LUT',
                    title: isAr ? 'إضاءة IBL فورية وانعكاسات مستوية' : 'Real-Time IBL & Planar Reflections',
                    desc: isAr
                      ? 'مجسات بيئة CubeCamera، انعكاسات أرضية فورية، حدة CAS، وهالات ضوئية مع 6 أوضاع عرض احترافية.'
                      : 'Live CubeCamera PMREM probes, mirror hangar decks, OutlinePass silhouettes & 6 debug buffers.',
                  },
                  {
                    tab: 'shaders' as WorkspaceTab,
                    icon: Sparkles,
                    metric: 'GLSL + WGSL',
                    title: isAr ? 'مُصرّف عقد الشيدر المباشر' : 'Live Node Shader Graph Compiler',
                    desc: isAr
                      ? 'تصميم خامات PBR وعقد مؤثرات بصرية تتحول مباشرة إلى شيفرة GLSL وWGSL عالية الأداء.'
                      : 'Author metallic anisotropy, iridescence & animated energy fields compiled live to GLSL/WGSL.',
                  },
                  {
                    tab: 'world' as WorkspaceTab,
                    icon: Layers,
                    metric: 'FBM + Beer-Lambert',
                    title: isAr ? 'محرك العوالم والمياه الفيزيائية' : 'World Forge Terrain & GGX Water',
                    desc: isAr
                      ? 'تضاريس تآكل مائي، شواطئ رطبة ديناميكية، موجات GGX برغوة ساحلية، وجبال أفق متصلة.'
                      : 'Erosion terrain, wet-shore roughness modulation, subsurface-scattered water & horizon ranges.',
                  },
                  {
                    tab: 'scripts' as WorkspaceTab,
                    icon: Workflow,
                    metric: 'Zero-Runtime Export',
                    title: isAr ? 'مخططات بصرية إلى Rust أصلية' : 'Visual Blueprints to Native Rust',
                    desc: isAr
                      ? 'تحويل الرسوم البيانية للأحداث والفيزياء إلى كود Rust نظيف وقابل للبناء الفوري.'
                      : 'Compile entity tick, input & physics impulse graphs straight into production Rust modules.',
                  },
                  {
                    tab: 'ai' as WorkspaceTab,
                    icon: Cpu,
                    metric: '22-Agent Matrix',
                    title: isAr ? 'منسّق الذكاء الاصطناعي Aether Core' : 'Aether Core 22-Agent Orchestrator',
                    desc: isAr
                      ? 'توجيه منظّم لبناء المشاهد والخامات مع بوابات موافقة صريحة وسجل تدقيق كامل.'
                      : 'Structured scene & asset synthesis agents guarded by validation schemas and approval gates.',
                  },
                  {
                    tab: 'plugins' as WorkspaceTab,
                    icon: Puzzle,
                    metric: 'Sandboxed Capabilities',
                    title: isAr ? 'إضافات WASM وصيغة .aether' : 'WASM Extensions & .aether Schemas',
                    desc: isAr
                      ? 'توسيع المحرك بإضافات معزولة الصلاحيات مع حفظ المشاريع بصيغة مؤمّنة بالتحقق.'
                      : 'Capability-isolated plugin manifests paired with checksum-verified versioned project files.',
                  },
                ].map(({ tab, icon: Icon, metric, title, desc }) => (
                  <button
                    key={title}
                    onClick={() => onNavigate(tab)}
                    className="group text-left bg-[#0d111a] hover:bg-[#121826] border border-[#1e273a] hover:border-cyan-500/40 rounded-lg p-3.5 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Icon className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span className="font-mono text-[10px] text-cyan-300/90 truncate">{metric}</span>
                    </div>
                    <div className="mt-2 text-[12.5px] font-semibold text-[#eef2f8] group-hover:text-cyan-200 transition-colors">
                      {title}
                    </div>
                    <p className="mt-1 text-[11px] text-[#8b98b2] leading-snug">{desc}</p>
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* Right Column: Health, Build History, Recent Activity, Learning Center */}
          <div className="lg:col-span-4 space-y-5">
            <section className="bg-[#0d111a] border border-[#1e273a] rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-3">
                <img
                  src="/assets/aistudio/image_f0f85fac.png"
                  alt="AETHER FORGE Anvil Mark"
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-md object-cover border border-[#1e273a]"
                />
                <div>
                  <h2 className="font-display text-[13px] font-semibold text-[#eef2f8]">
                    {isAr ? 'صحة المشروع' : 'Project Health'}
                  </h2>
                  <p className="text-[11px] text-[#8b98b2]">{activeScene.name}</p>
                </div>
              </div>
              <div className="space-y-1.5 text-[11.5px] text-[#cbd5e1] border-t border-[#1e273a] pt-3">
                <div className="flex justify-between">
                  <span className="text-[#8b98b2]">Draw Calls</span>
                  <span className="font-mono tabular-nums">{stats.drawCalls}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8b98b2]">Triangles</span>
                  <span className="font-mono tabular-nums">{stats.triangles.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8b98b2]">Lighting</span>
                  <span className="font-mono">{activeScene.lightingPreset}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8b98b2]">Renderer</span>
                  <span className="truncate max-w-[160px] text-cyan-300">{stats.rendererLabel || 'WebGL2 PBR'}</span>
                </div>
              </div>
            </section>

            <section className="bg-[#0d111a] border border-[#1e273a] rounded-xl p-4 space-y-3">
              <h2 className="font-display text-[13px] font-semibold text-[#eef2f8]">
                {isAr ? 'سجل البناء' : 'Build History'}
              </h2>
              {buildHistory.length === 0 ? (
                <p className="text-[11.5px] text-[#64748b]">
                  {isAr ? 'لم يتم تسجيل عمليات تصدير بعد.' : 'No exports logged yet. Open Publish Center to create a manifest.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {buildHistory.slice(0, 4).map((b) => (
                    <div key={b.id} className="text-[11.5px] border-b border-[#1e273a] pb-2 last:border-0 last:pb-0">
                      <div className="flex justify-between text-[#eef2f8]">
                        <span className="font-medium truncate">{b.target}</span>
                        <span className="font-mono text-[#64748b] text-[10px]">{b.timestamp}</span>
                      </div>
                      <div className="text-[#8b98b2] text-[10.5px] truncate">
                        {b.projectName} · {b.detail}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-[#0d111a] border border-[#1e273a] rounded-xl p-4 space-y-3">
              <h2 className="font-display text-[13px] font-semibold text-[#eef2f8]">
                {isAr ? 'النشاط الأخير' : 'Recent Activity'}
              </h2>
              <div className="space-y-2 max-h-[160px] overflow-y-auto">
                {recentLogs.slice(-5).reverse().map((log) => (
                  <div key={log.id} className="text-[11px] flex items-start justify-between gap-2">
                    <span className="text-[#cbd5e1] truncate">{log.message}</span>
                    <span className="font-mono text-[#64748b] text-[10px] shrink-0">{log.timestamp}</span>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-[#0d111a] border border-[#1e273a] rounded-xl p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#eef2f8]">
                <BookOpen className="w-4 h-4 text-violet-400" />
                {isAr ? 'مركز التعلم والتوثيق' : 'Learning & Docs'}
              </div>
              <button
                onClick={() => onNavigate('code')}
                className="block w-full text-left text-[11.5px] text-cyan-300 hover:text-cyan-200 cursor-pointer"
              >
                • Rust Cargo Workspace & Architecture
              </button>
              <button
                onClick={() => onNavigate('plugins')}
                className="block w-full text-left text-[11.5px] text-cyan-300 hover:text-cyan-200 cursor-pointer"
              >
                • WASM Plugin Manifest Specification
              </button>
              <button
                onClick={() => onNavigate('qa')}
                className="block w-full text-left text-[11.5px] text-cyan-300 hover:text-cyan-200 cursor-pointer"
              >
                • Live Feature Registry (Honest Status)
              </button>
            </section>
          </div>
        </div>

        {/* Brand Footer & Creator Credit */}
        <footer className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#1e273a] text-[12px] text-[#8b98b2]">
          <div className="flex items-center gap-2.5">
            <img
              src="/src/assets/images/aether_forge_logo_1797966328375.jpg"
              alt="AETHER FORGE"
              referrerPolicy="no-referrer"
              className="w-6 h-6 rounded object-cover border border-[#2b3854]"
            />
            <span className="font-semibold text-[#eef2f8]">AETHER FORGE</span>
            <span className="text-[#475569]">·</span>
            <span className="text-cyan-300/90">
              {isAr ? 'اصنع العالم. شكّل المستقبل.' : 'Build the World. Shape the Future.'}
            </span>
          </div>
          <div className="font-medium text-[#cbd5e1]">
            Developed by <span className="text-cyan-300 font-semibold">Slimani Salim</span>
          </div>
        </footer>
      </div>
    </div>
  );
};
