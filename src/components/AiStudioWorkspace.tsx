import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Loader2,
  Plus,
  Send,
  Settings2,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { AiAgentSpec, AiMessage, EngineSceneData, EngineStats, SceneProposal } from '../types/engine';
import { ALL_22_AI_AGENTS } from '../engine/toolchainData';
import { AetherDirectorPanel } from './AetherDirectorPanel';
import { McpCliHubPanel } from './McpCliHubPanel';
import { PcgAgentConsolePanel } from './PcgAgentConsolePanel';

interface AiStudioWorkspaceProps {
  sceneData: EngineSceneData;
  stats: EngineStats;
  selectedObjectName: string | null;
  onApplyProposal: (proposal: SceneProposal) => void;
  onSaveRustSnippet: (fileName: string, code: string) => Promise<void>;
  onUndo?: () => void;
  onOpenPlugins?: () => void;
  onOpenQa?: () => void;
  onOpenPublish?: () => void;
  onPollMcpProposals?: () => Promise<void>;
  onLoadLivingRoomScenario?: () => void;
  onLoadCitySampleScenario?: () => void;
  onLoadStreetHazardScenario?: () => void;
  onOpenShaders?: () => void;
  onOpenBlueprints?: () => void;
  previewSlot: React.ReactNode;
}

const CUSTOM_AGENTS_KEY = 'aether_forge_custom_agents_v1';
const MEMORY_KEY = 'aether_forge_ai_memory_v1';

export const AiStudioWorkspace: React.FC<AiStudioWorkspaceProps> = ({
  sceneData,
  stats,
  selectedObjectName,
  onApplyProposal,
  onSaveRustSnippet,
  onUndo = () => {},
  onOpenPlugins = () => {},
  onOpenQa = () => {},
  onOpenPublish = () => {},
  onPollMcpProposals,
  onLoadLivingRoomScenario,
  onLoadCitySampleScenario,
  onLoadStreetHazardScenario,
  onOpenShaders,
  onOpenBlueprints,
  previewSlot,
}) => {
  const [studioMode, setStudioMode] = useState<'director' | 'agents' | 'mcp' | 'pcg_console'>('director');
  const [customAgents, setCustomAgents] = useState<AiAgentSpec[]>(() => {
    try {
      const s = localStorage.getItem(CUSTOM_AGENTS_KEY);
      return s ? JSON.parse(s) : [];
    } catch {
      return [];
    }
  });
  const [knowledgeNotes, setKnowledgeNotes] = useState<string>(() => {
    try {
      return localStorage.getItem(MEMORY_KEY) || '';
    } catch {
      return '';
    }
  });

  const allAgents = useMemo(() => [...customAgents, ...ALL_22_AI_AGENTS], [customAgents]);
  const [activeAgentId, setActiveAgentId] = useState(ALL_22_AI_AGENTS[0].id);
  const [agentSearch, setAgentSearch] = useState('');
  const [messages, setMessages] = useState<AiMessage[]>([
    {
      id: 'welcome_ai',
      role: 'assistant',
      agentId: 'game_director',
      text: 'All 22 specialized production agents are ready. Start with the Game Director Agent to coordinate tasks, or pick a specialist for terrain, levels, PBR materials, shaders, Rust ECS code, narrative, QA, or optimization. Context memory below feeds retrieval notes into prompts and does not retrain foundation weights.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  const [showCreateAgent, setShowCreateAgent] = useState(false);
  const [newAgentName, setNewAgentName] = useState('');
  const [newAgentRole, setNewAgentRole] = useState('');
  const [newAgentPrompt, setNewAgentPrompt] = useState('');
  const [providerProfile, setProviderProfile] = useState<'server_gemini' | 'openrouter' | 'ollama' | 'llamacpp' | 'hf'>('server_gemini');
  const [openRouterModel, setOpenRouterModel] = useState<string>('anthropic/claude-3.7-sonnet');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  const activeAgent = allAgents.find((a) => a.id === activeAgentId) ?? allAgents[0];
  const filteredAgents = useMemo(
    () =>
      allAgents.filter(
        (a) =>
          a.name.toLowerCase().includes(agentSearch.toLowerCase()) ||
          a.role.toLowerCase().includes(agentSearch.toLowerCase())
      ),
    [allAgents, agentSearch]
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_AGENTS_KEY, JSON.stringify(customAgents));
    } catch {
      // ignore
    }
  }, [customAgents]);

  useEffect(() => {
    try {
      localStorage.setItem(MEMORY_KEY, knowledgeNotes);
    } catch {
      // ignore
    }
  }, [knowledgeNotes]);

  const exportAgentsJson = () => {
    const blob = new Blob([JSON.stringify(customAgents, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aether-custom-agents.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const importAgentsJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AiAgentSpec[];
        if (Array.isArray(parsed)) {
          setCustomAgents((prev) => [...parsed.filter((a) => a.name && a.id), ...prev]);
        }
      } catch {
        // ignore invalid JSON
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || busy) return;
    setInput('');

    setMessages((prev) => [
      ...prev,
      {
        id: `u_${Date.now()}`,
        role: 'user',
        agentId: activeAgentId,
        text: trimmed,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setBusy(true);

    try {
      const scenePayload = {
        sceneName: sceneData.name,
        lightingPreset: sceneData.lightingPreset,
        terrainEnabled: sceneData.terrain.enabled,
        terrainBiome: sceneData.terrain.biome,
        selectedObjectName,
        objectCount: sceneData.objects.length,
        objects: sceneData.objects.slice(0, 12).map((o) => ({
          name: o.name,
          type: o.type,
          position: o.position,
        })),
        stats: { fps: stats.fps, drawCalls: stats.drawCalls, triangles: stats.triangles },
      };

      const isOpenRouter = providerProfile === 'openrouter';
      const endpoint = isOpenRouter ? '/api/ai/openrouter' : '/api/ai/agent';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isOpenRouter
            ? {
                model: openRouterModel,
                prompt: trimmed,
                history: messages.slice(-4).map((m) => ({ role: m.role, text: m.text })),
                sceneSummary: scenePayload,
              }
            : {
                agentId: activeAgentId,
                customSystemPrompt: activeAgent.systemPrompt,
                knowledgeNotes,
                prompt: trimmed,
                history: messages.slice(-4).map((m) => ({ role: m.role, text: m.text })),
                sceneSummary: scenePayload,
              }
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Agent request failed.');

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          agentId: activeAgentId,
          text: data.reply,
          rustCode: data.rustCode,
          codeFileName: data.codeFileName,
          proposal: data.proposal,
          proposalApplied: false,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err: unknown) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          agentId: activeAgentId,
          text: err instanceof Error ? err.message : 'Unable to reach AI backend.',
          error: true,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-1 min-h-0 w-full bg-[#0b0e14] overflow-hidden">
      <input ref={importRef} type="file" accept=".json" onChange={importAgentsJson} className="hidden" />

      {/* Left 22-Agent Rail (hidden in full split-screen PCG Agent Console mode) */}
      {studioMode !== 'pcg_console' && (
      <aside className="w-64 shrink-0 flex flex-col bg-[#111620] border-r border-[#222a3a] min-h-0">
        <div className="flex items-center justify-between px-3 h-10 border-b border-[#222a3a]">
          <span className="text-[12px] font-semibold text-[#e6edf3]">Agents ({allAgents.length})</span>
          <div className="flex items-center gap-1">
            <button onClick={() => setShowCreateAgent((v) => !v)} title="Create Custom Agent" className="p-1 text-[#8b949e] hover:text-emerald-300 cursor-pointer">
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button onClick={exportAgentsJson} title="Export Custom Agents JSON" className="p-1 text-[#8b949e] hover:text-white cursor-pointer">
              <Download className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => importRef.current?.click()} title="Import Custom Agents JSON" className="p-1 text-[#8b949e] hover:text-white cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => setShowConfig((v) => !v)} title="Memory & Provider Settings" className="p-1 text-[#8b949e] hover:text-white cursor-pointer">
              <Settings2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="px-2 pt-2 pb-1 shrink-0">
          <input
            value={agentSearch}
            onChange={(e) => setAgentSearch(e.target.value)}
            placeholder="Filter 22 agents..."
            className="w-full h-7 px-2.5 text-[11px] bg-[#0c1018] border border-[#222a3a] rounded text-[#d6deea] placeholder:text-[#556070] outline-none"
          />
        </div>

        {showCreateAgent && (
          <div className="p-2.5 bg-[#0e131d] border-b border-[#222a3a] space-y-1.5 text-[11px]">
            <input
              value={newAgentName}
              onChange={(e) => setNewAgentName(e.target.value)}
              placeholder="Agent Name"
              className="w-full h-7 px-2 bg-[#161c28] border border-[#283244] rounded text-[#e2e8f0] outline-none"
            />
            <input
              value={newAgentRole}
              onChange={(e) => setNewAgentRole(e.target.value)}
              placeholder="Short Role"
              className="w-full h-7 px-2 bg-[#161c28] border border-[#283244] rounded text-[#e2e8f0] outline-none"
            />
            <textarea
              value={newAgentPrompt}
              onChange={(e) => setNewAgentPrompt(e.target.value)}
              placeholder="Custom system instructions..."
              rows={2}
              className="w-full p-2 bg-[#161c28] border border-[#283244] rounded text-[#e2e8f0] outline-none resize-none"
            />
            <button
              onClick={() => {
                if (!newAgentName.trim()) return;
                const created: AiAgentSpec = {
                  id: `custom_${Date.now()}`,
                  name: newAgentName.trim(),
                  role: newAgentRole.trim() || 'Custom Specialist',
                  summary: 'User-defined studio agent.',
                  quickPrompts: ['Analyze the active scene'],
                  accent: '#10b981',
                  systemPrompt: newAgentPrompt.trim() || undefined,
                  custom: true,
                };
                setCustomAgents((prev) => [created, ...prev]);
                setActiveAgentId(created.id);
                setNewAgentName('');
                setNewAgentRole('');
                setNewAgentPrompt('');
                setShowCreateAgent(false);
              }}
              className="w-full h-7 bg-emerald-600 text-white font-semibold rounded cursor-pointer"
            >
              Add Agent
            </button>
          </div>
        )}

        {showConfig && (
          <div className="p-2.5 bg-[#0e131d] border-b border-[#222a3a] space-y-2 text-[11px]">
            <label className="block space-y-1">
              <span className="text-[#d6deea] font-medium">Inference Backend</span>
              <select
                value={providerProfile}
                onChange={(e) => setProviderProfile(e.target.value as typeof providerProfile)}
                className="w-full h-7 px-2 bg-[#161c28] border border-[#283244] rounded text-[#e2e8f0]"
              >
                <option value="server_gemini">Integrated Server Model</option>
                <option value="openrouter">OpenRouter (MCP Tool Calling)</option>
                <option value="ollama">Ollama (Rust af_ai Config)</option>
                <option value="llamacpp">llama.cpp (Rust af_ai Config)</option>
                <option value="hf">Hugging Face (Rust af_ai Config)</option>
              </select>
            </label>
            {providerProfile === 'openrouter' && (
              <label className="block space-y-1">
                <span className="text-[#d6deea] font-medium">OpenRouter Model</span>
                <select
                  value={openRouterModel}
                  onChange={(e) => setOpenRouterModel(e.target.value)}
                  className="w-full h-7 px-2 bg-[#161c28] border border-[#283244] rounded text-[#e2e8f0]"
                >
                  <option value="anthropic/claude-3.7-sonnet">Claude 3.7 Sonnet</option>
                  <option value="openai/gpt-4.1">GPT-4.1</option>
                  <option value="google/gemini-2.5-pro">Gemini 2.5 Pro</option>
                  <option value="deepseek/deepseek-chat-v3-0324">DeepSeek V3</option>
                  <option value="qwen/qwen-2.5-coder-32b-instruct">Qwen 2.5 Coder 32B</option>
                  <option value="meta-llama/llama-3.3-70b-instruct">Llama 3.3 70B</option>
                </select>
              </label>
            )}
            <label className="block space-y-1">
              <span className="text-[#d6deea] font-medium">Project Context Memory</span>
              <textarea
                value={knowledgeNotes}
                onChange={(e) => setKnowledgeNotes(e.target.value)}
                rows={3}
                placeholder="Art style, target FPS, lore notes injected as prompt context..."
                className="w-full p-2 bg-[#161c28] border border-[#283244] rounded text-[#e2e8f0] outline-none resize-none"
              />
              <span className="text-[10px] text-[#7c8aa0] block leading-snug">
                Context retrieval memory only — does not fine-tune or retrain foundation model weights.
              </span>
            </label>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
          {filteredAgents.map((agent) => {
            const active = agent.id === activeAgentId;
            return (
              <button
                key={agent.id}
                onClick={() => setActiveAgentId(agent.id)}
                className={`w-full text-left px-2.5 py-1.5 rounded transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-500/18 text-emerald-100 border border-emerald-500/35'
                    : 'text-[#b8c4d4] hover:bg-[#192130] border border-transparent'
                }`}
              >
                <div className="text-[11.5px] font-medium truncate">{agent.name}</div>
                <div className="text-[10px] text-[#7c8aa0] truncate">{agent.role}</div>
              </button>
            );
          })}
        </div>
      </aside>
      )}

      {/* Center Panel: Aether Core Director, Specialist Agents, MCP Hub, OR Split PCG Agent Console */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 border-r border-[#1e273a]">
        <div className="flex items-center justify-between gap-2 px-4 h-11 bg-[#0d111a] border-b border-[#1e273a] shrink-0 overflow-x-auto">
          <div className="flex items-center gap-1 p-0.5 bg-[#07090f] border border-[#1e273a] rounded-md">
            <button
              onClick={() => setStudioMode('director')}
              className={`px-3 py-1 text-[11.5px] font-medium rounded whitespace-nowrap cursor-pointer ${
                studioMode === 'director'
                  ? 'bg-cyan-500/20 text-cyan-200'
                  : 'text-[#8b98b2] hover:text-[#eef2f8]'
              }`}
            >
              Aether Core Director
            </button>
            <button
              onClick={() => setStudioMode('agents')}
              className={`px-3 py-1 text-[11.5px] font-medium rounded whitespace-nowrap cursor-pointer ${
                studioMode === 'agents'
                  ? 'bg-violet-500/20 text-violet-200'
                  : 'text-[#8b98b2] hover:text-[#eef2f8]'
              }`}
            >
              22 Specialist Agents
            </button>
            <button
              onClick={() => setStudioMode('mcp')}
              className={`px-3 py-1 text-[11.5px] font-medium rounded whitespace-nowrap cursor-pointer ${
                studioMode === 'mcp'
                  ? 'bg-emerald-500/20 text-emerald-200'
                  : 'text-[#8b98b2] hover:text-[#eef2f8]'
              }`}
            >
              MCP & CLI Hub
            </button>
            <button
              onClick={() => setStudioMode('pcg_console')}
              className={`px-3 py-1 text-[11.5px] font-medium rounded whitespace-nowrap cursor-pointer ${
                studioMode === 'pcg_console'
                  ? 'bg-amber-500/20 text-amber-200'
                  : 'text-[#8b98b2] hover:text-[#eef2f8]'
              }`}
            >
              PCG Agent Console
            </button>
          </div>
          <span className="text-[11px] text-[#7c8aa0] whitespace-nowrap shrink-0 tabular-nums">
            {stats.objectCount} entities · {sceneData.lightingPreset}
          </span>
        </div>

        {studioMode === 'pcg_console' ? (
          <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
            <div className="flex-1 flex flex-col min-w-0 min-h-[280px] border-b lg:border-b-0 lg:border-r border-[#1e273a]">
              {previewSlot}
            </div>
            <div className="w-full lg:w-[44%] lg:max-w-[560px] flex flex-col min-h-0">
              <PcgAgentConsolePanel
                sceneData={sceneData}
                onLoadLivingRoomScenario={onLoadLivingRoomScenario}
                onLoadCitySampleScenario={onLoadCitySampleScenario}
                onLoadStreetHazardScenario={onLoadStreetHazardScenario}
                onOpenShaders={onOpenShaders}
                onOpenBlueprints={onOpenBlueprints}
                onPollMcpProposals={onPollMcpProposals}
              />
            </div>
          </div>
        ) : studioMode === 'director' ? (
          <AetherDirectorPanel
            sceneData={sceneData}
            stats={stats}
            knowledgeNotes={knowledgeNotes}
            onApplyProposal={onApplyProposal}
            onUndo={onUndo}
            onSaveRustSnippet={onSaveRustSnippet}
            onOpenPlugins={onOpenPlugins}
            onOpenQa={onOpenQa}
            onOpenPublish={onOpenPublish}
          />
        ) : studioMode === 'mcp' ? (
          <McpCliHubPanel
            onPollProposals={onPollMcpProposals}
            onSwitchToOpenRouterChat={() => {
              setProviderProfile('openrouter');
              setShowConfig(true);
              setStudioMode('agents');
            }}
          />
        ) : (
          <>
            <div className="px-4 py-2 bg-[#101521] border-b border-[#1e273a] shrink-0 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-[12.5px] font-semibold text-[#e6edf3] truncate">{activeAgent.name}</h2>
                <p className="text-[11px] text-[#8b949e] truncate">{activeAgent.summary}</p>
              </div>
              <button
                onClick={() => {
                  const next = providerProfile === 'openrouter' ? 'server_gemini' : 'openrouter';
                  setProviderProfile(next);
                  if (next === 'openrouter') setShowConfig(true);
                }}
                className={`px-2 py-1 text-[10.5px] font-mono rounded border shrink-0 cursor-pointer ${
                  providerProfile === 'openrouter'
                    ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200'
                    : 'bg-[#141c2c] border-[#263248] text-[#9fb0c7] hover:text-white'
                }`}
              >
                {providerProfile === 'openrouter' ? `OpenRouter: ${openRouterModel.split('/')[1]}` : 'Backend: Integrated AI'}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((msg) => (
            <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[90%] rounded-lg px-3.5 py-2.5 text-[13px] leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#1f293b] text-[#f1f5f9] border border-[#2f3d56]'
                    : msg.error
                      ? 'bg-rose-950/50 text-rose-200 border border-rose-500/40'
                      : 'bg-[#141a26] text-[#dbe4ef] border border-[#232d40]'
                }`}
              >
                <div className="whitespace-pre-wrap">{msg.text}</div>

                {msg.rustCode && (
                  <div className="mt-3 rounded border border-[#283244] bg-[#0a0e15] overflow-hidden">
                    <div className="flex items-center justify-between px-3 py-1.5 bg-[#131926] border-b border-[#222a3a] text-[11px]">
                      <span className="flex items-center gap-1.5 font-mono text-[#a3b3c9]">
                        <Code2 className="w-3.5 h-3.5 text-emerald-400" />
                        {msg.codeFileName || 'generated.rs'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(msg.rustCode!);
                            setCopiedId(msg.id);
                            setTimeout(() => setCopiedId(null), 1500);
                          }}
                          className="flex items-center gap-1 text-[#9aa5b6] hover:text-white cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          {copiedId === msg.id ? 'Copied' : 'Copy'}
                        </button>
                        <button
                          onClick={() =>
                            onSaveRustSnippet(
                              msg.codeFileName || 'crates/af_scene/src/ai_generated.rs',
                              msg.rustCode!
                            )
                          }
                          className="text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer"
                        >
                          Save to Workspace
                        </button>
                      </div>
                    </div>
                    <pre className="p-3 overflow-x-auto text-[11px] font-mono leading-5 text-[#c9d1d9]">
                      {msg.rustCode}
                    </pre>
                  </div>
                )}

                {msg.proposal && (
                  <div className="mt-3 rounded border border-emerald-500/35 bg-[#0f191a] p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[12px] font-semibold text-emerald-300">{msg.proposal.title}</p>
                        <p className="text-[11px] text-[#9fb3bd] mt-0.5">{msg.proposal.summary}</p>
                      </div>
                      <span className="text-[10px] text-[#7c8aa0] whitespace-nowrap">
                        {msg.proposal.spawnObjects?.length ?? 0} object(s)
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        disabled={msg.proposalApplied}
                        onClick={() => {
                          onApplyProposal(msg.proposal!);
                          setMessages((prev) =>
                            prev.map((m) => (m.id === msg.id ? { ...m, proposalApplied: true } : m))
                          );
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-900/50 disabled:text-emerald-300 text-white cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {msg.proposalApplied ? 'Applied to Scene' : 'Approve & Build'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <span className="text-[10px] text-[#5e6c82] mt-1 px-1 tabular-nums">{msg.timestamp}</span>
            </div>
          ))}

          {busy && (
            <div className="flex items-center gap-2 text-[12px] text-emerald-300">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{activeAgent.name} is working...</span>
            </div>
          )}
          <div ref={endRef} />
        </div>

        <div className="p-3 bg-[#111620] border-t border-[#222a3a] space-y-2 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {activeAgent.quickPrompts.map((qp) => (
              <button
                key={qp}
                onClick={() => sendPrompt(qp)}
                disabled={busy}
                className="px-2.5 py-1 text-[11px] bg-[#181f2c] hover:bg-[#232d40] text-[#b8c4d4] border border-[#283244] rounded whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3 h-3 inline mr-1 text-emerald-400" />
                {qp}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendPrompt(input);
            }}
            className="flex items-center gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask ${activeAgent.name}...`}
              className="flex-1 h-9 px-3 text-[13px] bg-[#0b0e14] border border-[#283244] focus:border-emerald-500/60 rounded text-[#e6edf3] placeholder:text-[#556070] outline-none"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="flex items-center gap-1.5 px-3.5 h-9 text-[12px] font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Send
            </button>
          </form>
        </div>
          </>
        )}
      </div>

      {studioMode !== 'pcg_console' && (
        <div className="hidden lg:flex w-[38%] max-w-[520px] flex-col min-h-0">{previewSlot}</div>
      )}
    </div>
  );
};
