import { BookOpen, Check, Compass, Search, Users, X } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import type { BookMeta, Chapter } from '../../types'
import type { CompletedChapter } from '../../lib/sync/stats'
import { analyzeChapter, type ChapterKeyWord } from '../../lib/reader/literaryGuide'
import ModalDialog from '../shared/ModalDialog'

interface Props {
  open: boolean
  book: BookMeta
  chapterIndex: number
  chapter: Chapter | null
  keyWords: ChapterKeyWord[]
  completed: CompletedChapter[]
  onSelectChapter: (index: number) => void
  onSelectWord: (word: string) => void
  onClose: () => void
}

type DrawerTab = 'chapters' | 'characters' | 'recap'

export default function ChapterDrawer({
  open,
  book,
  chapterIndex,
  chapter,
  keyWords,
  completed,
  onSelectChapter,
  onSelectWord,
  onClose,
}: Props) {
  const titleId = useId()
  const [tab, setTab] = useState<DrawerTab>('chapters')
  const [charQuery, setCharQuery] = useState('')

  const doneSet = new Set(
    completed.filter((c) => c.bookId === book.id).map((c) => c.chapter),
  )

  const analysis = useMemo(() => (chapter ? analyzeChapter(chapter) : null), [chapter])
  const characters = analysis?.characters ?? []
  const filteredChars = charQuery.trim()
    ? characters.filter(
        (c) =>
          c.name.toLowerCase().includes(charQuery.trim().toLowerCase()) ||
          c.note.toLowerCase().includes(charQuery.trim().toLowerCase()),
      )
    : characters

  const tabs: { id: DrawerTab; label: string; icon: typeof BookOpen }[] = [
    { id: 'chapters', label: 'Contents', icon: BookOpen },
    { id: 'characters', label: `Characters (${characters.length})`, icon: Users },
    { id: 'recap', label: 'Guide', icon: Compass },
  ]

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      className="fixed inset-y-0 left-0 m-0 h-[100svh] max-h-none w-[min(24rem,90vw)] rounded-none border-r border-line shadow-2xl"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
          <div className="min-w-0">
            <h1 id={titleId} className="font-editorial truncate text-lg font-medium">
              {book.title}
            </h1>
            <p className="text-xs text-muted">
              {doneSet.size} of {book.chapters.length} completed
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close contents drawer"
            className="rounded-lg p-2.5 text-muted transition-colors hover:bg-raised hover:text-ink"
          >
            <X size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        <div role="tablist" aria-label="Book guide" className="grid grid-cols-3 border-b border-line bg-bg">
          {tabs.map((t) => {
            const Icon = t.icon
            const selected = tab === t.id
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setTab(t.id)}
                className={`flex items-center justify-center gap-1.5 border-b-2 px-2 py-2.5 text-xs font-medium transition-colors ${
                  selected
                    ? 'border-accent bg-card text-accent'
                    : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                <Icon size={14} strokeWidth={1.5} className="max-sm:hidden" aria-hidden="true" />
                <span className="truncate">{t.label}</span>
              </button>
            )
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {tab === 'chapters' && (
            <ol className="space-y-1">
              {book.chapters.map((c, idx) => {
                const current = idx === chapterIndex
                const isDone = doneSet.has(idx)
                const isGuided = Boolean(book.guidedChapters && idx < book.guidedChapters)
                return (
                  <li key={c.file}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectChapter(idx)
                        onClose()
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${
                        current ? 'bg-raised font-medium text-ink' : 'text-ink/85 hover:bg-bg'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate">
                          <span className="mr-1.5 text-xs tabular-nums text-muted">{idx + 1}.</span>
                          {c.title}
                        </p>
                        {isGuided && (
                          <span className="inline-block whitespace-nowrap text-[11px] text-accent">
                            Guided, Modern English
                          </span>
                        )}
                      </div>
                      {isDone && (
                        <Check
                          size={15}
                          strokeWidth={1.5}
                          className="shrink-0 text-accent"
                          aria-label="Completed"
                        />
                      )}
                    </button>
                  </li>
                )
              })}
            </ol>
          )}

          {tab === 'characters' && (
            <div className="space-y-3">
              {characters.length > 5 && (
                <div className="relative">
                  <Search
                    size={14}
                    strokeWidth={1.5}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={charQuery}
                    onChange={(e) => setCharQuery(e.target.value)}
                    placeholder="Find a character"
                    aria-label="Find a character"
                    className="w-full rounded-lg border border-line bg-bg py-1.5 pl-8 pr-3 text-xs"
                  />
                </div>
              )}

              {filteredChars.length === 0 ? (
                <p className="p-3 text-xs leading-relaxed text-muted">
                  No character mentions detected in this section.
                </p>
              ) : (
                <ul className="space-y-2">
                  {filteredChars.map((c) => (
                    <li key={c.name} className="rounded-xl border border-line bg-bg p-3 text-xs">
                      <p className="font-semibold text-ink">{c.name}</p>
                      <p className="mt-1 leading-relaxed text-muted">{c.note}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {tab === 'recap' && (
            <div className="space-y-4 p-1 text-sm">
              {chapter?.recap ? (
                <div className="rounded-xl border border-line bg-bg p-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-accent">{chapter.title} · Recap</p>
                    {analysis?.difficulty && (
                      <span className="rounded-md border border-line bg-card px-2 py-0.5 text-[11px] capitalize text-muted">
                        {analysis.difficulty}
                      </span>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-ink">{chapter.recap}</p>
                </div>
              ) : (
                analysis && (
                  <div className="rounded-xl border border-line bg-bg p-4 text-xs text-muted">
                    <p className="font-semibold text-ink">Reading profile</p>
                    <p className="mt-1">
                      {analysis.wordCount.toLocaleString()} words, avg{' '}
                      {analysis.avgSentenceWords} words per sentence (
                      <span className="capitalize">{analysis.difficulty}</span> level).
                    </p>
                  </div>
                )
              )}

              {keyWords.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold text-ink">Key words in this chapter</p>
                  <ul className="space-y-2">
                    {keyWords.map((kw) => (
                      <li key={kw.word}>
                        <button
                          type="button"
                          onClick={() => {
                            onClose()
                            onSelectWord(kw.word)
                          }}
                          className="w-full rounded-xl border border-line bg-bg p-3 text-left text-xs transition-colors hover:border-accent"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-semibold text-ink">{kw.word}</span>
                            {kw.partOfSpeech && (
                              <span className="italic text-muted">{kw.partOfSpeech}</span>
                            )}
                          </div>
                          <p className="mt-1 line-clamp-2 text-muted">{kw.meaning}</p>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </ModalDialog>
  )
}
