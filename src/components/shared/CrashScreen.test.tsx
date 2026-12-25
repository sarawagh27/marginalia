// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import CrashScreen from './CrashScreen'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('shows the app normally, and a way out when it breaks', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(console, 'error').mockImplementation(() => {}) // React logs the crash
  const Page = ({ broken }: { broken: boolean }) => {
    if (broken) throw new Error('boom')
    return <p>Chapter I</p>
  }
  const host = document.createElement('div')
  const root = createRoot(host)
  const show = (broken: boolean) =>
    act(async () =>
      root.render(
        <CrashScreen>
          <Page broken={broken} />
        </CrashScreen>,
      ),
    )
  await show(false)
  expect(host.textContent).toBe('Chapter I')

  await show(true)
  expect(host.textContent).toContain('Something went wrong')
  expect(host.querySelector('button')?.textContent).toBe('Reload')
  expect(host.querySelector('a')?.getAttribute('href')).toBe('/library')
  await act(async () => root.unmount())
})
