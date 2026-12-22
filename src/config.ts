/**
 * Where "Report a problem" links go. Use a Google Form or a GitHub "new issue" URL.
 * "{ref}" is replaced with the book / chapter / paragraph being reported, e.g.
 *   https://github.com/YOU/classics-reader/issues/new?title={ref}
 * Leave empty to hide the report link.
 */
export const FEEDBACK_URL: string = ''

export function reportUrl(ref: string): string | null {
  if (!FEEDBACK_URL) return null
  return FEEDBACK_URL.replace('{ref}', encodeURIComponent(ref))
}
