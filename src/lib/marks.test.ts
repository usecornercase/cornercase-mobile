import { describe, expect, it } from 'vitest'
import { settled, unsettled } from './marks'

const MARKS = {
  a: { on: true, id: 1, settled: true },
  b: { on: false, id: 2, settled: false },
}

describe('unsettled', () => {
  it('keeps only the marks still on their way', () => {
    expect(unsettled(MARKS)).toEqual({ b: MARKS.b })
  })
})

describe('settled', () => {
  it('settles the mark the answer was for', () => {
    expect(settled(MARKS, 'b', 2, false)).toEqual({ ...MARKS, b: { ...MARKS.b, settled: true } })
  })

  it('drops the mark the answer was for when it failed', () => {
    expect(settled(MARKS, 'b', 2, true)).toEqual({ a: MARKS.a })
  })

  it('leaves a newer mark of the same key alone', () => {
    expect(settled(MARKS, 'b', 1, true)).toBe(MARKS)
    expect(settled(MARKS, 'b', 1, false)).toBe(MARKS)
  })

  it('leaves the marks alone for a key with none', () => {
    expect(settled(MARKS, 'c', 2, false)).toBe(MARKS)
  })
})
