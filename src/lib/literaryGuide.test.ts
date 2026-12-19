import { describe, expect, it } from 'vitest'
import { analyzeChapter, breakIntoClauses, extractChapterKeyWords } from './literaryGuide'

describe('literaryGuide on-device intelligence', () => {
  it('computes readability and extracts speakers for play scenes', () => {
    const res = analyzeChapter({
      title: 'Act I · Scene I',
      format: 'play',
      paragraphs: [
        { id: 'p1', text: 'Enter Sampson and Gregory.', kind: 'stage' },
        { id: 'p2', text: 'Gregory, on my word, we will not carry coals.', speaker: 'Sampson', kind: 'speech' },
        { id: 'p3', text: 'No, for then we should be colliers.', speaker: 'Gregory', kind: 'speech' },
        { id: 'p4', text: 'I strike quickly, being moved.', speaker: 'Sampson', kind: 'speech' },
      ],
    })

    expect(res.difficulty).toBe('hard')
    expect(res.characters[0]).toEqual({ name: 'Sampson', note: 'Speaks 2 times in this scene.' })
    expect(res.characters[1]).toEqual({ name: 'Gregory', note: 'Speaks 1 time in this scene.' })
  })

  it('extracts key words from offline dictionary and splits multi-clause sentences', () => {
    const dict = {
      countenance: 'n|facial appearance • formal approval',
      circumspection: 'n|cautiousness before acting',
    }
    const words = extractChapterKeyWords(
      {
        title: 'Chapter I',
        paragraphs: [
          {
            id: 'p1',
            text: 'His countenance showed rare circumspection; however, nobody noticed.',
          },
        ],
      },
      dict,
      5,
    )
    expect(words.map((w) => w.word)).toContain('countenance')
    expect(words.map((w) => w.word)).toContain('circumspection')

    const clauses = breakIntoClauses(
      'He had a pleasant countenance; however, his circumspection made everyone pause: nobody spoke.',
    )
    expect(clauses).toHaveLength(3)
  })
})
