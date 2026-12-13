import { describe, expect, it } from 'vitest'
import { row } from './chatFakes'
import { ENTRIES, entryOf, menuable, needing, needingText, pickable } from './menu'

describe('needing', () => {
  it('counts the agents waiting or failed', () => {
    expect(needing([row(1, 'waiting'), row(2, 'failed'), row(3, 'done'), row(4, 'working'), row(5, 'idle')])).toBe(2)
  })

  it('counts a folded child by its own status, at any depth, and not a parent by its children', () => {
    const parent = { ...row(1, 'working'), rank_status: 'waiting' }
    const child = { ...row(2, 'waiting'), parent: 1, depth: 2 }
    expect(needing([parent, child])).toBe(1)
  })

  it.each([
    ['no agents', []],
    ['the agents not back yet', null],
    ['agents with no status', [row(1, null)]],
  ])('counts none with %s', (_, agents) => {
    expect(needing(agents)).toBe(0)
  })
})

describe('needingText', () => {
  it.each([
    [1, '1 needs you'],
    [2, '2 need you'],
  ])('reads %i as %s', (count, text) => {
    expect(needingText(count)).toBe(text)
  })
})

describe('menuable', () => {
  it.each([
    ['on the board', false, 'home', true],
    ['over a chat in one pane', false, 'agent', false],
    ['with no machine at all', false, 'no-machines', false],
    ['in two panes, whatever is open', true, 'agent', true],
    ['on the scheduled work in one pane', false, 'scheduled', true],
    ['over a scheduled run in one pane', false, 'scheduled-run', false],
  ] as const)('%s', (_, split, top, shown) => {
    expect(menuable(split, top)).toBe(shown)
  })
})

describe('pickable', () => {
  it.each([
    ['on the board', false, 'home', true],
    ['on the scheduled work in one pane', false, 'scheduled', false],
    ['over a chat in one pane', false, 'agent', false],
    ['in two panes, whatever is open', true, 'scheduled', true],
  ] as const)('%s', (_, split, top, shown) => {
    expect(pickable(split, top)).toBe(shown)
  })
})

describe('entryOf', () => {
  it.each([
    ['home', 'agents'],
    ['scheduled', 'scheduled'],
    ['scheduled-run', 'scheduled'],
    ['agent', 'agents'],
  ] as const)('marks %s as %s', (top, entry) => {
    expect(entryOf(top)).toBe(entry)
  })
})

describe('ENTRIES', () => {
  it('starts with the agents, the board', () => {
    expect(ENTRIES[0]).toEqual({ id: 'agents', label: 'Agents', icon: 'layout-grid' })
  })

  it('goes on with the scheduled work and its clock', () => {
    expect(ENTRIES[1]).toEqual({ id: 'scheduled', label: 'Scheduled', icon: 'clock' })
  })
})
