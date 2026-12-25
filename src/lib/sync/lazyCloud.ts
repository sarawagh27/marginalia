/**
 * Same functions as cloudSync, but Firebase is only downloaded when one is first called,
 * so opening the site doesn't wait for it.
 */
type Cloud = typeof import('./cloudSync')

const later =
  <A extends unknown[], R>(pick: (cloud: Cloud) => (...args: A) => Promise<R>) =>
  async (...args: A): Promise<R> =>
    pick(await import('./cloudSync'))(...args)

export const fetchAllCustomChaptersCloud = later((c) => c.fetchAllCustomChaptersCloud)
export const fetchCustomChapterCloud = later((c) => c.fetchCustomChapterCloud)
export const pushActivityCloud = later((c) => c.pushActivityCloud)
export const pushBookmarkCloud = later((c) => c.pushBookmarkCloud)
export const pushCustomBookCloud = later((c) => c.pushCustomBookCloud)
export const pushHighlightCloud = later((c) => c.pushHighlightCloud)
export const pushProgressCloud = later((c) => c.pushProgressCloud)
export const pushSettingsCloud = later((c) => c.pushSettingsCloud)
export const pushShareCloud = later((c) => c.pushShareCloud)
export const pushVocabEntryCloud = later((c) => c.pushVocabEntryCloud)
export const removeBookmarkCloud = later((c) => c.removeBookmarkCloud)
export const removeCustomBookCloud = later((c) => c.removeCustomBookCloud)
export const removeHighlightCloud = later((c) => c.removeHighlightCloud)
export const removeShareCloud = later((c) => c.removeShareCloud)
export const removeVocabEntryCloud = later((c) => c.removeVocabEntryCloud)
