export type Theme = 'light' | 'sepia' | 'dark' | 'midnight'
export type ModernMode = 'off' | 'tap' | 'always'
export type FontFamily = 'serif' | 'sans' | 'dyslexia'
export type LineSpacing = 'compact' | 'normal' | 'relaxed'
export type PageWidth = 'narrow' | 'standard' | 'wide'
export type TextAlignMode = 'left' | 'justify'
export type LetterSpacingMode = 'normal' | 'wide'
export type ReadingLayout = 'scroll' | 'paginated'
export type AmbientSound =
  | 'off'
  | 'rain'
  | 'storm'
  | 'hearth'
  | 'library'
  | 'sea'
  | 'nocturne'
  | 'prelude'
  | 'aria'

export interface Settings {
  fontSize: number
  fontFamily: FontFamily
  lineSpacing: LineSpacing
  letterSpacing: LetterSpacingMode
  pageWidth: PageWidth
  textAlign: TextAlignMode
  dropCap: boolean
  theme: Theme
  modern: ModernMode
  readingLayout: ReadingLayout
  highlightGlossary: boolean
  readingRuler: boolean
  focusMode: boolean
  readAloudRate: number
  readAloudVoice: string
  ambientSound: AmbientSound
  ambientVolume: number
  /** Daily reading goal in minutes */
  goalMinutes: number
  /** Preferred literary genres picked during onboarding */
  preferredGenres: string[]
}

export interface Progress {
  chapter: number
  scroll: number
  /** When this book was last read (ms since epoch) */
  at?: number
}

const SETTINGS_KEY = 'cr:settings'
const ONBOARDED_KEY = 'cr:onboarded'
const progressKey = (bookId: string) => `cr:progress:${bookId}`

export const DEFAULT_SETTINGS: Settings = {
  fontSize: 19,
  fontFamily: 'serif',
  lineSpacing: 'normal',
  letterSpacing: 'normal',
  pageWidth: 'standard',
  textAlign: 'left',
  dropCap: true,
  theme: 'light',
  modern: 'tap',
  readingLayout: 'scroll',
  highlightGlossary: true,
  readingRuler: false,
  focusMode: false,
  readAloudRate: 1,
  readAloudVoice: '',
  ambientSound: 'off',
  ambientVolume: 0.35,
  goalMinutes: 10,
  preferredGenres: [],
}

export function loadOnboarded(): boolean {
  try {
    return localStorage.getItem(ONBOARDED_KEY) === '1'
  } catch {
    return true
  }
}

export function saveOnboarded(done: boolean): void {
  try {
    if (done) localStorage.setItem(ONBOARDED_KEY, '1')
    else localStorage.removeItem(ONBOARDED_KEY)
  } catch {
    // ignore
  }
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw) return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) }
  } catch {
    // storage unavailable or corrupted: fall back to defaults
  }
  return DEFAULT_SETTINGS
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // ignore
  }
}

export function loadProgress(bookId: string): Progress | null {
  try {
    const raw = localStorage.getItem(progressKey(bookId))
    if (raw) return JSON.parse(raw) as Progress
  } catch {
    // ignore
  }
  return null
}

export function saveProgress(bookId: string, progress: Progress): void {
  try {
    localStorage.setItem(progressKey(bookId), JSON.stringify({ ...progress, at: Date.now() }))
  } catch {
    // ignore
  }
}

export function loadAllProgress(): Record<string, Progress> {
  const out: Record<string, Progress> = {}
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (!key || !key.startsWith('cr:progress:')) continue
      const bookId = key.slice('cr:progress:'.length)
      const raw = localStorage.getItem(key)
      if (!bookId || !raw) continue
      out[bookId] = JSON.parse(raw) as Progress
    }
  } catch {
    // ignore
  }
  return out
}

export function saveAllProgress(map: Record<string, Progress>): void {
  for (const [bookId, progress] of Object.entries(map)) {
    try {
      localStorage.setItem(progressKey(bookId), JSON.stringify(progress))
    } catch {
      // ignore
    }
  }
}

export function clearAllReaderData(): void {
  try {
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (key && key.startsWith('cr:') && key !== SETTINGS_KEY && key !== ONBOARDED_KEY) {
        keys.push(key)
      }
    }
    for (const k of keys) localStorage.removeItem(k)
  } catch {
    // ignore
  }
}

/**
 * Set by a deliberate sign-out and handled on the next page load:
 * 'data' = wipe this browser's reader data, then 'cache' = Firestore's offline copy is still to clear.
 * Not a `cr:` key, so backups and clearAllReaderData leave it alone.
 */
export const SIGN_OUT_KEY = 'marginalia.signOutCleanup'

/** Account this browser's reader data belongs to. Not a `cr:` key, so it stays out of backups. */
const OWNER_KEY = 'marginalia.dataOwner'

/** Address a sign-in link was sent to, kept until that link is opened or the reader signs out. */
export const EMAIL_LINK_STORAGE_KEY = 'marginalia.emailLinkPending'

export function saveDataOwner(uid: string): void {
  try {
    localStorage.setItem(OWNER_KEY, uid)
  } catch {
    // ignore
  }
}

/** True when the data here came from a different account, e.g. one whose session expired. */
export function belongsToAnotherAccount(uid: string): boolean {
  try {
    const owner = localStorage.getItem(OWNER_KEY)
    return owner !== null && owner !== uid
  } catch {
    return false
  }
}

function clearSignedOutData(): void {
  clearAllReaderData()
  localStorage.removeItem(SETTINGS_KEY)
  localStorage.removeItem(OWNER_KEY)
  localStorage.removeItem(EMAIL_LINK_STORAGE_KEY)
}

/** Wipe reader data now, and tell the next load and any other open tab to do the same. */
export function beginSignOutCleanup(): void {
  try {
    localStorage.setItem(SIGN_OUT_KEY, 'data')
    clearSignedOutData()
  } catch {
    // storage unavailable: there is nothing saved to wipe
  }
}

/**
 * Run before the app reads storage: catches anything written between sign-out and reload.
 * Happens once, so a cache that is slow to clear never costs the next reader their data.
 */
export function finishSignOutCleanup(): void {
  try {
    if (localStorage.getItem(SIGN_OUT_KEY) !== 'data') return
    clearSignedOutData()
    localStorage.setItem(SIGN_OUT_KEY, 'cache')
  } catch {
    // ignore
  }
}

export function signOutCleanupPending(): boolean {
  try {
    return localStorage.getItem(SIGN_OUT_KEY) !== null
  } catch {
    return false
  }
}
