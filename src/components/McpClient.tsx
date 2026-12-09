'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Loader2,
  Lock,
  Play,
  Plus,
  RefreshCw,
  ShieldOff,
  Terminal,
  Trash2,
  Unplug,
} from 'lucide-react';

type ClientTab = 'cursor' | 'claude' | 'generic' | 'curl';

interface McpConnectionItem {
  id: string;
  label: string;
  status: 'pending' | 'connected' | 'revoked';
  token: string | null;
  clientName: string | null;
  connectedAt: string | null;
  lastSeenAt: string | null;
  requestCount: number;
}

export function McpClient() {
  const [origin, setOrigin] = useState('https://oauth-guidebook.vercel.app');
  const [activeTab, setActiveTab] = useState<ClientTab>('cursor');
  const [copied, setCopied] = useState(false);

  const [connections, setConnections] = useState<McpConnectionItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [requiresAuth, setRequiresAuth] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [newLabel, setNewLabel] = useState('');
  const [testOutput, setTestOutput] = useState<string | null>(null);
  const [testingTool, setTestingTool] = useState(false);

  const fetchConnections = useCallback(async () => {
    try {
      const res = await fetch('/api/mcp/connection', { cache: 'no-store' });
      if (res.status === 401) {
        setRequiresAuth(true);
        setConnections([]);
        setError(null);
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setRequiresAuth(false);
      const list = Array.isArray(data.connections)
        ? (data.connections as McpConnectionItem[])
        : [];
      setConnections(list);
      setSelectedId((prev) =>
        prev && list.some((c) => c.id === prev) ? prev : list[0]?.id ?? null
      );
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load MCP connections'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
    }
    fetchConnections();
  }, [fetchConnections]);

  const hasPending = connections.some((c) => c.status === 'pending');
  useEffect(() => {
    if (!hasPending) return;
    const id = setInterval(() => {
      fetchConnections();
    }, 4000);
    return () => clearInterval(id);
  }, [hasPending, fetchConnections]);

  const selected =
    connections.find((c) => c.id === selectedId) ?? connections[0] ?? null;

  const runAction = async (payload: {
    action: 'create' | 'rotate' | 'revoke' | 'delete';
    id?: string;
    label?: string;
  }) => {
    setActionBusy(true);
    setTestOutput(null);
    try {
      const res = await fetch('/api/mcp/connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (Array.isArray(data.connections)) {
        setConnections(data.connections);
        if (data.created?.id) {
          setSelectedId(data.created.id);
        } else {
          setSelectedId((prev) =>
            prev && data.connections.some((c: McpConnectionItem) => c.id === prev)
              ? prev
              : data.connections[0]?.id ?? null
          );
        }
      }
    } finally {
      setActionBusy(false);
    }
  };

  const mcpUrl = selected?.token
    ? `${origin}/api/mcp?token=${selected.token}`
    : `${origin}/api/mcp?token=<generate-a-token>`;

  const configs: Record<ClientTab, { label: string; hint: string; code: string }> = {
    cursor: {
      label: 'Cursor (.cursor/mcp.json)',
      hint: 'Add this to .cursor/mcp.json in your project or global Cursor MCP settings:',
      code: JSON.stringify(
        {
          mcpServers: {
            'oauth-guidebook': {
              url: mcpUrl,
            },
          },
        },
        null,
        2
      ),
    },
    claude: {
      label: 'Claude Code (CLI)',
      hint: 'Run this command in your terminal to connect Claude Code to this connection:',
      code: `claude mcp add --transport http oauth-guidebook "${mcpUrl}"`,
    },
    generic: {
      label: 'Antigravity / Generic HTTP MCP',
      hint: 'Use this JSON block in any MCP-compatible client supporting Streamable HTTP:',
      code: JSON.stringify(
        {
          mcpServers: {
            'oauth-guidebook': {
              transport: 'http',
              url: mcpUrl,
            },
          },
        },
        null,
        2
      ),
    },
    curl: {
      label: 'cURL (Direct JSON-RPC)',
      hint: 'Run this command from your terminal to connect and verify this token:',
      code: `curl -X POST "${mcpUrl}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "initialize",
    "params": { "clientInfo": { "name": "curl-cli" } }
  }'`,
    },
  };

  const copyConfig = async () => {
    await navigator.clipboard.writeText(configs[activeTab].code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const runLiveTest = async () => {
    if (!selected?.token) return;
    setTestingTool(true);
    setTestOutput(null);
    try {
      const res = await fetch(
        `/api/mcp?token=${encodeURIComponent(selected.token)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-mcp-client': `${selected.label} (Browser Test)`,
          },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 99,
            method: 'tools/call',
            params: {
              name: 'list_oauth_guides',
              arguments: {},
            },
          }),
        }
      );
      const data = await res.json();
      setTestOutput(JSON.stringify(data, null, 2));
      await fetchConnections();
    } catch (err) {
      setTestOutput(
        err instanceof Error ? err.message : 'Failed to call MCP tool'
      );
    } finally {
      setTestingTool(false);
    }
  };

  if (!loading && requiresAuth) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-slate-900">
          Sign in required to use MCP Connections
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
          MCP tokens grant your AI coding agents (Cursor, Claude Code,
          Antigravity) programmatic access to your private OAuth library. Sign
          in or create a free account to generate, monitor, and revoke MCP
          tokens across devices.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/auth?next=/mcp"
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Sign in / Create Account
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Multiple MCP Connections Section */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Your MCP Connections ({connections.length})
            </h2>
            <p className="text-xs text-slate-500">
              Create separate tokens for each IDE or coding agent (Cursor, Claude
              Code, Antigravity) and manage them independently.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchConnections}
            disabled={loading || actionBusy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>

        {/* Add New Connection */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newLabel.trim() || actionBusy) return;
            runAction({ action: 'create', label: newLabel.trim() });
            setNewLabel('');
          }}
          className="mt-4 flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="New connection name (e.g., Cursor Laptop, Claude Code, CI Agent)..."
            className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            disabled={actionBusy}
          />
          <button
            type="submit"
            disabled={actionBusy || !newLabel.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Connection
          </button>
        </form>

        {error && (
          <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        )}

        {/* Neat Connections List */}
        <div className="mt-4 space-y-2.5">
          {loading ? (
            <div className="flex items-center gap-2 py-4 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              Loading your MCP connections...
            </div>
          ) : (
            connections.map((item) => {
              const isSelected = selected?.id === item.id;
              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedId(item.id)}
                  className={`cursor-pointer rounded-xl border p-4 transition ${
                    isSelected
                      ? 'border-indigo-400 bg-indigo-50/40'
                      : 'border-slate-200 bg-slate-50/50 hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      {item.status === 'connected' ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      ) : item.status === 'revoked' ? (
                        <ShieldOff className="h-4 w-4 shrink-0 text-rose-600" />
                      ) : (
                        <Clock className="h-4 w-4 shrink-0 text-amber-500" />
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {item.label}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              item.status === 'connected'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : item.status === 'revoked'
                                ? 'border-rose-200 bg-rose-50 text-rose-700'
                                : 'border-amber-200 bg-amber-50 text-amber-800'
                            }`}
                          >
                            {item.status === 'connected'
                              ? 'Connected'
                              : item.status === 'revoked'
                              ? 'Disconnected'
                              : 'Not Connected'}
                          </span>
                          {isSelected && (
                            <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                              Active Config
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {item.status === 'connected'
                            ? `Client: ${item.clientName || 'External MCP'} · Requests: ${item.requestCount}${
                                item.lastSeenAt
                                  ? ` · Last seen: ${new Date(item.lastSeenAt).toLocaleString()}`
                                  : ''
                              }`
                            : item.status === 'revoked'
                            ? 'Token revoked. Re-authenticate to issue a new token.'
                            : 'Waiting for your agent to connect using this token.'}
                        </p>
                      </div>
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => runAction({ action: 'rotate', id: item.id })}
                        disabled={actionBusy}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
                      >
                        <KeyRound className="h-3 w-3" />
                        {item.status === 'revoked' ? 'New Token' : 'Re-authenticate'}
                      </button>

                      {item.status !== 'revoked' && (
                        <button
                          type="button"
                          onClick={() => runAction({ action: 'revoke', id: item.id })}
                          disabled={actionBusy}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-white px-2.5 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                        >
                          <Unplug className="h-3 w-3" />
                          Disconnect
                        </button>
                      )}

                      {connections.length > 1 && (
                        <button
                          type="button"
                          onClick={() => runAction({ action: 'delete', id: item.id })}
                          disabled={actionBusy}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          <Trash2 className="h-3 w-3" />
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Instructions & Configurations for Selected Connection */}
      {selected && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            <Terminal className="h-3.5 w-3.5" />
            Setup Instructions for: {selected.label}
          </div>
          <h1 className="mt-3 text-xl font-bold text-slate-900">
            Connect Your AI Coding Agent to Your Private Library
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Copy one of the configurations below into your IDE. The{' '}
            <strong>{selected.label}</strong> card above will automatically flip to{' '}
            <strong>Connected</strong> once your agent makes its first call.
          </p>

          <div className="mt-5">
            <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
              {(Object.keys(configs) as ClientTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    activeTab === tab
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {configs[tab].label}
                </button>
              ))}
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-600">{configs[activeTab].hint}</p>
                <button
                  type="button"
                  onClick={copyConfig}
                  disabled={!selected.token}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <pre className="mt-2 overflow-x-auto rounded-xl bg-slate-900 p-4 text-xs text-slate-100">
                {configs[activeTab].code}
              </pre>
            </div>
          </div>

          {/* Configurable Tools & Parameters */}
          <div className="mt-6 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Available Tools & Configurable Parameters
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <code className="text-xs font-bold text-indigo-700">
                  list_oauth_guides
                </code>
                <p className="mt-1 text-xs text-slate-600">
                  Lists guides in your private session in alphabetical order.
                </p>
                <p className="mt-2 font-mono text-[11px] text-slate-500">
                  arg: difficulty? (&quot;easy&quot; | &quot;moderate&quot; | &quot;hard&quot; | &quot;enterprise&quot;)
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <code className="text-xs font-bold text-indigo-700">
                  get_oauth_guide
                </code>
                <p className="mt-1 text-xs text-slate-600">
                  Returns full setup steps, endpoints, blockers, and Agent vs. Human
                  split.
                </p>
                <p className="mt-2 font-mono text-[11px] text-slate-500">
                  arg: slug (e.g. &quot;slack&quot;, &quot;github&quot;)
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <code className="text-xs font-bold text-indigo-700">
                  research_oauth_app
                </code>
                <p className="mt-1 text-xs text-slate-600">
                  Runs the live OAuth research agent and saves the guide to your
                  session.
                </p>
                <p className="mt-2 font-mono text-[11px] text-slate-500">
                  arg: query (e.g. &quot;Linear&quot;, &quot;https://figma.com&quot;)
                </p>
              </div>
            </div>
          </div>

          {/* Live Tool Tester */}
          <div className="mt-6 border-t border-slate-100 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Verify Token & Test Tool ({selected.label})
                </h2>
                <p className="text-xs text-slate-500">
                  Sends an authenticated <code className="font-mono">list_oauth_guides</code>{' '}
                  call using this connection&apos;s token.
                </p>
              </div>
              <button
                type="button"
                onClick={runLiveTest}
                disabled={testingTool || !selected.token}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {testingTool ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Running...
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    Run list_oauth_guides
                  </>
                )}
              </button>
            </div>
            {testOutput && (
              <pre className="mt-3 max-h-64 overflow-auto rounded-xl bg-slate-900 p-4 text-xs text-emerald-300">
                {testOutput}
              </pre>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
