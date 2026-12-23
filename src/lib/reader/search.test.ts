import { describe, expect, it } from 'vitest'
import type { Chapter } from '../../types'
import { indexBookForSearch, searchIndexedBook, stemWord } from './search'

const CHAPTERS: Chapter[] = [
  {
    title: 'Chapter I',
    paragraphs: [
      {
        id: 'p1',
        text: 'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.',
        modern: 'Everyone agrees that a wealthy single man must be looking for a wife.',
      },
      {
        id: 'p2',
        text: 'My dear Mr. Bennet, have you heard that Netherfield Park is let at last? They are all to be returned before Michaelmas.',
        modern: 'Netherfield Park has finally been rented, and they will return before autumn.',
      },
      { id: 'p3', text: 'Bingley is a capricious and spirited gentleman with delightful manners.' },
    ],
  },
]
const ids = (query: string, modernOnly = false) =>
  searchIndexedBook(query, modernOnly).map((h) => h.paragraphId)

describe('book search', () => {
  it('stems words', () => {
    expect(
      ['vexations', 'delighted', 'acknowledging', 'universally', 'fortifications'].map(stemWord),
    ).toEqual(['vexat', 'delight', 'acknowledg', 'univers', 'fortif'])
  })

  it('finds exact words, related forms and unfinished words', () => {
    indexBookForSearch(CHAPTERS)
    expect(ids('Michaelmas')).toEqual(['p2'])
    expect(ids('acknowledge')[0]).toBe('p1')
    expect(ids('micha')).toEqual(['p2'])
    expect(ids('zzz')).toEqual([])
  })

  it('lists a paragraph once and can search modern English only', () => {
    indexBookForSearch(CHAPTERS)
    expect(ids('Netherfield')).toEqual(['p2'])
    expect(searchIndexedBook('wealthy', true)).toMatchObject([{ paragraphId: 'p1', matchedModern: true }])
    expect(ids('Bingley', true)).toEqual([])
  })
})
