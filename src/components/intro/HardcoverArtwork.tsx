import type { BookMeta } from '../../types'
import type { HardcoverPalette } from './hardcoverPalettes'

interface CoverProps {
  book: BookMeta
  palette: HardcoverPalette
  /** Typography scale variant (full-size 3D shelf cover vs smaller specimen plate). */
  compact?: boolean
  /** Off for closed volumes far along the shelf: their covers can't be seen, so don't load them. */
  showPlate?: boolean
}

/**
 * Heirloom collector-edition hardcover artwork combining bespoke printmaking jacket
 * plates (copperplate engravings, clothbound foil impressions, Regency cameo filigree)
 * with centered hot-foil serif title & author stamping inside the frame cartouche.
 */
export default function HardcoverArtwork({ book, palette, compact = false, showPlate = true }: CoverProps) {
  const { id, title, author, year } = book
  const { color, coverInk, darkCoverInk } = palette

  const embossShadow = darkCoverInk
    ? '0 1px 0 rgba(255, 255, 255, 0.28)'
    : '0 1px 2px rgba(0, 0, 0, 0.42)'

  const isLongTitle = title.length > 22

  return (
    <div
      className="relative h-full w-full overflow-hidden select-none"
      style={{ background: color, color: coverInk }}
    >
      {/* Bespoke collector-edition cloth & printmaking artwork plate */}
      {showPlate && <img
        src={`${import.meta.env.BASE_URL}covers/editions/${encodeURIComponent(id)}.jpg`}
        alt=""
        aria-hidden="true"
        draggable={false}
        onDragStart={(e) => e.preventDefault()}
        loading={compact ? 'lazy' : 'eager'}
        decoding="async"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center select-none"
      />}

      {/* Centered letterpress / foil title in upper cartouche & author in lower cartouche */}
      <div
        style={{ textShadow: embossShadow }}
        className={`pointer-events-none absolute inset-0 flex flex-col items-center justify-between text-center ${
          compact
            ? 'px-[12%] pb-[10.5%] pt-[11%]'
            : 'px-[12%] pb-[10%] pt-[11%]'
        }`}
      >
        <div className="flex flex-col items-center">
          <p
            className={`font-press-serif tracking-[-0.015em] ${
              compact
                ? isLongTitle
                  ? 'text-[14.5px] leading-[1.05]'
                  : 'text-[17px] leading-[1.04]'
                : isLongTitle
                  ? 'text-[calc(17.5px*var(--s))] leading-[1.04]'
                  : 'text-[calc(21.5px*var(--s))] leading-[1.03]'
            }`}
          >
            {title}
          </p>
          <div
            className={`flex items-center gap-1.5 opacity-75 ${
              compact ? 'mt-1' : 'mt-[calc(5px*var(--s))]'
            }`}
          >
            <span
              aria-hidden="true"
              style={{ background: coverInk }}
              className={compact ? 'h-px w-3' : 'h-px w-[calc(12px*var(--s))]'}
            />
            <span
              className={`font-press-mono tracking-[0.14em] ${
                compact ? 'text-[7.5px]' : 'text-[calc(7.5px*var(--s))]'
              }`}
            >
              {year}
            </span>
            <span
              aria-hidden="true"
              style={{ background: coverInk }}
              className={compact ? 'h-px w-3' : 'h-px w-[calc(12px*var(--s))]'}
            />
          </div>
        </div>

        <p
          className={`font-press-mono uppercase tracking-[0.16em] opacity-90 ${
            compact ? 'text-[8px]' : 'text-[calc(8.5px*var(--s))]'
          }`}
        >
          {author}
        </p>
      </div>
    </div>
  )
}
