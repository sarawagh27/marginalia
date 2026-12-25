const MB = 1_000_000

/** Largest file each import accepts, checked before the file is read into memory. */
const LIMITS = {
  EPUB: 50 * MB,
  PDF: 50 * MB,
  text: 10 * MB,
  // Backups hold what fits in browser storage, plus JSON escaping
  backup: 25 * MB,
}

export function assertImportSize(file: { size: number }, kind: keyof typeof LIMITS): void {
  if (file.size > LIMITS[kind]) {
    throw new Error(`This ${kind} file is larger than the ${LIMITS[kind] / MB} MB import limit.`)
  }
}
