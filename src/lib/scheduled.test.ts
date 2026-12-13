import { describe, expect, it } from 'vitest'
import type { Shown_Serialize as Shown } from './bindings'
import { row } from './chatFakes'
import {
  boardLine,
  failedLine,
  failedText,
  failing,
  nextRun,
  nextText,
  ordinal,
  repeatWords,
  routineLine,
  routineText,
  runFacts,
  runs,
  sections,
  stamp,
  startedLine,
  startedState,
  subject,
  whenOf,
} from './scheduled'
import { NOW, SAMPLE, entry, seconds } from './scheduledFakes'

const ids = (entries: { id: number }[]) => entries.map((one) => one.id)

const failedRun = (id: number, started: number, more = {}) =>
  entry(id, { state: 'failed', routine: 9, started, at: started, ...more })

const ROUTINE = entry(9, { repeat: 'day 03:00' })

describe('failing', () => {
  it('keeps a failed one-off entry and a missed one, newest first', () => {
    const older = entry(1, { state: 'failed', at: seconds(13, 3) })
    const newer = entry(2, { state: 'missed', at: seconds(13, 4) })
    expect(ids(failing([older, newer, entry(3)]))).toEqual([2, 1])
  })

  it('keeps a failed run while it is the latest run of its routine', () => {
    expect(ids(failing([ROUTINE, failedRun(10, seconds(12, 3)), failedRun(11, seconds(13, 3))]))).toEqual([11])
  })

  it('hides a failure once a newer run of the routine went well', () => {
    const ran = entry(12, { state: 'started', routine: 9, started: seconds(13, 6) })
    expect(failing([ROUTINE, failedRun(11, seconds(13, 3)), ran])).toEqual([])
  })

  it('breaks a tie of times by the id', () => {
    const tied = [failedRun(11, seconds(13, 3)), failedRun(12, seconds(13, 3))]
    expect(ids(failing([ROUTINE, ...tied]))).toEqual([12])
  })

  it('takes the time a run started over the time it was due', () => {
    const late = failedRun(11, seconds(13, 8), { at: seconds(13, 1) })
    const early = failedRun(12, seconds(13, 5), { at: seconds(13, 4) })
    expect(ids(failing([ROUTINE, late, early]))).toEqual([11])
  })

  it('never lists a routine itself', () => {
    expect(failing([entry(9, { repeat: 'day 03:00', state: 'failed' })])).toEqual([])
  })
})

describe('sections', () => {
  it('puts each entry of the sample in its section', () => {
    const shown = sections(SAMPLE, NOW)
    expect(ids(shown.failed)).toEqual([31])
    expect(ids(shown.next)).toEqual([32, 34])
    expect(ids(shown.routines)).toEqual([30, 35, 36])
    expect(ids(shown.started)).toEqual([37])
  })

  it('orders the timed entries by time, then the ones that wait for room by their place in line', () => {
    const entries = [
      entry(1, { waits: true, position: 2 }),
      entry(2, { at: seconds(13, 23) }),
      entry(3, { waits: true, position: null }),
      entry(4, { waits: true, position: 1 }),
      entry(5, { at: seconds(13, 21), state: 'starting' }),
    ]
    expect(ids(sections(entries, NOW).next)).toEqual([5, 2, 4, 1, 3])
  })

  it('keeps a starting entry that waited for room among the timed ones', () => {
    const entries = [entry(1, { waits: true, position: 1 }), entry(2, { waits: true, state: 'starting' })]
    expect(ids(sections(entries, NOW).next)).toEqual([2, 1])
  })

  it('orders the routines by their next time, the paused ones last, ties by id', () => {
    const entries = [
      entry(1, { repeat: '2h', paused: true }),
      entry(2, { repeat: '2h', next: seconds(14, 9) }),
      entry(3, { repeat: '2h', next: seconds(13, 15) }),
      entry(4, { repeat: '2h', next: seconds(13, 15) }),
    ]
    expect(ids(sections(entries, NOW).routines)).toEqual([3, 4, 2, 1])
  })

  it.each([
    ['at midnight', seconds(13, 0, 0), true],
    ['a minute before the next day', seconds(13, 23, 59), true],
    ['a minute before today', seconds(12, 23, 59), false],
    ['at the next midnight', seconds(14, 0, 0), false],
  ])('counts a run started %s as started today: %s', (_, started, today) => {
    const ran = entry(1, { state: 'started', started })
    expect(ids(sections([ran], NOW).started)).toEqual(today ? [1] : [])
  })

  it.each(['started', 'kept', 'removed'])('lists a %s run under Started today', (state) => {
    expect(ids(sections([entry(1, { state, started: seconds(13, 9) })], NOW).started)).toEqual([1])
  })

  it('lists the started runs newest first', () => {
    const ran = [entry(1, { state: 'started', started: seconds(13, 9) }), entry(2, { state: 'kept', started: seconds(13, 10) })]
    expect(ids(sections(ran, NOW).started)).toEqual([2, 1])
  })

  it.each(['answered', 'removed', 'failed'])('leaves a %s entry out of Next', (state) => {
    expect(sections([entry(1, { state })], NOW).next).toEqual([])
  })

  it('shows nothing for nothing', () => {
    expect(sections([], NOW)).toEqual({ failed: [], next: [], routines: [], started: [] })
  })
})

describe('runs', () => {
  it('runs a failed one-off entry itself', () => {
    expect(runs(entry(1, { state: 'failed' }), [])).toBe(1)
  })

  it('runs the routine of a failed run', () => {
    expect(runs(failedRun(11, seconds(13, 3)), [ROUTINE])).toBe(9)
  })

  it('cannot run a failed run whose routine is gone', () => {
    expect(runs(failedRun(11, seconds(13, 3)), [])).toBeNull()
  })

  it('cannot run an entry that started', () => {
    expect(runs(entry(1, { state: 'started' }), [])).toBeNull()
  })

  it('runs a missed entry itself', () => {
    expect(runs(entry(1, { state: 'missed' }), [])).toBe(1)
  })
})

describe('whenOf', () => {
  it('takes the start, else the time it was due, in milliseconds', () => {
    expect(whenOf(entry(1, { at: 10, started: 20 }))).toBe(20_000)
    expect(whenOf(entry(1, { at: 10 }))).toBe(10_000)
  })
})

describe('stamp', () => {
  it.each([
    ['today', seconds(13, 22), { day: 'Today', time: '22:00' }],
    ['tomorrow', seconds(14, 9), { day: 'Tomorrow', time: '09:00' }],
    ['yesterday', seconds(12, 3, 5), { day: 'Yesterday', time: '03:05' }],
    ['another day', seconds(15, 7, 30), { day: 'Dec 15', time: '07:30' }],
    ['a day before', seconds(11, 0, 0), { day: 'Dec 11', time: '00:00' }],
  ])('names %s', (_, at, expected) => {
    expect(stamp(at * 1000, NOW)).toEqual(expected)
  })
})

describe('failedLine', () => {
  it('reads the project, the time and the reason', () => {
    expect(failedLine(SAMPLE[1], NOW)).toBe('acme-store · 03:00 · npm ci failed')
  })

  it('says missed for a missed entry and names an earlier day', () => {
    expect(failedLine(entry(1, { state: 'missed', at: seconds(12, 3) }), NOW)).toBe('acme-store · Yesterday 03:00 · missed')
  })

  it('ends at the time without a reason', () => {
    expect(failedLine(entry(1, { state: 'failed', at: seconds(11, 3) }), NOW)).toBe('acme-store · Dec 11 03:00')
  })
})

describe('boardLine', () => {
  it.each([
    ['failed today', entry(1, { state: 'failed', at: seconds(13, 3) }), 'Scheduled · failed at 03:00'],
    ['missed today', entry(1, { state: 'missed', at: seconds(13, 3) }), 'Scheduled · missed at 03:00'],
    ['failed yesterday', entry(1, { state: 'failed', at: seconds(12, 3) }), 'Scheduled · failed Yesterday 03:00'],
  ])('reads an entry %s', (_, failed, line) => {
    expect(boardLine(failed, NOW)).toBe(line)
  })
})

describe('nextText', () => {
  it('reads the day and the time on two lines', () => {
    expect(nextText(SAMPLE[2], NOW)).toEqual(['Today', '22:00'])
  })

  it('reads an entry that waits for room with its place in line', () => {
    expect(nextText(SAMPLE[3], NOW)).toEqual(['When a machine is free · 2nd'])
  })

  it('reads an entry that waits for room without a place in line', () => {
    expect(nextText(entry(1, { waits: true }), NOW)).toEqual(['When a machine is free'])
  })

  it('reads an entry that is starting', () => {
    expect(nextText(entry(1, { state: 'starting', waits: true }), NOW)).toEqual(['Starting…'])
  })
})

describe('routineText and nextRun', () => {
  it('reads the next time of a routine', () => {
    expect(routineText(SAMPLE[4], NOW)).toEqual(['Tomorrow', '09:00'])
    expect(nextRun(SAMPLE[4], NOW)).toBe('Next run Tomorrow 09:00')
  })

  it('reads a paused routine', () => {
    expect(routineText(SAMPLE[5], NOW)).toEqual(['Paused'])
    expect(nextRun(SAMPLE[5], NOW)).toBe('Paused')
  })
})

describe('repeatWords', () => {
  it.each([
    ['day 09:00', 'daily 09:00'],
    ['weekday 09:00', 'weekdays 09:00'],
    ['monday 09:00', 'Mondays 09:00'],
    ['sunday 18:30', 'Sundays 18:30'],
    ['30m', 'every 30 min'],
    ['2h', 'every 2 h'],
    ['3d 10:03', 'every 3 days 10:03'],
    ['2w 10:03', 'every 2 weeks 10:03'],
    ['1d 10:03', 'every day 10:03'],
    ['1w 10:03', 'every week 10:03'],
    ['quarterly', 'quarterly'],
  ])('reads %s as %s', (repeat, words) => {
    expect(repeatWords(repeat)).toBe(words)
  })
})

describe('routineLine and subject', () => {
  it('reads the project and the repeat', () => {
    expect(routineLine(SAMPLE[4])).toBe('acme-store · weekdays 09:00')
    expect(routineLine(SAMPLE[5])).toBe('weather-kit · Mondays 09:00')
  })

  it('reads the project and the agent, or the flow', () => {
    expect(subject(SAMPLE[2])).toBe('acme-store · claude')
    expect(subject(SAMPLE[3])).toBe('acme-store · classic')
  })
})

describe('startedState', () => {
  const ran = (more = {}) => entry(1, { state: 'started', started: seconds(13, 9), ...more })

  it('takes the status of its agent on the board first', () => {
    const agents = [row(7, 'waiting')]
    expect(startedState(ran({ pane: 7, unsent: true }), agents)).toEqual({ status: 'waiting', text: 'waiting' })
    expect(startedState(ran({ pane: 7 }), [row(7, null)])).toEqual({ status: 'idle', text: 'idle' })
  })

  it.each([
    ['a prompt not taken', ran({ unsent: true, state: 'kept' }), { status: 'waiting', text: 'prompt not taken' }],
    ['a kept run', ran({ state: 'kept', reason: 'uncommitted changes' }), { status: 'waiting', text: 'kept: uncommitted changes' }],
    ['a kept run without a reason', ran({ state: 'kept' }), { status: 'waiting', text: 'kept' }],
    ['a removed run', ran({ state: 'removed', machine: 'studio' }), { status: 'done', text: 'finished, workspace removed' }],
    ['a run on a linked machine', ran({ machine: 'studio' }), { status: 'idle', text: 'on studio' }],
    ['a closed agent', ran({ pane: 7 }), { status: 'idle', text: 'agent closed' }],
  ])('reads %s', (_, started, expected) => {
    expect(startedState(started, [])).toEqual(expected)
  })

  it('reads the time and the state', () => {
    expect(startedLine(SAMPLE[6], [], NOW)).toBe('09:00 · finished, workspace removed')
  })
})

describe('ordinal', () => {
  it.each([
    [1, '1st'],
    [2, '2nd'],
    [3, '3rd'],
    [4, '4th'],
    [11, '11th'],
    [12, '12th'],
    [13, '13th'],
    [21, '21st'],
    [22, '22nd'],
    [111, '111th'],
  ])('reads %i as %s', (position, text) => {
    expect(ordinal(position)).toBe(text)
  })
})

describe('failedText', () => {
  it.each([
    [1, '1 failed'],
    [2, '2 failed'],
  ])('reads %i as %s', (count, text) => {
    expect(failedText(count)).toBe(text)
  })
})

describe('runFacts', () => {
  const result = { at: seconds(13, 9, 10), text: 'Done', cut: false, agent: null, branch: null, pull_request: null }

  it('lists every fact there is', () => {
    const pull = { number: 41, title: 'Label the issues', url: 'https://example.com/41', state: 'open', checks: null }
    const shown: Shown = {
      started: seconds(13, 9),
      result: { ...result, agent: 'claude', branch: 'routine/triage', pull_request: pull },
      note: null,
    }
    expect(runFacts(shown, NOW)).toEqual([
      'Started 09:00',
      'Agent claude',
      'Branch routine/triage',
      'Pull request #41 Label the issues · open',
    ])
  })

  it('leaves out the facts without a value', () => {
    expect(runFacts({ started: null, result, note: null }, NOW)).toEqual([])
    expect(runFacts({ started: seconds(12, 9), result: null, note: 'gone' }, NOW)).toEqual(['Started Yesterday 09:00'])
  })
})
