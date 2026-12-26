import { neon, type NeonQueryFunction } from '@neondatabase/serverless'
import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto'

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
  await sql`ALTER TABLE shared_passages ADD COLUMN IF NOT EXISTS delete_hash CHAR(64)`
  schemaReady = true
}

export function rateLimited(): Response {
  return Response.json({ error: 'Rate limit exceeded. Try again in a minute.' }, { status: 429 })
}

const ID_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz'

export function generatePassageId(length = 8): string {
  let out = ''
  for (let i = 0; i < length; i += 1) {
    out += ID_ALPHABET[randomInt(ID_ALPHABET.length)]
  }
  return out
}

/** Secret given once to whoever creates a link; only its hash is stored. */
export function generateDeleteKey(): string {
  return randomBytes(24).toString('base64url')
}

export function hashDeleteKey(key: string): string {
  return createHash('sha256').update(key).digest('hex')
}

/** Requests one address may make per minute. Counted separately, so viewing never uses up sharing. */
const LIMITS = { passages: 20, views: 120, deletes: 60 }

export async function allowPassageRequest(
  sql: SqlClient,
  request: Request,
  action: keyof typeof LIMITS,
): Promise<boolean> {
  const rawIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  // Keyed, because there are few enough IPv4 addresses to hash them all and look one up.
  // DATABASE_URL is the secret this server always has; changing it only restarts the counts.
  const ipHash = createHmac('sha256', process.env.DATABASE_URL ?? '')
    .update(rawIp)
    .digest('hex')
    .slice(0, 24)
  // Only the last minute matters, so don't keep hashed addresses around
  await sql`DELETE FROM passage_rate_limits WHERE window_start < NOW() - INTERVAL '1 day'`
  const rows = await sql`
    INSERT INTO passage_rate_limits (bucket_key, hits, window_start)
    VALUES (${`${action}:${ipHash}`}, 1, NOW())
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
  return hits <= LIMITS[action]
}
