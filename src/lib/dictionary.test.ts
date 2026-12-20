import { describe, expect, it } from 'vitest'
import { cleanWord, lookupWord, parseOfflineEntry, variants } from './dictionary'

describe('dictionary helpers', () => {
  it('cleans punctuation and curly apostrophes', () => {
    expect(cleanWord('“Fortune,”')).toBe('fortune')
    expect(cleanWord("Darcy’s")).toBe("darcy's")
  })

  it('generates base-form variants for inflected words', () => {
    expect(variants('vexations')).toContain('vexation')
    expect(variants('delighted')).toContain('delight')
    expect(variants('ladies')).toContain('lady')
    expect(variants('dancing')).toContain('dance')
    expect(variants('universally')).toContain('universal')
  })

  it('parses multi-sense offline WordNet entries with part of speech', () => {
    const parsed = parseOfflineEntry('fortune', 'n|chance or luck • a large amount of wealth')
    expect(parsed.partOfSpeech).toBe('noun')
    expect(parsed.meaning).toBe('chance or luck')
    expect(parsed.senses).toHaveLength(2)
    expect(parsed.senses?.[1].definition).toBe('a large amount of wealth')
  })

  it('prefers chapter glossary matches over external lookups', async () => {
    const res = await lookupWord('Vexations', { vexation: 'annoying troubles' })
    expect(res).toEqual({
      word: 'vexations',
      meaning: 'annoying troubles',
      source: 'glossary',
    })
  })
})
