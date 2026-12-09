import crypto from 'crypto';
import { and, desc, eq, sql } from 'drizzle-orm';
import { SEED_GUIDES } from '@/data/seed-guides';
import { OAuthGuide } from '@/lib/types';
import { db } from '@/lib/db';
import { ensureDbSchema } from '@/lib/db/ensure-schema';
import { generatedGuides, mcpConnections, users } from '@/lib/db/schema';

function normalizeSlug(slug: string): string {
  return slug.toLowerCase().trim();
}

function generateShareId(): string {
  return crypto.randomBytes(8).toString('hex');
}

function generateMcpToken(): string {
  return `og_mcp_${crypto.randomBytes(18).toString('hex')}`;
}

export async function readGeneratedGuides(sessionId: string): Promise<OAuthGuide[]> {
  await ensureDbSchema();
  const rows = await db
    .select({ data: generatedGuides.data, shareId: generatedGuides.shareId })
    .from(generatedGuides)
    .where(eq(generatedGuides.sessionId, sessionId))
    .orderBy(desc(generatedGuides.updatedAt));

  return rows.map((r) => ({ ...r.data, shareId: r.shareId }));
}

export async function getAllGuides(sessionId: string | null): Promise<OAuthGuide[]> {
  const generated = sessionId ? await readGeneratedGuides(sessionId) : [];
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

export async function getGuideBySlug(
  slug: string,
  sessionId: string | null,
  shareId?: string | null
): Promise<{ guide: OAuthGuide; isOwner: boolean } | undefined> {
  await ensureDbSchema();
  const normalized = normalizeSlug(slug);

  if (sessionId) {
    const [owned] = await db
      .select({ data: generatedGuides.data, shareId: generatedGuides.shareId })
      .from(generatedGuides)
      .where(
        and(
          eq(generatedGuides.sessionId, sessionId),
          eq(generatedGuides.slug, normalized)
        )
      )
      .limit(1);
    if (owned) {
      return { guide: { ...owned.data, shareId: owned.shareId }, isOwner: true };
    }
  }

  if (shareId) {
    const [shared] = await db
      .select({ data: generatedGuides.data, shareId: generatedGuides.shareId })
      .from(generatedGuides)
      .where(
        and(
          eq(generatedGuides.shareId, shareId.trim()),
          eq(generatedGuides.slug, normalized)
        )
      )
      .limit(1);
    if (shared) {
      return { guide: { ...shared.data, shareId: shared.shareId }, isOwner: false };
    }
  }

  const seeded = SEED_GUIDES.find((g) => g.slug === normalized);
  if (seeded) return { guide: seeded, isOwner: true };
  return undefined;
}

export async function saveGeneratedGuide(
  guide: OAuthGuide,
  sessionId: string
): Promise<OAuthGuide> {
  await ensureDbSchema();
  const now = new Date();
  const shareId = guide.shareId || generateShareId();
  const guideWithShare: OAuthGuide = { ...guide, shareId };

  await db
    .insert(generatedGuides)
    .values({
      sessionId,
      slug: guide.slug,
      shareId,
      data: guideWithShare,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [generatedGuides.sessionId, generatedGuides.slug],
      set: { data: guideWithShare, updatedAt: now },
    });

  return guideWithShare;
}

export async function deleteGeneratedGuide(
  slug: string,
  sessionId: string
): Promise<boolean> {
  await ensureDbSchema();
  const removed = await db
    .delete(generatedGuides)
    .where(
      and(
        eq(generatedGuides.sessionId, sessionId),
        eq(generatedGuides.slug, normalizeSlug(slug))
      )
    )
    .returning({ slug: generatedGuides.slug });
  return removed.length > 0;
}

export interface McpConnectionRecord {
  id: string;
  sessionId: string;
  label: string;
  token: string;
  status: 'pending' | 'connected' | 'revoked';
  clientName: string | null;
  connectedAt: string | null;
  lastSeenAt: string | null;
  requestCount: number;
}

function toRecord(row: typeof mcpConnections.$inferSelect): McpConnectionRecord {
  return {
    id: row.id,
    sessionId: row.sessionId,
    label: row.label,
    token: row.token,
    status: (row.status as McpConnectionRecord['status']) || 'pending',
    clientName: row.clientName ?? null,
    connectedAt: row.connectedAt ? row.connectedAt.toISOString() : null,
    lastSeenAt: row.lastSeenAt ? row.lastSeenAt.toISOString() : null,
    requestCount: row.requestCount,
  };
}

export async function listMcpConnections(
  sessionId: string
): Promise<McpConnectionRecord[]> {
  await ensureDbSchema();
  const rows = await db
    .select()
    .from(mcpConnections)
    .where(eq(mcpConnections.sessionId, sessionId))
    .orderBy(desc(mcpConnections.createdAt));

  if (rows.length > 0) {
    return rows.map(toRecord);
  }

  const defaultConn = await createMcpConnection(sessionId, 'Primary Agent');
  return [defaultConn];
}

export async function createMcpConnection(
  sessionId: string,
  label: string
): Promise<McpConnectionRecord> {
  await ensureDbSchema();
  const cleanLabel = label.trim().slice(0, 48) || 'MCP Agent';
  const [created] = await db
    .insert(mcpConnections)
    .values({
      id: crypto.randomUUID(),
      sessionId,
      label: cleanLabel,
      token: generateMcpToken(),
      status: 'pending',
      requestCount: 0,
    })
    .returning();

  return toRecord(created);
}

export async function rotateMcpConnectionById(
  sessionId: string,
  id: string
): Promise<McpConnectionRecord | null> {
  await ensureDbSchema();
  const now = new Date();
  const [updated] = await db
    .update(mcpConnections)
    .set({
      token: generateMcpToken(),
      status: 'pending',
      clientName: null,
      connectedAt: null,
      lastSeenAt: null,
      requestCount: 0,
      updatedAt: now,
    })
    .where(and(eq(mcpConnections.id, id), eq(mcpConnections.sessionId, sessionId)))
    .returning();

  return updated ? toRecord(updated) : null;
}

export async function revokeMcpConnectionById(
  sessionId: string,
  id: string
): Promise<McpConnectionRecord | null> {
  await ensureDbSchema();
  const now = new Date();
  const [updated] = await db
    .update(mcpConnections)
    .set({
      status: 'revoked',
      updatedAt: now,
    })
    .where(and(eq(mcpConnections.id, id), eq(mcpConnections.sessionId, sessionId)))
    .returning();

  return updated ? toRecord(updated) : null;
}

export async function deleteMcpConnectionById(
  sessionId: string,
  id: string
): Promise<boolean> {
  await ensureDbSchema();
  const removed = await db
    .delete(mcpConnections)
    .where(and(eq(mcpConnections.id, id), eq(mcpConnections.sessionId, sessionId)))
    .returning({ id: mcpConnections.id });

  return removed.length > 0;
}

export async function authenticateMcpToken(
  token: string,
  clientName?: string | null
): Promise<McpConnectionRecord | null> {
  await ensureDbSchema();
  const [existing] = await db
    .select()
    .from(mcpConnections)
    .where(eq(mcpConnections.token, token.trim()))
    .limit(1);

  if (!existing || existing.status === 'revoked') {
    return null;
  }

  const now = new Date();
  const resolvedClient =
    clientName?.trim() || existing.clientName || 'External MCP Client';

  const [updated] = await db
    .update(mcpConnections)
    .set({
      status: 'connected',
      clientName: resolvedClient,
      connectedAt: existing.connectedAt ?? now,
      lastSeenAt: now,
      requestCount: sql`${mcpConnections.requestCount} + 1`,
      updatedAt: now,
    })
    .where(eq(mcpConnections.id, existing.id))
    .returning();

  return toRecord(updated);
}

export async function createUserAccount(
  email: string,
  passwordHash: string
): Promise<{ id: string; email: string } | null> {
  await ensureDbSchema();
  const normalized = email.toLowerCase().trim();
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, normalized))
    .limit(1);

  if (existing) return null;

  const [created] = await db
    .insert(users)
    .values({
      id: crypto.randomUUID(),
      email: normalized,
      passwordHash,
    })
    .returning({ id: users.id, email: users.email });

  return created;
}

export async function findUserByEmail(
  email: string
): Promise<{ id: string; email: string; passwordHash: string } | null> {
  await ensureDbSchema();
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email.toLowerCase().trim()))
    .limit(1);
  return user ?? null;
}

export async function findUserById(
  id: string
): Promise<{ id: string; email: string } | null> {
  await ensureDbSchema();
  const [user] = await db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  return user ?? null;
}

export async function claimGuestSessionForUser(
  guestSessionId: string | null,
  userId: string
): Promise<void> {
  if (!guestSessionId || guestSessionId.startsWith('user:')) return;
  await ensureDbSchema();
  const targetSession = `user:${userId}`;

  // Move guest guides into user's account (skipping any slug that already exists)
  const guestGuides = await db
    .select()
    .from(generatedGuides)
    .where(eq(generatedGuides.sessionId, guestSessionId));

  for (const g of guestGuides) {
    await db
      .insert(generatedGuides)
      .values({
        sessionId: targetSession,
        slug: g.slug,
        shareId: g.shareId,
        data: g.data,
        createdAt: g.createdAt,
        updatedAt: g.updatedAt,
      })
      .onConflictDoNothing();
  }

  // Move guest MCP connections into user's account
  await db
    .update(mcpConnections)
    .set({ sessionId: targetSession })
    .where(eq(mcpConnections.sessionId, guestSessionId));
}
