import { NextRequest, NextResponse } from 'next/server';
import { deleteGeneratedGuide } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const removed = await deleteGeneratedGuide(slug);
  return NextResponse.json({ removed, slug });
}
