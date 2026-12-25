import { expect, it } from 'vitest'
import { assertImportSize } from './importLimits'

it.each([
  ['EPUB', 50],
  ['PDF', 50],
  ['text', 10],
  ['backup', 25],
] as const)('accepts a %s file at %i MB and refuses one byte more', (kind, mb) => {
  expect(() => assertImportSize({ size: mb * 1_000_000 }, kind)).not.toThrow()
  expect(() => assertImportSize({ size: mb * 1_000_000 + 1 }, kind)).toThrow(`${mb} MB`)
})
