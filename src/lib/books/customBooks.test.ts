// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import {
  deleteCustomBook,
  loadAllCustomChapters,
  loadCustomBooks,
  loadCustomChapter,
  parseImportedBook,
  saveCustomBook,
} from './customBooks'

describe('customBooks importer & storage', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('strips Gutenberg boilerplate and splits chapters by heading', () => {
    const raw = [
      '*** START OF THE PROJECT GUTENBERG EBOOK SAMPLE ***',
      'Chapter 1',
      'This is the opening chapter with enough text to pass the minimum length filter for a real chapter in an imported classic novel.',
      'Second paragraph in chapter one.',
      'Chapter 2',
      'This is the second chapter with enough text to also pass the minimum length filter cleanly so both chapters are preserved in the imported book.',
      '*** END OF THE PROJECT GUTENBERG EBOOK SAMPLE ***',
    ].join('\n\n')

    const { meta, chapters } = parseImportedBook({
      title: 'Sample Classic',
      author: 'Jane Doe',
      rawText: raw,
    })

    expect(meta.custom).toBe(true)
    expect(chapters).toHaveLength(2)
    expect(chapters[0].title).toBe('Chapter 1')
    expect(chapters[1].title).toBe('Chapter 2')
    expect(chapters[0].paragraphs[0].text).toContain('opening chapter')
  })

  it('persists and deletes custom books cleanly', () => {
    const { meta, chapters } = parseImportedBook({
      title: 'Short Story',
      rawText: 'Once upon a time there was a quiet reading room with tall wooden bookshelves.',
    })
    saveCustomBook(meta, chapters)
    expect(loadCustomBooks()).toHaveLength(1)
    expect(loadCustomChapter(meta.id, 0)?.paragraphs[0].text).toContain('quiet reading room')
    expect(loadAllCustomChapters(meta.id)).toHaveLength(1)

    deleteCustomBook(meta.id)
    expect(loadCustomBooks()).toHaveLength(0)
    expect(loadCustomChapter(meta.id, 0)).toBeNull()
  })

  it('detects Dostoevsky-style First Night / Morning chapter headings', () => {
    const raw = [
      'FIRST NIGHT',
      'It was a wonderful night, such a night as is only possible when we are young, dear reader.',
      'SECOND NIGHT',
      'Well, so you have survived, she said, pressing both my hands along the quiet embankment.',
      'MORNING',
      'My night ended with the morning and rain beating disconsolately upon the window pane.',
    ].join('\n\n')

    const { chapters } = parseImportedBook({
      title: 'White Nights',
      author: 'Fyodor Dostoevsky',
      rawText: raw,
    })

    expect(chapters.map((c) => c.title)).toEqual(['FIRST NIGHT', 'SECOND NIGHT', 'MORNING'])
  })
})
