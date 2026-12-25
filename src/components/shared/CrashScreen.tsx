import { Component, type ReactNode } from 'react'

/** Shown instead of a blank page when something breaks while drawing the app. */
export default class CrashScreen extends Component<{ children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false }

  static getDerivedStateFromError() {
    return { crashed: true }
  }

  render() {
    if (!this.state.crashed) return this.props.children
    return (
      <main
        role="alert"
        className="mx-auto flex min-h-svh max-w-md flex-col items-center justify-center gap-4 p-6 text-center text-ink"
      >
        <h1 className="font-editorial text-3xl font-medium">Something went wrong</h1>
        <p className="text-sm leading-relaxed text-muted">
          Reloading usually fixes it. Everything already saved on this device is still here.
        </p>
        <div className="flex flex-wrap justify-center gap-2.5 text-sm font-medium">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex min-h-11 items-center rounded-xl bg-accent px-5 text-bg transition-opacity hover:opacity-90"
          >
            Reload
          </button>
          {/* A full page load, for when the current page is the one that breaks */}
          <a
            href={`${import.meta.env.BASE_URL}library`}
            className="inline-flex min-h-11 items-center rounded-xl border border-line bg-card px-5 text-ink transition-colors hover:border-accent"
          >
            Go to the library
          </a>
        </div>
        <a
          href="https://github.com/sarawagh27/marginalia/issues"
          className="text-xs text-muted underline hover:text-ink"
        >
          Still broken? Report it on GitHub
        </a>
      </main>
    )
  }
}
