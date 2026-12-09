import { NextRequest, NextResponse } from 'next/server';
import {
  createSessionId,
  getSessionIdFromCookies,
  SESSION_COOKIE_NAME,
  signSessionId,
} from '@/lib/session';
import {
  getOrCreateMcpConnection,
  revokeMcpConnection,
  rotateMcpConnection,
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

export async function GET() {
  const { sessionId, isNew } = await resolveOrCreateSession();
  const conn = await getOrCreateMcpConnection(sessionId);
  const res = NextResponse.json({
    status: conn.status,
    token: conn.status === 'revoked' ? null : conn.token,
    clientName: conn.clientName,
    connectedAt: conn.connectedAt,
    lastSeenAt: conn.lastSeenAt,
    requestCount: conn.requestCount,
  });
  return attachCookieIfNew(res, sessionId, isNew);
}

export async function POST(req: NextRequest) {
  const { sessionId, isNew } = await resolveOrCreateSession();
  let action = '';
  try {
    const body = await req.json();
    action = typeof body?.action === 'string' ? body.action : '';
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (action === 'rotate') {
    const conn = await rotateMcpConnection(sessionId);
    const res = NextResponse.json({
      status: conn.status,
      token: conn.token,
      clientName: conn.clientName,
      connectedAt: conn.connectedAt,
      lastSeenAt: conn.lastSeenAt,
      requestCount: conn.requestCount,
    });
    return attachCookieIfNew(res, sessionId, isNew);
  }

  if (action === 'revoke') {
    const conn = await revokeMcpConnection(sessionId);
    const res = NextResponse.json({
      status: conn?.status ?? 'revoked',
      token: null,
      clientName: conn?.clientName ?? null,
      connectedAt: conn?.connectedAt ?? null,
      lastSeenAt: conn?.lastSeenAt ?? null,
      requestCount: conn?.requestCount ?? 0,
    });
    return attachCookieIfNew(res, sessionId, isNew);
  }

  return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
}
