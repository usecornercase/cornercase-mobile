import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import { faceOf } from '../face'
import Face from './Face.svelte'
import faceSource from './Face.svelte?raw'

const flat = (text: string) => text.replace(/\s+/g, ' ')

const drawn = (props: { id: string; size?: number; working?: boolean }) => render(Face, { props }).body

describe('Face', () => {
  it('fills the blob with a gradient from its lit colour to its body, hidden from VoiceOver', () => {
    const { lit, body } = faceOf('reviewer')
    const shown = drawn({ id: 'reviewer' })
    expect(shown).toMatch(/<span class="face svelte-[\w-]+" aria-hidden="true" style="--size: 44px;">/)
    expect(shown).toContain(`style="background: linear-gradient(160deg, ${lit}, ${body});"`)
  })

  it('takes the size it is given', () => {
    expect(drawn({ id: 'standup', size: 32 })).toContain('style="--size: 32px;"')
  })

  it('rounds each corner of the blob by its own share of the size', () => {
    expect(flat(faceSource)).toContain(
      'border-radius: calc(var(--size) * 0.5) calc(var(--size) * 0.46) calc(var(--size) * 0.5) calc(var(--size) * 0.42);',
    )
  })

  it('draws two dark rounded eyes, placed by shares of the size', () => {
    const source = flat(faceSource)
    expect(drawn({ id: 'reviewer' }).match(/<span class="eye (left|right) svelte-[\w-]+"><\/span>/g)).toHaveLength(2)
    expect(source).toContain(
      '.eye { position: absolute; top: calc(var(--size) * 0.34); width: calc(var(--size) * 0.12); height: calc(var(--size) * 0.22); border-radius: 999px; background: rgb(18 18 23 / 0.86); }',
    )
    expect(source).toContain('.left { left: calc(var(--size) * 0.3); } .right { left: calc(var(--size) * 0.58); }')
  })

  it('marks a working bot with the working dot on a disc at its bottom right, 16 px on 44', () => {
    const shown = drawn({ id: 'reviewer', working: true })
    expect(shown).toMatch(/<span class="mark svelte-[\w-]+">(?:<!--[^>]*-->)*<svg class="dot[^"]*" role="img" aria-label="Working" width="16" height="16"/)
    expect(flat(faceSource)).toContain('.mark { position: absolute; right: -2px; bottom: -2px; display: flex; padding: 1px; border-radius: 50%; background: var(--glass); }')
    expect(drawn({ id: 'reviewer' })).not.toContain('class="mark')
  })

  it('scales the mark with the face', () => {
    expect(drawn({ id: 'reviewer', size: 32, working: true })).toContain('width="12" height="12"')
  })
})
