import type { VocabEntry } from '../language/vocab'

/** Seconds actively read per local calendar day, keyed "YYYY-MM-DD". */
export type DayLog = Record<string, number>

export interface CompletedChapter {
  bookId: string
  chapter: number
  finishedAt: number
}

export interface ActivityDay {
  key: string
  label: string
  minutes: number
  metGoal: boolean
}

const KEY = 'cr:stats'
const FREEZES_KEY = 'cr:freezes'
const COMPLETED_KEY = 'cr:completed'

export function dateKey(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

function weekKey(d: Date): string {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const day = (copy.getDay() + 6) % 7 // Monday = 0
  copy.setDate(copy.getDate() - day)
  return dateKey(copy)
}

function parseDateKey(k: string): Date {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function loadStats(): DayLog {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as DayLog
  } catch {
    // ignore
  }
  return {}
}

export function saveStats(log: DayLog): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(log))
  } catch {
    // ignore
  }
}

export function loadFreezes(): string[] {
  try {
    const raw = localStorage.getItem(FREEZES_KEY)
    if (raw) return JSON.parse(raw) as string[]
  } catch {
    // ignore
  }
  return []
}

export function saveFreezes(freezes: string[]): void {
  try {
    localStorage.setItem(FREEZES_KEY, JSON.stringify(freezes))
  } catch {
    // ignore
  }
}

export function loadCompleted(): CompletedChapter[] {
  try {
    const raw = localStorage.getItem(COMPLETED_KEY)
    if (raw) return JSON.parse(raw) as CompletedChapter[]
  } catch {
    // ignore
  }
  return []
}

export function saveCompleted(list: CompletedChapter[]): void {
  try {
    localStorage.setItem(COMPLETED_KEY, JSON.stringify(list))
  } catch {
    // ignore
  }
}

export function markChapterFinished(
  list: CompletedChapter[],
  bookId: string,
  chapter: number,
): CompletedChapter[] {
  if (list.some((c) => c.bookId === bookId && c.chapter === chapter)) return list
  return [{ bookId, chapter, finishedAt: Date.now() }, ...list]
}

export function bookProgressPct(
  bookId: string,
  totalChapters: number,
  completed: CompletedChapter[],
): number {
  if (totalChapters <= 0) return 0
  const done = completed.filter((c) => c.bookId === bookId).length
  return Math.min(100, Math.round((done / totalChapters) * 100))
}

export function addSeconds(log: DayLog, seconds: number): DayLog {
  const k = dateKey()
  return { ...log, [k]: (log[k] ?? 0) + seconds }
}

export function minutesToday(log: DayLog): number {
  return Math.floor((log[dateKey()] ?? 0) / 60)
}

export function minutesThisWeek(log: DayLog): number {
  let secs = 0
  const d = new Date()
  for (let i = 0; i < 7; i += 1) {
    secs += log[dateKey(d)] ?? 0
    d.setDate(d.getDate() - 1)
  }
  return Math.floor(secs / 60)
}

export function totalMinutesRead(log: DayLog): number {
  const secs = Object.values(log).reduce((sum, n) => sum + n, 0)
  return Math.floor(secs / 60)
}

export function dailyActivitySeries(
  log: DayLog,
  goalMinutes: number,
  days = 14,
  now: Date = new Date(),
): ActivityDay[] {
  const out: ActivityDay[] = []
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
    const key = dateKey(d)
    const mins = Math.floor((log[key] ?? 0) / 60)
    out.push({
      key,
      label: weekdays[d.getDay()],
      minutes: mins,
      metGoal: mins >= goalMinutes,
    })
  }
  return out
}

export function chaptersThisWeek(completed: CompletedChapter[], now: number = Date.now()): number {
  const cutoff = now - 7 * 24 * 60 * 60 * 1000
  return completed.filter((c) => c.finishedAt >= cutoff).length
}

export function wordsThisWeek(vocab: VocabEntry[], now: number = Date.now()): number {
  const cutoff = now - 7 * 24 * 60 * 60 * 1000
  return vocab.filter((v) => v.savedAt >= cutoff || (v.box ?? 0) > 0).length
}

/** Consecutive days (ending today, or yesterday if today isn't done yet) that met the goal or used a freeze. */
export function streak(log: DayLog, goalMinutes: number, freezes: string[] = []): number {
  const need = goalMinutes * 60
  const frozen = new Set(freezes)
  const metOrFrozen = (k: string) => (log[k] ?? 0) >= need || frozen.has(k)
  const d = new Date()
  if (!metOrFrozen(dateKey(d))) d.setDate(d.getDate() - 1)
  let n = 0
  while (metOrFrozen(dateKey(d))) {
    n += 1
    d.setDate(d.getDate() - 1)
  }
  return n
}

/** Returns yesterday's dateKey if yesterday missed the goal, a freeze would preserve an earlier streak, and no freeze was used this week. */
export function freezableYesterdayKey(
  log: DayLog,
  goalMinutes: number,
  freezes: string[],
): string | null {
  const need = goalMinutes * 60
  const frozen = new Set(freezes)
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  const yKey = dateKey(yesterday)
  if ((log[yKey] ?? 0) >= need || frozen.has(yKey)) return null

  const yWeek = weekKey(yesterday)
  if (freezes.some((f) => weekKey(parseDateKey(f)) === yWeek)) return null

  const dayBefore = new Date(yesterday)
  dayBefore.setDate(dayBefore.getDate() - 1)
  const dbKey = dateKey(dayBefore)
  if ((log[dbKey] ?? 0) < need && !frozen.has(dbKey)) return null

  return yKey
}
