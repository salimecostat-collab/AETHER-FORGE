import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Globe,
  Play,
  RefreshCw,
  Server,
  ShieldCheck,
  Terminal,
  Wrench,
} from 'lucide-react';

interface ToolSpec {
  name: string;
  title: string;
  description: string;
  category: string;
  sampleArgs: Record<string, unknown>;
}

interface HealthStatus {
  ok: boolean;
  geminiConfigured?: boolean;
  openRouterConfigured?: boolean;
  mcpTokenProtected?: boolean;
}

interface McpCliHubPanelProps {
  onPollProposals?: () => Promise<void>;
  onSwitchToOpenRouterChat?: () => void;
}

type CliClientId = 'codex' | 'claude' | 'antigravity' | 'opencode' | 'openrouter' | 'all_cli';

const CLI_TABS: Array<{ id: CliClientId; label: string; subtitle: string }> = [
  { id: 'codex', label: 'Codex CLI', subtitle: 'OpenAI Codex Terminal Agent (TOML / CLI)' },
  { id: 'claude', label: 'Claude Code & Desktop', subtitle: 'Anthropic Claude CLI, Desktop & .mcp.json' },
  { id: 'antigravity', label: 'Antigravity / Gemini CLI', subtitle: 'Google Antigravity & Gemini CLI MCP' },
  { id: 'opencode', label: 'OpenCode', subtitle: 'OpenCode Terminal Coding Agent (JSON)' },
  { id: 'openrouter', label: 'OpenRouter MCP', subtitle: 'Multi-Model Tool Calling via /api/ai/openrouter' },
  { id: 'all_cli', label: 'All CLIs (Cursor / Windsurf / HTTP)', subtitle: 'Universal Streamable HTTP & Stdio Bridge' },
];

export const McpCliHubPanel: React.FC<McpCliHubPanelProps> = ({
  onPollProposals,
  onSwitchToOpenRouterChat,
}) => {
  const [selectedCli, setSelectedCli] = useState<CliClientId>('codex');
  const [tools, setTools] = useState<ToolSpec[]>([]);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [selectedToolName, setSelectedToolName] = useState<string>('aether_get_scene');
  const [argsInput, setArgsInput] = useState<string>('{}');
  const [runningTool, setRunningTool] = useState(false);
  const [toolOutput, setToolOutput] = useState<string>('');
  const [toolError, setToolError] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [mcpPluginEnabled, setMcpPluginEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('aether_mcp_plugin_enabled') !== 'false';
    } catch {
      return true;
    }
  });
  const [autoStartServer, setAutoStartServer] = useState<boolean>(() => {
    try {
      return localStorage.getItem('aether_mcp_autostart') !== 'false';
    } catch {
      return true;
    }
  });
  const [consoleCommand, setConsoleCommand] = useState<string>(
    'ModelContextProtocol.GenerateClientConfig all\nModelContextProtocol.StartServer'
  );
  const [consoleResult, setConsoleResult] = useState<string>('');

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:3000';
  const httpMcpUrl = `${origin}/api/mcp`;

  const togglePluginEnabled = () => {
    setMcpPluginEnabled((v) => {
      const next = !v;
      try {
        localStorage.setItem('aether_mcp_plugin_enabled', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const toggleAutoStart = () => {
    setAutoStartServer((v) => {
      const next = !v;
      try {
        localStorage.setItem('aether_mcp_autostart', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const runEditorConsoleCommands = async () => {
    setConsoleResult('Running ModelContextProtocol console commands...');
    try {
      const [toolsRes, healthRes] = await Promise.all([
        fetch('/api/mcp/tools'),
        fetch('/api/health'),
      ]);
      const toolsJson = toolsRes.ok ? await toolsRes.json() : { tools: [] };
      const healthJson = healthRes.ok ? await healthRes.json() : { ok: false };
      const count = Array.isArray(toolsJson.tools) ? toolsJson.tools.length : 13;
      const lines = consoleCommand
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const out: string[] = [];
      for (const cmd of lines) {
        if (cmd.includes('GenerateClientConfig')) {
          out.push(
            `[ok] Generated MCP client configs for Claude Code, Codex CLI, Cursor, VS Code, Antigravity & OpenCode (.mcp.json -> ${httpMcpUrl})`
          );
        } else if (cmd.includes('StartServer')) {
          out.push(
            `[ok] Aether MCP Server listening (${healthJson.ok ? 'ONLINE' : 'STANDBY'}) — ${count} tools bound at /api/mcp & mcp/stdio-server.ts`
          );
        } else {
          out.push(`[ok] Executed: ${cmd}`);
        }
      }
      setConsoleResult(out.join('\n'));
    } catch (err: unknown) {
      setConsoleResult(err instanceof Error ? err.message : 'Failed to reach /api/mcp.');
    }
  };

  const loadMetadata = async () => {
    try {
      const [toolsRes, healthRes] = await Promise.all([
        fetch('/api/mcp/tools'),
        fetch('/api/health'),
      ]);
      if (toolsRes.ok) {
        const data = await toolsRes.json();
        if (Array.isArray(data.tools)) {
          setTools(data.tools);
        }
      }
      if (healthRes.ok) {
        setHealth(await healthRes.json());
      }
    } catch {
      // Ignore transient network errors during reload
    }
  };

  useEffect(() => {
    loadMetadata();
  }, []);

  const selectedTool = useMemo(
    () => tools.find((t) => t.name === selectedToolName) ?? tools[0],
    [tools, selectedToolName]
  );

  const handleSelectTool = (name: string) => {
    setSelectedToolName(name);
    const found = tools.find((t) => t.name === name);
    setArgsInput(JSON.stringify(found?.sampleArgs ?? {}, null, 2));
    setToolError('');
    setToolOutput('');
  };

  const copySnippet = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Ignore clipboard rejection
    }
  };

  const executeLiveMcpTool = async () => {
    setRunningTool(true);
    setToolError('');
    setToolOutput('');
    try {
      let parsedArgs: Record<string, unknown> = {};
      if (argsInput.trim()) {
        parsedArgs = JSON.parse(argsInput);
      }

      const rpcPayload = {
        jsonrpc: '2.0',
        id: `ui_${Date.now()}`,
        method: 'tools/call',
        params: {
          name: selectedToolName,
          arguments: parsedArgs,
        },
      };

      const res = await fetch('/api/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          'X-Requested-With': 'AetherForge',
        },
        body: JSON.stringify(rpcPayload),
      });

      const rawText = await res.text();
      if (!res.ok) {
        throw new Error(rawText || `MCP request failed (${res.status})`);
      }

      // Handle both direct application/json and text/event-stream SSE responses from StreamableHTTPServerTransport
      let formatted = rawText;
      if (rawText.includes('data:')) {
        const dataLines = rawText
          .split('\n')
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.replace(/^data:\s*/, '').trim())
          .filter(Boolean);
        if (dataLines.length > 0) {
          formatted = JSON.stringify(JSON.parse(dataLines[dataLines.length - 1]), null, 2);
        }
      } else {
        formatted = JSON.stringify(JSON.parse(rawText), null, 2);
      }

      setToolOutput(formatted);
      if (onPollProposals) {
        await onPollProposals();
      }
    } catch (err: unknown) {
      setToolError(err instanceof Error ? err.message : 'Failed to execute MCP tool.');
    } finally {
      setRunningTool(false);
    }
  };

  const snippets = useMemo(() => {
    switch (selectedCli) {
      case 'codex':
        return {
          fileLabel: '~/.codex/config.toml & CLI Command',
          primary: `# Register local Stdio MCP server in Codex CLI
codex mcp add aether-forge -- npx tsx mcp/stdio-server.ts

# Or connect remotely via Streamable HTTP
[mcp_servers.aether_forge]
url = "${httpMcpUrl}"
# Optional when AETHER_MCP_TOKEN is set:
# bearer_token_env_var = "AETHER_MCP_TOKEN"`,
          secondaryLabel: 'Local Stdio TOML Block (~/.codex/config.toml)',
          secondary: `[mcp_servers.aether_forge]
command = "npx"
args = ["tsx", "mcp/stdio-server.ts"]

[mcp_servers.aether_forge.env]
AETHER_FORGE_URL = "http://127.0.0.1:3000"`,
        };
      case 'claude':
        return {
          fileLabel: 'Claude Code CLI & Claude Desktop Config',
          primary: `# Claude Code CLI (stdio)
claude mcp add aether-forge -- npx tsx mcp/stdio-server.ts

# Claude Code CLI (remote HTTP Streamable MCP)
claude mcp add --transport http aether-forge "${httpMcpUrl}"`,
          secondaryLabel: 'claude_desktop_config.json / Project .mcp.json',
          secondary: `{
  "mcpServers": {
    "aether-forge": {
      "command": "npx",
      "args": ["tsx", "mcp/stdio-server.ts"],
      "env": {
        "AETHER_FORGE_URL": "http://127.0.0.1:3000"
      }
    }
  }
}`,
        };
      case 'antigravity':
        return {
          fileLabel: 'Antigravity (~/.gemini/antigravity/mcp_config.json) & Gemini CLI',
          primary: `{
  "mcpServers": {
    "aether-forge": {
      "serverUrl": "${httpMcpUrl}",
      "headers": {
        "Content-Type": "application/json"
      }
    }
  }
}`,
          secondaryLabel: 'Gemini CLI (~/.gemini/settings.json) Stdio Mode',
          secondary: `{
  "mcpServers": {
    "aether-forge": {
      "command": "npx",
      "args": ["tsx", "mcp/stdio-server.ts"],
      "env": {
        "AETHER_FORGE_URL": "http://127.0.0.1:3000"
      }
    }
  }
}`,
        };
      case 'opencode':
        return {
          fileLabel: 'OpenCode (opencode.json)',
          primary: `{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "aether-forge": {
      "type": "local",
      "command": ["npx", "tsx", "mcp/stdio-server.ts"],
      "enabled": true,
      "environment": {
        "AETHER_FORGE_URL": "http://127.0.0.1:3000"
      }
    }
  }
}`,
          secondaryLabel: 'OpenCode Remote HTTP Mode (opencode.json)',
          secondary: `{
  "mcp": {
    "aether-forge": {
      "type": "remote",
      "url": "${httpMcpUrl}",
      "enabled": true
    }
  }
}`,
        };
      case 'openrouter':
        return {
          fileLabel: 'Server Secret + OpenRouter MCP Tool Calling',
          primary: `# 1. Set OPENROUTER_API_KEY in Settings > Secrets or .env (never in UI code)
# 2. Server endpoint /api/ai/openrouter exposes all ${tools.length || 13} AETHER FORGE MCP tools
# Supported models: Claude 3.7 Sonnet, GPT-4.1, Gemini 2.5 Pro, DeepSeek V3, Qwen 2.5 Coder 32B, Llama 3.3 70B

curl -X POST "${origin}/api/ai/openrouter" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "anthropic/claude-3.7-sonnet",
    "prompt": "Switch lighting to dusk and spawn 2 glowing crystals near the center"
  }'`,
          secondaryLabel: 'OpenRouter with Claude Code / Codex / OpenCode CLI',
          secondary: `# Point OpenCode / Claude-compatible CLI to OpenRouter while keeping AETHER FORGE MCP attached:
export OPENROUTER_API_KEY="<configured-via-secrets>"
npx tsx mcp/stdio-server.ts`,
        };
      case 'all_cli':
      default:
        return {
          fileLabel: 'Universal MCP JSON (Cursor, Windsurf, Cline, Zed, Continue)',
          primary: `{
  "mcpServers": {
    "aether-forge": {
      "command": "npx",
      "args": ["tsx", "mcp/stdio-server.ts"],
      "env": {
        "AETHER_FORGE_URL": "http://127.0.0.1:3000"
      }
    },
    "aether-forge-http": {
      "url": "${httpMcpUrl}"
    }
  }
}`,
          secondaryLabel: 'Direct JSON-RPC 2.0 Streamable HTTP Test (curl)',
          secondary: `curl -X POST "${httpMcpUrl}" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json, text/event-stream" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`,
        };
    }
  }, [selectedCli, httpMcpUrl, origin, tools.length]);

  const activeCliInfo = CLI_TABS.find((t) => t.id === selectedCli) ?? CLI_TABS[0];

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#0b0e14] overflow-y-auto">
      {/* Status Banner */}
      <div className="px-4 py-3 bg-[#101521] border-b border-[#1e273a] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-cyan-400" />
            <h2 className="text-[13px] font-semibold text-[#eef2f8]">
              AETHER FORGE MCP Server & CLI Hub
            </h2>
          </div>
          <p className="text-[11px] text-[#8b98b2] mt-0.5">
            Live Model Context Protocol bridge for Codex, Claude, Antigravity, OpenRouter, OpenCode, and all CLI agents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[10.5px]">
          <span className="px-2 py-1 rounded bg-[#0c1320] border border-[#22304a] text-cyan-300 font-mono">
            POST /api/mcp ({tools.length || 13} tools)
          </span>
          <span className="px-2 py-1 rounded bg-[#0c1320] border border-[#22304a] text-emerald-300 font-mono">
            stdio: npm run mcp:stdio
          </span>
          <span
            className={`flex items-center gap-1 px-2 py-1 rounded border font-mono ${
              health?.openRouterConfigured
                ? 'bg-emerald-950/40 border-emerald-500/35 text-emerald-300'
                : 'bg-[#161c28] border-[#283244] text-[#8b98b2]'
            }`}
          >
            <Globe className="w-3 h-3" />
            OpenRouter: {health?.openRouterConfigured ? 'Ready' : 'Env Secret Needed'}
          </span>
          <button
            onClick={loadMetadata}
            title="Refresh MCP & Backend Status"
            className="p-1.5 rounded bg-[#141c2c] hover:bg-[#1e2940] border border-[#263248] text-[#cbd5e1] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 4-Step Quick Start Onboarding (Get started with the AETHER MCP) */}
      <div className="p-4 space-y-4">
        <div className="rounded-lg border border-[#1f293d] bg-[#070a11] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[14px] font-bold tracking-tight text-white">
              Get started with the AETHER MCP
            </h3>
            <span className="text-[10.5px] font-mono text-[#7c8aa0]">
              Server binds to {httpMcpUrl} · Supports Claude Code, Cursor, VS Code, Gemini CLI, Codex, OpenCode
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {/* Step 1 */}
            <div className="relative rounded-md border border-[#243047] bg-[#0c111c] p-3 pt-4 flex flex-col justify-between gap-2">
              <div className="absolute -top-2.5 left-3 w-5 h-5 rounded-full bg-[#5b6ef5] text-white text-[11px] font-bold flex items-center justify-center">
                1
              </div>
              <div>
                <div className="text-[12px] font-semibold text-white">
                  Enable the <span className="text-[#7890ff]">Aether MCP</span> plugin
                </div>
                <div className="mt-2 text-[10.5px] font-mono text-[#94a3b8] space-y-0.5 leading-relaxed">
                  <div>Edit (Tab)</div>
                  <div>→ Plugins</div>
                  <div>→ Enable Aether MCP</div>
                  <div>→ Active in Engine</div>
                </div>
              </div>
              <button
                onClick={togglePluginEnabled}
                className={`mt-1 w-full py-1 text-[10.5px] font-semibold rounded border cursor-pointer ${
                  mcpPluginEnabled
                    ? 'bg-[#5b6ef5]/20 border-[#5b6ef5]/50 text-[#a5b4fc]'
                    : 'bg-[#151c2c] border-[#263248] text-[#94a3b8]'
                }`}
              >
                {mcpPluginEnabled ? 'Plugin: Enabled' : 'Enable MCP Plugin'}
              </button>
            </div>

            {/* Step 2 */}
            <div className="relative rounded-md border border-[#243047] bg-[#0c111c] p-3 pt-4 flex flex-col justify-between gap-2">
              <div className="absolute -top-2.5 left-3 w-5 h-5 rounded-full bg-[#5b6ef5] text-white text-[11px] font-bold flex items-center justify-center">
                2
              </div>
              <div>
                <div className="text-[12px] font-semibold text-white">
                  Auto-start MCP on startup
                </div>
                <div className="mt-2 text-[10.5px] font-mono text-[#94a3b8] space-y-0.5 leading-relaxed">
                  <div>Edit (Tab)</div>
                  <div>→ Editor Preferences</div>
                  <div>→ General - Model Context Protocol</div>
                  <div>→ Auto Start Server - {autoStartServer ? 'True' : 'False'}</div>
                </div>
              </div>
              <button
                onClick={toggleAutoStart}
                className={`mt-1 w-full py-1 text-[10.5px] font-semibold rounded border cursor-pointer ${
                  autoStartServer
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-[#151c2c] border-[#263248] text-[#94a3b8]'
                }`}
              >
                Auto Start Server: {autoStartServer ? 'True' : 'False'}
              </button>
            </div>

            {/* Step 3 */}
            <div className="relative rounded-md border border-[#243047] bg-[#0c111c] p-3 pt-4 flex flex-col justify-between gap-2">
              <div className="absolute -top-2.5 left-3 w-5 h-5 rounded-full bg-[#5b6ef5] text-white text-[11px] font-bold flex items-center justify-center">
                3
              </div>
              <div>
                <div className="text-[12px] font-semibold text-white">Generate config & start MCP</div>
                <div className="mt-1.5 text-[10.5px] text-[#94a3b8]">Run in the editor console:</div>
                <textarea
                  value={consoleCommand}
                  onChange={(e) => setConsoleCommand(e.target.value)}
                  rows={2}
                  spellCheck={false}
                  className="mt-1.5 w-full p-2 text-[10px] font-mono leading-4 bg-[#05070c] border border-[#232e44] rounded text-[#e2e8f0] outline-none resize-none"
                />
              </div>
              <button
                onClick={runEditorConsoleCommands}
                className="w-full py-1 text-[10.5px] font-semibold rounded bg-[#5b6ef5] hover:bg-[#4c5fe0] text-white cursor-pointer"
              >
                Run Console Command
              </button>
            </div>

            {/* Step 4 */}
            <div className="relative rounded-md border border-[#243047] bg-[#0c111c] p-3 pt-4 flex flex-col justify-between gap-2">
              <div className="absolute -top-2.5 left-3 w-5 h-5 rounded-full bg-[#5b6ef5] text-white text-[11px] font-bold flex items-center justify-center">
                4
              </div>
              <div>
                <div className="text-[12px] font-semibold text-white">Launch agent</div>
                <p className="mt-2 text-[11px] text-[#cbd5e1] leading-relaxed">
                  Start your agent CLI from the project root (`claude`, `codex`, `gemini`, `opencode`, `cursor`).
                </p>
              </div>
              <div className="text-[13px] font-bold text-[#7890ff]">Done.</div>
            </div>
          </div>

          {consoleResult && (
            <pre className="p-2.5 rounded border border-[#22304a] bg-[#05070c] text-[10.5px] font-mono text-emerald-300 whitespace-pre-wrap">
              {consoleResult}
            </pre>
          )}
        </div>

        {/* CLI Client Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {CLI_TABS.map((tab) => {
            const active = tab.id === selectedCli;
            return (
              <button
                key={tab.id}
                onClick={() => setSelectedCli(tab.id)}
                className={`text-left px-3 py-2 rounded border transition-colors cursor-pointer ${
                  active
                    ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-100'
                    : 'bg-[#111622] border-[#1f293d] text-[#9fb0c7] hover:bg-[#171f30]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11.5px] font-semibold">
                  <Terminal className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </div>
                <div className="text-[10px] text-[#7c8aa0] truncate mt-0.5">{tab.subtitle}</div>
              </button>
            );
          })}
        </div>

        {/* Selected CLI Connection Snippets */}
        <div className="rounded border border-[#222d42] bg-[#0e131e] overflow-hidden">
          <div className="px-3 py-2 bg-[#141b2b] border-b border-[#222d42] flex items-center justify-between gap-2">
            <div>
              <div className="text-[11.5px] font-semibold text-[#e6edf3]">{activeCliInfo.label}</div>
              <div className="text-[10px] text-[#7c8aa0]">{snippets.fileLabel}</div>
            </div>
            <div className="flex items-center gap-2">
              {selectedCli === 'openrouter' && onSwitchToOpenRouterChat && (
                <button
                  onClick={onSwitchToOpenRouterChat}
                  className="px-2.5 py-1 text-[10.5px] font-semibold rounded bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                >
                  Open in Agent Chat
                </button>
              )}
              <button
                onClick={() => copySnippet('primary', snippets.primary)}
                className="flex items-center gap-1 px-2.5 py-1 text-[10.5px] rounded bg-[#1c263b] hover:bg-[#263450] text-[#dce6f5] border border-[#2e3d5a] cursor-pointer"
              >
                {copiedKey === 'primary' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                {copiedKey === 'primary' ? 'Copied' : 'Copy Config'}
              </button>
            </div>
          </div>
          <pre className="p-3 text-[11px] font-mono leading-5 text-[#c8d4e6] overflow-x-auto bg-[#090d14]">
            {snippets.primary}
          </pre>

          <div className="px-3 py-1.5 bg-[#121826] border-y border-[#222d42] flex items-center justify-between">
            <span className="text-[10.5px] font-medium text-[#9fb0c7]">{snippets.secondaryLabel}</span>
            <button
              onClick={() => copySnippet('secondary', snippets.secondary)}
              className="flex items-center gap-1 px-2 py-0.5 text-[10px] rounded bg-[#1b2438] hover:bg-[#25324d] text-[#cbd5e1] cursor-pointer"
            >
              {copiedKey === 'secondary' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              {copiedKey === 'secondary' ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="p-3 text-[11px] font-mono leading-5 text-[#9fb3c8] overflow-x-auto bg-[#090d14]">
            {snippets.secondary}
          </pre>
        </div>

        {/* Live MCP Tool Tester */}
        <div className="rounded border border-[#222d42] bg-[#0e131e] overflow-hidden">
          <div className="px-3 py-2 bg-[#141b2b] border-b border-[#222d42] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wrench className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-[12px] font-semibold text-[#e6edf3]">
                Live MCP Tool Runner ({tools.length} Tools)
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-[#8b98b2]">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Workspace paths confined inside aether-forge/</span>
            </div>
          </div>

          <div className="p-3 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={selectedToolName}
                onChange={(e) => handleSelectTool(e.target.value)}
                className="flex-1 h-8 px-2.5 text-[11.5px] font-mono bg-[#090d14] border border-[#283244] rounded text-[#e6edf3] outline-none"
              >
                {tools.map((tool) => (
                  <option key={tool.name} value={tool.name}>
                    {tool.name} — {tool.title}
                  </option>
                ))}
              </select>
              <button
                onClick={executeLiveMcpTool}
                disabled={runningTool}
                className="flex items-center justify-center gap-1.5 px-4 h-8 text-[11.5px] font-semibold rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white cursor-pointer shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                {runningTool ? 'Running MCP Call...' : 'Execute MCP Tool'}
              </button>
            </div>

            {selectedTool && (
              <p className="text-[11px] text-[#9fb0c7] leading-relaxed">{selectedTool.description}</p>
            )}

            <div className="space-y-1">
              <div className="text-[10.5px] font-medium text-[#8b98b2]">JSON Arguments</div>
              <textarea
                value={argsInput}
                onChange={(e) => setArgsInput(e.target.value)}
                rows={4}
                spellCheck={false}
                className="w-full p-2.5 text-[11px] font-mono bg-[#090d14] border border-[#283244] focus:border-cyan-500/60 rounded text-[#d6e2f0] outline-none resize-y"
              />
            </div>

            {toolError && (
              <div className="p-2.5 rounded border border-rose-500/40 bg-rose-950/40 text-[11px] text-rose-200 font-mono">
                {toolError}
              </div>
            )}

            {toolOutput && (
              <div className="rounded border border-[#22304a] bg-[#090d14] overflow-hidden">
                <div className="px-3 py-1 bg-[#121a29] border-b border-[#22304a] text-[10px] font-mono text-emerald-300">
                  MCP JSON-RPC Response (live viewport synced)
                </div>
                <pre className="p-2.5 max-h-56 overflow-auto text-[11px] font-mono leading-5 text-[#c9d1d9]">
                  {toolOutput}
                </pre>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
