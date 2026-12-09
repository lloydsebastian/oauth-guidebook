import { NextRequest, NextResponse } from 'next/server';
import {
  createSessionId,
  SESSION_COOKIE_NAME,
  signSessionId,
  verifySessionCookie,
} from '@/lib/session';

export async function proxy(req: NextRequest) {
  const existing = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const verified = await verifySessionCookie(existing);

  if (verified) {
    return NextResponse.next();
  }

  const res = NextResponse.next();
  const newId = createSessionId();
  const signed = await signSessionId(newId);
  res.cookies.set(SESSION_COOKIE_NAME, signed, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });
  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
