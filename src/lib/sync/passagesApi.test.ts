import { describe, expect, it } from 'vitest'
import { decodeStatelessPassage, encodeStatelessPassage } from './passagesApi'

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

  it('returns null for malformed passage slugs', () => {
    expect(decodeStatelessPassage('not-stateless')).toBeNull()
    expect(decodeStatelessPassage('s-%%%invalid')).toBeNull()
  })
})
