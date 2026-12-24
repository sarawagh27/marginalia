import { allowPassageWrite, ensurePassageSchema, generatePassageId, getSql } from '../_db.js'

interface CreatePassagePayload {
  bookId?: unknown
  bookTitle?: unknown
  author?: unknown
  chapterIndex?: unknown
  chapterTitle?: unknown
  paragraphId?: unknown
  quote?: unknown
  note?: unknown
  cover?: unknown
  theme?: unknown
}

function cleanStr(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, maxLen)
}

export async function GET(request: Request): Promise<Response> {
  const sql = getSql()
  if (!sql) {
    return Response.json({ configured: false, passages: [] })
  }

  try {
    await ensurePassageSchema(sql)
    const url = new URL(request.url)
    const bookId = cleanStr(url.searchParams.get('bookId'), 64)
    const rows = bookId
      ? await sql`
          SELECT id, book_id, book_title, author, chapter_index, chapter_title,
                 paragraph_id, quote, note, cover, theme, views, created_at
          FROM shared_passages
          WHERE book_id = ${bookId}
          ORDER BY created_at DESC
          LIMIT 20
        `
      : await sql`
          SELECT id, book_id, book_title, author, chapter_index, chapter_title,
                 paragraph_id, quote, note, cover, theme, views, created_at
          FROM shared_passages
          ORDER BY created_at DESC
          LIMIT 20
        `
    return Response.json({ configured: true, passages: rows })
  } catch (err) {
    console.error('GET /api/passages failed:', err)
    return Response.json({ error: 'Database query failed' }, { status: 500 })
  }
}

export async function POST(request: Request): Promise<Response> {
  const sql = getSql()
  if (!sql) {
    return Response.json(
      { mode: 'stateless', error: 'Postgres DATABASE_URL not configured' },
      { status: 501 },
    )
  }

  let body: CreatePassagePayload
  try {
    body = (await request.json()) as CreatePassagePayload
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const bookId = cleanStr(body.bookId, 64)
  const bookTitle = cleanStr(body.bookTitle, 180)
  const author = cleanStr(body.author, 140)
  const chapterIndex =
    typeof body.chapterIndex === 'number' && Number.isInteger(body.chapterIndex) && body.chapterIndex >= 0
      ? body.chapterIndex
      : 0
  const chapterTitle = cleanStr(body.chapterTitle, 180) || 'Passage'
  const paragraphId = cleanStr(body.paragraphId, 64)
  const quote = cleanStr(body.quote, 2400)
  const note = cleanStr(body.note, 1000) || null
  const cover = cleanStr(body.cover, 24) || 'oxblood'
  const theme = cleanStr(body.theme, 24) || 'edition'

  if (!bookId || !bookTitle || !quote) {
    return Response.json(
      { error: 'bookId, bookTitle, and quote are required' },
      { status: 400 },
    )
  }

  try {
    await ensurePassageSchema(sql)
    const allowed = await allowPassageWrite(sql, request)
    if (!allowed) {
      return Response.json(
        { error: 'Rate limit exceeded. Try again in a minute.' },
        { status: 429 },
      )
    }

    const id = generatePassageId(8)
    const rows = await sql`
      INSERT INTO shared_passages (
        id, book_id, book_title, author, chapter_index, chapter_title,
        paragraph_id, quote, note, cover, theme
      ) VALUES (
        ${id}, ${bookId}, ${bookTitle}, ${author}, ${chapterIndex}, ${chapterTitle},
        ${paragraphId}, ${quote}, ${note}, ${cover}, ${theme}
      )
      RETURNING id, book_id, book_title, author, chapter_index, chapter_title,
                paragraph_id, quote, note, cover, theme, views, created_at
    `
    return Response.json(
      { id, path: `/p/${id}`, storage: 'postgres', passage: rows[0] },
      { status: 201 },
    )
  } catch (err) {
    console.error('POST /api/passages failed:', err)
    return Response.json({ error: 'Failed to store passage' }, { status: 500 })
  }
}
