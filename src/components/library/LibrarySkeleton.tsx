/**
 * Calm editorial loading placeholders matching the 2-column Library shelf,
 * paired with a clean retry state if the offline/network catalog fails to load.
 */
export function LibrarySkeleton() {
  return (
    <section
      aria-label="Loading library"
      className="mx-auto max-w-5xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8"
    >
      <div className="mb-6 h-12 rounded-2xl border border-line bg-card p-3">
        <div className="h-3 w-40 rounded-full bg-raised animate-pulse motion-reduce:animate-none" />
      </div>

      <div className="mb-5 space-y-2">
        <div className="h-7 w-40 rounded-lg bg-raised animate-pulse motion-reduce:animate-none" />
        <div className="h-4 w-72 max-w-full rounded-lg bg-raised/70 animate-pulse motion-reduce:animate-none" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
        {[0, 1, 2, 3].map((slot) => (
          <div
            key={slot}
            className="flex flex-col rounded-2xl border border-line bg-card p-4 sm:p-5"
          >
            <div className="flex gap-4">
              <div className="h-36 w-24 shrink-0 rounded-md bg-raised animate-pulse motion-reduce:animate-none" />
              <div className="min-w-0 flex-1 space-y-2.5 pt-1">
                <div className="h-5 w-3/4 rounded-md bg-raised animate-pulse motion-reduce:animate-none" />
                <div className="h-3.5 w-1/2 rounded-md bg-raised/80 animate-pulse motion-reduce:animate-none" />
                <div className="flex gap-1.5 pt-1">
                  <div className="h-5 w-20 rounded-md bg-raised/70 animate-pulse motion-reduce:animate-none" />
                  <div className="h-5 w-20 rounded-md bg-raised/70 animate-pulse motion-reduce:animate-none" />
                </div>
              </div>
            </div>
            <div className="mt-4 space-y-2">
              <div className="h-3.5 w-full rounded bg-raised/70 animate-pulse motion-reduce:animate-none" />
              <div className="h-3.5 w-4/5 rounded bg-raised/70 animate-pulse motion-reduce:animate-none" />
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

/** Text-shaped placeholder for the lazily loaded reader, search, saved and passage pages. */
export function PageSkeleton() {
  return (
    <section aria-label="Loading page" className="mx-auto max-w-2xl px-4 pb-16 pt-10 sm:px-6">
      <div className="h-9 w-56 rounded-lg bg-raised animate-pulse motion-reduce:animate-none" />
      <div className="mt-10 space-y-4">
        {['w-full', 'w-11/12', 'w-full', 'w-4/5', 'w-full', 'w-2/3'].map((width, i) => (
          <div
            key={i}
            className={`h-4 rounded bg-raised/70 animate-pulse motion-reduce:animate-none ${width}`}
          />
        ))}
      </div>
    </section>
  )
}

export function LibraryLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <section className="mx-auto max-w-md px-4 py-16 text-center sm:px-6">
      <div className="rounded-2xl border border-line bg-card p-6">
        <h2 className="font-editorial text-xl font-medium text-ink">
          Unable to open the shelf
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          The book catalog couldn&apos;t be loaded right now. Check your connection and try again.
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex items-center justify-center rounded-xl bg-accent px-4 py-2 text-xs font-medium text-bg transition-opacity hover:opacity-90"
        >
          Try again
        </button>
      </div>
    </section>
  )
}
