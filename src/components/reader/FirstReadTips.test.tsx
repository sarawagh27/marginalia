// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import FirstReadTips from './FirstReadTips'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

it('shows the tips until they are dismissed, then never again', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  const first = createRoot(host)
  await act(async () => first.render(<FirstReadTips hasModern={false} />))
  expect(host.textContent).toContain('Tap any word')
  expect(host.textContent).not.toContain('modern English')

  await act(async () => first.render(<FirstReadTips hasModern />))
  expect(host.textContent).toContain('modern English')

  await act(async () => host.querySelector('button')!.click())
  expect(host.textContent).toBe('')
  await act(async () => first.unmount())

  const nextVisit = createRoot(host)
  await act(async () => nextVisit.render(<FirstReadTips hasModern />))
  expect(host.textContent).toBe('')
  await act(async () => nextVisit.unmount())
})
