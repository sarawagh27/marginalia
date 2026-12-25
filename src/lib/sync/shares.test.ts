// @vitest-environment jsdom
import { beforeEach, expect, it } from 'vitest'
import { loadShares, saveShares } from './shares'

const share = { id: 'abcd2345', key: 'k', bookTitle: 'Hamlet', chapterTitle: 'I', snippet: 's', savedAt: 1 }

beforeEach(() => localStorage.clear())

it('saves and loads links', () => {
  expect(loadShares()).toEqual([])
  saveShares([share])
  expect(loadShares()).toEqual([share])
})

it('survives damaged data and keeps the links it can read', () => {
  for (const bad of ['{oops', 'null', '{"id":"x"}']) {
    localStorage.setItem('cr:shares', bad)
    expect(loadShares()).toEqual([])
  }
  localStorage.setItem('cr:shares', JSON.stringify([null, { id: 'x' }, share]))
  expect(loadShares()).toEqual([share])
})
