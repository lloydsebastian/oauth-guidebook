import { desc, eq } from 'drizzle-orm';
import { SEED_GUIDES } from '@/data/seed-guides';
import { OAuthGuide } from '@/lib/types';
import { db } from '@/lib/db';
import { generatedGuides } from '@/lib/db/schema';

function normalizeSlug(slug: string): string {
  return slug.toLowerCase().trim();
}

export async function readGeneratedGuides(): Promise<OAuthGuide[]> {
  const rows = await db
    .select({ data: generatedGuides.data })
    .from(generatedGuides)
    .orderBy(desc(generatedGuides.updatedAt));
  return rows.map((r) => r.data);
}

export async function getAllGuides(): Promise<OAuthGuide[]> {
  const generated = await readGeneratedGuides();
  const bySlug = new Map<string, OAuthGuide>();
  for (const g of SEED_GUIDES) {
    bySlug.set(g.slug, g);
  }
  for (const g of generated) {
    bySlug.set(g.slug, g);
  }
  return Array.from(bySlug.values()).sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  );
}

export async function getGuideBySlug(slug: string): Promise<OAuthGuide | undefined> {
  const normalized = normalizeSlug(slug);
  const [row] = await db
    .select({ data: generatedGuides.data })
    .from(generatedGuides)
    .where(eq(generatedGuides.slug, normalized))
    .limit(1);
  if (row) return row.data;
  return SEED_GUIDES.find((g) => g.slug === normalized);
}

export async function saveGeneratedGuide(guide: OAuthGuide): Promise<OAuthGuide> {
  const now = new Date();
  await db
    .insert(generatedGuides)
    .values({ slug: guide.slug, data: guide, updatedAt: now })
    .onConflictDoUpdate({
      target: generatedGuides.slug,
      set: { data: guide, updatedAt: now },
    });
  return guide;
}

export async function deleteGeneratedGuide(slug: string): Promise<boolean> {
  const removed = await db
    .delete(generatedGuides)
    .where(eq(generatedGuides.slug, normalizeSlug(slug)))
    .returning({ slug: generatedGuides.slug });
  return removed.length > 0;
}
