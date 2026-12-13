import { describe, expect, it } from 'vitest'
import { row } from './chatFakes'
import {
  ENTRIES,
  entryOf,
  machineLabel,
  menuable,
  menued,
  menuToggle,
  needing,
  needingText,
  newsText,
  pickable,
  todoText,
} from './menu'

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

describe('todoText', () => {
  it.each([
    [1, '1 to do'],
    [5, '5 to do'],
  ])('reads %i as %s', (count, text) => {
    expect(todoText(count)).toBe(text)
  })
})

describe('newsText', () => {
  it.each([
    [1, '1 bot with new messages'],
    [3, '3 bots with new messages'],
  ])('reads %i as %s', (count, text) => {
    expect(newsText(count)).toBe(text)
  })
})

describe('menuable', () => {
  it.each([
    ['on the board', false, 'home', true],
    ['over a chat in one pane', false, 'agent', false],
    ['with no machine at all', false, 'no-machines', false],
    ['in two panes, whatever is open', true, 'agent', true],
    ['on the recap in one pane', false, 'recap', true],
    ['on the TODO list in one pane', false, 'todo', true],
    ['on the bots in one pane', false, 'bots', true],
    ["over a bot's chat in one pane", false, 'bot', false],
    ['over the usage in one pane', false, 'usage', false],
    ['on the scheduled work in one pane', false, 'scheduled', true],
    ['over a scheduled run in one pane', false, 'scheduled-run', false],
  ] as const)('%s', (_, split, top, shown) => {
    expect(menuable(split, top)).toBe(shown)
  })
})

describe('menued', () => {
  it.each([
    ['home', true],
    ['recap', true],
    ['scheduled', true],
    ['scheduled-run', false],
    ['todo', true],
    ['bots', true],
    ['bot', false],
    ['agent', false],
    ['usage', false],
    ['no-machines', false],
  ] as const)('is %s a screen of the menu: %s', (top, shown) => {
    expect(menued(top)).toBe(shown)
  })
})

describe('pickable', () => {
  it.each([
    ['on the board', false, 'home', true],
    ['on the recap in one pane, whose bar names the machine without a picker', false, 'recap', false],
    ['over a chat in one pane', false, 'agent', false],
    ['in two panes, whatever is open', true, 'recap', true],
    ['on the scheduled work in one pane', false, 'scheduled', false],
  ] as const)('%s', (_, split, top, shown) => {
    expect(pickable(split, top)).toBe(shown)
  })
})

describe('entryOf', () => {
  it.each([
    [null, 'agents'],
    ['agent', 'agents'],
    ['usage', 'agents'],
    ['recap', 'recap'],
    ['scheduled', 'scheduled'],
    ['todo', 'todo'],
    ['bots', 'bots'],
  ] as const)('reads %s over the base as the entry %s', (over, entry) => {
    expect(entryOf(over)).toBe(entry)
  })
})

describe('ENTRIES', () => {
  it('starts with the agents, the board', () => {
    expect(ENTRIES[0]).toEqual({ id: 'agents', label: 'Agents', icon: 'layout-grid' })
  })

  it('lists the bots after the agents, with the robot', () => {
    expect(ENTRIES.map((entry) => entry.id)).toEqual(['agents', 'bots', 'recap', 'scheduled', 'todo'])
    expect(ENTRIES[1]).toEqual({ id: 'bots', label: 'Bots', icon: 'bot' })
  })

  it('lists the recap after the bots, with its icon', () => {
    expect(ENTRIES[2]).toEqual({ id: 'recap', label: 'Recap', icon: 'recap' })
  })

  it('goes on with the scheduled work and its clock', () => {
    expect(ENTRIES[3]).toEqual({ id: 'scheduled', label: 'Scheduled', icon: 'clock' })
  })

  it('ends with the TODO list and its icon', () => {
    expect(ENTRIES[4]).toEqual({ id: 'todo', label: 'TODO', icon: 'list-todo' })
  })
})

describe('menuToggle', () => {
  it.each([
    ['nothing where the screen has no menu', false, true, null, 'none'],
    ['nothing while the picker is open', true, true, 'picker', 'none'],
    ['nothing while the picker is open on a narrow window', true, false, 'picker', 'none'],
    ['a fold where the sidebar fits', true, true, null, 'fold'],
    ['a fold where the sidebar fits, even with the drawer open', true, true, 'menu', 'fold'],
    ['a shut while the drawer is open', true, false, 'menu', 'shut'],
    ['an open with nothing open', true, false, null, 'open'],
  ] as const)('gives %s', (_, steered, foldable, cover, toggle) => {
    expect(menuToggle(steered, foldable, cover)).toBe(toggle)
  })
})

describe('machineLabel', () => {
  it.each([
    ['a machine', 'Studio', false, 'Connected · via 192.168.1.20:7000', 'Studio, Connected · via 192.168.1.20:7000'],
    ['the demo', 'Demo machine', true, 'Connected', 'Demo machine, Demo, Connected'],
    ['a machine with no state', 'Machines', false, '', 'Machines'],
  ])('names %s with its state', (_, title, demo, state, label) => {
    expect(machineLabel(title, demo, state)).toBe(label)
  })
})
