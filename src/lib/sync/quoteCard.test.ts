import { describe, expect, it } from 'vitest'
import { wrapTextLines } from './quoteCard'

describe('quoteCard line wrapping', () => {
  it('wraps prose cleanly within maxWidth and respects maxLines ellipsis', () => {
    const measure = (s: string) => s.length * 10
    const lines = wrapTextLines(
      'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.',
      340,
      measure,
      6,
    )
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.every((l) => measure(l) <= 340)).toBe(true)

    const capped = wrapTextLines(
      'One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen.',
      120,
      measure,
      2,
    )
    expect(capped.length).toBe(2)
    expect(capped[1].endsWith('…')).toBe(true)
  })
})
