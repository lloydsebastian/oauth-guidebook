import { NextRequest, NextResponse } from 'next/server';
import { getSessionIdFromCookies } from '@/lib/session';
import { deleteGeneratedGuide } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const sessionId = await getSessionIdFromCookies();
  if (!sessionId) {
    return NextResponse.json({ removed: false, slug }, { status: 401 });
  }
  const removed = await deleteGeneratedGuide(slug, sessionId);
  return NextResponse.json({ removed, slug });
}
