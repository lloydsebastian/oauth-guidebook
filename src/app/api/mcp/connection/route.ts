import { NextRequest, NextResponse } from 'next/server';
import { extractUserIdFromSession } from '@/lib/auth';
import { getSessionIdFromCookies } from '@/lib/session';
import {
  createMcpConnection,
  deleteMcpConnectionById,
  findUserById,
  listMcpConnections,
  McpConnectionRecord,
  revokeMcpConnectionById,
  rotateMcpConnectionById,
} from '@/lib/store';

export const dynamic = 'force-dynamic';

async function requireAuthenticatedSession(): Promise<string | null> {
  const sessionId = await getSessionIdFromCookies();
  const userId = extractUserIdFromSession(sessionId);
  if (!userId || !sessionId) return null;
  const user = await findUserById(userId);
  if (!user) return null;
  return sessionId;
}

function serialize(conn: McpConnectionRecord) {
  return {
    id: conn.id,
    label: conn.label,
    status: conn.status,
    token: conn.status === 'revoked' ? null : conn.token,
    clientName: conn.clientName,
    connectedAt: conn.connectedAt,
    lastSeenAt: conn.lastSeenAt,
    requestCount: conn.requestCount,
  };
}

export async function GET() {
  const sessionId = await requireAuthenticatedSession();
  if (!sessionId) {
    return NextResponse.json(
      { error: 'Sign in required to manage MCP connections.' },
      { status: 401 }
    );
  }
  const connections = await listMcpConnections(sessionId);
  return NextResponse.json({
    connections: connections.map(serialize),
  });
}

export async function POST(req: NextRequest) {
  const sessionId = await requireAuthenticatedSession();
  if (!sessionId) {
    return NextResponse.json(
      { error: 'Sign in required to manage MCP connections.' },
      { status: 401 }
    );
  }

  let body: { action?: string; id?: string; label?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const action = body.action ?? '';
  const id = body.id ?? '';

  if (action === 'create') {
    const created = await createMcpConnection(sessionId, body.label || 'MCP Agent');
    const connections = await listMcpConnections(sessionId);
    return NextResponse.json({
      created: serialize(created),
      connections: connections.map(serialize),
    });
  }

  if (action === 'rotate' && id) {
    await rotateMcpConnectionById(sessionId, id);
    const connections = await listMcpConnections(sessionId);
    return NextResponse.json({ connections: connections.map(serialize) });
  }

  if (action === 'revoke' && id) {
    await revokeMcpConnectionById(sessionId, id);
    const connections = await listMcpConnections(sessionId);
    return NextResponse.json({ connections: connections.map(serialize) });
  }

  if (action === 'delete' && id) {
    await deleteMcpConnectionById(sessionId, id);
    const connections = await listMcpConnections(sessionId);
    return NextResponse.json({ connections: connections.map(serialize) });
  }

  return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
}
