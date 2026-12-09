import { NextResponse } from 'next/server';
import {
  createSessionId,
  SESSION_COOKIE_NAME,
  signSessionId,
} from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function POST() {
  const newGuestId = createSessionId();
  const signed = await signSessionId(newGuestId);

  const res = NextResponse.json({ authenticated: false });
  res.cookies.set(SESSION_COOKIE_NAME, signed, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
