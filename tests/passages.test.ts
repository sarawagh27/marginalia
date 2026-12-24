import { beforeEach, expect, it, vi } from 'vitest'

// Stands in for Postgres: enough of the four queries the API makes
const rows = new Map<string, Record<string, unknown>>()
let hits = 0
vi.mock('@neondatabase/serverless', () => ({
  neon: () => async (parts: TemplateStringsArray, ...values: unknown[]) => {
    const text = parts.join('?')
    if (text.includes('INSERT INTO passage_rate_limits')) return [{ hits: (hits += 1) }]
    if (text.includes('INSERT INTO shared_passages')) {
      const row = { id: values[0], book_id: values[1], quote: values[7], note: values[8] }
      rows.set(String(row.id), row)
      return [row]
    }
    if (text.includes('UPDATE shared_passages')) {
      const row = rows.get(String(values[0]))
      return row ? [row] : []
    }
    return []
  },
}))

import * as byId from '../api/passages/[id].js'
import * as passages from '../api/passages/index.js'

const URL_BASE = 'https://example.test/api/passages'
const post = (body: string) => passages.POST(new Request(URL_BASE, { method: 'POST', body }))
const valid = JSON.stringify({ bookId: 'hamlet', bookTitle: 'Hamlet', quote: 'Words', note: 'mine' })

beforeEach(() => {
  process.env.DATABASE_URL = 'postgres://fake'
  rows.clear()
  hits = 0
})

it('has no handler that lists passages', () => {
  expect(Object.keys(passages)).toEqual(['POST'])
})

it('stores a passage and returns it by id', async () => {
  const created = await post(valid)
  expect(created.status).toBe(201)
  const { id } = (await created.json()) as { id: string }
  const found = await byId.GET(new Request(`${URL_BASE}/${id}`))
  expect(found.status).toBe(200)
  expect(await found.json()).toMatchObject({ passage: { id, quote: 'Words', note: 'mine' } })
})

it('rejects bad input and unknown ids', async () => {
  expect((await post('not json')).status).toBe(400)
  expect((await post('{"bookId":"hamlet"}')).status).toBe(400)
  expect((await byId.GET(new Request(`${URL_BASE}/a!`))).status).toBe(400)
  expect((await byId.GET(new Request(`${URL_BASE}/abcdefgh`))).status).toBe(404)
})

it('refuses the 21st passage in a minute', async () => {
  for (let i = 0; i < 20; i += 1) expect((await post(valid)).status).toBe(201)
  expect((await post(valid)).status).toBe(429)
})
