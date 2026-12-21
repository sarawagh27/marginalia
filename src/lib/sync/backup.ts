import type { Bookmark } from './bookmarks'
import type { Highlight } from './highlights'
import { masteryLabel, type VocabEntry } from '../language/vocab'

const PREFIX = 'cr:'

interface BackupFile {
  app: 'marginalia' | 'classics-reader'
  version: 1
  exportedAt: string
  data: Record<string, string>
}

/** Everything the app stores (settings, progress, words, bookmarks, reading stats) as one JSON string. */
export function exportBackup(): string {
  const data: Record<string, string> = {}
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i)
    if (key && key.startsWith(PREFIX)) data[key] = localStorage.getItem(key) ?? ''
  }
  const file: BackupFile = {
    app: 'marginalia',
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
  }
  return JSON.stringify(file, null, 2)
}

/** Restores a backup made by exportBackup. Returns how many items were restored. */
export function importBackup(text: string): number {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('That file is not valid JSON.')
  }
  const file = parsed as Partial<BackupFile> | null
  const validApp = file?.app === 'marginalia' || file?.app === 'classics-reader'
  if (!file || !validApp || typeof file.data !== 'object' || file.data === null) {
    throw new Error('That does not look like a Marginalia backup.')
  }
  let count = 0
  for (const [key, value] of Object.entries(file.data)) {
    if (
      key === '__proto__' ||
      key === 'constructor' ||
      key === 'prototype' ||
      key.length > 160
    ) {
      continue
    }
    if (key.startsWith(PREFIX) && typeof value === 'string' && value.length <= 5_000_000) {
      localStorage.setItem(key, value)
      count += 1
    }
  }
  return count
}

/** Format saved highlights and bookmarks as Markdown grouped by book. */
export function exportNotesMarkdown(highlights: Highlight[], bookmarks: Bookmark[]): string {
  const byBook = new Map<string, { highlights: Highlight[]; bookmarks: Bookmark[] }>()
  const ensure = (bookTitle: string) => {
    let bucket = byBook.get(bookTitle)
    if (!bucket) {
      bucket = { highlights: [], bookmarks: [] }
      byBook.set(bookTitle, bucket)
    }
    return bucket
  }

  for (const h of highlights) ensure(h.bookTitle).highlights.push(h)
  for (const b of bookmarks) ensure(b.bookTitle).bookmarks.push(b)

  if (byBook.size === 0) {
    return '# Marginalia Notes\n\nNo highlights or bookmarks saved yet.\n'
  }

  const lines: string[] = ['# Marginalia Notes', '']
  for (const [bookTitle, items] of byBook) {
    lines.push(`## ${bookTitle}`, '')
    if (items.highlights.length > 0) {
      lines.push('### Highlights', '')
      for (const h of items.highlights) {
        lines.push(`> “${h.quote.replace(/\s+/g, ' ').trim()}”`)
        if (h.note?.trim()) lines.push('', h.note.trim())
        lines.push('', `*${h.chapterTitle}*`, '')
      }
    }
    if (items.bookmarks.length > 0) {
      lines.push('### Bookmarks', '')
      for (const b of items.bookmarks) {
        lines.push(`- **${b.chapterTitle}** — “${b.snippet.replace(/\s+/g, ' ').trim()}”`)
      }
      lines.push('')
    }
  }
  return `${lines.join('\n').trimEnd()}\n`
}

function csvCell(value: string): string {
  let normalized = value.replace(/\r?\n/g, ' ').trim()
  if (/^[=+\-@\t\r]/.test(normalized)) {
    normalized = `'${normalized}`
  }
  if (/[",]/.test(normalized)) return `"${normalized.replace(/"/g, '""')}"`
  return normalized
}

/** Format saved vocabulary as RFC-4180 CSV for Anki or spreadsheet import. */
export function exportVocabCsv(vocab: VocabEntry[]): string {
  const rows = [['Word', 'Meaning', 'Context', 'Book', 'Chapter', 'Mastery'].join(',')]
  for (const v of vocab) {
    rows.push(
      [
        csvCell(v.word),
        csvCell(v.meaning),
        csvCell(v.context),
        csvCell(v.bookTitle),
        csvCell(v.chapter),
        csvCell(masteryLabel(v)),
      ].join(','),
    )
  }
  return `${rows.join('\n')}\n`
}

export function downloadText(
  filename: string,
  text: string,
  mimeType = 'application/json',
): void {
  const url = URL.createObjectURL(new Blob([text], { type: mimeType }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
