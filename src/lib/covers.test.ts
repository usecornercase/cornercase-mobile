import { describe, expect, it } from 'vitest'
import { Covers } from './covers.svelte'

const anchor = {} as HTMLElement

describe('Covers', () => {
  it('starts with nothing shown', () => {
    const covers = new Covers()
    expect([covers.shown, covers.anchor]).toEqual([null, null])
  })

  it('shows the menu', () => {
    const covers = new Covers()
    covers.menu()
    expect(covers.shown).toBe('menu')
  })

  it('replaces the menu with the picker, keeping what opened it', () => {
    const covers = new Covers()
    covers.menu()
    covers.picker(anchor)
    expect([covers.shown, covers.anchor]).toEqual(['picker', anchor])
  })

  it('opens the picker with no anchor, centred, from the menu or the board', () => {
    const covers = new Covers()
    covers.picker(anchor)
    covers.picker()
    expect([covers.shown, covers.anchor]).toEqual(['picker', null])
  })

  it('shuts whatever is shown', () => {
    const covers = new Covers()
    covers.picker(anchor)
    covers.shut()
    expect(covers.shown).toBeNull()
  })
})
