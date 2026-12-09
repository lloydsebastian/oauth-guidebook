'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Loader2,
  Play,
  RefreshCw,
  ShieldOff,
  Terminal,
  Unplug,
} from 'lucide-react';

type ClientTab = 'cursor' | 'claude' | 'generic' | 'curl';

interface McpConnectionState {
  loading: boolean;
  status: 'pending' | 'connected' | 'revoked';
  token: string | null;
  clientName: string | null;
  connectedAt: string | null;
  lastSeenAt: string | null;
  requestCount: number;
  error?: string;
}

export function McpClient() {
  const [origin, setOrigin] = useState('https://oauth-guidebook.vercel.app');
  const [activeTab, setActiveTab] = useState<ClientTab>('cursor');
  const [copied, setCopied] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const [conn, setConn] = useState<McpConnectionState>({
    loading: true,
    status: 'pending',
    token: null,
    clientName: null,
    connectedAt: null,
    lastSeenAt: null,
    requestCount: 0,
  });

  const [testOutput, setTestOutput] = useState<string | null>(null);
  const [testingTool, setTestingTool] = useState(false);

  const fetchConnection = useCallback(async () => {
    try {
      const res = await fetch('/api/mcp/connection', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setConn({
        loading: false,
        status: data.status ?? 'pending',
        token: data.token ?? null,
        clientName: data.clientName ?? null,
        connectedAt: data.connectedAt ?? null,
        lastSeenAt: data.lastSeenAt ?? null,
        requestCount: data.requestCount ?? 0,
      });
    } catch (err) {
      setConn((prev) => ({
        ...prev,
        loading: false,
        error: err instanceof Error ? err.message : 'Failed to load MCP session',
      }));
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
    }
    fetchConnection();
  }, [fetchConnection]);

  // Poll every 4 seconds while waiting for the user's external client to connect
  useEffect(() => {
    if (conn.status !== 'pending') return;
    const id = setInterval(() => {
      fetchConnection();
    }, 4000);
    return () => clearInterval(id);
  }, [conn.status, fetchConnection]);

  const handleRotate = async () => {
    setActionBusy(true);
    setTestOutput(null);
    try {
      const res = await fetch('/api/mcp/connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'rotate' }),
      });
      const data = await res.json();
      setConn({
        loading: false,
        status: data.status,
        token: data.token,
        clientName: data.clientName,
        connectedAt: data.connectedAt,
        lastSeenAt: data.lastSeenAt,
        requestCount: data.requestCount,
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleRevoke = async () => {
    setActionBusy(true);
    setTestOutput(null);
    try {
      const res = await fetch('/api/mcp/connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'revoke' }),
      });
      const data = await res.json();
      setConn({
        loading: false,
        status: data.status,
        token: data.token,
        clientName: data.clientName,
        connectedAt: data.connectedAt,
        lastSeenAt: data.lastSeenAt,
        requestCount: data.requestCount,
      });
    } finally {
      setActionBusy(false);
    }
  };

  const mcpUrl = conn.token
    ? `${origin}/api/mcp?token=${conn.token}`
    : `${origin}/api/mcp?token=<generate-a-token-above>`;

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
      hint: 'Run this command in your terminal to connect Claude Code to your private session:',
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
      hint: 'Run this command from your terminal to connect and verify your token:',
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
    if (!conn.token) return;
    setTestingTool(true);
    setTestOutput(null);
    try {
      const res = await fetch(`/api/mcp?token=${encodeURIComponent(conn.token)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-mcp-client': 'Browser MCP Tester',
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
      });
      const data = await res.json();
      setTestOutput(JSON.stringify(data, null, 2));
      await fetchConnection();
    } catch (err) {
      setTestOutput(
        err instanceof Error ? err.message : 'Failed to call MCP tool'
      );
    } finally {
      setTestingTool(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Private Session MCP Connection Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {conn.loading ? (
              <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            ) : conn.status === 'connected' ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            ) : conn.status === 'revoked' ? (
              <ShieldOff className="h-5 w-5 text-rose-600" />
            ) : (
              <Clock className="h-5 w-5 text-amber-500" />
            )}

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Your Private MCP Connection
                </h2>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    conn.loading
                      ? 'border-slate-200 bg-slate-100 text-slate-600'
                      : conn.status === 'connected'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : conn.status === 'revoked'
                      ? 'border-rose-200 bg-rose-50 text-rose-700'
                      : 'border-amber-200 bg-amber-50 text-amber-800'
                  }`}
                >
                  {conn.loading
                    ? 'Loading...'
                    : conn.status === 'connected'
                    ? 'Connected'
                    : conn.status === 'revoked'
                    ? 'Disconnected (Revoked)'
                    : 'Not Connected'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {conn.status === 'connected'
                  ? `Connected via ${conn.clientName || 'External MCP Client'}. Guides are scoped privately to your browser session.`
                  : conn.status === 'revoked'
                  ? 'Your previous token was revoked. Generate a new token below to reconnect.'
                  : 'Waiting for your coding agent (Cursor, Claude Code, or cURL) to connect using your private token URL below.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={fetchConnection}
              disabled={conn.loading || actionBusy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>

            <button
              type="button"
              onClick={handleRotate}
              disabled={actionBusy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {conn.status === 'revoked' ? 'Generate New Token' : 'Re-authenticate'}
            </button>

            {conn.status !== 'revoked' && (
              <button
                type="button"
                onClick={handleRevoke}
                disabled={actionBusy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
              >
                <Unplug className="h-3.5 w-3.5" />
                Disconnect
              </button>
            )}
          </div>
        </div>

        {conn.status === 'connected' && (
          <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 text-xs sm:grid-cols-3">
            <div>
              <span className="text-slate-500">Client</span>
              <p className="mt-0.5 font-mono font-semibold text-slate-900">
                {conn.clientName || 'External MCP Client'}
              </p>
            </div>
            <div>
              <span className="text-slate-500">Last Seen</span>
              <p className="mt-0.5 font-semibold text-slate-900">
                {conn.lastSeenAt
                  ? new Date(conn.lastSeenAt).toLocaleString()
                  : 'Just now'}
              </p>
            </div>
            <div>
              <span className="text-slate-500">Authenticated Requests</span>
              <p className="mt-0.5 font-semibold text-slate-900">
                {conn.requestCount}
              </p>
            </div>
          </div>
        )}

        {conn.error && (
          <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {conn.error}
          </p>
        )}
      </div>

      {/* Instructions & Configurations */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
          <Terminal className="h-3.5 w-3.5" />
          Model Context Protocol (MCP)
        </div>
        <h1 className="mt-3 text-2xl font-bold text-slate-900">
          Connect Your AI Coding Agent to Your Private Library
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Each visitor gets an isolated, login-free session backed by a signed
          cookie and a private MCP token. Copy one of the configurations below
          into your IDE - this page will automatically flip to{' '}
          <strong>Connected</strong> once your agent makes its first call.
        </p>

        {/* Client Config Tabs */}
        <div className="mt-6">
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
                disabled={!conn.token}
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
                Verify Token & Test Tool
              </h2>
              <p className="text-xs text-slate-500">
                Sends an authenticated <code className="font-mono">list_oauth_guides</code>{' '}
                call using your token.
              </p>
            </div>
            <button
              type="button"
              onClick={runLiveTest}
              disabled={testingTool || !conn.token}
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
      </div>
    </div>
  );
}
