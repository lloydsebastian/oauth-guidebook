import { NextRequest, NextResponse } from 'next/server';
import { runLiveOAuthResearch } from '@/lib/agent';
import {
  authenticateMcpToken,
  getAllGuides,
  getGuideBySlug,
} from '@/lib/store';

export const dynamic = 'force-dynamic';

const MCP_TOOLS = [
  {
    name: 'list_oauth_guides',
    description:
      'List all available OAuth setup and approval guides in your session library with difficulty, setup time, and approval wait estimates.',
    inputSchema: {
      type: 'object',
      properties: {
        difficulty: {
          type: 'string',
          enum: ['easy', 'moderate', 'hard', 'enterprise'],
          description: 'Optional difficulty filter.',
        },
      },
    },
  },
  {
    name: 'get_oauth_guide',
    description:
      'Get the full structured OAuth setup guide for an app by slug (e.g., "slack", "google-workspace", "notion", "github", "hubspot"), including blockers, endpoints, and agent-vs-human split.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: {
          type: 'string',
          description: 'App slug, e.g., "slack" or "google-workspace".',
        },
      },
      required: ['slug'],
    },
  },
  {
    name: 'research_oauth_app',
    description:
      'Run the live OAuth research agent on any app name or URL (even outside the library), probe live endpoints, and generate a new shareable guide in your session.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'App name or website URL (e.g., "Linear" or "https://figma.com").',
        },
      },
      required: ['query'],
    },
  },
];

function extractToken(req: NextRequest): string | null {
  const queryToken = req.nextUrl.searchParams.get('token');
  if (queryToken && queryToken.trim()) return queryToken.trim();

  const auth = req.headers.get('authorization');
  if (auth && auth.toLowerCase().startsWith('bearer ')) {
    const bearer = auth.slice(7).trim();
    if (bearer) return bearer;
  }
  return null;
}

export async function GET() {
  return NextResponse.json({
    name: 'oauth-guidebook-mcp',
    version: '1.0.0',
    protocol: 'MCP JSON-RPC 2.0 over HTTP',
    endpoint: '/api/mcp?token=<your-session-mcp-token>',
    auth: 'Pass ?token=og_mcp_... or Authorization: Bearer og_mcp_... (get your token at /mcp)',
    tools: MCP_TOOLS.map((t) => t.name),
  });
}

export async function POST(req: NextRequest) {
  let body: {
    jsonrpc?: string;
    id?: string | number | null;
    method?: string;
    params?: Record<string, unknown>;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } },
      { status: 400 }
    );
  }

  const id = body.id ?? null;
  const method = body.method;

  const token = extractToken(req);
  if (!token) {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id,
        error: {
          code: -32001,
          message:
            'Missing MCP token. Visit /mcp in your browser to copy your private ?token=og_mcp_... URL.',
        },
      },
      { status: 401 }
    );
  }

  const clientInfo = body.params?.clientInfo as { name?: string } | undefined;
  const headerClient =
    clientInfo?.name ||
    req.headers.get('x-mcp-client') ||
    req.headers.get('user-agent')?.split(' ')[0] ||
    null;

  const conn = await authenticateMcpToken(token, headerClient);
  if (!conn || !conn.sessionId.startsWith('user:')) {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id,
        error: {
          code: -32001,
          message:
            'Invalid, revoked, or unauthenticated MCP token. Sign in and visit /mcp to generate a valid token.',
        },
      },
      { status: 401 }
    );
  }

  const sessionId = conn.sessionId;

  if (method === 'initialize') {
    return NextResponse.json({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'oauth-guidebook-mcp', version: '1.0.0' },
      },
    });
  }

  if (method === 'notifications/initialized') {
    return NextResponse.json({ jsonrpc: '2.0', id, result: {} });
  }

  if (method === 'tools/list') {
    return NextResponse.json({
      jsonrpc: '2.0',
      id,
      result: { tools: MCP_TOOLS },
    });
  }

  if (method === 'tools/call') {
    const toolName = body.params?.name as string | undefined;
    const args = (body.params?.arguments ?? {}) as Record<string, unknown>;

    if (toolName === 'list_oauth_guides') {
      const diff = typeof args.difficulty === 'string' ? args.difficulty : undefined;
      const guides = (await getAllGuides(sessionId))
        .filter((g) => !diff || g.difficulty === diff)
        .map((g) => ({
          slug: g.slug,
          name: g.name,
          category: g.category,
          difficulty: g.difficulty,
          setupTimeEstimate: g.setupTimeEstimate,
          approvalWaitEstimate: g.approvalWaitEstimate,
          tldr: g.tldr,
          shareUrl: g.shareId ? `/apps/${g.slug}?share=${g.shareId}` : `/apps/${g.slug}`,
        }));

      return NextResponse.json({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(guides, null, 2) }],
        },
      });
    }

    if (toolName === 'get_oauth_guide') {
      const slug = typeof args.slug === 'string' ? args.slug : '';
      const found = await getGuideBySlug(slug, sessionId);
      if (!found) {
        return NextResponse.json({
          jsonrpc: '2.0',
          id,
          result: {
            isError: true,
            content: [
              {
                type: 'text',
                text: `No guide found for "${slug}". Try calling research_oauth_app with query="${slug}".`,
              },
            ],
          },
        });
      }

      return NextResponse.json({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(found.guide, null, 2) }],
        },
      });
    }

    if (toolName === 'research_oauth_app') {
      const query = typeof args.query === 'string' ? args.query.trim() : '';
      if (!query) {
        return NextResponse.json({
          jsonrpc: '2.0',
          id,
          result: {
            isError: true,
            content: [{ type: 'text', text: 'Missing required argument: query' }],
          },
        });
      }

      try {
        const guide = await runLiveOAuthResearch(query, () => {}, req.signal, sessionId);
        return NextResponse.json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(guide, null, 2) }],
          },
        });
      } catch (err) {
        return NextResponse.json({
          jsonrpc: '2.0',
          id,
          result: {
            isError: true,
            content: [
              {
                type: 'text',
                text: err instanceof Error ? err.message : 'Research failed',
              },
            ],
          },
        });
      }
    }

    return NextResponse.json({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Unknown tool: ${toolName}` },
    });
  }

  return NextResponse.json({
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  });
}
