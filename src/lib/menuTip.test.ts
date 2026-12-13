import { describe, expect, it } from 'vitest'
import { ENTRIES } from './menu'
import { firstMachine, MenuTip, TIP } from './menuTip.svelte'

describe('firstMachine', () => {
  it.each<[string, { demo: boolean }[], boolean]>([
    ['no machine', [], true],
    ['only the demo', [{ demo: true }], true],
    ['a machine of its own', [{ demo: true }, { demo: false }], false],
  ])('says a machine added beside %s is the first', (_, machines, first) => {
    expect(firstMachine(machines)).toBe(first)
  })
})

describe('MenuTip', () => {
  it('shows nothing for a machine that is not the first', () => {
    const tip = new MenuTip()
    tip.offer(false)
    expect(tip.shown).toBe(false)
  })

  it('shows once for the first machine, and never again once dismissed', () => {
    const tip = new MenuTip()
    tip.offer(true)
    expect(tip.shown).toBe(true)
    tip.dismiss()
    tip.offer(true)
    expect(tip.shown).toBe(false)
  })

  it('stays on the board and goes away off it', () => {
    const tip = new MenuTip()
    tip.offer(true)
    tip.see(true)
    expect(tip.shown).toBe(true)
    tip.see(false)
    expect(tip.shown).toBe(false)
  })
})

describe('TIP', () => {
  it('names every entry of the menu but the agents, and the usage', () => {
    const named = ENTRIES.filter((entry) => entry.id !== 'agents').map((entry) => entry.label.toLowerCase())
    expect(named.filter((label) => !TIP.toLowerCase().includes(label))).toEqual([])
    expect(TIP).toContain('usage')
  })
})
