import { describe, expect, it } from 'vitest'
import { findPageForParagraph, paginateParagraphs } from './pagination'

describe('pagination', () => {
  it('groups paragraphs into balanced pages by word count', () => {
    const paras = Array.from({ length: 6 }, (_, i) => ({
      id: `p${i + 1}`,
      text: Array.from({ length: 120 }, () => 'word').join(' '),
    }))
    const pages = paginateParagraphs(paras, 260)
    expect(pages.length).toBeGreaterThan(1)
    expect(pages.flatMap((p) => p.paragraphs)).toHaveLength(6)
    expect(findPageForParagraph(pages, 'p5')).toBeGreaterThan(0)
    expect(findPageForParagraph(pages, 'missing')).toBe(0)
  })
})
