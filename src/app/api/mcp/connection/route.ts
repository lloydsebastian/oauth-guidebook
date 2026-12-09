import { NextRequest, NextResponse } from 'next/server';
import {
  createSessionId,
  getSessionIdFromCookies,
  SESSION_COOKIE_NAME,
  signSessionId,
} from '@/lib/session';
import {
  createMcpConnection,
  deleteMcpConnectionById,
  listMcpConnections,
  McpConnectionRecord,
  revokeMcpConnectionById,
  rotateMcpConnectionById,
} from '@/lib/store';

export const dynamic = 'force-dynamic';

async function resolveOrCreateSession() {
  const existing = await getSessionIdFromCookies();
  if (existing) return { sessionId: existing, isNew: false };
  return { sessionId: createSessionId(), isNew: true };
}

async function attachCookieIfNew(
  res: NextResponse,
  sessionId: string,
  isNew: boolean
) {
  if (!isNew) return res;
  const signed = await signSessionId(sessionId);
  res.cookies.set(SESSION_COOKIE_NAME, signed, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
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
  const { sessionId, isNew } = await resolveOrCreateSession();
  const connections = await listMcpConnections(sessionId);
  const res = NextResponse.json({
    connections: connections.map(serialize),
  });
  return attachCookieIfNew(res, sessionId, isNew);
}

export async function POST(req: NextRequest) {
  const { sessionId, isNew } = await resolveOrCreateSession();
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
    const res = NextResponse.json({
      created: serialize(created),
      connections: connections.map(serialize),
    });
    return attachCookieIfNew(res, sessionId, isNew);
  }

  if (action === 'rotate' && id) {
    await rotateMcpConnectionById(sessionId, id);
    const connections = await listMcpConnections(sessionId);
    const res = NextResponse.json({ connections: connections.map(serialize) });
    return attachCookieIfNew(res, sessionId, isNew);
  }

  if (action === 'revoke' && id) {
    await revokeMcpConnectionById(sessionId, id);
    const connections = await listMcpConnections(sessionId);
    const res = NextResponse.json({ connections: connections.map(serialize) });
    return attachCookieIfNew(res, sessionId, isNew);
  }

  if (action === 'delete' && id) {
    await deleteMcpConnectionById(sessionId, id);
    const connections = await listMcpConnections(sessionId);
    const res = NextResponse.json({ connections: connections.map(serialize) });
    return attachCookieIfNew(res, sessionId, isNew);
  }

  return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
}
