import type { BookCover } from '../../types'

export type QuoteCardTheme = 'edition' | 'paper' | 'sepia' | 'dark' | 'midnight'

interface CardPalette {
  bg: string
  ink: string
  muted: string
  band: string
  bandInk: string
  frame: string
}

const EDITION_PALETTES: Record<BookCover, CardPalette> = {
  oxblood: {
    bg: '#2d1615',
    ink: '#f7f1e6',
    muted: '#d8c3b8',
    band: '#f5efe4',
    bandInk: '#2d1615',
    frame: 'rgba(245, 239, 228, 0.2)',
  },
  navy: {
    bg: '#121822',
    ink: '#f5f2eb',
    muted: '#bcc6d6',
    band: '#f3efe6',
    bandInk: '#121822',
    frame: 'rgba(243, 239, 230, 0.2)',
  },
  slate: {
    bg: '#141414',
    ink: '#f5f2eb',
    muted: '#bdb8ae',
    band: '#f4efe6',
    bandInk: '#141414',
    frame: 'rgba(244, 239, 230, 0.2)',
  },
  forest: {
    bg: '#13241c',
    ink: '#f5f2ea',
    muted: '#bac9be',
    band: '#f4efe6',
    bandInk: '#13241c',
    frame: 'rgba(244, 239, 229, 0.2)',
  },
  ochre: {
    bg: '#2c1f12',
    ink: '#f9f2e4',
    muted: '#dccab2',
    band: '#f6efe2',
    bandInk: '#2c1f12',
    frame: 'rgba(246, 239, 226, 0.2)',
  },
}

const ROOM_PALETTES: Record<Exclude<QuoteCardTheme, 'edition'>, CardPalette> = {
  paper: {
    bg: '#f8f5ef',
    ink: '#1e1a15',
    muted: '#5d5448',
    band: '#efe9de',
    bandInk: '#8a3b2a',
    frame: 'rgba(30, 26, 21, 0.14)',
  },
  sepia: {
    bg: '#f3ebd9',
    ink: '#2c2218',
    muted: '#65533e',
    band: '#e8dcc4',
    bandInk: '#944424',
    frame: 'rgba(44, 34, 24, 0.15)',
  },
  dark: {
    bg: '#171614',
    ink: '#ebe5da',
    muted: '#a69d90',
    band: '#211f1c',
    bandInk: '#d99b6c',
    frame: 'rgba(235, 229, 218, 0.14)',
  },
  midnight: {
    bg: '#0c0e14',
    ink: '#e7ebf3',
    muted: '#939eb2',
    band: '#141822',
    bandInk: '#95b5d8',
    frame: 'rgba(231, 235, 243, 0.14)',
  },
}

export interface QuoteCardInput {
  quote: string
  bookTitle: string
  author?: string
  bookId?: string
  chapterIndex?: number
  chapterTitle?: string
  paragraphId?: string
  note?: string
  cover?: BookCover
  theme?: QuoteCardTheme
  includeUrl?: boolean
}

export function wrapTextLines(
  text: string,
  maxWidth: number,
  measure: (candidate: string) => number,
  maxLines = 9,
): string[] {
  const words = text.trim().replace(/\s+/g, ' ').split(' ').filter(Boolean)
  if (words.length === 0) return []

  const lines: string[] = []
  let current = words[0]

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`
    if (measure(candidate) <= maxWidth) {
      current = candidate
    } else {
      lines.push(current)
      current = words[i]
      if (lines.length === maxLines) {
        lines[lines.length - 1] = `${lines[lines.length - 1].replace(/[.,;:!?—-]+$/, '')}…`
        return lines
      }
    }
  }
  lines.push(current)
  return lines
}

export function renderQuoteCardCanvas(input: QuoteCardInput): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 800
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  const theme = input.theme ?? 'edition'
  const p =
    theme === 'edition' ? EDITION_PALETTES[input.cover ?? 'oxblood'] : ROOM_PALETTES[theme]

  // Matte surface background
  ctx.fillStyle = p.bg
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  // Hairline inset frame
  ctx.strokeStyle = p.frame
  ctx.lineWidth = 2
  ctx.strokeRect(42, 42, canvas.width - 84, canvas.height - 84)

  // Footer band
  ctx.fillStyle = p.band
  ctx.fillRect(42, canvas.height - 134, canvas.width - 84, 92)

  // Quote body
  const quoteText = `“${input.quote.trim().replace(/^[“"]|[”"]$/g, '')}”`
  const fontSize = quoteText.length > 260 ? 34 : quoteText.length > 150 ? 40 : 46
  ctx.fillStyle = p.ink
  ctx.font = `400 ${fontSize}px Newsreader, Georgia, serif`
  ctx.textBaseline = 'top'

  const maxWidth = canvas.width - 200
  const lineHeight = Math.round(fontSize * 1.44)
  const lines = wrapTextLines(quoteText, maxWidth, (s) => ctx.measureText(s).width, 8)
  const blockH = lines.length * lineHeight
  const startY = Math.max(105, Math.round((canvas.height - 134 - blockH) / 2) - 8)

  lines.forEach((line, idx) => {
    ctx.fillText(line, 100, startY + idx * lineHeight)
  })

  // Footer attribution inside band
  ctx.fillStyle = p.bandInk
  ctx.textBaseline = 'middle'
  ctx.font = '500 26px Newsreader, Georgia, serif'
  const attribution = input.author ? `${input.bookTitle}  —  ${input.author}` : input.bookTitle
  ctx.fillText(attribution, 100, canvas.height - 88)

  ctx.font = '600 15px "Instrument Sans", system-ui, sans-serif'
  const includeUrl = input.includeUrl !== false
  const tag = includeUrl
    ? input.bookId && !input.bookId.startsWith('custom-')
      ? `read-marginalia.vercel.app/read/${input.bookId}`
      : 'read-marginalia.vercel.app'
    : 'MARGINALIA'
  const tagW = ctx.measureText(tag).width
  ctx.fillText(tag, canvas.width - 100 - tagW, canvas.height - 88)

  return canvas
}

export function quoteCardToBlob(input: QuoteCardInput): Promise<Blob | null> {
  const canvas = renderQuoteCardCanvas(input)
  if (!canvas) return Promise.resolve(null)
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'))
}

export async function copyQuoteCardImage(input: QuoteCardInput): Promise<boolean> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false
  const blob = await quoteCardToBlob(input)
  if (!blob) return false
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
  return true
}

export function downloadQuoteCard(input: QuoteCardInput): boolean {
  const canvas = renderQuoteCardCanvas(input)
  if (!canvas) return false
  canvas.toBlob((blob) => {
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    const slug = input.bookTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    a.href = url
    a.download = `${slug || 'marginalia'}-quote.png`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }, 'image/png')
  return true
}
