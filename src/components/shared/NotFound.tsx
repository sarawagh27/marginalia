/** Shown for an address that isn't a page or a book. Plain links, so leaving always starts clean. */
export default function NotFound() {
  const link =
    'inline-flex min-h-11 items-center rounded-xl px-5 transition-[opacity,border-color]'
  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-svh max-w-md flex-col items-center justify-center gap-4 p-6 text-center text-ink"
    >
      <title>Page not found — Marginalia</title>
      <meta name="robots" content="noindex" />
      <h1 className="font-editorial text-3xl font-medium">We couldn’t find that page</h1>
      <p className="text-sm leading-relaxed text-muted">
        The link may be mistyped, or it may point to a book that was imported on another device.
      </p>
      <div className="flex flex-wrap justify-center gap-2.5 text-sm font-medium">
        <a href={`${import.meta.env.BASE_URL}library`} className={`${link} bg-accent text-bg hover:opacity-90`}>
          Go to the library
        </a>
        <a
          href={import.meta.env.BASE_URL}
          className={`${link} border border-line bg-card hover:border-accent`}
        >
          See the bookshelf
        </a>
      </div>
    </main>
  )
}
