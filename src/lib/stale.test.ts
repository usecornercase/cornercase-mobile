import { describe, expect, it, vi } from 'vitest'
import type { CommandError } from './bindings'
import { isStale, watched } from './stale'

const refused = (code: CommandError['code']) => ({ status: 'error' as const, error: { code, message: 'no' } })

describe('isStale', () => {
  it.each<[string, Parameters<typeof isStale>[0], boolean]>([
    ['a refusal for a stale boot', refused('stale_boot'), true],
    ['any other refusal', refused('failed'), false],
    ['an answer', { status: 'ok' }, false],
  ])('tells %s', (_, answer, stale) => {
    expect(isStale(answer)).toBe(stale)
  })
})

describe('watched', () => {
  it('calls gone once for a stale boot and hands the answer over', async () => {
    const gone = vi.fn()
    const answer = refused('stale_boot')
    expect(await watched(Promise.resolve(answer), gone)).toBe(answer)
    expect(gone).toHaveBeenCalledOnce()
  })

  it('calls nothing for any other answer', async () => {
    const gone = vi.fn()
    await watched(Promise.resolve(refused('dropped')), gone)
    await watched(Promise.resolve({ status: 'ok' as const }), gone)
    expect(gone).not.toHaveBeenCalled()
  })
})
