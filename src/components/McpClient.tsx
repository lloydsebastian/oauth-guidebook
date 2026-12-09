'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Play,
  RefreshCw,
  Terminal,
  XCircle,
} from 'lucide-react';

type ClientTab = 'cursor' | 'claude' | 'generic' | 'curl';

interface ConnectionInfo {
  status: 'checking' | 'connected' | 'error';
  serverName?: string;
  version?: string;
  protocolVersion?: string;
  toolsCount?: number;
  latencyMs?: number;
  error?: string;
}

export function McpClient() {
  const [origin, setOrigin] = useState('https://oauth-guidebook.vercel.app');
  const [activeTab, setActiveTab] = useState<ClientTab>('cursor');
  const [copied, setCopied] = useState(false);
  const [conn, setConn] = useState<ConnectionInfo>({ status: 'checking' });

  const [testOutput, setTestOutput] = useState<string | null>(null);
  const [testingTool, setTestingTool] = useState(false);

  const mcpUrl = `${origin}/api/mcp`;

  const checkConnection = useCallback(async () => {
    setConn({ status: 'checking' });
    const t0 = performance.now();
    try {
      const initRes = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
        }),
      });

      if (!initRes.ok) {
        throw new Error(`HTTP ${initRes.status}`);
      }
      const initData = await initRes.json();

      const toolsRes = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/list',
        }),
      });
      const toolsData = await toolsRes.json();
      const latencyMs = Math.round(performance.now() - t0);

      setConn({
        status: 'connected',
        serverName: initData?.result?.serverInfo?.name ?? 'oauth-guidebook-mcp',
        version: initData?.result?.serverInfo?.version ?? '1.0.0',
        protocolVersion: initData?.result?.protocolVersion ?? '2024-11-05',
        toolsCount: Array.isArray(toolsData?.result?.tools)
          ? toolsData.result.tools.length
          : 3,
        latencyMs,
      });
    } catch (err) {
      setConn({
        status: 'error',
        error: err instanceof Error ? err.message : 'Failed to reach /api/mcp',
      });
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
    }
    checkConnection();
  }, [checkConnection]);

  const configs: Record<ClientTab, { label: string; hint: string; code: string }> = {
    cursor: {
      label: 'Cursor (.cursor/mcp.json)',
      hint: 'Add this to .cursor/mcp.json in your project or global Cursor settings:',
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
      hint: 'Run this command in your terminal to register the remote HTTP MCP server:',
      code: `claude mcp add --transport http oauth-guidebook ${mcpUrl}`,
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
      hint: 'Test the MCP endpoint directly from your terminal:',
      code: `curl -X POST ${mcpUrl} \\
  -H "Content-Type: application/json" \\
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "list_oauth_guides",
      "arguments": {}
    }
  }'`,
    },
  };

  const copyConfig = async () => {
    await navigator.clipboard.writeText(configs[activeTab].code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const runLiveTest = async () => {
    setTestingTool(true);
    setTestOutput(null);
    try {
      const res = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
      {/* Live Connection Status Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {conn.status === 'checking' && (
              <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            )}
            {conn.status === 'connected' && (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            )}
            {conn.status === 'error' && (
              <XCircle className="h-5 w-5 text-rose-600" />
            )}
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  MCP Endpoint Status
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    conn.status === 'connected'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : conn.status === 'checking'
                      ? 'bg-slate-100 text-slate-600 border border-slate-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  {conn.status === 'connected'
                    ? 'Connected'
                    : conn.status === 'checking'
                    ? 'Checking...'
                    : 'Disconnected'}
                </span>
              </div>
              <p className="mt-0.5 font-mono text-xs text-slate-500">
                {mcpUrl}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={checkConnection}
            disabled={conn.status === 'checking'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                conn.status === 'checking' ? 'animate-spin' : ''
              }`}
            />
            Re-check Status
          </button>
        </div>

        {conn.status === 'connected' && (
          <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 text-xs sm:grid-cols-4">
            <div>
              <span className="text-slate-500">Server</span>
              <p className="mt-0.5 font-mono font-semibold text-slate-900">
                {conn.serverName} v{conn.version}
              </p>
            </div>
            <div>
              <span className="text-slate-500">MCP Protocol</span>
              <p className="mt-0.5 font-mono font-semibold text-slate-900">
                {conn.protocolVersion}
              </p>
            </div>
            <div>
              <span className="text-slate-500">Tools Exposed</span>
              <p className="mt-0.5 font-semibold text-slate-900">
                {conn.toolsCount} active tools
              </p>
            </div>
            <div>
              <span className="text-slate-500">Round-trip Latency</span>
              <p className="mt-0.5 font-semibold text-slate-900">
                {conn.latencyMs} ms
              </p>
            </div>
          </div>
        )}

        {conn.status === 'error' && (
          <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
            Could not verify MCP endpoint: {conn.error}
          </p>
        )}
      </div>

      {/* Main Instructions & Configurations */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
          <Terminal className="h-3.5 w-3.5" />
          Model Context Protocol (MCP)
        </div>
        <h1 className="mt-3 text-2xl font-bold text-slate-900">
          Connect Your AI Coding Agent to OAuth Guidebook
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Use the live endpoint{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
            {mcpUrl}
          </code>{' '}
          in Cursor, Claude Code, or Antigravity so your coding agent can look up
          OAuth endpoints, spot approval blockers early, and research new apps on
          demand.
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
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
                Lists all guides in alphabetical order with difficulty and wait
                times.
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
                Runs the live OAuth research agent on any app name or URL and saves
                the guide.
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
                Test MCP Tool Live
              </h2>
              <p className="text-xs text-slate-500">
                Calls <code className="font-mono">list_oauth_guides</code> against{' '}
                <code className="font-mono">/api/mcp</code> right now.
              </p>
            </div>
            <button
              type="button"
              onClick={runLiveTest}
              disabled={testingTool}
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
