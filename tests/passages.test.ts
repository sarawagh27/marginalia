import { createHash } from 'node:crypto'
import { beforeEach, expect, it, vi } from 'vitest'

// Stands in for Postgres: enough of the queries the API makes
const rows = new Map<string, Record<string, unknown>>()
const hashes = new Map<string, unknown>()
const hits = new Map<string, number>()
let statements: string[] = []
let buckets: string[] = []
vi.mock('@neondatabase/serverless', () => ({
  neon: () => async (parts: TemplateStringsArray, ...values: unknown[]) => {
    const text = parts.join('?')
    statements.push(text)
    if (text.includes('INSERT INTO passage_rate_limits')) {
      const bucket = String(values[0])
      buckets.push(bucket)
      hits.set(bucket, (hits.get(bucket) ?? 0) + 1)
      return [{ hits: hits.get(bucket) }]
    }
    if (text.includes('INSERT INTO shared_passages')) {
      const row = { id: values[0], book_id: values[1], quote: values[7], note: values[8] }
      hashes.set(String(row.id), values[11])
      rows.set(String(row.id), row)
      return [row]
    }
    if (text.includes('DELETE FROM shared_passages')) {
      const id = String(values[0])
      return hashes.get(id) === values[1] && rows.delete(id) ? [{ id }] : []
    }
    if (text.includes('UPDATE shared_passages') || text.includes('SELECT id')) {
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
  hits.clear()
  statements = []
  buckets = []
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

it('clears old rate-limit records when a passage is shared', async () => {
  await post(valid)
  const cleanup = statements.findIndex((s) => s.includes('DELETE FROM passage_rate_limits'))
  expect(cleanup).toBeGreaterThan(-1)
  expect(statements[cleanup]).toContain("window_start < NOW() - INTERVAL '1 day'")
})

it('keys rate-limit records so an address cannot be guessed from its hash', async () => {
  const share = (ip: string) =>
    passages.POST(
      new Request(URL_BASE, { method: 'POST', body: valid, headers: { 'x-forwarded-for': ip } }),
    )
  await share('203.0.113.7')
  await share('203.0.113.7')
  await share('203.0.113.8')
  expect(buckets[0]).toBe(buckets[1])
  expect(buckets[0]).not.toBe(buckets[2])
  const plain = createHash('sha256').update('203.0.113.7').digest('hex').slice(0, 24)
  expect(buckets[0]).not.toContain(plain)
})

it('refuses the 21st passage in a minute', async () => {
  for (let i = 0; i < 20; i += 1) expect((await post(valid)).status).toBe(201)
  expect((await post(valid)).status).toBe(429)
})

it('limits views and deletes separately from sharing', async () => {
  const { id, deleteKey } = (await (await post(valid)).json()) as { id: string; deleteKey: string }
  const url = `${URL_BASE}/${id}`
  const view = () => byId.GET(new Request(url))
  const remove = (key: string) =>
    byId.DELETE(new Request(url, { method: 'DELETE', headers: { Authorization: `Bearer ${key}` } }))

  for (let i = 0; i < 120; i += 1) expect((await view()).status).toBe(200)
  statements = []
  expect((await view()).status).toBe(429)
  expect(statements.some((s) => s.includes('UPDATE shared_passages'))).toBe(false) // not counted

  for (let i = 0; i < 60; i += 1) expect((await remove('x'.repeat(32))).status).toBe(403)
  expect((await remove(deleteKey)).status).toBe(429)
  expect(rows.has(id)).toBe(true)

  expect((await post(valid)).status).toBe(201)
})

it('deletes a passage only with the key from its creation', async () => {
  const { id, deleteKey } = (await (await post(valid)).json()) as { id: string; deleteKey: string }
  const url = `${URL_BASE}/${id}`
  const remove = (key?: string) =>
    byId.DELETE(
      new Request(url, { method: 'DELETE', headers: key ? { Authorization: `Bearer ${key}` } : {} }),
    )
  // Neither the key nor its hash is ever readable, and only the hash is stored
  const read = await (await byId.GET(new Request(url))).text()
  expect(read).not.toContain(deleteKey)
  expect(read).not.toContain(String(hashes.get(id)))
  expect(hashes.get(id)).toMatch(/^[0-9a-f]{64}$/)

  expect((await remove()).status).toBe(401)
  expect((await remove('x'.repeat(32))).status).toBe(403)
  expect((await byId.GET(new Request(url))).status).toBe(200)

  expect((await remove(deleteKey)).status).toBe(204)
  expect((await byId.GET(new Request(url))).status).toBe(404)
  expect((await remove(deleteKey)).status).toBe(404)
})

it('cannot delete a passage shared before keys existed', async () => {
  rows.set('oldpassage', { id: 'oldpassage' })
  const res = await byId.DELETE(
    new Request(`${URL_BASE}/oldpassage`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${'x'.repeat(32)}` },
    }),
  )
  expect(res.status).toBe(403)
})
