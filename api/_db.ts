import { neon, type NeonQueryFunction } from '@neondatabase/serverless'
import { createHash, randomBytes } from 'node:crypto'

export type SqlClient = NeonQueryFunction<false, false>

let cachedSql: SqlClient | null = null
let schemaReady = false

/** Lazily initialize Neon Postgres client only when DATABASE_URL is configured. */
export function getSql(): SqlClient | null {
  const url = process.env.DATABASE_URL?.trim()
  if (!url) return null
  if (!cachedSql) {
    cachedSql = neon(url)
  }
  return cachedSql
}

/** Run idempotent schema setup once per warm serverless instance. */
export async function ensurePassageSchema(sql: SqlClient): Promise<void> {
  if (schemaReady) return
  await sql`
    CREATE TABLE IF NOT EXISTS shared_passages (
      id VARCHAR(16) PRIMARY KEY,
      book_id VARCHAR(64) NOT NULL,
      book_title VARCHAR(180) NOT NULL,
      author VARCHAR(140) NOT NULL DEFAULT '',
      chapter_index INTEGER NOT NULL CHECK (chapter_index >= 0),
      chapter_title VARCHAR(180) NOT NULL,
      paragraph_id VARCHAR(64) NOT NULL DEFAULT '',
      quote TEXT NOT NULL CHECK (char_length(quote) BETWEEN 1 AND 2400),
      note TEXT CHECK (note IS NULL OR char_length(note) <= 1000),
      cover VARCHAR(24) NOT NULL DEFAULT 'oxblood',
      theme VARCHAR(24) NOT NULL DEFAULT 'edition',
      views INTEGER NOT NULL DEFAULT 0 CHECK (views >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `
  await sql`
    CREATE INDEX IF NOT EXISTS idx_shared_passages_book_created
    ON shared_passages (book_id, created_at DESC)
  `
  await sql`
    CREATE TABLE IF NOT EXISTS passage_rate_limits (
      bucket_key VARCHAR(96) PRIMARY KEY,
      hits INTEGER NOT NULL DEFAULT 1,
      window_start TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `
  schemaReady = true
}

const ID_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz'

export function generatePassageId(length = 8): string {
  const bytes = randomBytes(length)
  let out = ''
  for (let i = 0; i < length; i += 1) {
    out += ID_ALPHABET[bytes[i] % ID_ALPHABET.length]
  }
  return out
}

export async function allowPassageWrite(sql: SqlClient, request: Request): Promise<boolean> {
  const rawIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  const ipHash = createHash('sha256').update(rawIp).digest('hex').slice(0, 24)
  const rows = await sql`
    INSERT INTO passage_rate_limits (bucket_key, hits, window_start)
    VALUES (${`passages:${ipHash}`}, 1, NOW())
    ON CONFLICT (bucket_key) DO UPDATE
    SET hits = CASE
          WHEN passage_rate_limits.window_start < NOW() - INTERVAL '1 minute' THEN 1
          ELSE passage_rate_limits.hits + 1
        END,
        window_start = CASE
          WHEN passage_rate_limits.window_start < NOW() - INTERVAL '1 minute' THEN NOW()
          ELSE passage_rate_limits.window_start
        END
    RETURNING hits
  `
  const hits = Number((rows[0] as { hits?: number } | undefined)?.hits ?? 1)
  return hits <= 20
}
