import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const { headers } = JSON.parse(readFileSync('vercel.json', 'utf8')) as {
  headers: { source: string; headers: { key: string; value: string }[] }[]
}
const headersFor = (path: string) =>
  headers
    .filter((rule) => new RegExp(`^${rule.source}$`).test(path))
    .flatMap((rule) => rule.headers)

it('lets the app embed and run the Firebase sign-in pages', () => {
  for (const path of ['/__/auth/iframe', '/__/auth/handler']) {
    const found = headersFor(path)
    expect(found.map((h) => h.key)).not.toContain('X-Frame-Options')
    expect(found.map((h) => h.key)).not.toContain('Cross-Origin-Opener-Policy')
    const csp = found.filter((h) => h.key === 'Content-Security-Policy').map((h) => h.value)
    expect(csp).toEqual(["frame-ancestors 'self'"]) // no script-src: the handler starts inline
  }
})

it('keeps the strict headers everywhere else', () => {
  for (const path of ['/', '/library', '/read/hamlet/1', '/api/passages']) {
    const found = new Map(headersFor(path).map((h) => [h.key, h.value]))
    expect(found.get('X-Frame-Options')).toBe('DENY')
    expect(found.get('Content-Security-Policy')).toContain("script-src 'self'")
  }
})
