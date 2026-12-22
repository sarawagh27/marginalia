import { useEffect, useState } from 'react'
import BrandMark from '../shared/BrandMark'

let hasPlayedInApp = false

export default function IntroBookplate() {
  const [active, setActive] = useState(() => {
    if (typeof window === 'undefined') return false
    if (hasPlayedInApp) return false
    if (window.location.hash) return false
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false
    hasPlayedInApp = true
    return true
  })

  useEffect(() => {
    if (!active) return
    const timer = window.setTimeout(() => setActive(false), 720)
    return () => window.clearTimeout(timer)
  }, [active])

  if (!active) return null

  return (
    <div
      aria-hidden="true"
      className="cr-bookplate-veil pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-bg"
    >
      <div className="cr-bookplate-mark flex flex-col items-center gap-3 text-center">
        <BrandMark className="h-11 w-11" />
        <p className="font-editorial text-2xl font-medium tracking-tight text-ink">Marginalia</p>
        <span className="h-px w-8 bg-accent/60" />
        <p className="text-xs text-muted">Public-domain editions</p>
      </div>
    </div>
  )
}
