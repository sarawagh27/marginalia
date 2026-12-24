import type { Chapter, Paragraph } from '../../types'

export interface ExtractedEpub {
  title?: string
  author?: string
  chapters: Chapter[]
  previewText: string
}

const MAX_EPUB_BYTES = 50_000_000
const MAX_EPUB_ENTRIES = 2500
const MAX_ENTRY_BYTES = 10_000_000
const MAX_UNZIPPED_BYTES = 80_000_000

function resolveZipPath(baseDir: string, href: string): string {
  const cleanHref = href.split('#')[0].split('?')[0]
  let decoded = cleanHref
  try {
    decoded = decodeURIComponent(cleanHref)
  } catch {
    decoded = cleanHref
  }
  const rawParts = `${baseDir ? `${baseDir}/` : ''}${decoded}`.split('/')
  const stack: string[] = []
  for (const part of rawParts) {
    if (!part || part === '.') continue
    if (part === '..') stack.pop()
    else stack.push(part)
  }
  return stack.join('/')
}

function findEntry(files: Record<string, Uint8Array>, target: string): Uint8Array | undefined {
  if (files[target]) return files[target]
  const lower = target.toLowerCase()
  const key = Object.keys(files).find((k) => k.toLowerCase() === lower)
  return key ? files[key] : undefined
}

function extractChapterFromHtml(
  html: string,
  fallbackIndex: number,
): { title: string; paragraphs: Paragraph[] } | null {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  for (const el of doc.querySelectorAll('script, style, nav')) el.remove()

  const headingEl = doc.querySelector('h1, h2, h3')
  const headingText = headingEl?.textContent?.replace(/\s+/g, ' ').trim()
  const docTitle = doc.querySelector('title')?.textContent?.replace(/\s+/g, ' ').trim()
  const title = headingText || docTitle || `Chapter ${fallbackIndex}`

  const blocks = Array.from(doc.querySelectorAll('p, blockquote'))
  const rawTexts =
    blocks.length > 0
      ? blocks.map((b) => b.textContent ?? '')
      : (doc.body?.textContent ?? '').split(/\n\s*\n/)

  const paragraphs: Paragraph[] = rawTexts
    .map((t) => t.replace(/\s+/g, ' ').trim())
    .filter((t) => t.length > 0)
    .map((text, idx) => ({ id: `p${idx + 1}`, text }))

  if (paragraphs.length === 0) return null
  return { title, paragraphs }
}

/** Extract metadata and spine chapters from a client-side EPUB archive. */
export async function extractEpub(
  bytes: Uint8Array,
  onProgress?: (done: number, total: number) => void,
): Promise<ExtractedEpub> {
  if (bytes.byteLength > MAX_EPUB_BYTES) {
    throw new Error('This EPUB file is larger than the 50 MB import limit.')
  }

  const { unzipSync, strFromU8 } = await import('fflate')
  let files: Record<string, Uint8Array>
  try {
    let seenEntries = 0
    let totalUnzipped = 0
    files = unzipSync(bytes, {
      filter(file) {
        seenEntries += 1
        if (seenEntries > MAX_EPUB_ENTRIES) {
          throw new Error('EPUB archive contains too many entries.')
        }
        if (file.originalSize > MAX_ENTRY_BYTES) return false
        totalUnzipped += file.originalSize
        if (totalUnzipped > MAX_UNZIPPED_BYTES) {
          throw new Error('EPUB archive exceeds safe extraction size.')
        }
        return /\.(opf|xml|x?html|htm)$/i.test(file.name)
      },
    })
  } catch (err) {
    if (err instanceof Error && /limit|too many|safe extraction/i.test(err.message)) {
      throw err
    }
    throw new Error('That file does not look like a valid EPUB archive.')
  }

  let opfPath: string | undefined
  const containerBytes = findEntry(files, 'META-INF/container.xml')
  if (containerBytes) {
    const containerDoc = new DOMParser().parseFromString(
      strFromU8(containerBytes),
      'application/xml',
    )
    const rootfile = containerDoc.querySelector('rootfile')
    opfPath = rootfile?.getAttribute('full-path') ?? undefined
  }
  if (!opfPath) {
    opfPath = Object.keys(files).find((k) => k.toLowerCase().endsWith('.opf'))
  }
  if (!opfPath) {
    throw new Error('Could not find the package manifest inside this EPUB.')
  }

  const opfBytes = findEntry(files, opfPath)
  if (!opfBytes) {
    throw new Error('Could not read the EPUB package manifest.')
  }

  const opfDoc = new DOMParser().parseFromString(strFromU8(opfBytes), 'application/xml')
  const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/')) : ''

  const titleEl = Array.from(opfDoc.getElementsByTagName('*')).find(
    (el) => el.localName === 'title',
  )
  const creatorEl = Array.from(opfDoc.getElementsByTagName('*')).find(
    (el) => el.localName === 'creator',
  )
  const title = titleEl?.textContent?.replace(/\s+/g, ' ').trim() || undefined
  const author = creatorEl?.textContent?.replace(/\s+/g, ' ').trim() || undefined

  const manifest = new Map<string, { href: string; mediaType: string }>()
  for (const item of opfDoc.querySelectorAll('manifest > item')) {
    const id = item.getAttribute('id')
    const href = item.getAttribute('href')
    const mediaType = item.getAttribute('media-type') ?? ''
    if (id && href) manifest.set(id, { href, mediaType })
  }

  const spineIds = Array.from(opfDoc.querySelectorAll('spine > itemref'))
    .filter((ref) => ref.getAttribute('linear') !== 'no')
    .map((ref) => ref.getAttribute('idref'))
    .filter((id): id is string => Boolean(id))

  const htmlEntries = spineIds
    .map((id) => manifest.get(id))
    .filter((item): item is { href: string; mediaType: string } =>
      Boolean(item && (!item.mediaType || item.mediaType.includes('html'))),
    )

  const chapters: Chapter[] = []
  const total = htmlEntries.length
  for (let i = 0; i < total; i += 1) {
    onProgress?.(i + 1, total)
    const entryPath = resolveZipPath(opfDir, htmlEntries[i].href)
    const data = findEntry(files, entryPath)
    if (!data) continue
    const parsed = extractChapterFromHtml(strFromU8(data), chapters.length + 1)
    if (!parsed) continue
    const charCount = parsed.paragraphs.reduce((n, p) => n + p.text.length, 0)
    if (charCount < 40 && total > 3) continue
    chapters.push(parsed)
  }

  if (chapters.length === 0) {
    throw new Error('No readable chapters were found inside this EPUB.')
  }

  const previewText = chapters
    .map((c) => `${c.title}\n\n${c.paragraphs.map((p) => p.text).join('\n\n')}`)
    .join('\n\n')

  return { title, author, chapters, previewText }
}
