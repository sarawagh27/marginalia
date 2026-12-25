import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { BookMeta, Chapter } from '../../types'

const read = <T>(path: string): T => JSON.parse(readFileSync(`public/books/${path}`, 'utf8')) as T
const { books } = read<{ books: BookMeta[] }>('index.json')

/** Every problem that would leave a reader with a broken or empty page. */
function problems(chapter: Chapter): string[] {
  const out: string[] = []
  if (!chapter.paragraphs?.length) return ['has no paragraphs']
  const ids = new Set<string>()
  for (const p of chapter.paragraphs) {
    if (!p.id) out.push('paragraph without an id')
    else if (ids.has(p.id)) out.push(`duplicate paragraph id ${p.id}`)
    ids.add(p.id)
    if (p.kind !== 'stage' && !p.text?.trim()) out.push(`paragraph ${p.id} is empty`)
  }
  return out
}

describe('bundled books', () => {
  it('has a catalogue', () => expect(books.length).toBeGreaterThan(0))

  it.each(books.map((b) => [b.id, b] as const))('%s is complete', (id, book) => {
    expect(book.chapters.length).toBeGreaterThan(0)
    let words = 0
    for (const { file } of book.chapters) {
      const chapter = read<Chapter>(`${id}/${file}`)
      expect(problems(chapter), file).toEqual([])
      for (const p of chapter.paragraphs) words += p.text.split(/\s+/).filter(Boolean).length
    }
    // Reading times come from wordCount, so it has to stay close to the real text
    if (book.wordCount) expect(Math.abs(words - book.wordCount) / book.wordCount).toBeLessThan(0.15)
  })

  // The library shows this number, so it must match the chapters that really have a guide
  it.each(books.map((b) => [b.id, b] as const))('%s says which chapters are guided', (id, book) => {
    const guided = book.chapters.map(({ file }) => {
      const chapter = read<Chapter>(`${id}/${file}`)
      return Boolean(chapter.recap) && chapter.paragraphs.every((p) => p.kind === 'stage' || p.modern)
    })
    const run = guided.includes(false) ? guided.indexOf(false) : guided.length
    expect(book.guidedChapters).toBe(run)
    // Guided chapters after a gap carry their own mark, so the contents list can show them
    expect(book.chapters.map((c, i) => i < run || c.guided === true)).toEqual(guided)
  })

  it('has a small copy of every shelf cover (tools/scripts/build_card_covers.py)', () => {
    expect(readdirSync('public/covers/small')).toEqual(readdirSync('public/covers/shelf'))
  })

  it('notices broken chapters', () => {
    const p = { id: 'p1', text: 'Once.' }
    expect(problems({ title: 'I', paragraphs: [] })).toHaveLength(1)
    expect(problems({ title: 'I', paragraphs: [p, p] })).toEqual(['duplicate paragraph id p1'])
    expect(problems({ title: 'I', paragraphs: [{ id: 'p1', text: ' ' }] })).toEqual(['paragraph p1 is empty'])
  })
})
