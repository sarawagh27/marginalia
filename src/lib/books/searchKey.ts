/** Case- and accent-insensitive form for matching, so "bronte" finds "Brontë". */
export function searchKey(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()
}
