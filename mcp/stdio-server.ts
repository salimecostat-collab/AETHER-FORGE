#!/usr/bin/env node
import dotenv from 'dotenv';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createAetherMcpServer, type AetherMcpBridge, type McpSceneProposal } from './aetherMcpTools.js';

dotenv.config({ quiet: true });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKSPACE_ROOT = path.resolve(__dirname, '..', 'aether-forge');
const BRIDGE_STATE_FILE = path.join(WORKSPACE_ROOT, '.aether-mcp-bridge.json');

function isPrivateOrDisallowedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === 'localhost' || lower === '127.0.0.1' || lower === '::1') {
    return false; // Explicitly permitted loopback for local dev server bridge
  }
  if (lower.endsWith('.local') || lower.endsWith('.internal')) return true;

  const ipType = net.isIP(lower);
  if (ipType === 4) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
  } else if (ipType === 6) {
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) return true;
  }
  return false;
}

function getSafeBridgeUrl(): string | null {
  const raw = process.env.AETHER_FORGE_URL?.trim();
  if (!raw) return 'http://127.0.0.1:3000';
  try {
    const parsed = new URL(raw);
    const isLoopback = ['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname.toLowerCase());
    if (parsed.protocol === 'http:' && !isLoopback) return null;
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (isPrivateOrDisallowedHost(parsed.hostname)) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function readLocalBridgeState(): { scene: Record<string, unknown>; proposals: McpSceneProposal[] } {
  try {
    if (fs.existsSync(BRIDGE_STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(BRIDGE_STATE_FILE, 'utf-8'));
      return {
        scene: typeof parsed?.scene === 'object' && parsed.scene ? parsed.scene : {},
        proposals: Array.isArray(parsed?.proposals) ? parsed.proposals : [],
      };
    }
  } catch {
    // ignore malformed bridge file
  }
  return { scene: {}, proposals: [] };
}

function buildAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const token = process.env.AETHER_MCP_TOKEN?.trim();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

const bridge: AetherMcpBridge = {
  workspaceRoot: WORKSPACE_ROOT,

  async getSceneSnapshot() {
    const baseUrl = getSafeBridgeUrl();
    if (baseUrl) {
      try {
        const res = await fetch(`${baseUrl}/api/mcp/scene-snapshot`, {
          method: 'GET',
          headers: buildAuthHeaders(),
          signal: AbortSignal.timeout(4000),
        });
        if (res.ok) {
          const data = (await res.json()) as { scene?: Record<string, unknown> };
          if (data?.scene) return data.scene;
        }
      } catch {
        // Fall through to local bridge cache
      }
    }
    const local = readLocalBridgeState();
    return Object.keys(local.scene).length > 0
      ? local.scene
      : {
          note: 'No active browser viewport synced yet; Rust workspace tools remain directly accessible.',
          workspaceRoot: 'aether-forge',
        };
  },

  async enqueueProposal(proposal: McpSceneProposal) {
    const queuedId = `mcp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const enriched: McpSceneProposal = {
      ...proposal,
      id: queuedId,
      createdAt: Date.now(),
    };

    const baseUrl = getSafeBridgeUrl();
    if (baseUrl) {
      try {
        const res = await fetch(`${baseUrl}/api/mcp/queue`, {
          method: 'POST',
          headers: buildAuthHeaders(),
          body: JSON.stringify(enriched),
          signal: AbortSignal.timeout(4000),
        });
        if (res.ok) {
          return { queuedId };
        }
      } catch {
        // Fall back to local bridge file if server is offline
      }
    }

    const state = readLocalBridgeState();
    const nextProposals = [...state.proposals.slice(-19), enriched];
    fs.mkdirSync(WORKSPACE_ROOT, { recursive: true });
    fs.writeFileSync(
      BRIDGE_STATE_FILE,
      JSON.stringify({ scene: state.scene, proposals: nextProposals }, null, 2),
      'utf-8'
    );
    return { queuedId };
  },
};

async function main() {
  const server = createAetherMcpServer(bridge);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('AETHER FORGE MCP stdio server connected.');
}

main().catch((err) => {
  console.error('Failed to start AETHER FORGE MCP stdio server:', err);
  process.exit(1);
});
