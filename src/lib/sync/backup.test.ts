// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { exportBackup, exportNotesMarkdown, exportVocabCsv, importBackup } from './backup'

describe('backup export & validation', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('exports and restores only cr:* keys', () => {
    localStorage.setItem('cr:vocab', '[{"word":"fortune"}]')
    localStorage.setItem('cr:highlights', '[{"id":"h1"}]')
    localStorage.setItem('other:key', 'ignore-me')

    const json = exportBackup()
    localStorage.clear()

    const count = importBackup(json)
    expect(count).toBe(2)
    expect(localStorage.getItem('cr:vocab')).toBe('[{"word":"fortune"}]')
    expect(localStorage.getItem('cr:highlights')).toBe('[{"id":"h1"}]')
    expect(localStorage.getItem('other:key')).toBeNull()
  })

  it('rejects invalid JSON or non-app backups', () => {
    expect(() => importBackup('not json')).toThrow('not valid JSON')
    expect(() => importBackup(JSON.stringify({ app: 'other', data: {} }))).toThrow(
      'Marginalia backup',
    )
    const legacy = JSON.stringify({
      app: 'classics-reader',
      version: 1,
      exportedAt: '2026-01-01T00:00:00.000Z',
      data: { 'cr:vocab': '[{"word":"lucid"}]' },
    })
    expect(importBackup(legacy)).toBe(1)
  })

  it('exports highlights and bookmarks as grouped Markdown', () => {
    const md = exportNotesMarkdown(
      [
        {
          id: 'h1',
          bookId: 'white-nights',
          bookTitle: 'White Nights',
          chapter: 0,
          chapterTitle: 'First Night',
          paragraphId: 'p1',
          start: 0,
          end: 20,
          quote: 'It was a wonderful night',
          color: 'yellow',
          note: 'Opening mood',
          savedAt: 1,
        },
      ],
      [
        {
          id: 'b1',
          bookId: 'white-nights',
          bookTitle: 'White Nights',
          chapter: 0,
          chapterTitle: 'First Night',
          paragraphId: 'p2',
          snippet: 'I know the houses too.',
          savedAt: 2,
        },
      ],
    )
    expect(md).toContain('## White Nights')
    expect(md).toContain('> “It was a wonderful night”')
    expect(md).toContain('Opening mood')
    expect(md).toContain('- **First Night** — “I know the houses too.”')
  })

  it('exports vocabulary as RFC-4180 CSV', () => {
    const csv = exportVocabCsv([
      {
        word: 'capricious',
        meaning: 'Given to sudden, unaccountable shifts',
        context: 'ill-humoured and capricious people',
        bookTitle: 'White Nights',
        chapter: 'First Night',
        savedAt: 1,
        box: 1,
        due: 1,
      },
    ])
    expect(csv).toContain('Word,Meaning,Context,Book,Chapter,Mastery')
    expect(csv).toContain('capricious,"Given to sudden, unaccountable shifts"')
  })

  it('neutralizes CSV formula prefixes and rejects unsafe keys on import', () => {
    const csv = exportVocabCsv([
      {
        word: '=cmd|calc',
        meaning: '+SUM(1,2)',
        context: '@evil',
        bookTitle: '-hack',
        chapter: 'Ch 1',
        savedAt: 1,
      },
    ])
    expect(csv).toContain("'=cmd|calc")
    expect(csv).toContain("'+SUM(1,2)")
    expect(csv).toContain("'@evil")
    expect(csv).toContain("'-hack")

    const forged = JSON.stringify({
      app: 'marginalia',
      version: 1,
      data: { '__proto__': 'bad', 'other:x': 'bad', 'cr:vocab': '[]' },
    })
    expect(importBackup(forged)).toBe(1)
  })
})
