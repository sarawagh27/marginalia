import { useId } from 'react'
import type { Character } from '../../types'
import type { Lookup } from '../../lib/reader/dictionary'
import ModalDialog from '../shared/ModalDialog'
import WordDefinitionContent from './WordDefinitionContent'

interface Props {
  open: boolean
  word: string
  sentence?: string
  loading: boolean
  result: Lookup | null
  characterMatch?: Character | null
  saved: boolean
  onToggleSave: () => void
  onClose: () => void
}

export default function WordSheet({
  open,
  word,
  sentence,
  loading,
  result,
  characterMatch,
  saved,
  onToggleSave,
  onClose,
}: Props) {
  const titleId = useId()

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[82svh] w-full overflow-y-auto rounded-t-2xl shadow-2xl md:inset-auto md:bottom-6 md:right-6 md:w-[26rem] md:rounded-2xl"
    >
      <div className="px-5 pb-6 pt-4">
        {open && (
          <WordDefinitionContent
            word={word}
            sentence={sentence}
            loading={loading}
            result={result}
            characterMatch={characterMatch}
            saved={saved}
            titleId={titleId}
            onToggleSave={onToggleSave}
            onClose={onClose}
          />
        )}
      </div>
    </ModalDialog>
  )
}
