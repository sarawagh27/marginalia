import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  decodeStatelessPassage,
  deleteSharedPassage,
  encodeStatelessPassage,
  fetchSharedPassage,
} from './passagesApi'

afterEach(() => vi.unstubAllGlobals())

describe('passagesApi', () => {
  it('round-trips compact UTF-8 stateless passage links cleanly', () => {
    const slug = encodeStatelessPassage({
      bookId: 'white-nights',
      bookTitle: 'White Nights',
      author: 'Fyodor Dostoevsky',
      chapterIndex: 0,
      chapterTitle: 'First Night',
      paragraphId: 'p12',
      quote: '“A whole minute of bliss! Is that really so little even for a whole human lifetime?”',
      note: 'Dostoevsky capturing fleeting longing.',
      cover: 'navy',
      theme: 'edition',
    })

    expect(slug.startsWith('s-')).toBe(true)
    const decoded = decodeStatelessPassage(slug)
    expect(decoded).toMatchObject({
      bookId: 'white-nights',
      bookTitle: 'White Nights',
      author: 'Fyodor Dostoevsky',
      chapterIndex: 0,
      chapterTitle: 'First Night',
      paragraphId: 'p12',
      note: 'Dostoevsky capturing fleeting longing.',
      storage: 'stateless',
    })
  })

  it('tells a rate limit apart from a missing link', async () => {
    const answer = (status: number) =>
      vi.stubGlobal('fetch', async () => new Response(null, { status }))
    answer(429)
    expect(await fetchSharedPassage('abcd2345')).toBe('busy')
    await expect(deleteSharedPassage('abcd2345', 'key')).rejects.toThrow('Try again in a minute')
    answer(404)
    expect(await fetchSharedPassage('abcd2345')).toBeNull()
    await expect(deleteSharedPassage('abcd2345', 'key')).resolves.toBeUndefined()
    answer(500)
    await expect(deleteSharedPassage('abcd2345', 'key')).rejects.toThrow('Check your connection')
  })

  it('returns null for malformed passage slugs', () => {
    expect(decodeStatelessPassage('not-stateless')).toBeNull()
    expect(decodeStatelessPassage('s-%%%invalid')).toBeNull()
  })
})
