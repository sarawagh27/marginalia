import { describe, expect, it } from 'vitest'
import { updateHighlightEntry, type Highlight } from './highlights'

describe('highlights helpers', () => {
  it('updates note text and highlight color without mutating other highlights', () => {
    const list: Highlight[] = [
      {
        id: 'h1',
        bookId: 'pride-and-prejudice',
        bookTitle: 'Pride and Prejudice',
        chapter: 0,
        chapterTitle: 'Chapter I',
        paragraphId: 'p1',
        start: 0,
        end: 10,
        quote: 'It is a truth',
        color: 'yellow',
        savedAt: 100,
      },
    ]

    const updated = updateHighlightEntry(list, 'h1', { color: 'blue', note: '  Opening irony  ' })
    expect(updated[0].color).toBe('blue')
    expect(updated[0].note).toBe('Opening irony')

    const cleared = updateHighlightEntry(updated, 'h1', { note: '   ' })
    expect(cleared[0].note).toBeUndefined()
  })
})
