import { existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { BOOK_SOUNDS, ROOM_SOUNDS } from './roomSounds'

it('has a recording for every room sound', () => {
  for (const id of Object.keys(ROOM_SOUNDS)) expect(existsSync(`public/sounds/${id}.mp3`), id).toBe(true)
})

it('suggests a sound for every bundled book', () => {
  const { books } = JSON.parse(readFileSync('public/books/index.json', 'utf8')) as { books: { id: string }[] }
  expect(Object.keys(BOOK_SOUNDS).sort()).toEqual(books.map((b) => b.id).sort())
})
