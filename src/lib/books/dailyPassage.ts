import type { BookMeta } from '../../types'

export interface DailyPassage {
  book: BookMeta
  chapterIndex: number
  quote: string
}

const CURATED_EXCERPTS: { bookId: string; chapterIndex: number; quote: string }[] = [
  {
    bookId: 'white-nights',
    chapterIndex: 0,
    quote:
      'A whole minute of bliss! Is that really so little even for a whole human lifetime?',
  },
  {
    bookId: 'pride-and-prejudice',
    chapterIndex: 0,
    quote:
      'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.',
  },
  {
    bookId: 'dorian-gray',
    chapterIndex: 0,
    quote: 'The artist is the creator of beautiful things. To reveal art and conceal the artist is art’s aim.',
  },
  {
    bookId: 'the-great-gatsby',
    chapterIndex: 0,
    quote:
      'In my younger and more vulnerable years my father gave me some advice that I’ve been turning over in my mind ever since.',
  },
  {
    bookId: 'sherlock-holmes',
    chapterIndex: 0,
    quote: 'To Sherlock Holmes she is always the woman. I have seldom heard him mention her under any other name.',
  },
  {
    bookId: 'alice-in-wonderland',
    chapterIndex: 0,
    quote:
      'What is the use of a book without pictures or conversations?',
  },
  {
    bookId: 'frankenstein',
    chapterIndex: 0,
    quote:
      'I am already far north of London, and as I walk in the streets of Petersburgh, I feel a cold northern breeze play upon my cheeks.',
  },
  {
    bookId: 'romeo-and-juliet',
    chapterIndex: 0,
    quote: 'Two households, both alike in dignity, in fair Verona, where we lay our scene.',
  },
]

export function getDailyPassage(books: BookMeta[], now = new Date()): DailyPassage | null {
  const available = CURATED_EXCERPTS.map((item) => {
    const book = books.find((b) => b.id === item.bookId)
    return book ? { ...item, book } : null
  }).filter((x): x is { bookId: string; chapterIndex: number; quote: string; book: BookMeta } =>
    x !== null,
  )

  if (available.length === 0) return null
  const dayNumber = Math.floor(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000,
  )
  const pick = available[((dayNumber % available.length) + available.length) % available.length]
  return {
    book: pick.book,
    chapterIndex: Math.min(pick.chapterIndex, Math.max(0, pick.book.chapters.length - 1)),
    quote: pick.quote,
  }
}
