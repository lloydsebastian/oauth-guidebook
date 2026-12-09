import { NextResponse } from 'next/server';
import { extractUserIdFromSession } from '@/lib/auth';
import { getSessionIdFromCookies } from '@/lib/session';
import { findUserById } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const sessionId = await getSessionIdFromCookies();
  const userId = extractUserIdFromSession(sessionId);
  if (!userId) {
    return NextResponse.json({ authenticated: false });
  }

  const user = await findUserById(userId);
  if (!user) {
    return NextResponse.json({ authenticated: false });
  }

  return NextResponse.json({
    authenticated: true,
    email: user.email,
  });
}
