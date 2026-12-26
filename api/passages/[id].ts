import { allowPassageRequest, ensurePassageSchema, getSql, hashDeleteKey, rateLimited } from '../_db.js'

const ID_RE = /^[a-z0-9_-]{6,16}$/i

function passageIdOf(request: Request): string {
  return new URL(request.url).pathname.split('/').filter(Boolean).at(-1) ?? ''
}

export async function GET(request: Request): Promise<Response> {
  const id = passageIdOf(request)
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
    if (!(await allowPassageRequest(sql, request, 'views'))) return rateLimited()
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

/** Delete a passage. Needs the key returned when it was created, as `Authorization: Bearer <key>`. */
export async function DELETE(request: Request): Promise<Response> {
  const id = passageIdOf(request)
  if (!ID_RE.test(id)) {
    return Response.json({ error: 'Invalid passage id' }, { status: 400 })
  }
  const key = /^Bearer ([\w-]{16,128})$/.exec(request.headers.get('authorization') ?? '')?.[1]
  if (!key) {
    return Response.json({ error: 'Delete key required' }, { status: 401 })
  }

  const sql = getSql()
  if (!sql) {
    return Response.json({ error: 'Postgres DATABASE_URL not configured' }, { status: 501 })
  }

  try {
    await ensurePassageSchema(sql)
    if (!(await allowPassageRequest(sql, request, 'deletes'))) return rateLimited()
    const deleted = await sql`
      DELETE FROM shared_passages
      WHERE id = ${id} AND delete_hash = ${hashDeleteKey(key)}
      RETURNING id
    `
    if (deleted.length > 0) return new Response(null, { status: 204 })
    const existing = await sql`SELECT id FROM shared_passages WHERE id = ${id}`
    return existing.length > 0
      ? Response.json({ error: 'That key does not match this passage' }, { status: 403 })
      : Response.json({ error: 'Passage not found' }, { status: 404 })
  } catch (err) {
    console.error('DELETE /api/passages/[id] failed:', err)
    return Response.json({ error: 'Failed to delete passage' }, { status: 500 })
  }
}
