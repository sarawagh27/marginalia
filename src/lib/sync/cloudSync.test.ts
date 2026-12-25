import { describe, expect, it } from 'vitest'
import { mergeSnapshots, stripUndefined } from './cloudSync'
import { DEFAULT_SETTINGS } from './storage'

describe('cloudSync', () => {
  it('stripUndefined removes undefined keys recursively without mutating arrays/objects', () => {
    const cleaned = stripUndefined({
      word: 'fortune',
      box: undefined,
      nested: { note: undefined, color: 'yellow' },
      items: [{ a: 1, b: undefined }],
    })
    expect(cleaned).toEqual({
      word: 'fortune',
      nested: { color: 'yellow' },
      items: [{ a: 1 }],
    })
    expect('box' in cleaned).toBe(false)
  })

  it('mergeSnapshots combines local guest items and remote items keeping newer progress and higher vocab mastery', () => {
    const result = mergeSnapshots(
      {
        settings: { ...DEFAULT_SETTINGS, theme: 'dark' },
        stats: { '2026-12-19': 180 },
        freezes: ['2026-12-14'],
        completed: [{ bookId: 'pride', chapter: 0, finishedAt: 100 }],
        progress: {
          pride: { chapter: 2, scroll: 0.4, at: 500 },
          frankenstein: { chapter: 1, scroll: 0.1, at: 300 },
        },
        vocab: [
          {
            word: 'fortune',
            meaning: 'wealth',
            context: 'a good fortune',
            bookTitle: 'Pride',
            chapter: 'Ch 1',
            savedAt: 100,
            box: 3,
          },
        ],
        bookmarks: [
          {
            id: 'pride:0:p1',
            bookId: 'pride',
            bookTitle: 'Pride',
            chapter: 0,
            chapterTitle: 'Ch 1',
            paragraphId: 'p1',
            snippet: 'truth',
            savedAt: 200,
          },
        ],
        highlights: [],
        customBooks: [],
        shares: [{ id: 'laptop', key: 'k', bookTitle: 'Pride', chapterTitle: 'Ch 1', snippet: 's', savedAt: 30 }, { id: 'phone', key: 'k', bookTitle: 'Pride', chapterTitle: 'Ch 1', snippet: 's', savedAt: 20 }],
      },
      {
        settings: DEFAULT_SETTINGS,
        settingsUpdatedAt: 1000,
        stats: { '2026-12-18': 600, '2026-12-19': 120 },
        freezes: [],
        completed: [{ bookId: 'dorian', chapter: 0, finishedAt: 50 }],
        progress: {
          pride: { chapter: 1, scroll: 0.9, at: 200 },
          dorian: { chapter: 4, scroll: 0.5, at: 900 },
        },
        vocab: [
          {
            word: 'fortune',
            meaning: 'wealth',
            context: 'a good fortune',
            bookTitle: 'Pride',
            chapter: 'Ch 1',
            savedAt: 100,
            box: 1,
          },
        ],
        bookmarks: [],
        highlights: [],
        customBooks: [],
        shares: [{ id: 'phone', key: 'k', bookTitle: 'Pride', chapterTitle: 'Ch 1', snippet: 's', savedAt: 20 }],
      },
      500,
    )

    expect(result.merged.settings.theme).toBe('light')
    expect(result.pushSettings).toBe(false)
    expect(result.merged.stats).toEqual({ '2026-12-18': 600, '2026-12-19': 180 })
    expect(result.merged.progress.pride.chapter).toBe(2)
    expect(result.merged.progress.dorian.chapter).toBe(4)
    expect(Object.keys(result.progressToUpload)).toEqual(['pride', 'frankenstein'])
    expect(result.merged.vocab[0].box).toBe(3)
    expect(result.vocabToUpload).toHaveLength(1)
    expect(result.bookmarksToUpload).toHaveLength(1)
    expect(result.merged.completed).toHaveLength(2)
    expect(result.merged.shares.map((s) => s.id)).toEqual(['laptop', 'phone'])
    expect(result.sharesToUpload.map((s) => s.id)).toEqual(['laptop'])
  })
})
