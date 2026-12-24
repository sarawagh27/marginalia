import type { Chapter, Character, Difficulty } from '../../types'
import { cleanWord, parseOfflineEntry, variants } from './dictionary'

/** A paragraph that is only a printed rule, such as "-----" or "* * *" */
export const isSceneBreak = (text: string): boolean => /^\s*(?:[-–—*_]\s*){3,}$/.test(text)

export interface ChapterKeyWord {
  word: string
  meaning: string
  partOfSpeech?: string
  source: 'glossary' | 'dictionary'
}

export interface ChapterAnalysis {
  wordCount: number
  avgSentenceWords: number
  difficulty: Difficulty
  characters: Character[]
}

const ARCHAIK_AND_LITERARY = new Set([
  'thou', 'thee', 'thy', 'thine', 'ye', 'art', 'hast', 'hath', 'doth', 'dost',
  'shalt', 'wilt', 'canst', 'mayst', 'shouldst', 'wouldst', 'wherefore', 'whence',
  'whither', 'hither', 'thither', 'hence', 'thence', 'whilst', 'ere', 'betwixt',
  'methinks', 'forsooth', 'perchance', 'prithee', 'marry', 'anon', 'fain', 'nigh',
  'countenance', 'circumspection', 'discretion', 'fastidious', 'hypocritical',
  'impertinent', 'conjecturing', 'entailed', 'solicitude', 'benevolence',
  'propriety', 'melancholy', 'disposition', 'peculiar', 'amiable', 'resentment',
  'austere', 'discourse', 'eminently', 'apocryphal', 'pedantry', 'choler', 'valiant',
  'knave', 'arrant', 'saucy', 'scorn', 'behold', 'forsake', 'weary', 'wretched',
  'fortnight', 'chaise', 'assemblies', 'vexation', 'caprice', 'endeavour',
  'apprehension', 'indignation', 'condescension', 'magnanimity', 'obstinacy',
])

const COMMON_IGNORE = new Set([
  'the', 'and', 'that', 'have', 'for', 'not', 'with', 'you', 'this', 'but', 'his',
  'from', 'they', 'say', 'her', 'she', 'will', 'one', 'all', 'would', 'there',
  'their', 'what', 'out', 'about', 'who', 'get', 'which', 'when', 'make', 'can',
  'like', 'time', 'just', 'him', 'know', 'take', 'people', 'into', 'year', 'your',
  'good', 'some', 'could', 'them', 'see', 'other', 'than', 'then', 'now', 'look',
  'only', 'come', 'its', 'over', 'think', 'also', 'back', 'after', 'use', 'two',
  'how', 'our', 'work', 'first', 'well', 'way', 'even', 'new', 'want', 'because',
  'any', 'these', 'give', 'day', 'most', 'very', 'much', 'such', 'been', 'were',
  'had', 'said', 'was', 'are', 'has', 'did', 'more', 'here', 'must', 'being',
  'made', 'before', 'should', 'never', 'little', 'great', 'nothing', 'without',
  'thought', 'however', 'though', 'upon', 'every', 'still', 'always', 'might',
  'myself', 'himself', 'herself', 'chapter', 'scene', 'enter', 'exit',
])

const TITLE_STOPWORDS = new Set([
  'Chapter', 'Scene', 'Act', 'The', 'And', 'But', 'For', 'Not', 'She', 'Her', 'His',
  'They', 'That', 'This', 'When', 'Then', 'What', 'Where', 'Why', 'How', 'Well',
  'Oh', 'Ah', 'Yes', 'No', 'If', 'In', 'On', 'At', 'As', 'It', 'He', 'We', 'You',
  'One', 'Two', 'Three', 'All', 'Some', 'Many', 'Such', 'Now', 'Here', 'There',
  'London', 'England', 'Verona', 'Mantua', 'Monday', 'Tuesday', 'Wednesday',
  'Thursday', 'Friday', 'Saturday', 'Sunday', 'January', 'February', 'March',
  'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November',
  'December',
])

export function analyzeChapter(chapter: Chapter): ChapterAnalysis {
  let wordCount = 0
  let sentenceCount = 0
  for (const p of chapter.paragraphs) {
    const words = p.text.trim().split(/\s+/).filter(Boolean)
    wordCount += words.length
    sentenceCount += Math.max(1, (p.text.match(/[.!?]+/g) ?? []).length)
  }
  const avgSentenceWords = sentenceCount > 0 ? Math.round(wordCount / sentenceCount) : 0

  let difficulty: Difficulty = chapter.difficulty ?? 'easy'
  if (!chapter.difficulty) {
    if (chapter.format === 'play' || avgSentenceWords >= 24) difficulty = 'hard'
    else if (avgSentenceWords >= 16) difficulty = 'medium'
    else difficulty = 'easy'
  }

  let characters: Character[] = chapter.characters ?? []
  if (characters.length === 0) {
    if (chapter.format === 'play') {
      const counts = new Map<string, number>()
      for (const p of chapter.paragraphs) {
        if (p.speaker) {
          counts.set(p.speaker, (counts.get(p.speaker) ?? 0) + 1)
        }
      }
      characters = Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([name, lines]) => ({
          name,
          note: `Speaks ${lines} ${lines === 1 ? 'time' : 'times'} in this scene.`,
        }))
    } else {
      // Heuristic extraction for prose chapters without curated character lists
      const counts = new Map<string, number>()
      const nameRe = /\b(?:(?:Mr\.|Mrs\.|Miss|Dr\.|Sir|Lady|Lord)\s+)?[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})?\b/g
      for (const p of chapter.paragraphs) {
        for (const m of p.text.matchAll(nameRe)) {
          const name = m[0].trim()
          const firstWord = name.split(/\s+/)[0]
          if (TITLE_STOPWORDS.has(name) || TITLE_STOPWORDS.has(firstWord)) continue
          counts.set(name, (counts.get(name) ?? 0) + 1)
        }
      }
      characters = Array.from(counts.entries())
        .filter(([, n]) => n >= 2)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([name, n]) => ({
          name,
          note: `Mentioned ${n} times in this chapter.`,
        }))
    }
  }

  return { wordCount, avgSentenceWords, difficulty, characters }
}

/**
 * Extract up to `limit` notable / challenging words in a chapter using its curated glossary
 * and/or the bundled offline WordNet dictionary.
 */
export function extractChapterKeyWords(
  chapter: Chapter,
  offlineDict: Record<string, string> | null,
  limit = 8,
): ChapterKeyWord[] {
  const out: ChapterKeyWord[] = []
  const seen = new Set<string>()

  if (chapter.glossary) {
    for (const [word, meaning] of Object.entries(chapter.glossary)) {
      const clean = cleanWord(word)
      if (!clean || seen.has(clean)) continue
      seen.add(clean)
      out.push({ word: clean, meaning, source: 'glossary' })
      if (out.length >= limit) return out
    }
  }

  if (!offlineDict) return out

  const freq = new Map<string, number>()
  for (const p of chapter.paragraphs) {
    const tokens = p.text.match(/[A-Za-z][A-Za-z'’-]{4,}/g) ?? []
    for (const raw of tokens) {
      const w = cleanWord(raw)
      if (!w || w.length < 5 || COMMON_IGNORE.has(w) || seen.has(w)) continue
      // Skip likely capitalized proper names unless archaic/literary
      if (/^[A-Z]/.test(raw) && !ARCHAIK_AND_LITERARY.has(w)) continue
      freq.set(w, (freq.get(w) ?? 0) + 1)
    }
  }

  const ranked = Array.from(freq.entries())
    .map(([w, count]) => {
      const score =
        (ARCHAIK_AND_LITERARY.has(w) ? 50 : 0) +
        Math.min(w.length, 14) * 2 +
        Math.min(count, 4) * 3
      return { w, score }
    })
    .sort((a, b) => b.score - a.score)

  for (const { w } of ranked) {
    if (out.length >= limit) break
    let matchedRaw: string | undefined
    for (const v of variants(w)) {
      if (offlineDict[v]) {
        matchedRaw = offlineDict[v]
        break
      }
    }
    if (!matchedRaw) continue
    const parsed = parseOfflineEntry(w, matchedRaw)
    seen.add(w)
    out.push({
      word: w,
      meaning: parsed.meaning,
      partOfSpeech: parsed.partOfSpeech,
      source: 'dictionary',
    })
  }

  return out
}

/**
 * Break a dense multi-clause Victorian/Shakespearean paragraph into readable clauses
 * when no curated modern paraphrase is available.
 */
export function breakIntoClauses(text: string): string[] {
  const parts = text
    .split(/(?<=[.;:!?])\s+|(?<=—)\s*|(?<=--)\s*/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
  return parts.length > 1 ? parts : [text]
}

const HONORIFIC_PREFIX_RE = /^(?:mr|mrs|miss|ms|dr|sir|lady|lord|captain|count|princess|prince)\.?\s+/i

/** Match a tapped word (and surrounding sentence) against the current chapter's spoiler-safe character list. */
export function findCharacterMatch(
  word: string,
  sentence: string,
  characters?: Character[],
): Character | null {
  if (!characters || characters.length === 0) return null
  const cleanTarget = cleanWord(word)
  if (!cleanTarget || cleanTarget.length < 3) return null
  const lowerSentence = sentence.toLowerCase()

  // Prefer multi-word full-name matches present in the sentence (e.g. "Mr. Bennet" vs "Mrs. Bennet")
  for (const ch of characters) {
    const fullLower = ch.name.toLowerCase()
    const parts = fullLower
      .replace(HONORIFIC_PREFIX_RE, '')
      .split(/\s+/)
      .map((p) => cleanWord(p))
      .filter((p) => p.length >= 3)
    if (!parts.includes(cleanTarget)) continue
    if (lowerSentence.includes(fullLower)) return ch
  }

  for (const ch of characters) {
    const parts = ch.name
      .toLowerCase()
      .replace(HONORIFIC_PREFIX_RE, '')
      .split(/\s+/)
      .map((p) => cleanWord(p))
      .filter((p) => p.length >= 3)
    if (parts.includes(cleanTarget)) return ch
  }
  return null
}

/** Check whether a raw prose token corresponds to a character name in the current chapter. */
export function isCharacterToken(rawWord: string, characters?: Character[]): boolean {
  if (!characters || characters.length === 0) return false
  if (!/^[A-Z]/.test(rawWord)) return false
  const cleaned = cleanWord(rawWord)
  if (!cleaned || cleaned.length < 3) return false
  return characters.some((ch) =>
    ch.name
      .replace(HONORIFIC_PREFIX_RE, '')
      .split(/\s+/)
      .some((part) => cleanWord(part) === cleaned),
  )
}
