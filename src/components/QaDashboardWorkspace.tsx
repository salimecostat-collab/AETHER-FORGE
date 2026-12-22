import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Play, Plus, RotateCcw, Trash2, XCircle } from 'lucide-react';
import type {
  BugIssue,
  EngineSceneData,
  EngineStats,
  FeatureStatus,
  GameTemplate,
  QaCheckResult,
} from '../types/engine';
import { FEATURE_MATRIX, GAME_TEMPLATES } from '../engine/toolchainData';

interface QaDashboardWorkspaceProps {
  sceneData: EngineSceneData;
  stats: EngineStats;
  onLoadTemplate: (tpl: GameTemplate) => void;
  onLog: (level: 'info' | 'success' | 'warn', source: string, msg: string) => void;
}

const BUGS_KEY = 'aether_forge_bugs_v1';
const ACCEPTANCE_KEY = 'aether_forge_acceptance_v1';

const ACCEPTANCE_TESTS: Array<{ id: string; title: string; detail: string; scope: 'Native' | 'Web + Native' }> = [
  { id: 'win_run', title: 'Run application on Windows', detail: 'Launch clean Windows 10/11 build without critical errors.', scope: 'Native' },
  { id: 'linux_run', title: 'Run application on Linux', detail: 'Verify install, startup, and wgpu rendering on Linux desktop.', scope: 'Native' },
  { id: 'create_proj', title: 'Create new project', detail: 'Create a versioned .aether project and save configuration.', scope: 'Web + Native' },
  { id: 'edit_3d', title: 'Edit 3D scene', detail: 'Spawn, move, rotate, and scale objects in viewport.', scope: 'Web + Native' },
  { id: 'save_restore', title: 'Save & restore scenes', detail: 'Reopen saved .aether/scene files with checksum intact.', scope: 'Web + Native' },
  { id: 'import_assets', title: 'Import assets', detail: 'Import GLB/GLTF/OBJ models and texture maps.', scope: 'Web + Native' },
  { id: 'play_game', title: 'Play interactive scene', detail: 'Run playable simulation inside the editor runtime.', scope: 'Web + Native' },
  { id: 'aether_core', title: 'AETHER CORE Tool API', detail: 'Execute a real approved tool action via Director API.', scope: 'Web + Native' },
  { id: 'hybrid_ai', title: 'Local & cloud AI switching', detail: 'Verify provider adapter switching between local & cloud.', scope: 'Native' },
  { id: 'wasm_plugin', title: 'WASM plugin sandbox', detail: 'Install WASM extension and enforce capability permissions.', scope: 'Native' },
  { id: 'qa_suite', title: 'Automated QA tests', detail: 'Run diagnostics and inspect automated test outputs.', scope: 'Web + Native' },
  { id: 'export_game', title: 'Export standalone build', detail: 'Produce a distributable game package/manifest.', scope: 'Native' },
  { id: 'backup_restore', title: 'Project backup & recovery', detail: 'Restore last good saved version without data loss.', scope: 'Web + Native' },
];

export const QaDashboardWorkspace: React.FC<QaDashboardWorkspaceProps> = ({
  sceneData,
  stats,
  onLoadTemplate,
  onLog,
}) => {
  const [subTab, setSubTab] = useState<'qa' | 'templates' | 'matrix' | 'acceptance'>('qa');
  const [accepted, setAccepted] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(ACCEPTANCE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const toggleAcceptance = (id: string) => {
    setAccepted((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(ACCEPTANCE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };
  const resetAcceptance = () => {
    setAccepted({});
    try {
      localStorage.removeItem(ACCEPTANCE_KEY);
    } catch {
      // ignore
    }
  };
  const acceptedCount = ACCEPTANCE_TESTS.filter((t) => accepted[t.id]).length;
  const exportRegistryJson = () => {
    const payload = {
      product: 'AETHER FORGE',
      target_version: '1.0.0',
      generated_utc: new Date().toISOString(),
      features: FEATURE_MATRIX,
      acceptance_checklist: ACCEPTANCE_TESTS.map((t) => ({ ...t, checked: Boolean(accepted[t.id]) })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'feature_registry.json';
    a.click();
    URL.revokeObjectURL(url);
    onLog('success', 'QA', 'Exported machine-readable feature_registry.json.');
  };
  const [checks, setChecks] = useState<QaCheckResult[]>([]);
  const [running, setRunning] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'All' | FeatureStatus>('All');
  const [issues, setIssues] = useState<BugIssue[]>(() => {
    try {
      const saved = localStorage.getItem(BUGS_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [newBugTitle, setNewBugTitle] = useState('');
  const [newBugSev, setNewBugSev] = useState<BugIssue['severity']>('medium');

  const saveIssues = (next: BugIssue[]) => {
    setIssues(next);
    try {
      localStorage.setItem(BUGS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const runDiagnostics = async () => {
    setRunning(true);
    const results: QaCheckResult[] = [];

    // 1. Unique IDs check
    const ids = sceneData.objects.map((o) => o.id);
    const dupCount = ids.length - new Set(ids).size;
    results.push({
      id: 'unique_ids',
      name: 'Unique Entity Identifiers',
      category: 'Integrity',
      status: dupCount === 0 ? 'pass' : 'fail',
      detail: dupCount === 0 ? `All ${ids.length} entity IDs are unique.` : `${dupCount} duplicate ID(s) detected.`,
    });

    // 2. Transform finite / non-zero scale
    const badTransforms = sceneData.objects.filter(
      (o) =>
        !Number.isFinite(o.position.x) ||
        !Number.isFinite(o.position.y) ||
        !Number.isFinite(o.position.z) ||
        Math.abs(o.scale.x) < 0.001 ||
        Math.abs(o.scale.y) < 0.001 ||
        Math.abs(o.scale.z) < 0.001
    );
    results.push({
      id: 'transforms',
      name: 'Transform Numeric & Scale Validity',
      category: 'Scene',
      status: badTransforms.length === 0 ? 'pass' : 'fail',
      detail:
        badTransforms.length === 0
          ? 'No NaN positions or zero-scale meshes found.'
          : `${badTransforms.length} object(s) have invalid scale/coordinates.`,
    });

    // 3. Draw call budget
    results.push({
      id: 'draw_calls',
      name: 'Draw Call Budget (< 150)',
      category: 'Performance',
      status: stats.drawCalls < 150 ? 'pass' : 'warn',
      detail: `Current live frame: ${stats.drawCalls} draw calls, ${stats.triangles.toLocaleString()} triangles.`,
    });

    // 4. Lighting presence
    const hasLight = sceneData.objects.some((o) => o.type.includes('light')) || sceneData.lightingPreset === 'alpine';
    results.push({
      id: 'lighting',
      name: 'Scene Illumination Check',
      category: 'Scene',
      status: hasLight ? 'pass' : 'warn',
      detail: hasLight ? 'Scene has active key/point lighting.' : 'Consider adding an explicit point or directional light.',
    });

    // 5. Server & Gemini backend health
    try {
      const r = await fetch('/api/health');
      const d = await r.json();
      results.push({
        id: 'backend',
        name: 'Backend & AI Secret Isolation',
        category: 'Backend',
        status: r.ok ? 'pass' : 'fail',
        detail: d.geminiConfigured
          ? 'Express API healthy; server-side Gemini key configured (never sent to client).'
          : 'Express API healthy; server-side GEMINI_API_KEY not set.',
      });
    } catch {
      results.push({
        id: 'backend',
        name: 'Backend Health Probe',
        category: 'Backend',
        status: 'fail',
        detail: 'Unable to reach /api/health.',
      });
    }

    setChecks(results);
    setRunning(false);
    const failed = results.filter((c) => c.status === 'fail').length;
    onLog(failed === 0 ? 'success' : 'warn', 'QA', `Diagnostics complete: ${results.length - failed}/${results.length} passed.`);
  };

  const filteredMatrix = useMemo(
    () => FEATURE_MATRIX.filter((r) => statusFilter === 'All' || r.status === statusFilter),
    [statusFilter]
  );

  const counts = useMemo(() => {
    const map: Record<string, number> = { Implemented: 0, Tested: 0, 'In Development': 0, Planned: 0, 'Production Ready': 0 };
    FEATURE_MATRIX.forEach((r) => {
      map[r.status] = (map[r.status] ?? 0) + 1;
    });
    return map;
  }, []);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#0b0e14] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2 bg-[#0d111a] border-b border-[#1e273a] shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'qa', label: 'QA & Diagnostics' },
              { id: 'acceptance', label: `Acceptance (${acceptedCount}/${ACCEPTANCE_TESTS.length})` },
              { id: 'templates', label: `Game Templates (${GAME_TEMPLATES.length})` },
              { id: 'matrix', label: 'Feature Matrix' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`px-3 h-7 text-[12px] font-medium rounded whitespace-nowrap cursor-pointer ${
                subTab === t.id ? 'bg-cyan-500/20 text-cyan-200' : 'text-[#8b98b2] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-[11px] font-mono tabular-nums text-[#7c8aa0]">
            {counts.Implemented} Impl · {counts.Tested} Tested · {counts.Planned} Planned
          </span>
          <button
            onClick={exportRegistryJson}
            className="flex items-center gap-1 px-2.5 h-7 text-[11px] text-cyan-300 bg-[#141c2c] hover:bg-[#1e293b] border border-[#2b3854] rounded whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3 h-3" />
            Registry JSON
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {subTab === 'qa' && (
          <div className="max-w-5xl mx-auto space-y-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h1 className="text-[20px] font-semibold text-[#e6edf3]">Quality Assurance & Scene Integrity</h1>
                <p className="text-[13px] text-[#8b949e]">
                  Runs live structural checks against the active scene, renderer stats, and backend health.
                </p>
              </div>
              <button
                onClick={runDiagnostics}
                disabled={running}
                className="flex items-center gap-1.5 px-4 h-9 text-[12px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                {running ? 'Running...' : 'Run Scene Diagnostics'}
              </button>
            </div>

            <div className="border border-[#222a3a] rounded-lg divide-y divide-[#1a2230] bg-[#111620]">
              {checks.map((c) => (
                <div key={c.id} className="flex items-start justify-between gap-4 px-4 py-3 text-[13px]">
                  <div className="flex items-start gap-2.5">
                    {c.status === 'pass' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                    ) : c.status === 'warn' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
                    )}
                    <div>
                      <div className="font-medium text-[#e6edf3]">{c.name}</div>
                      <div className="text-[12px] text-[#8b949e]">{c.detail}</div>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-[#7c8aa0] shrink-0">{c.category}</span>
                </div>
              ))}
              {checks.length === 0 && (
                <p className="p-6 text-center text-[13px] text-[#7c8aa0]">
                  Click Run Scene Diagnostics to execute automated checks on '{sceneData.name}'.
                </p>
              )}
            </div>

            {/* Bug Tracker */}
            <div className="space-y-3">
              <h2 className="text-[14px] font-semibold text-[#e6edf3]">Issue & Bug Tracker (Local)</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newBugTitle.trim()) return;
                  saveIssues([
                    {
                      id: `bug_${Date.now()}`,
                      title: newBugTitle.trim(),
                      severity: newBugSev,
                      status: 'open',
                      createdAt: new Date().toLocaleDateString(),
                    },
                    ...issues,
                  ]);
                  setNewBugTitle('');
                }}
                className="flex flex-wrap items-center gap-2"
              >
                <input
                  value={newBugTitle}
                  onChange={(e) => setNewBugTitle(e.target.value)}
                  placeholder="Describe an issue or regression..."
                  className="flex-1 min-w-[220px] h-9 px-3 text-[13px] bg-[#111620] border border-[#283244] rounded text-[#e6edf3] outline-none"
                />
                <select
                  value={newBugSev}
                  onChange={(e) => setNewBugSev(e.target.value as BugIssue['severity'])}
                  className="h-9 px-2.5 text-[12px] bg-[#111620] border border-[#283244] rounded text-[#cbd5e1]"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
                <button
                  type="submit"
                  className="flex items-center gap-1 px-3.5 h-9 text-[12px] font-semibold bg-[#1e293b] hover:bg-[#2a3850] text-white border border-[#334155] rounded cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Log Issue
                </button>
              </form>
              <div className="space-y-1.5">
                {issues.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded bg-[#111620] border border-[#222a3a] text-[13px]"
                  >
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={b.status === 'resolved'}
                        onChange={() =>
                          saveIssues(
                            issues.map((it) =>
                              it.id === b.id ? { ...it, status: it.status === 'open' ? 'resolved' : 'open' } : it
                            )
                          )
                        }
                        className="accent-emerald-500"
                      />
                      <span className={b.status === 'resolved' ? 'line-through text-[#64748b]' : 'text-[#e2e8f0]'}>
                        {b.title}
                      </span>
                    </label>
                    <div className="flex items-center gap-3 text-[11px]">
                      <span className={b.severity === 'high' ? 'text-rose-400' : b.severity === 'medium' ? 'text-amber-300' : 'text-[#8b949e]'}>
                        {b.severity}
                      </span>
                      <span className="text-[#64748b] tabular-nums">{b.createdAt}</span>
                      <button
                        onClick={() => saveIssues(issues.filter((it) => it.id !== b.id))}
                        className="text-[#7c8aa0] hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {subTab === 'templates' && (
          <div className="max-w-5xl mx-auto space-y-4">
            <div>
              <h1 className="text-[20px] font-semibold text-[#e6edf3]">Game Genre Starter Templates</h1>
              <p className="text-[13px] text-[#8b949e]">
                Launch a real playable starter scene, terrain preset, and lighting mood directly in the 3D viewport.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {GAME_TEMPLATES.map((tpl) => (
                <div key={tpl.id} className="flex flex-col justify-between p-4 rounded-lg bg-[#111620] border border-[#222a3a] gap-4">
                  <div>
                    <div className="text-[11px] text-emerald-400 font-medium">{tpl.category}</div>
                    <h3 className="text-[15px] font-semibold text-[#e6edf3] mt-0.5">{tpl.name}</h3>
                    <p className="text-[12px] text-[#8b949e] mt-1.5 leading-relaxed">{tpl.description}</p>
                  </div>
                  <button
                    onClick={() => onLoadTemplate(tpl)}
                    className="w-full h-8 text-[12px] font-semibold bg-[#1c2638] hover:bg-emerald-600/25 hover:border-emerald-500/45 hover:text-emerald-200 text-[#e2e8f0] border border-[#2d3a52] rounded cursor-pointer transition-colors"
                  >
                    Open Template
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {subTab === 'matrix' && (
          <div className="max-w-6xl mx-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-[20px] font-semibold text-[#e6edf3]">Strict 5-Stage Feature Matrix</h1>
                <p className="text-[13px] text-[#8b949e]">
                  Honest tracking of Implemented, Tested, In Development, Planned, and Production Ready states.
                </p>
              </div>
              <div className="flex items-center gap-1">
                {(['All', 'Implemented', 'Tested', 'In Development', 'Planned', 'Production Ready'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 text-[11px] rounded cursor-pointer ${
                      statusFilter === st ? 'bg-[#1e293b] text-white' : 'text-[#8b949e] hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto border border-[#222a3a] rounded-lg">
              <table className="w-full text-left text-[12.5px]">
                <thead className="bg-[#121722] text-[#9aa5b6] border-b border-[#222a3a]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Domain</th>
                    <th className="py-2.5 px-4 font-medium">Feature</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium">Runtime</th>
                    <th className="py-2.5 px-4 font-medium">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1a2230]">
                  {filteredMatrix.map((row, i) => (
                    <tr key={i} className="hover:bg-[#131a27]">
                      <td className="py-2.5 px-4 text-[#cbd5e1] whitespace-nowrap">{row.domain}</td>
                      <td className="py-2.5 px-4 text-[#e6edf3]">{row.feature}</td>
                      <td
                        className={`py-2.5 px-4 font-medium whitespace-nowrap ${
                          row.status === 'Tested'
                            ? 'text-cyan-300'
                            : row.status === 'Implemented'
                              ? 'text-emerald-400'
                              : row.status === 'In Development'
                                ? 'text-amber-300'
                                : 'text-[#7c8aa0]'
                        }`}
                      >
                        {row.status}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-[#9aa5b6] whitespace-nowrap">{row.runtime}</td>
                      <td className="py-2.5 px-4 text-[#8b949e]">{row.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {subTab === 'acceptance' && (
          <div className="max-w-5xl mx-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-[20px] font-semibold text-[#eef2f8]">AETHER FORGE 1.0 Acceptance Checklist</h1>
                <p className="text-[13px] text-[#8b98b2]">
                  Manual release-gate tracker ({acceptedCount}/{ACCEPTANCE_TESTS.length}). Checking items does not substitute automated CI verification on clean Windows and Linux machines.
                </p>
              </div>
              <button
                onClick={resetAcceptance}
                className="flex items-center gap-1.5 px-3 h-8 text-[12px] text-[#cbd5e1] bg-[#141c2c] hover:bg-[#1e293b] border border-[#2b3854] rounded cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Checklist
              </button>
            </div>

            <div className="border border-[#1e273a] rounded-xl divide-y divide-[#1e273a] bg-[#0d111a]">
              {ACCEPTANCE_TESTS.map((item) => (
                <label
                  key={item.id}
                  className="flex items-start justify-between gap-4 px-4 py-3 hover:bg-[#121826] cursor-pointer"
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={Boolean(accepted[item.id])}
                      onChange={() => toggleAcceptance(item.id)}
                      className="mt-1 accent-cyan-500"
                    />
                    <div>
                      <div className={`text-[13px] font-medium ${accepted[item.id] ? 'line-through text-[#64748b]' : 'text-[#eef2f8]'}`}>
                        {item.title}
                      </div>
                      <div className="text-[12px] text-[#8b98b2]">{item.detail}</div>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-violet-300 shrink-0">{item.scope}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
