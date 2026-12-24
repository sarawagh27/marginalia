import type { FontFamily, LineSpacing } from '../sync/storage'

export const FONT_STACKS: Record<FontFamily, string> = {
  serif: "'Newsreader', Georgia, 'Iowan Old Style', 'Palatino Linotype', serif",
  sans: "'Instrument Sans', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  dyslexia: "'Atkinson Hyperlegible', system-ui, sans-serif",
}

export const LINE_HEIGHTS: Record<LineSpacing, number> = {
  compact: 1.5,
  normal: 1.75,
  relaxed: 2.05,
}
