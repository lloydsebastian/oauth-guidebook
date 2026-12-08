# OAuth Guidebook

Clear, evidence-backed OAuth app setup and approval guides for AI agent builders—plus a live research agent for unfamiliar apps and an MCP server for coding agents.

## Why This Exists

Developers building AI agents often start with a managed OAuth directory, only to discover late that launching their **own** OAuth app ranges from a 5-minute self-serve setup (GitHub) to a multi-week, $500–$4,500+ CASA security audit (Google Gmail/Drive restricted scopes). OAuth Guidebook surfaces:

- **Time & Effort Upfront**: Initial setup time vs. approval wait time vs. audit costs.
- **Approval Blockers & Mitigations**: What actually blocks production launch and how to avoid it.
- **Agent vs. Human Split**: What an AI agent can automate (discovery probes, manifests, scope checks, token-exchange boilerplate) vs. where a human must take over (2FA, legal verification, demo videos, billing).
- **Honest Evidence**: Separates live-probed endpoints and verified official docs from unverified assumptions.

## Quick Start

```bash
npm install
cp .env.example .env.local   # Optional: add GEMINI_API_KEY or OPENAI_API_KEY
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

> **No API key? Still works.** Without an LLM key, the live research agent runs in **No-Key Probe Mode**—performing real HTTP discovery (`/.well-known/oauth-authorization-server`, `/.well-known/openid-configuration`) and developer portal checks. Adding `GEMINI_API_KEY` or `OPENAI_API_KEY` enables full LLM synthesis on top of those live probes.

## MCP Server Integration

AI coding agents (Cursor, Claude, Antigravity) can connect to `/api/mcp` (JSON-RPC 2.0) to query guides or research new apps on demand:

```json
{
  "mcpServers": {
    "oauth-guidebook": {
      "url": "http://localhost:3000/api/mcp"
    }
  }
}
```

Exposed tools: `list_oauth_guides`, `get_oauth_guide`, `research_oauth_app`. See `/mcp` in the app for details.

## Key Decisions & Limitations

- **Focused Seed Library (5 Contrasting Apps)**: GitHub (instant), Notion (instant, Basic Auth + page-picker nuance), Slack (1–2 week Directory review), HubSpot (Developer vs. Test portal + `optional_scope`), and Google Workspace (CASA audit trap for restricted scopes).
- **Evidence-First Agent**: The live agent never fakes verification; it logs exact HTTP status codes and `/.well-known` hits, and explicitly lists what requires an authenticated developer login.
- **Zero-DB Persistence**: Generated guides are saved to `data/generated-guides.json` (with `/tmp` fallback on read-only serverless hosts) so anyone can clone and run locally with zero setup.
- **Limitations**: Public HTTP probes cannot log into gated developer consoles, complete 2FA, or submit real app reviews—those steps are clearly marked as `Human Required`.
