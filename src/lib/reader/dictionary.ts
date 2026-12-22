import { appBaseUrl } from '../sync/routes'
import { initWasmSearch, stemWordSync } from './wasmSearch'

export interface DictionarySense {
  partOfSpeech?: string
  definition: string
  example?: string
}

export interface Lookup {
  word: string
  meaning: string
  source: 'glossary' | 'dictionary'
  partOfSpeech?: string
  phonetic?: string
  senses?: DictionarySense[]
}

const POS_NAMES: Record<string, string> = {
  n: 'noun',
  v: 'verb',
  adj: 'adjective',
  adv: 'adverb',
}

const cache = new Map<string, Lookup | null>()
const detailedCache = new Map<string, Omit<Lookup, 'source'> | null>()
let dictPromise: Promise<Record<string, string> | null> | null = null

export function loadOfflineDictionary(): Promise<Record<string, string> | null> {
  if (!dictPromise) {
    void initWasmSearch()
    dictPromise = fetch(`${appBaseUrl()}dictionary.json`)
      .then((res) => (res.ok ? (res.json() as Promise<Record<string, string>>) : null))
      .catch(() => null)
  }
  return dictPromise
}

export function cleanWord(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/^[^a-z]+|[^a-z]+$/g, '')
}

/** Simple candidate forms so "vexations" or "delighted" can still hit a base-form glossary entry. */
export function variants(word: string): string[] {
  const out = [word]
  if (word.endsWith("'s")) out.push(word.slice(0, -2))
  if (word.endsWith('ies')) out.push(word.slice(0, -3) + 'y')
  if (word.endsWith('es')) out.push(word.slice(0, -2))
  if (word.endsWith('s')) out.push(word.slice(0, -1))
  if (word.endsWith('ed')) out.push(word.slice(0, -2), word.slice(0, -1))
  if (word.endsWith('ing')) out.push(word.slice(0, -3), word.slice(0, -3) + 'e')
  if (word.endsWith('ly')) out.push(word.slice(0, -2))
  const wasmStem = stemWordSync(word)
  if (wasmStem && wasmStem.length >= 3) {
    for (const candidate of [wasmStem, `${wasmStem}e`, `${wasmStem}y`]) {
      if (!out.includes(candidate)) out.push(candidate)
    }
  }
  return out
}

export function parseOfflineEntry(word: string, raw: string): Lookup {
  const pipe = raw.indexOf('|')
  let partOfSpeech: string | undefined
  let body = raw
  if (pipe > 0 && pipe <= 4) {
    const tag = raw.slice(0, pipe)
    partOfSpeech = POS_NAMES[tag] ?? tag
    body = raw.slice(pipe + 1)
  }
  const parts = body
    .split(' • ')
    .map((s) => s.trim())
    .filter(Boolean)
  const senses: DictionarySense[] = parts.map((definition) => ({ partOfSpeech, definition }))
  return {
    word,
    meaning: parts[0] ?? body,
    partOfSpeech,
    senses: senses.length > 1 ? senses : undefined,
    source: 'dictionary',
  }
}

export async function fetchOnlineDetails(rawWord: string): Promise<Omit<Lookup, 'source'> | null> {
  const word = cleanWord(rawWord)
  if (!word) return null
  if (detailedCache.has(word)) return detailedCache.get(word) ?? null

  try {
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
    )
    if (!res.ok) throw new Error(String(res.status))
    type ApiEntry = {
      phonetic?: string
      phonetics?: { text?: string }[]
      meanings?: {
        partOfSpeech?: string
        definitions?: { definition: string; example?: string }[]
      }[]
    }
    const data = (await res.json()) as ApiEntry[] | ApiEntry
    const entry = Array.isArray(data) ? data[0] : data
    const senses: DictionarySense[] = []
    for (const m of entry?.meanings ?? []) {
      for (const d of (m.definitions ?? []).slice(0, 2)) {
        if (d.definition) {
          senses.push({
            partOfSpeech: m.partOfSpeech,
            definition: d.definition,
            example: d.example,
          })
        }
        if (senses.length >= 4) break
      }
      if (senses.length >= 4) break
    }
    const first = senses[0]
    const phonetic = entry?.phonetic || entry?.phonetics?.find((p) => p.text)?.text
    const result: Omit<Lookup, 'source'> | null = first
      ? {
          word,
          meaning: first.definition,
          partOfSpeech: first.partOfSpeech,
          phonetic,
          senses,
        }
      : null
    detailedCache.set(word, result)
    return result
  } catch {
    return null
  }
}

/**
 * 1) Pre-generated, in-context glossary shipped with the chapter (works offline).
 * 2) Bundled multi-sense offline WordNet dictionary (lazy-loaded once and cached by the service worker).
 * 3) Free Dictionary API (https://dictionaryapi.dev) as a last resort.
 */
export async function lookupWord(
  rawWord: string,
  glossary: Record<string, string> | undefined,
): Promise<Lookup | null> {
  const word = cleanWord(rawWord)
  if (!word) return null

  if (glossary) {
    for (const v of variants(word)) {
      if (glossary[v]) return { word, meaning: glossary[v], source: 'glossary' }
    }
  }

  if (cache.has(word)) return cache.get(word) ?? null

  const offline = await loadOfflineDictionary()
  if (offline) {
    for (const v of variants(word)) {
      if (offline[v]) {
        const result = parseOfflineEntry(word, offline[v])
        cache.set(word, result)
        return result
      }
    }
  }

  const online = await fetchOnlineDetails(word)
  if (online) {
    const result: Lookup = { ...online, source: 'dictionary' }
    cache.set(word, result)
    return result
  }
  return null
}
