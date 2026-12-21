import { ArrowRight, BookOpen, Compass, Moon, Search, Sparkles, Volume2 } from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import ModalDialog from '../ui/ModalDialog'

export interface CommandItem {
  id: string
  group: 'Reading room' | 'Ambience' | 'Reader' | 'Navigate' | 'Chapters' | 'Library'
  label: string
  hint?: string
  keywords?: string
  onSelect: () => void
}

interface Props {
  open: boolean
  items: CommandItem[]
  onClose: () => void
}

function groupIcon(group: CommandItem['group']) {
  if (group === 'Reading room') return Moon
  if (group === 'Ambience') return Volume2
  if (group === 'Reader') return Sparkles
  if (group === 'Chapters') return BookOpen
  if (group === 'Library') return BookOpen
  return Compass
}

export default function CommandPalette({ open, items, onClose }: Props) {
  const titleId = useId()
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items.slice(0, 24)
    return items
      .filter((item) => {
        const hay = `${item.label} ${item.group} ${item.hint ?? ''} ${item.keywords ?? ''}`.toLowerCase()
        return hay.includes(q)
      })
      .slice(0, 24)
  }, [items, query])

  const activeIdx = Math.min(cursor, Math.max(0, filtered.length - 1))

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setCursor((c) => (filtered.length === 0 ? 0 : (c + 1) % filtered.length))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setCursor((c) =>
          filtered.length === 0 ? 0 : (c - 1 + filtered.length) % filtered.length,
        )
      } else if (e.key === 'Enter' && filtered[activeIdx]) {
        e.preventDefault()
        filtered[activeIdx].onSelect()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, { capture: true })
    return () => window.removeEventListener('keydown', onKey, { capture: true })
  }, [open, filtered, activeIdx, onClose])

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      className="m-auto mt-[12vh] max-h-[72svh] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-2xl shadow-2xl"
    >
      <div className="flex flex-col">
        <h1 id={titleId} className="sr-only">
          Quick actions and navigation
        </h1>

        <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
          <Search size={15} strokeWidth={1.6} className="shrink-0 text-muted" aria-hidden="true" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setCursor(0)
            }}
            placeholder="Jump to book, chapter, reading room, or action..."
            aria-label="Search quick actions"
            className="w-full bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick actions"
            className="hidden shrink-0 rounded border border-line bg-bg px-1.5 py-0.5 font-sans text-[10px] text-muted hover:text-ink sm:inline"
          >
            Esc
          </button>
        </div>

        <div className="max-h-[52svh] overflow-y-auto p-2" role="listbox" aria-label="Quick actions">
          {filtered.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-muted">
              No matching chapters, books, or commands.
            </p>
          ) : (
            <ul className="space-y-0.5">
              {filtered.map((item, idx) => {
                const Icon = groupIcon(item.group)
                const selected = idx === activeIdx
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setCursor(idx)}
                      onClick={() => {
                        item.onSelect()
                        onClose()
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                        selected ? 'bg-raised text-ink' : 'text-ink hover:bg-raised/60'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon
                          size={14}
                          strokeWidth={1.6}
                          className={selected ? 'shrink-0 text-accent' : 'shrink-0 text-muted'}
                          aria-hidden="true"
                        />
                        <span className="truncate font-medium">{item.label}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2 text-[11px] text-muted">
                        <span>{item.hint ?? item.group}</span>
                        {selected && <ArrowRight size={12} className="text-accent" aria-hidden="true" />}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </ModalDialog>
  )
}
