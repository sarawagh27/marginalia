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
    if (key.startsWith(PREFIX) && typeof value === 'string') {
      localStorage.setItem(key, value)
      count += 1
    }
  }
  return count
}

export function downloadText(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
