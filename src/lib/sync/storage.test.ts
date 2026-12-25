// @vitest-environment jsdom
import { beforeEach, expect, it } from 'vitest'
import { exportBackup } from './backup'
import { beginSignOutCleanup, belongsToAnotherAccount, saveDataOwner } from './storage'

beforeEach(() => localStorage.clear())

it('recognises data left by a different account', () => {
  expect(belongsToAnotherAccount('alice')).toBe(false) // never signed in: anyone may keep it
  saveDataOwner('alice')
  expect(belongsToAnotherAccount('alice')).toBe(false)
  expect(belongsToAnotherAccount('bob')).toBe(true)
})

it('forgets the owner once their data is wiped', () => {
  saveDataOwner('alice')
  beginSignOutCleanup()
  expect(belongsToAnotherAccount('bob')).toBe(false)
})

it('keeps the account id out of backups', () => {
  saveDataOwner('alice-uid')
  expect(exportBackup()).not.toContain('alice-uid')
})
