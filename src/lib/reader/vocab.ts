export interface VocabEntry {
  word: string
  meaning: string
  /** The sentence the reader found the word in */
  context: string
  bookTitle: string
  chapter: string
  savedAt: number
  /** Leitner box 0-5 (higher = better known). Missing means a new card. */
  box?: number
  /** When the card is next due for review (ms since epoch). Missing means due now. */
  due?: number
}

const KEY = 'cr:vocab'

const MIN = 60 * 1000
const DAY = 24 * 60 * MIN
/** Time until the next review for each box. Box 0 = "still learning", seen again in 10 minutes. */
export const INTERVALS = [10 * MIN, 1 * DAY, 3 * DAY, 7 * DAY, 14 * DAY, 30 * DAY]

const FALLBACK_DISTRACTORS = [
  'prudence',
  'benevolence',
  'melancholy',
  'solitude',
  'propriety',
  'eloquence',
  'fortune',
  'disposition',
]

export function loadVocab(): VocabEntry[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as VocabEntry[]
  } catch {
    // ignore corrupted or unavailable storage
  }
  return []
}

export function saveVocab(list: VocabEntry[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // ignore
  }
}

export function isDue(v: VocabEntry, now: number = Date.now()): boolean {
  return (v.due ?? 0) <= now
}

/** Leitner-style grading: right answer moves up a box, wrong answer drops back to box 0. */
export function gradeEntry(v: VocabEntry, knewIt: boolean, now: number = Date.now()): VocabEntry {
  const box = knewIt ? Math.min(INTERVALS.length - 1, (v.box ?? 0) + 1) : 0
  return { ...v, box, due: now + INTERVALS[box] }
}

export function masteryLabel(v: VocabEntry): string {
  const box = v.box ?? 0
  if (box === 0) return 'New'
  if (box >= 4) return 'Mastered'
  return `Level ${box}`
}

/** Pull the sentence containing the tapped word out of its paragraph. */
export function sentenceAround(paragraph: string, word: string): string {
  const sentences = paragraph.split(/(?<=[.!?]["”’']?)\s+/)
  const hit = sentences.find((s) => s.toLowerCase().includes(word.toLowerCase()))
  return (hit ?? paragraph).trim()
}

/** Mask the target word inside its context sentence for a fill-in-the-blank quiz. */
export function makeClozeSentence(entry: VocabEntry): { prompt: string; answer: string } | null {
  const escaped = entry.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`\\b(${escaped}[a-z]*)\\b`, 'i')
  const m = entry.context.match(re)
  if (!m) return null
  return {
    prompt: entry.context.replace(re, '_____'),
    answer: m[1],
  }
}

/** Build 4 multiple-choice word options including the target word (or matched inflected answer). */
export function buildQuizChoices(
  target: VocabEntry,
  all: VocabEntry[],
  answerText: string = target.word,
): string[] {
  const pool = new Set<string>([answerText])
  const others = all
    .map((v) => v.word)
    .filter((w) => w.toLowerCase() !== target.word.toLowerCase() && w.toLowerCase() !== answerText.toLowerCase())
  for (const w of [...others, ...FALLBACK_DISTRACTORS]) {
    if (pool.size >= 4) break
    if (w.toLowerCase() !== answerText.toLowerCase() && w.toLowerCase() !== target.word.toLowerCase()) {
      pool.add(w)
    }
  }
  const items = Array.from(pool).slice(0, 4)
  // Deterministic sort by char-code hash mixed with word length so options don't stay fixed at index 0
  return items.sort((a, b) => {
    const score = (s: string) =>
      s.split('').reduce((acc, ch, i) => acc + ch.charCodeAt(0) * (i + 3), 0) % 97
    return score(a) - score(b)
  })
}
