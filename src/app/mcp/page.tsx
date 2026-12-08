import Link from 'next/link';
import { ArrowLeft, Terminal } from 'lucide-react';

export default function McpPage() {
  const mcpConfig = `{
  "mcpServers": {
    "oauth-guidebook": {
      "url": "http://localhost:3000/api/mcp"
    }
  }
}`;

  const curlExample = `curl -X POST http://localhost:3000/api/mcp \\
  -H "Content-Type: application/json" \\
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "list_oauth_guides",
      "arguments": {}
    }
  }'`;

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to OAuth Library
      </Link>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
          <Terminal className="h-3.5 w-3.5" />
          Model Context Protocol (MCP)
        </div>
        <h1 className="mt-3 text-2xl font-bold text-slate-900">
          Use OAuth Guidebook directly inside your AI coding agent
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Developers building AI agents can connect Cursor, Claude, or Antigravity to{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">/api/mcp</code> so
          their coding agent can look up OAuth setup steps, spot approval blockers early,
          and research unfamiliar apps on demand.
        </p>

        <div className="mt-6 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Available MCP Tools
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <code className="text-xs font-bold text-indigo-700">
                list_oauth_guides
              </code>
              <p className="mt-1 text-xs text-slate-600">
                Lists all curated and live-generated guides with difficulty and wait times.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <code className="text-xs font-bold text-indigo-700">
                get_oauth_guide
              </code>
              <p className="mt-1 text-xs text-slate-600">
                Returns full setup steps, OAuth endpoints, blockers, and agent-vs-human split.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <code className="text-xs font-bold text-indigo-700">
                research_oauth_app
              </code>
              <p className="mt-1 text-xs text-slate-600">
                Runs the live OAuth research agent on any app name or URL and saves the guide.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6">
          <h2 className="text-sm font-semibold text-slate-900">
            MCP Client Configuration (HTTP)
          </h2>
          <pre className="mt-2 overflow-x-auto rounded-xl bg-slate-900 p-4 text-xs text-slate-100">
            {mcpConfig}
          </pre>
        </div>

        <div className="mt-6">
          <h2 className="text-sm font-semibold text-slate-900">
            Quick Verification with curl
          </h2>
          <pre className="mt-2 overflow-x-auto rounded-xl bg-slate-900 p-4 text-xs text-slate-100">
            {curlExample}
          </pre>
        </div>
      </section>
    </main>
  );
}
