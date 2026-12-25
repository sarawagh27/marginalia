import { describe, expect, it } from 'vitest'
import { buildDocumentTitle, buildPath, parseRoute } from './routes'

describe('routes', () => {
  it('parses showcase root, library, saved, and read paths', () => {
    expect(parseRoute('/')).toEqual({ kind: 'about' })
    expect(parseRoute('/about')).toEqual({ kind: 'about' })
    expect(parseRoute('/about/')).toEqual({ kind: 'about' })
    expect(parseRoute('/library')).toEqual({ kind: 'library' })
    expect(parseRoute('/saved')).toEqual({ kind: 'saved' })
    expect(parseRoute('/p/abc123xy')).toEqual({ kind: 'passage', passageId: 'abc123xy' })
    expect(parseRoute('/read/white-nights')).toEqual({
      kind: 'read',
      bookId: 'white-nights',
      chapterIndex: undefined,
    })
    expect(parseRoute('/read/pride-and-prejudice/3')).toEqual({
      kind: 'read',
      bookId: 'pride-and-prejudice',
      chapterIndex: 2,
    })
    expect(parseRoute('/read/pride-and-prejudice/0')).toEqual({
      kind: 'read',
      bookId: 'pride-and-prejudice',
      chapterIndex: 0,
    })
  })

  it('reports addresses it does not know', () => {
    for (const path of ['/nonsense', '/read', '/read/hamlet/one', '/library/extra', '/p/%E0%A4%A']) {
      expect(parseRoute(path), path).toEqual({ kind: 'missing' })
    }
  })

  it('builds canonical paths cleanly', () => {
    expect(buildPath({ kind: 'about' })).toBe('/')
    expect(buildPath({ kind: 'library' })).toBe('/library')
    expect(buildPath({ kind: 'saved' })).toBe('/saved')
    expect(buildPath({ kind: 'read', bookId: 'white-nights', chapterIndex: 0 })).toBe(
      '/read/white-nights/1',
    )
  })

  it('builds unique document titles per view', () => {
    expect(
      buildDocumentTitle({ introActive: true, onboardingActive: false, view: 'read' }),
    ).toBe('Marginalia — Classic Literature')
    expect(
      buildDocumentTitle({ introActive: false, onboardingActive: false, view: 'saved' }),
    ).toBe('Saved — Marginalia')
    expect(
      buildDocumentTitle({
        introActive: false,
        onboardingActive: false,
        view: 'read',
        bookTitle: 'White Nights',
        chapterTitle: 'First Night',
      }),
    ).toBe('White Nights · First Night — Marginalia')
    expect(
      buildDocumentTitle({ introActive: false, onboardingActive: false, view: 'read' }),
    ).toBe('Library — Marginalia')
  })
})
