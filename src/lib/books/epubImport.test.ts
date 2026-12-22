// @vitest-environment jsdom
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { extractEpub } from './epubImport'

function buildSampleEpub(): Uint8Array {
  return zipSync({
    'mimetype': strToU8('application/epub+zip'),
    'META-INF/container.xml': strToU8(
      '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    ),
    'OEBPS/content.opf': strToU8(
      `<?xml version="1.0" encoding="utf-8"?>
      <package xmlns="http://www.idpf.org/2007/opf" version="3.0">
        <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
          <dc:title>Letters from a Room</dc:title>
          <dc:creator>Clara Vance</dc:creator>
        </metadata>
        <manifest>
          <item id="c1" href="text/ch1.xhtml" media-type="application/xhtml+xml"/>
          <item id="c2" href="text/ch2.xhtml" media-type="application/xhtml+xml"/>
        </manifest>
        <spine>
          <itemref idref="c1"/>
          <itemref idref="c2"/>
        </spine>
      </package>`,
    ),
    'OEBPS/text/ch1.xhtml': strToU8(
      `<html><body><h1>First Letter</h1><p>The lamp burned steadily beside the window.</p><p>Rain tapped against the shutters until midnight.</p></body></html>`,
    ),
    'OEBPS/text/ch2.xhtml': strToU8(
      `<html><body><h1>Second Letter</h1><p>Morning arrived with clear frost on the cobblestones.</p></body></html>`,
    ),
  })
}

describe('extractEpub', () => {
  it('extracts title, author, and ordered spine chapters', async () => {
    const epub = await extractEpub(buildSampleEpub())
    expect(epub.title).toBe('Letters from a Room')
    expect(epub.author).toBe('Clara Vance')
    expect(epub.chapters).toHaveLength(2)
    expect(epub.chapters[0].title).toBe('First Letter')
    expect(epub.chapters[0].paragraphs).toHaveLength(2)
    expect(epub.chapters[1].title).toBe('Second Letter')
  })

  it('rejects non-archive files cleanly', async () => {
    await expect(extractEpub(strToU8('not an epub'))).rejects.toThrow('valid EPUB archive')
  })

  it('rejects oversized EPUB buffers before decompressing', async () => {
    const oversized = new Uint8Array(50_000_001)
    await expect(extractEpub(oversized)).rejects.toThrow('50 MB import limit')
  })
})
