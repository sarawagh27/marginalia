import { describe, expect, it } from 'vitest'
import {
  analyzeChapter,
  breakIntoClauses,
  extractChapterKeyWords,
  findCharacterMatch,
  isCharacterToken,
  isSceneBreak,
} from './literaryGuide'

describe('literaryGuide on-device intelligence', () => {
  it('recognises printed scene breaks, but not text with dashes', () => {
    expect(['-'.repeat(72), '* * *', '***', '———'].every(isSceneBreak)).toBe(true)
    expect(['', '—', '“…”', '* A bath every other day', '—I was walking'].some(isSceneBreak)).toBe(false)
  })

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

  it('matches inline characters from context without spoiling', () => {
    const chars = [
      { name: 'Mr. Bennet', note: 'Dry patriarch of Longbourn.' },
      { name: 'Mrs. Bennet', note: 'Eager matchmaker for her daughters.' },
    ]
    expect(
      findCharacterMatch('Bennet', '“My dear Mr. Bennet,” said his lady.', chars)?.name,
    ).toBe('Mr. Bennet')
    expect(
      findCharacterMatch('Bennet', 'Mrs. Bennet replied quickly.', chars)?.name,
    ).toBe('Mrs. Bennet')
    expect(isCharacterToken('Bennet', chars)).toBe(true)
    expect(isCharacterToken('fortune', chars)).toBe(false)
  })

  it('does not take "The" or "And" in a name for the character', () => {
    const chars = [
      { name: 'The White Rabbit', note: 'Always late.' },
      { name: 'Rosencrantz and Guildenstern', note: 'Old schoolfellows.' },
    ]
    for (const word of ['The', 'And']) {
      expect(isCharacterToken(word, chars)).toBe(false)
      expect(findCharacterMatch(word, 'The White Rabbit ran past.', chars)).toBeNull()
    }
    expect(isCharacterToken('Rabbit', chars)).toBe(true)
    expect(findCharacterMatch('Rabbit', 'The White Rabbit ran past.', chars)?.name).toBe('The White Rabbit')
    expect(isCharacterToken('Guildenstern', chars)).toBe(true)
  })
})
