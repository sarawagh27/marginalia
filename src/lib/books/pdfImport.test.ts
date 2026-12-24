import { describe, expect, it } from 'vitest'
import { buildLinesFromSpans, reconstructBookText } from './pdfImport'

describe('pdfImport text reconstruction', () => {
  it('avoids inserting spaces before punctuation when spans are adjacent', () => {
    const lines = buildLinesFromSpans([
      { str: 'Project Aldus', x: 72, y: 700, width: 70, height: 12 },
      { str: ',', x: 142.5, y: 700, width: 3, height: 12 },
      { str: 'Venice', x: 149, y: 700, width: 35, height: 12 },
    ])
    expect(lines).toHaveLength(1)
    expect(lines[0].text).toBe('Project Aldus, Venice')
  })

  it('strips repeated running headers and merges sentences split across page breaks', () => {
    const pages = [
      [
        { x: 72, y: 760, height: 12, text: 'White Nights' },
        { x: 72, y: 700, height: 12, text: 'It was a wonderful night and the sky was' },
      ],
      [
        { x: 72, y: 760, height: 12, text: 'White Nights' },
        { x: 72, y: 700, height: 12, text: 'so starry and bright above the canal.' },
      ],
      [
        { x: 72, y: 760, height: 12, text: 'White Nights' },
        { x: 88, y: 680, height: 12, text: 'Second paragraph starts here.' },
      ],
      [
        { x: 72, y: 760, height: 12, text: 'White Nights' },
        { x: 72, y: 700, height: 12, text: 'Closing line.' },
      ],
    ]

    const result = reconstructBookText(pages)
    expect(result).not.toContain('White Nights')
    expect(result).toContain('It was a wonderful night and the sky was so starry and bright above the canal.')
    expect(result).toContain('Second paragraph starts here.')
  })
})
