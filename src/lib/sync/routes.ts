export type AppRoute =
  | { kind: 'about' }
  | { kind: 'saved' }
  | { kind: 'passage'; passageId: string }
  | { kind: 'read'; bookId: string; chapterIndex?: number }
  | { kind: 'library' }
  | { kind: 'missing' }

/** Parse a pathname into a structured Marginalia route. */
export function parseRoute(pathname: string): AppRoute {
  const base = appBaseUrl()
  if (base !== '/' && pathname.startsWith(base)) pathname = pathname.slice(base.length - 1)
  try {
    decodeURIComponent(pathname)
  } catch {
    return { kind: 'missing' } // a broken % code, usually from a link cut short
  }
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (clean === '/' || clean === '/about') return { kind: 'about' }
  if (clean === '/library') return { kind: 'library' }
  if (clean === '/saved') return { kind: 'saved' }

  const passageMatch = clean.match(/^\/p\/([^/]+)$/)
  if (passageMatch) {
    return { kind: 'passage', passageId: decodeURIComponent(passageMatch[1]) }
  }

  const readMatch = clean.match(/^\/read\/([^/]+)(?:\/(\d+))?$/)
  if (readMatch) {
    const bookId = decodeURIComponent(readMatch[1])
    const rawChap = readMatch[2]
    const chapterIndex =
      rawChap !== undefined ? Math.max(0, Number.parseInt(rawChap, 10) - 1) : undefined
    return { kind: 'read', bookId, chapterIndex }
  }

  return { kind: 'missing' }
}

/** Build a canonical browser pathname for a route. */
export function buildPath(route: AppRoute): string {
  if (route.kind === 'about') return '/'
  if (route.kind === 'library') return '/library'
  if (route.kind === 'saved') return '/saved'
  if (route.kind === 'passage') return `/p/${encodeURIComponent(route.passageId)}`
  if (route.kind === 'read') {
    const encodedId = encodeURIComponent(route.bookId)
    if (route.chapterIndex !== undefined) {
      return `/read/${encodedId}/${route.chapterIndex + 1}`
    }
    return `/read/${encodedId}`
  }
  return '/'
}

/** Resolve the app base URL cleanly for root and nested routes. */
export function appBaseUrl(): string {
  const base = import.meta.env.BASE_URL
  return !base || base === './' ? '/' : base
}

/** Compute a descriptive document title for the active view. */
export function buildDocumentTitle(opts: {
  introActive: boolean
  onboardingActive: boolean
  passageActive?: boolean
  view: 'read' | 'saved' | 'search'
  bookTitle?: string
  chapterTitle?: string
}): string {
  if (opts.passageActive) return 'Shared Passage — Marginalia'
  if (opts.introActive) return 'Marginalia — Classic Literature'
  if (opts.onboardingActive) return 'Welcome — Marginalia'
  if (opts.view === 'saved') return 'Saved — Marginalia'
  if (opts.view === 'search' && opts.bookTitle) return `Search ${opts.bookTitle} — Marginalia`
  if (opts.bookTitle) {
    return opts.chapterTitle
      ? `${opts.bookTitle} · ${opts.chapterTitle} — Marginalia`
      : `${opts.bookTitle} — Marginalia`
  }
  return 'Library — Marginalia'
}
