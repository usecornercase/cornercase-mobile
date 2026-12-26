import { describe, expect, it } from 'vitest'
import { measured, stacks } from './composerRows'

describe('the rows of the composer', () => {
  it('stays in one while the text fits beside the buttons', () => {
    expect(stacks('', 8, 200, null)).toBe(false)
    expect(stacks('go on', 48, 200, null)).toBe(false)
    expect(stacks('just fits', 192, 200, null)).toBe(false)
  })

  it('takes two once the text is about to wrap, a little early for the padding iOS adds inside the field', () => {
    expect(stacks('no longer fits', 193, 200, null)).toBe(true)
    expect(stacks('far too long', 900, 200, 420)).toBe(true)
  })

  it('takes two for a line break, however short its lines', () => {
    expect(stacks('a\nb', 16, 200, null)).toBe(true)
    expect(stacks('a\n', 16, 200, null)).toBe(true)
  })

  it('stays in one until the capsule is measured, unless the text breaks its line', () => {
    expect(stacks('a draft kept from before', 0, 0, null)).toBe(false)
    expect(stacks('a draft\nof two lines', 0, 0, null)).toBe(true)
  })

  it('stays in one where the keyboard leaves no height for a second, as on a phone on its side', () => {
    expect(stacks('a\nb', 900, 200, 299)).toBe(false)
    expect(stacks('a\nb', 900, 200, 300)).toBe(true)
  })

  it('measures no more text than the widest row could hold', () => {
    expect(measured('go on')).toBe('go on')
    expect(measured('x'.repeat(100_000))).toHaveLength(400)
  })
})
