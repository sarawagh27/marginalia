import { ensurePassageSchema, getSql } from '../_db.js'

const ID_RE = /^[a-z0-9_-]{6,16}$/i

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const segments = url.pathname.split('/').filter(Boolean)
  const id = segments[segments.length - 1] ?? ''
  if (!ID_RE.test(id)) {
    return Response.json({ error: 'Invalid passage id' }, { status: 400 })
  }

  const sql = getSql()
  if (!sql) {
    return Response.json(
      { mode: 'stateless', error: 'Postgres DATABASE_URL not configured' },
      { status: 501 },
    )
  }

  try {
    await ensurePassageSchema(sql)
    const rows = await sql`
      UPDATE shared_passages
      SET views = views + 1
      WHERE id = ${id}
      RETURNING id, book_id, book_title, author, chapter_index, chapter_title,
                paragraph_id, quote, note, cover, theme, views, created_at
    `
    if (rows.length === 0) {
      return Response.json({ error: 'Passage not found' }, { status: 404 })
    }
    return Response.json({ storage: 'postgres', passage: rows[0] })
  } catch (err) {
    console.error('GET /api/passages/[id] failed:', err)
    return Response.json({ error: 'Failed to fetch passage' }, { status: 500 })
  }
}
