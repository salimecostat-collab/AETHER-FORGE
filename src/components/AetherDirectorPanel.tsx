import React, { useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  History,
  Loader2,
  RotateCcw,
  Send,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type {
  DirectorLogEntry,
  DirectorPlanStep,
  EngineSceneData,
  EngineStats,
  SceneProposal,
} from '../types/engine';

interface AetherDirectorPanelProps {
  sceneData: EngineSceneData;
  stats: EngineStats;
  knowledgeNotes: string;
  onApplyProposal: (proposal: SceneProposal) => void;
  onUndo: () => void;
  onSaveRustSnippet: (fileName: string, code: string) => Promise<void>;
  onOpenPlugins: () => void;
  onOpenQa: () => void;
  onOpenPublish: () => void;
}

const QUICK_GOALS = [
  'Build a sci-fi defense outpost with reactor lighting, scout mech, and a Rust patrol script.',
  'Transform the scene into a misty alpine valley with pine forests and suggest a terrain plugin.',
  'Analyze scene performance and prepare a release validation step.',
];

function stampNow(): string {
  return new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export const AetherDirectorPanel: React.FC<AetherDirectorPanelProps> = ({
  sceneData,
  stats,
  knowledgeNotes,
  onApplyProposal,
  onUndo,
  onSaveRustSnippet,
  onOpenPlugins,
  onOpenQa,
  onOpenPublish,
}) => {
  const [goal, setGoal] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [intentSummary, setIntentSummary] = useState<string | null>(null);
  const [steps, setSteps] = useState<DirectorPlanStep[]>([]);
  const [logs, setLogs] = useState<DirectorLogEntry[]>([
    {
      id: 'init_dir',
      timestamp: stampNow(),
      tool: 'plan',
      action: 'planned',
      detail: 'Aether Core Director initialized with permission-gated Engine Tool API.',
    },
  ]);

  const appendLog = (entry: Omit<DirectorLogEntry, 'id' | 'timestamp'>) => {
    setLogs((prev) => [
      { id: `dlog_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, timestamp: stampNow(), ...entry },
      ...prev.slice(0, 39),
    ]);
  };

  const generatePlan = async (promptText?: string) => {
    const clean = (promptText ?? goal).trim();
    if (!clean || busy) return;
    setBusy(true);
    setError(null);

    try {
      const res = await fetch('/api/ai/director', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal: clean,
          knowledgeNotes,
          sceneSummary: {
            name: sceneData.name,
            lightingPreset: sceneData.lightingPreset,
            objectCount: sceneData.objects.length,
            objects: sceneData.objects.slice(0, 12).map((o) => ({ name: o.name, type: o.type, pos: o.position })),
            terrain: {
              enabled: sceneData.terrain.enabled,
              biome: sceneData.terrain.biome,
              weather: sceneData.terrain.weather,
            },
            stats: { fps: stats.fps, drawCalls: stats.drawCalls, triangles: stats.triangles },
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Server error (${res.status})`);
      setIntentSummary(data.intentSummary || clean);
      setSteps(Array.isArray(data.steps) ? data.steps : []);
      appendLog({
        tool: 'plan',
        action: 'planned',
        detail: `Generated ${Array.isArray(data.steps) ? data.steps.length : 0}-step plan for: "${clean.slice(0, 64)}"`,
      });
      setGoal('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to generate plan.';
      setError(msg);
      appendLog({ tool: 'plan', action: 'error', detail: msg });
    } finally {
      setBusy(false);
    }
  };

  const approveStep = async (step: DirectorPlanStep) => {
    try {
      if (
        step.tool === 'create_scene' ||
        step.tool === 'create_object' ||
        step.tool === 'create_material' ||
        step.tool === 'generate_terrain'
      ) {
        if (step.payload) onApplyProposal(step.payload);
      } else if (step.tool === 'write_script' && step.payload?.rustCode && step.payload?.codeFileName) {
        await onSaveRustSnippet(step.payload.codeFileName, step.payload.rustCode);
      } else if (step.tool === 'suggest_plugin') {
        onOpenPlugins();
      } else if (step.tool === 'run_tests' || step.tool === 'analyze_performance') {
        onOpenQa();
      } else if (step.tool === 'build_project') {
        onOpenPublish();
      }

      setSteps((prev) => prev.map((s) => (s.id === step.id ? { ...s, status: 'approved' } : s)));
      appendLog({
        tool: step.tool,
        action: 'approved',
        detail: `Approved & executed "${step.title}" (${step.permissions.join(', ')})`,
      });
    } catch (err: unknown) {
      appendLog({
        tool: step.tool,
        action: 'error',
        detail: err instanceof Error ? err.message : 'Execution failed.',
      });
    }
  };

  const rejectStep = (step: DirectorPlanStep) => {
    setSteps((prev) => prev.map((s) => (s.id === step.id ? { ...s, status: 'rejected' } : s)));
    appendLog({ tool: step.tool, action: 'rejected', detail: `Rejected "${step.title}"` });
  };

  const rollbackStep = (step: DirectorPlanStep) => {
    if (
      step.tool === 'create_scene' ||
      step.tool === 'create_object' ||
      step.tool === 'create_material' ||
      step.tool === 'generate_terrain'
    ) {
      onUndo();
    }
    setSteps((prev) => prev.map((s) => (s.id === step.id ? { ...s, status: 'rolled_back' } : s)));
    appendLog({ tool: step.tool, action: 'rolled_back', detail: `Rolled back "${step.title}" via Undo stack` });
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#07090f]">
      {/* Director Goal Composer */}
      <div className="p-4 border-b border-[#1e273a] bg-[#0d111a] space-y-3 shrink-0">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-[14px] font-semibold text-[#eef2f8] flex items-center gap-2">
              <Cpu className="w-4 h-4 text-cyan-400" />
              AETHER CORE — Central AI Director
            </h2>
            <p className="text-[11.5px] text-[#8b98b2] mt-0.5">
              Converts goals into permission-checked Engine Tool API plans. Every mutation requires human approval and supports rollback.
            </p>
          </div>
          <span className="text-[10.5px] font-mono text-violet-300 shrink-0">Tool API v1</span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            generatePlan();
          }}
          className="flex items-center gap-2"
        >
          <input
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="Describe a scene, gameplay system, terrain, or optimization task..."
            className="flex-1 h-9 px-3 text-[12.5px] bg-[#07090f] border border-[#2b3854] rounded-md text-[#eef2f8]"
          />
          <button
            type="submit"
            disabled={busy || !goal.trim()}
            className="flex items-center gap-1.5 px-4 h-9 text-[12px] font-semibold bg-cyan-500 text-[#041016] hover:bg-cyan-400 disabled:opacity-45 rounded-md whitespace-nowrap cursor-pointer"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            Plan Tasks
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_GOALS.map((q) => (
            <button
              key={q}
              onClick={() => generatePlan(q)}
              disabled={busy}
              className="text-[11px] px-2.5 py-1 bg-[#141c2c] hover:bg-[#1c263b] text-[#94a3b8] hover:text-cyan-200 border border-[#1e273a] rounded cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Plan Steps + Execution Log */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-5">
        {error && (
          <div className="p-3 bg-rose-500/10 border border-rose-500/35 rounded-lg text-[12px] text-rose-300 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {intentSummary && (
          <div className="bg-[#0d111a] border border-[#1e273a] rounded-lg px-4 py-3">
            <div className="text-[11px] text-cyan-400 font-medium">Intent Understanding</div>
            <p className="text-[12.5px] text-[#eef2f8] mt-1">{intentSummary}</p>
          </div>
        )}

        {steps.length === 0 && !busy ? (
          <div className="py-10 text-center space-y-2 border border-dashed border-[#1e273a] rounded-xl">
            <p className="text-[13px] text-[#94a3b8]">Enter a goal above to generate an approval-gated execution plan.</p>
            <p className="text-[11.5px] text-[#64748b]">
              Supports create_scene, create_object, create_material, generate_terrain, write_script, run_tests, analyze_performance, suggest_plugin, build_project.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {steps.map((step) => {
              const isPending = step.status === 'pending';
              const isApproved = step.status === 'approved';
              return (
                <div
                  key={step.id}
                  className="bg-[#0d111a] border border-[#1e273a] rounded-xl p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#eef2f8]">
                        {String(step.stepNumber).padStart(2, '0')}. {step.title}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#8b98b2]">
                        <span className="font-mono text-cyan-300">{step.tool}</span>
                        <span aria-hidden="true" className="mx-2 text-[#2b3854]">·</span>
                        <span>{step.agent}</span>
                        <span aria-hidden="true" className="mx-2 text-[#2b3854]">·</span>
                        <span className="font-mono text-violet-300">{step.permissions.join(', ')}</span>
                      </div>
                    </div>
                    <span
                      className={`text-[10.5px] font-medium shrink-0 ${
                        isApproved
                          ? 'text-emerald-400'
                          : step.status === 'rejected'
                            ? 'text-rose-400'
                            : step.status === 'rolled_back'
                              ? 'text-amber-400'
                              : 'text-sky-300'
                      }`}
                    >
                      {step.status === 'pending'
                        ? 'Awaiting Approval'
                        : step.status === 'approved'
                          ? 'Executed'
                          : step.status === 'rejected'
                            ? 'Rejected'
                            : 'Rolled Back'}
                    </span>
                  </div>

                  <p className="text-[12px] text-[#cbd5e1] leading-relaxed">{step.rationale}</p>

                  {step.payload?.rustCode && (
                    <pre className="p-2.5 bg-[#07090f] border border-[#1e273a] rounded text-[11px] font-mono text-cyan-200 overflow-x-auto max-h-40">
                      {step.payload.rustCode}
                    </pre>
                  )}

                  {step.payload?.spawnObjects && step.payload.spawnObjects.length > 0 && (
                    <div className="text-[11px] font-mono text-[#8b98b2]">
                      Spawns: {step.payload.spawnObjects.map((o) => `${o.name} (${o.type})`).join(', ')}
                    </div>
                  )}

                  {step.payload?.pluginId && (
                    <div className="text-[11px] font-mono text-violet-300">
                      Suggested Plugin: {step.payload.pluginId}
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    {isPending && (
                      <>
                        <button
                          onClick={() => approveStep(step)}
                          className="flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-semibold bg-cyan-500 text-[#041016] hover:bg-cyan-400 rounded cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve & Execute
                        </button>
                        <button
                          onClick={() => rejectStep(step)}
                          className="flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] bg-[#141c2c] hover:bg-[#1e293b] text-[#94a3b8] border border-[#2b3854] rounded cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </>
                    )}
                    {isApproved && (
                      <button
                        onClick={() => rollbackStep(step)}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35 rounded cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Rollback
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Execution Audit Log */}
        <section className="bg-[#0d111a] border border-[#1e273a] rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-4 h-9 border-b border-[#1e273a]">
            <span className="flex items-center gap-1.5 text-[12px] font-semibold text-[#eef2f8]">
              <History className="w-3.5 h-3.5 text-violet-400" />
              Execution Audit Log
            </span>
            <span className="text-[10.5px] font-mono text-[#64748b]">{logs.length} entries</span>
          </div>
          <div className="divide-y divide-[#1e273a] max-h-44 overflow-y-auto">
            {logs.map((l) => (
              <div key={l.id} className="px-4 py-2 text-[11px] flex items-center justify-between gap-3">
                <div className="min-w-0 truncate text-[#cbd5e1]">
                  <span className="font-mono text-cyan-400">{l.tool}</span>
                  <span aria-hidden="true" className="mx-1.5 text-[#2b3854]">·</span>
                  <span>{l.detail}</span>
                </div>
                <span className="font-mono text-[#64748b] shrink-0 text-[10px]">{l.timestamp}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
