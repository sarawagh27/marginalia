import { useId, useState } from 'react'
import ModalDialog from './ModalDialog'

interface Props {
  /** Account signing in; null for a guest pass */
  email: string | null
  onRemove: () => void
  onCancel: () => Promise<void>
}

/** Asked when someone signs in on a browser that still holds a different account's data. */
export default function AccountSwitchDialog({ email, onRemove, onCancel }: Props) {
  const titleId = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cancel = async () => {
    setBusy(true)
    setError(null)
    try {
      await onCancel()
    } catch {
      setError('Could not cancel the sign-in. Please try again.')
      setBusy(false)
    }
  }

  return (
    <ModalDialog
      open
      lightDismiss={false}
      onClose={() => void cancel()}
      labelledBy={titleId}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl shadow-xl"
    >
      <div className="space-y-4 p-6 text-sm">
        <h1 id={titleId} className="font-editorial text-xl font-medium">
          This browser has another account’s data
        </h1>
        <p className="leading-relaxed text-muted">
          To keep the two apart, remove that data from this browser before continuing as{' '}
          {email ?? 'a guest'}. Anything already synced stays in the other account, but changes that
          haven’t synced will be lost.
        </p>
        {error && (
          <p role="alert" className="text-xs text-accent">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2.5 border-t border-line pt-4 text-xs font-medium">
          <button
            type="button"
            disabled={busy}
            onClick={onRemove}
            className="rounded-xl border border-line bg-bg px-4 py-2 text-ink transition-colors hover:bg-raised disabled:opacity-50"
          >
            Remove and continue
          </button>
          <button
            type="button"
            autoFocus
            disabled={busy}
            onClick={() => void cancel()}
            className="rounded-xl bg-accent px-4 py-2 text-bg transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            Cancel sign-in
          </button>
        </div>
      </div>
    </ModalDialog>
  )
}
