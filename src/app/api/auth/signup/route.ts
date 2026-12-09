import { NextRequest, NextResponse } from 'next/server';
import { hashPassword, userSessionKey } from '@/lib/auth';
import {
  getSessionIdFromCookies,
  SESSION_COOKIE_NAME,
  signSessionId,
} from '@/lib/session';
import { claimGuestSessionForUser, createUserAccount } from '@/lib/store';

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

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
  }
  if (password.length < 6 || password.length > 128) {
    return NextResponse.json(
      { error: 'Password must be between 6 and 128 characters.' },
      { status: 400 }
    );
  }

  const created = await createUserAccount(email, hashPassword(password));
  if (!created) {
    return NextResponse.json(
      { error: 'An account with that email already exists.' },
      { status: 409 }
    );
  }

  const guestSessionId = await getSessionIdFromCookies();
  await claimGuestSessionForUser(guestSessionId, created.id);

  const signed = await signSessionId(userSessionKey(created.id));
  const res = NextResponse.json({
    authenticated: true,
    email: created.email,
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
