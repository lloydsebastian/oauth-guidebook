import { pool } from '@/lib/db';

let initPromise: Promise<void> | null = null;

async function runMigration() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS generated_guides (
        session_id TEXT NOT NULL,
        slug TEXT NOT NULL,
        share_id TEXT NOT NULL,
        data JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (session_id, slug)
      );

      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'generated_guides' AND column_name = 'session_id'
        ) THEN
          ALTER TABLE generated_guides ADD COLUMN session_id TEXT NOT NULL DEFAULT 'legacy';
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'generated_guides' AND column_name = 'share_id'
        ) THEN
          ALTER TABLE generated_guides ADD COLUMN share_id TEXT NOT NULL DEFAULT md5(random()::text || clock_timestamp()::text);
        END IF;

        IF EXISTS (
          SELECT 1
          FROM pg_constraint c
          JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
          WHERE c.conrelid = 'generated_guides'::regclass
            AND c.contype = 'p'
          GROUP BY c.conname
          HAVING count(*) = 1 AND max(a.attname) = 'slug'
        ) THEN
          ALTER TABLE generated_guides DROP CONSTRAINT generated_guides_pkey;
          ALTER TABLE generated_guides ADD PRIMARY KEY (session_id, slug);
        END IF;
      END $$;

      CREATE INDEX IF NOT EXISTS idx_generated_guides_share_id ON generated_guides (share_id);

      CREATE TABLE IF NOT EXISTS mcp_connections (
        session_id TEXT PRIMARY KEY,
        token TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL DEFAULT 'pending',
        client_name TEXT,
        connected_at TIMESTAMPTZ,
        last_seen_at TIMESTAMPTZ,
        request_count INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  } finally {
    client.release();
  }
}

export function ensureDbSchema(): Promise<void> {
  if (!initPromise) {
    initPromise = runMigration().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}
