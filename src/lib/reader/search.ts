import type { Chapter } from '../../types'

export interface SearchHit {
  chapterIndex: number
  chapterTitle: string
  paragraphId: string
  speaker?: string
  text: string
  matchedModern: boolean
  score: number
}

interface IndexedDoc extends Omit<SearchHit, 'score'> {
  lowerText: string
  length: number
}

/** Lowercase words, keeping apostrophes inside a word ("don't") and dropping them at the edges. */
function tokenize(text: string): string[] {
  const words = text.match(/[a-z0-9]+(?:['’]+[a-z0-9]+)*/gi) ?? []
  return words.map((w) => w.toLowerCase().replace(/['’]+/g, "'"))
}

function isConsonant(w: string, i: number): boolean {
  if ('aeiou'.includes(w[i])) return false
  return w[i] !== 'y' || i === 0 || !isConsonant(w, i - 1)
}

/** Porter's "measure": how many vowel-then-consonant runs the stem contains. */
function measure(stem: string): number {
  let m = 0
  for (let i = 1; i < stem.length; i += 1) {
    if (isConsonant(stem, i) && !isConsonant(stem, i - 1)) m += 1
  }
  return m
}

function hasVowel(stem: string): boolean {
  for (let i = 0; i < stem.length; i += 1) if (!isConsonant(stem, i)) return true
  return false
}

function endsCvc(w: string): boolean {
  const n = w.length
  return (
    n >= 3 &&
    isConsonant(w, n - 3) &&
    !isConsonant(w, n - 2) &&
    isConsonant(w, n - 1) &&
    !'wxy'.includes(w[n - 1])
  )
}

type Rule = [suffix: string, replacement: string]

const STEP_2: Rule[] = [
  ['ational', 'ate'], ['tional', 'tion'], ['enci', 'ence'], ['anci', 'ance'], ['izer', 'ize'],
  ['abli', 'able'], ['alli', 'al'], ['entli', 'ent'], ['eli', 'e'], ['ousli', 'ous'],
  ['ization', 'ize'], ['ation', 'ate'], ['ator', 'ate'], ['alism', 'al'], ['iveness', 'ive'],
  ['fulness', 'ful'], ['ousness', 'ous'], ['aliti', 'al'], ['iviti', 'ive'], ['biliti', 'ble'],
]
const STEP_3: Rule[] = [
  ['icate', 'ic'], ['ative', ''], ['alize', 'al'], ['iciti', 'ic'], ['ical', 'ic'], ['ful', ''],
  ['ness', ''],
]
const STEP_4: Rule[] = [
  'ement', 'ment', 'ance', 'ence', 'able', 'ible', 'ant', 'ent', 'ism', 'ate', 'iti', 'ous', 'ive',
  'ize', 'al', 'er', 'ic',
].map((suffix) => [suffix, ''])

/** Applies the first rule whose remaining stem has more than `min` measure. */
function applyRules(w: string, rules: Rule[], min: number): string {
  for (const [suffix, replacement] of rules) {
    if (!w.endsWith(suffix)) continue
    const stem = w.slice(0, -suffix.length)
    if (measure(stem) > min) return stem + replacement
  }
  return w
}

/** Porter-style English stemmer, so "acknowledging" and "acknowledge" match each other. */
export function stemWord(raw: string): string {
  let w = raw.trim().replace(/^'+|'+$/g, '').toLowerCase()
  if (w.endsWith("'s")) w = w.slice(0, -2)
  if (w.length <= 2 || /[^a-z0-9']/.test(w)) return w

  if (w.endsWith('sses') || w.endsWith('ies')) w = w.slice(0, -2)
  else if (w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1)

  if (w.endsWith('eed')) {
    if (measure(w.slice(0, -3)) > 0) w = w.slice(0, -1)
  } else {
    const ending = w.endsWith('ed') ? 2 : w.endsWith('ing') ? 3 : 0
    if (ending && hasVowel(w.slice(0, -ending))) {
      w = w.slice(0, -ending)
      if (/(at|bl|iz)$/.test(w)) w += 'e'
      else if (/([^aeiou])\1$/.test(w) && isConsonant(w, w.length - 1) && !/[lsz]$/.test(w)) w = w.slice(0, -1)
      else if (measure(w) === 1 && endsCvc(w)) w += 'e'
    }
  }

  if (w.length > 2 && w.endsWith('y') && hasVowel(w.slice(0, -1))) w = `${w.slice(0, -1)}i`

  w = applyRules(w, STEP_2, 0)
  w = applyRules(w, STEP_3, 0)
  const trimmed = applyRules(w, STEP_4, 1)
  if (trimmed !== w) w = trimmed
  else if (w.length > 4 && /[st]ion$/.test(w) && measure(w.slice(0, -3)) > 1) w = w.slice(0, -3)

  if (w.endsWith('e')) {
    const stem = w.slice(0, -1)
    const m = measure(stem)
    if (m > 1 || (m === 1 && !endsCvc(stem))) w = stem
  }
  return w
}

let docs: IndexedDoc[] = []
/** Stem to [document, times it appears there] pairs. */
let postings = new Map<string, [doc: number, count: number][]>()
let averageLength = 1

/** Indexes one book at a time, replacing whatever was indexed before. */
export function indexBookForSearch(chapters: Chapter[]): void {
  docs = []
  postings = new Map()
  const stems = new Map<string, string>()
  let total = 0

  const add = (doc: Omit<IndexedDoc, 'lowerText' | 'length'>) => {
    const words = tokenize(doc.text)
    const counts = new Map<string, number>()
    for (const word of words) {
      let stem = stems.get(word)
      if (stem === undefined) stems.set(word, (stem = stemWord(word)))
      if (stem) counts.set(stem, (counts.get(stem) ?? 0) + 1)
    }
    for (const [stem, count] of counts) {
      const list = postings.get(stem)
      if (list) list.push([docs.length, count])
      else postings.set(stem, [[docs.length, count]])
    }
    total += words.length
    docs.push({ ...doc, lowerText: doc.text.toLowerCase(), length: words.length })
  }

  chapters.forEach((chapter, chapterIndex) => {
    for (const p of chapter.paragraphs) {
      const base = { chapterIndex, chapterTitle: chapter.title, paragraphId: p.id, speaker: p.speaker }
      if (p.text) add({ ...base, text: p.text, matchedModern: false })
      if (p.modern) add({ ...base, text: p.modern, matchedModern: true })
    }
  })
  averageLength = Math.max(1, total / Math.max(1, docs.length))
}

/** Searches the indexed book: BM25 ranking on word stems, with exact phrases lifted to the top. */
export function searchIndexedBook(query: string, modernOnly: boolean, limit = 60): SearchHit[] {
  const needle = query.trim().toLowerCase()
  if (needle.length < 2) return []
  const scores = new Map<number, number>()

  const score = (list: [number, number][], weight: number) => {
    const idf = Math.log((docs.length - list.length + 0.5) / (list.length + 0.5) + 1) * weight
    for (const [id, count] of list) {
      if (modernOnly && !docs[id].matchedModern) continue
      const norm = 1.2 * (0.25 + 0.75 * (Math.max(1, docs[id].length) / averageLength))
      scores.set(id, (scores.get(id) ?? 0) + (idf * count * 2.2) / (count + norm))
    }
  }

  const seenStems = new Set<string>()
  for (const word of tokenize(needle)) {
    const stem = stemWord(word)
    if (!stem || seenStems.has(stem)) continue
    seenStems.add(stem)
    const list = postings.get(stem)
    if (list) score(list, 1)
    else if (word.length >= 3) {
      // Still typing ("micha"): match any indexed word that starts this way
      for (const [term, termList] of postings) {
        if (term.startsWith(word) || term.startsWith(stem)) score(termList, 0.65)
      }
    }
  }

  if (scores.size === 0) {
    docs.forEach((doc, id) => {
      if ((!modernOnly || doc.matchedModern) && doc.lowerText.includes(needle)) scores.set(id, 10)
    })
  } else {
    for (const [id, value] of scores) {
      if (docs[id].lowerText.includes(needle)) scores.set(id, value + 8)
    }
  }

  // A paragraph and its modern version can both match: keep the better one
  const hits: SearchHit[] = []
  const seen = new Set<string>()
  for (const [id, value] of [...scores].sort((a, b) => b[1] - a[1] || a[0] - b[0])) {
    const { chapterIndex, chapterTitle, paragraphId, speaker, text, matchedModern } = docs[id]
    const key = `${chapterIndex}:${paragraphId}`
    if (seen.has(key)) continue
    seen.add(key)
    hits.push({ chapterIndex, chapterTitle, paragraphId, speaker, text, matchedModern, score: value })
    if (hits.length >= limit) break
  }
  return hits
}
