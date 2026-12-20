import { describe, expect, it } from 'vitest'
import {
  buildQuizChoices,
  gradeEntry,
  INTERVALS,
  isDue,
  makeClozeSentence,
  masteryLabel,
  sentenceAround,
  type VocabEntry,
} from './vocab'

const base: VocabEntry = {
  word: 'fortune',
  meaning: 'wealth or luck',
  context: 'He was in possession of a good fortune.',
  bookTitle: 'Pride and Prejudice',
  chapter: 'Chapter I',
  savedAt: 1000,
}

describe('vocab spaced repetition, cloze quiz & sentence extraction', () => {
  it('treats new entries as due and advances Leitner boxes on correct answers', () => {
    const now = 1_000_000
    expect(isDue(base, now)).toBe(true)
    expect(masteryLabel(base)).toBe('New')

    const b1 = gradeEntry(base, true, now)
    expect(b1.box).toBe(1)
    expect(b1.due).toBe(now + INTERVALS[1])
    expect(masteryLabel(b1)).toBe('Level 1')
    expect(isDue(b1, now + 1000)).toBe(false)
    expect(isDue(b1, now + INTERVALS[1])).toBe(true)

    const b4 = { ...base, box: 4 }
    expect(masteryLabel(b4)).toBe('Mastered')

    const reset = gradeEntry(b1, false, now)
    expect(reset.box).toBe(0)
    expect(reset.due).toBe(now + INTERVALS[0])
  })

  it('extracts the sentence containing the tapped word', () => {
    const para = 'First sentence here. A single man had a good fortune! Last sentence.'
    expect(sentenceAround(para, 'fortune')).toBe('A single man had a good fortune!')
    expect(sentenceAround(para, 'missing')).toBe(para)
  })

  it('builds a cloze sentence and 4 distinct quiz choices', () => {
    const cloze = makeClozeSentence(base)
    expect(cloze).toEqual({
      prompt: 'He was in possession of a good _____.',
      answer: 'fortune',
    })
    const choices = buildQuizChoices(base, [base])
    expect(choices).toHaveLength(4)
    expect(choices).toContain('fortune')
    expect(new Set(choices).size).toBe(4)
  })
})
