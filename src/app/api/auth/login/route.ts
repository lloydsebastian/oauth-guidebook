import { NextRequest, NextResponse } from 'next/server';
import { userSessionKey, verifyPassword } from '@/lib/auth';
import {
  getSessionIdFromCookies,
  SESSION_COOKIE_NAME,
  signSessionId,
} from '@/lib/session';
import { claimGuestSessionForUser, findUserByEmail } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  let email = '';
  let password = '';
  try {
    const body = await req.json();
    email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    password = typeof body?.password === 'string' ? body.password : '';
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!email || !password || password.length > 128) {
    return NextResponse.json(
      { error: 'Invalid email or password.' },
      { status: 400 }
    );
  }

  const user = await findUserByEmail(email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return NextResponse.json(
      { error: 'Invalid email or password.' },
      { status: 401 }
    );
  }

  const guestSessionId = await getSessionIdFromCookies();
  await claimGuestSessionForUser(guestSessionId, user.id);

  const signed = await signSessionId(userSessionKey(user.id));
  const res = NextResponse.json({
    authenticated: true,
    email: user.email,
  });
  res.cookies.set(SESSION_COOKIE_NAME, signed, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
