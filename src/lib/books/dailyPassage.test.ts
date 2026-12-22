import { describe, expect, it } from 'vitest'
import { getDailyPassage } from './dailyPassage'
import type { BookMeta } from '../../types'

const SAMPLE_BOOKS: BookMeta[] = [
  {
    id: 'white-nights',
    title: 'White Nights',
    author: 'Fyodor Dostoevsky',
    year: 1848,
    cover: 'navy',
    blurb: 'St. Petersburg.',
    chapters: [{ title: 'First Night', file: '01.json' }],
  },
  {
    id: 'pride-and-prejudice',
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    year: 1813,
    cover: 'oxblood',
    blurb: 'Regency.',
    chapters: [{ title: 'Chapter I', file: '01.json' }],
  },
]

describe('dailyPassage', () => {
  it('picks a deterministic excerpt from available library books', () => {
    const day1 = getDailyPassage(SAMPLE_BOOKS, new Date(2026, 11, 21))
    const day1Again = getDailyPassage(SAMPLE_BOOKS, new Date(2026, 11, 21))
    const day2 = getDailyPassage(SAMPLE_BOOKS, new Date(2026, 11, 22))
    expect(day1).not.toBeNull()
    expect(day1).toEqual(day1Again)
    expect(day2).not.toBeNull()
    expect(day1?.book.id).not.toBe(day2?.book.id)
  })

  it('returns null when no curated books exist', () => {
    expect(getDailyPassage([], new Date(2026, 11, 21))).toBeNull()
  })
})
