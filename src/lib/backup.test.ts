// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { exportBackup, importBackup } from './backup'

describe('backup export & validation', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('exports and restores only cr:* keys', () => {
    localStorage.setItem('cr:vocab', '[{"word":"fortune"}]')
    localStorage.setItem('cr:highlights', '[{"id":"h1"}]')
    localStorage.setItem('other:key', 'ignore-me')

    const json = exportBackup()
    localStorage.clear()

    const count = importBackup(json)
    expect(count).toBe(2)
    expect(localStorage.getItem('cr:vocab')).toBe('[{"word":"fortune"}]')
    expect(localStorage.getItem('cr:highlights')).toBe('[{"id":"h1"}]')
    expect(localStorage.getItem('other:key')).toBeNull()
  })

  it('rejects invalid JSON or non-app backups', () => {
    expect(() => importBackup('not json')).toThrow('not valid JSON')
    expect(() => importBackup(JSON.stringify({ app: 'other', data: {} }))).toThrow(
      'Marginalia backup',
    )
    const legacy = JSON.stringify({
      app: 'classics-reader',
      version: 1,
      exportedAt: '2026-01-01T00:00:00.000Z',
      data: { 'cr:vocab': '[{"word":"lucid"}]' },
    })
    expect(importBackup(legacy)).toBe(1)
  })
})
