import { Bookmark, Check, Users, Volume2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Character } from '../../types'
import { fetchOnlineDetails, type Lookup } from '../../lib/language/dictionary'
import { isSpeechSupported, speakSingleWord } from '../../lib/audio/speech'

export interface WordDefinitionProps {
  word: string
  sentence?: string
  loading: boolean
  result: Lookup | null
  characterMatch?: Character | null
  saved: boolean
  titleId?: string
  compact?: boolean
  onToggleSave: () => void
  onClose: () => void
}

interface ExtraState {
  word: string
  details: Omit<Lookup, 'source'> | null
}

export default function WordDefinitionContent({
  word,
  sentence,
  loading,
  result,
  characterMatch,
  saved,
  titleId,
  compact = false,
  onToggleSave,
  onClose,
}: WordDefinitionProps) {
  const [extraState, setExtraState] = useState<ExtraState | null>(null)
  const [manualLoadingWord, setManualLoadingWord] = useState<string | null>(null)

  const targetWord = result?.word ?? ''
  const shouldAutoEnrich =
    Boolean(word) &&
    !loading &&
    Boolean(result && result.source !== 'glossary' && result.meaning.endsWith('…'))

  // Auto-enrich truncated WordNet entries when online so definitions are complete
  useEffect(() => {
    if (!shouldAutoEnrich || !targetWord) return
    if (extraState?.word === targetWord) return

    let cancelled = false
    void fetchOnlineDetails(targetWord).then((details) => {
      if (!cancelled) setExtraState({ word: targetWord, details })
    })
    return () => {
      cancelled = true
    }
  }, [shouldAutoEnrich, targetWord, extraState?.word])

  const extra = extraState?.word === targetWord ? extraState.details : null
  const loadingExtra =
    (shouldAutoEnrich && extraState?.word !== targetWord) || manualLoadingWord === targetWord

  const loadMore = () => {
    if (!result || loadingExtra) return
    setManualLoadingWord(result.word)
    void fetchOnlineDetails(result.word).then((details) => {
      setExtraState({ word: result.word, details })
      setManualLoadingWord((prev) => (prev === result.word ? null : prev))
    })
  }

  const displayPhonetic = extra?.phonetic ?? result?.phonetic
  const displaySenses = extra?.senses ?? result?.senses

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-2">
              <h2
                id={titleId}
                className={`font-editorial font-medium text-ink ${
                  compact ? 'text-xl' : 'text-2xl'
                }`}
              >
                {word}
              </h2>
              {displayPhonetic && <span className="text-xs text-muted">{displayPhonetic}</span>}
            </div>
            {(extra?.partOfSpeech || result?.partOfSpeech) && (
              <p className="text-xs italic text-muted">
                {extra?.partOfSpeech ?? result?.partOfSpeech}
              </p>
            )}
          </div>
          {isSpeechSupported() && (
            <button
              type="button"
              onClick={() => speakSingleWord(word)}
              aria-label={`Pronounce ${word}`}
              className="shrink-0 rounded-lg border border-line bg-bg p-1.5 text-muted transition-colors hover:bg-raised hover:text-ink"
            >
              <Volume2 size={14} strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="shrink-0 rounded-lg p-1 text-muted transition-colors hover:bg-raised hover:text-ink"
        >
          <X size={compact ? 16 : 18} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>

      <div className="mt-2.5 text-sm leading-relaxed">
        {characterMatch && (
          <div className="mb-3 rounded-xl border border-accent/25 bg-bg p-3 text-xs">
            <p className="inline-flex items-center gap-1.5 font-medium text-accent">
              <Users size={13} strokeWidth={1.6} aria-hidden="true" />
              {characterMatch.name}
            </p>
            <p className="mt-1 leading-relaxed text-ink">{characterMatch.note}</p>
          </div>
        )}

        {loading && <p className="text-muted">Looking up…</p>}

        {!loading && result && (
          <>
            <p className={`${compact ? 'text-sm' : 'text-base'} text-ink`}>
              {result.source === 'glossary' || !extra ? result.meaning : extra.meaning}
            </p>

            {displaySenses && displaySenses.length > 1 && (
              <ul className="mt-2.5 space-y-1.5 border-t border-line pt-2 text-xs text-muted">
                {displaySenses.slice(result.source === 'glossary' ? 0 : 1).map((s, idx) => (
                  <li key={idx}>
                    {s.partOfSpeech && (
                      <span className="mr-1.5 font-medium italic text-ink">{s.partOfSpeech}</span>
                    )}
                    {s.definition}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {!loading && !result && !characterMatch && (
          <p className="text-muted">
            No definition found. You may be offline, or this word isn&apos;t in the dictionary.
          </p>
        )}
      </div>

      {sentence && !compact && !loading && result && (
        <p className="reading mt-3 rounded-xl bg-bg px-3 py-2 text-xs italic text-muted">
          “{sentence}”
        </p>
      )}

      {!loading && result && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-line pt-2.5">
          <div className="space-y-0.5">
            <p className="text-[11px] text-muted">
              {result.source === 'glossary'
                ? 'Meaning in this passage'
                : 'General dictionary meaning (may differ in context)'}
            </p>
            {extraState?.word !== targetWord && !loadingExtra && (
              <button
                type="button"
                onClick={loadMore}
                className="text-[11px] font-medium text-accent hover:underline"
              >
                More senses (online)
              </button>
            )}
            {loadingExtra && <span className="text-[11px] text-muted">Loading senses…</span>}
          </div>

          <button
            type="button"
            onClick={onToggleSave}
            aria-pressed={saved}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
              saved
                ? 'border border-line bg-bg text-ink hover:bg-raised'
                : 'bg-accent text-bg hover:opacity-90'
            }`}
          >
            {saved ? (
              <>
                <Check size={13} strokeWidth={1.5} aria-hidden="true" />
                Saved
              </>
            ) : (
              <>
                <Bookmark size={13} strokeWidth={1.5} aria-hidden="true" />
                Save word
              </>
            )}
          </button>
        </div>
      )}
    </div>
  )
}
