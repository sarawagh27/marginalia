import { expect, it } from 'vitest'
import { searchKey } from './searchKey'

it('ignores case, accents and surrounding space', () => {
  expect(searchKey('Charlotte Brontë')).toContain(searchKey(' BRONTE '))
})
