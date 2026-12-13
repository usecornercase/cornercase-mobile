import { describe, expect, it } from 'vitest'
import {
  CLOCK_EMPTY,
  DATE_EMPTY,
  TIME_PAST,
  buttonWords,
  chips,
  chosen,
  hint,
  span,
  whenError,
  whenOf,
  type Kind,
  type Moment,
  type Picked,
} from './startLater'
import { CODEX, PERSONAL, account, limit } from './usageFakes'

const local = (day: number, hour: number, minute = 0, second = 0) =>
  new Date(2026, 11, day, hour, minute, second).getTime()

const NOW = local(13, 14, 40)
const MINUTE = 60_000

const picked = (moment: Moment, more: Partial<Picked> = {}): Picked => ({
  moment,
  repeat: false,
  at: '',
  clock: '',
  ...more,
})

const resetIn = (minutes: number, more = {}) =>
  account({ limits: [limit('session (5h)', 34, new Date(NOW + minutes * MINUTE).toISOString())], ...more })

const labels = (kind: Kind, repeat: boolean, now = NOW) => chips(kind, repeat, now).map((chip) => chip.label)

const usable = (kind: Kind, repeat: boolean) =>
  chips(kind, repeat, NOW)
    .filter((chip) => chip.usable)
    .map((chip) => chip.id)

describe('span', () => {
  it.each([
    [40, '40 min'],
    [120, '2 h'],
    [130, '2 h 10 min'],
    [27 * 60, '1 d 3 h'],
    [24 * 60 + 59, '1 d'],
    [2 * 24 * 60, '2 d'],
    [1, '1 min'],
  ])('reads %i minutes as %s', (minutes, said) => {
    expect(span(minutes)).toBe(said)
  })
})

describe('the chips', () => {
  it('offer five moments in order, all usable for an agent', () => {
    expect(labels('agent', false)).toEqual([
      'In 2 h',
      'Tonight 22:00',
      'When Claude resets',
      'When a machine is free',
      'Pick a time…',
    ])
    expect(usable('agent', false)).toEqual(['in-2h', 'tonight', 'reset', 'free', 'pick'])
    expect(usable('issue', false)).toEqual(['in-2h', 'tonight', 'reset', 'free', 'pick'])
  })

  it('say tomorrow once the phone is at or past 22:00', () => {
    expect(labels('agent', false, local(13, 21, 59))[1]).toBe('Tonight 22:00')
    expect(labels('agent', false, local(13, 22))[1]).toBe('Tomorrow 22:00')
    expect(labels('agent', false, local(13, 23, 30))[1]).toBe('Tomorrow 22:00')
  })

  it('turn into repeats and rest the two waits with Repeat', () => {
    expect(labels('agent', true)).toEqual([
      'Every 2 h',
      'Every day 22:00',
      'When Claude resets',
      'When a machine is free',
      'Pick a time…',
    ])
    expect(usable('agent', true)).toEqual(['in-2h', 'tonight', 'pick'])
  })

  it('leave a flow only the free machine', () => {
    expect(usable('flow', false)).toEqual(['free'])
    expect(usable('flow', true)).toEqual([])
  })
})

describe('the chosen chip', () => {
  it('stays while it can apply', () => {
    expect(chosen(chips('agent', false, NOW), 'reset')).toBe('reset')
  })

  it('falls to the first usable one when it cannot', () => {
    expect(chosen(chips('flow', false, NOW), 'in-2h')).toBe('free')
    expect(chosen(chips('agent', true, NOW), 'free')).toBe('in-2h')
  })

  it('is none when no chip can apply', () => {
    expect(chosen(chips('flow', true, NOW), 'free')).toBeNull()
  })
})

describe('the time sent', () => {
  it.each([
    [picked('in-2h'), { kind: 'at', at: 'in 2h' }],
    [picked('reset'), { kind: 'at', at: 'claude reset' }],
    [picked('free'), { kind: 'free' }],
    [picked('in-2h', { repeat: true }), { kind: 'every', every: '2h' }],
    [picked('tonight', { repeat: true }), { kind: 'every', every: 'day 22:00' }],
    [picked('pick', { repeat: true, clock: '09:00' }), { kind: 'every', every: 'day 09:00' }],
    [picked('pick', { repeat: true, clock: '07:30:00' }), { kind: 'every', every: 'day 07:30' }],
  ])('for %o is %o', (chip, when) => {
    expect(whenOf(chip, NOW)).toEqual(when)
  })

  it('counts the minutes to 22:00 on the phone', () => {
    expect(whenOf(picked('tonight'), NOW)).toEqual({ kind: 'at', at: 'in 440m' })
    expect(whenOf(picked('tonight'), local(13, 22, 30))).toEqual({ kind: 'at', at: 'in 1410m' })
  })

  it('rounds the minutes up', () => {
    expect(whenOf(picked('tonight'), local(13, 21, 58, 30))).toEqual({ kind: 'at', at: 'in 2m' })
    expect(whenOf(picked('pick', { at: '2026-12-13T14:41' }), local(13, 14, 40, 30))).toEqual({
      kind: 'at',
      at: 'in 1m',
    })
  })

  it('sends a picked time as the minutes to it', () => {
    expect(whenOf(picked('pick', { at: '2026-12-15T09:00' }), NOW)).toEqual({ kind: 'at', at: 'in 2540m' })
  })

  it.each([
    picked('pick'),
    picked('pick', { at: 'soon' }),
    picked('pick', { at: '2026-12-13T14:40' }),
    picked('pick', { at: '2026-12-12T09:00' }),
    picked('pick', { repeat: true }),
    picked('pick', { repeat: true, clock: '9' }),
    picked('reset', { repeat: true }),
    picked('free', { repeat: true }),
  ])('is none for %o', (chip) => {
    expect(whenOf(chip, NOW)).toBeNull()
  })
})

describe('the time error', () => {
  it.each([
    [picked('pick'), DATE_EMPTY],
    [picked('pick', { at: 'soon' }), DATE_EMPTY],
    [picked('pick', { at: '2026-12-12T09:00' }), TIME_PAST],
    [picked('pick', { at: '2026-12-13T14:40' }), TIME_PAST],
    [picked('pick', { repeat: true }), CLOCK_EMPTY],
    [picked('pick', { repeat: true, at: '2026-12-15T09:00' }), CLOCK_EMPTY],
  ])('for %o is %s', (chip, error) => {
    expect(whenError(chip, NOW)).toBe(error)
  })

  it.each([
    picked('pick', { at: '2026-12-15T09:00' }),
    picked('pick', { repeat: true, clock: '09:00' }),
    picked('in-2h'),
    picked('tonight'),
    picked('reset'),
    picked('free'),
    picked('reset', { repeat: true }),
  ])('is none for %o', (chip) => {
    expect(whenError(chip, NOW)).toBeNull()
  })
})

describe('the hint', () => {
  it.each([
    [picked('in-2h'), 'Starts at 16:40.'],
    [picked('tonight'), 'Starts in 7 h 20 min.'],
    [picked('free'), 'Starts when a machine has the memory it needs, in its turn.'],
    [picked('pick'), 'Choose a date and a time.'],
    [picked('pick', { at: '2026-12-14T17:40' }), 'Starts in 1 d 3 h.'],
    [picked('pick', { at: '2026-12-12T09:00' }), 'That time has passed.'],
    [picked('pick', { at: 'soon' }), 'Choose a date and a time.'],
    [picked('in-2h', { repeat: true }), 'Every 2 hours, first at 16:40.'],
    [picked('tonight', { repeat: true }), "Every day at 22:00, on the machine's clock."],
    [picked('pick', { repeat: true }), 'Choose a time.'],
    [picked('pick', { repeat: true, clock: '09:00' }), "Every day at 09:00, on the machine's clock."],
  ])('for %o says %s', (chip, said) => {
    expect(hint(chip, 'agent', [], NOW)).toBe(said)
  })

  it('says tomorrow past midnight', () => {
    expect(hint(picked('in-2h'), 'agent', [], local(13, 22, 40))).toBe('Starts tomorrow at 00:40.')
    expect(hint(picked('in-2h', { repeat: true }), 'agent', [], local(13, 22, 40))).toBe(
      'Every 2 hours, first tomorrow at 00:40.',
    )
  })

  it('counts to the night from late in the evening', () => {
    expect(hint(picked('tonight'), 'agent', [], local(13, 21, 20))).toBe('Starts in 40 min.')
  })

  it("tells a flow it cannot be timed", () => {
    expect(hint(picked('free'), 'flow', [], NOW)).toBe(
      'Starts when a machine has the memory it needs, in its turn. A flow cannot be scheduled for a time.',
    )
  })

  it("gives Claude's own login's reset", () => {
    expect(hint(picked('reset'), 'agent', [CODEX, resetIn(130)], NOW)).toBe(
      "Claude's 5 h window resets in 2 h 10 min.",
    )
  })

  it.each([
    ['without usage', []],
    ['with an added account only', [PERSONAL, resetIn(130, { account: 'work' })]],
    ['with a reset in the past', [resetIn(-5)]],
    ['without a reset time', [account({ limits: [limit('session (5h)', 34)] })]],
    ['with only a weekly window', [account({ limits: [limit('week', 34, new Date(NOW + MINUTE).toISOString())] })]],
  ])('waits for the reset %s', (_, usage) => {
    expect(hint(picked('reset'), 'issue', usage, NOW)).toBe("Starts when Claude's 5 h window resets.")
  })
})

describe('the button', () => {
  it.each([
    [false, false, 'Start'],
    [false, true, 'Starting…'],
    [true, false, 'Schedule'],
    [true, true, 'Scheduling…'],
  ])('later %s, sending %s, says %s', (later, sending, said) => {
    expect(buttonWords(later, sending)).toBe(said)
  })
})
