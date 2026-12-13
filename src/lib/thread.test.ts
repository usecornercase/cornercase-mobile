import { describe, expect, it } from 'vitest'
import type { AgentRow_Serialize as AgentRow } from './bindings'
import type { Earlier, Outgoing, Reading } from './chat.svelte'
import { said } from './chatFakes'
import {
  AT_END_MARGIN,
  EARLIER_MARGIN,
  STALL_MS,
  agentLine,
  answeredAnew,
  atEnd,
  compactHeader,
  endsOf,
  landingAfter,
  lastAnswer,
  movedAbove,
  nearTop,
  prepended,
  reached,
  readingNote,
  sendNews,
  sentAnew,
  startTop,
  threadOf,
  type Change,
  type Landing,
} from './thread'

const NOW = Date.parse('2026-11-09T21:30:00.000Z')

const MINUTE = 60_000

const agentIn = (status: string | null, since: string | null = null): AgentRow => ({
  boot: 'b7',
  project: 8,
  workspace: 9,
  tab: 10,
  pane: 11,
  project_name: 'terminal',
  workspace_name: 'thread',
  tab_name: 'line',
  workspace_count: 3,
  agent: 'claude',
  title: 'Fix the chat',
  status,
  since,
  parent: null,
  depth: 0,
  role: null,
  rank_status: status,
  pull_request: null,
  context: null,
  compacted: false,
  conversation: null,
})

const ago = (millis: number) => new Date(NOW - millis).toISOString()

const lineOf = (status: string | null, since: string | null = null, lastNews = NOW) =>
  agentLine(agentIn(status, since), NOW, lastNews)

describe('agentLine', () => {
  it.each([
    ['working', 'working', 'claude is working…'],
    ['shell', 'working', 'claude is waiting for a background command…'],
    ['waiting', 'waiting', 'claude is waiting for your answer'],
    ['failed', 'failed', 'claude stopped with an error'],
  ])('says what a %s agent is doing, in its tone', (status, tone, phrase) => {
    expect(lineOf(status)).toEqual({ tone, phrase, time: '', stalled: false })
  })

  it.each(['done', 'pending', 'idle', 'something new', null])('draws no line for %o', (status) => {
    expect(lineOf(status)).toBeNull()
  })

  it.each([
    ['working', 'now'],
    ['shell', '7 min'],
  ])('gives a %s agent the time since its status changed, as the board does', (status, time) => {
    const since = status === 'working' ? ago(40_000) : ago(7 * MINUTE + 5_000)
    expect(lineOf(status, since)?.time).toBe(time)
  })

  it.each(['waiting', 'failed'])('gives a %s agent no time', (status) => {
    expect(lineOf(status, ago(5 * MINUTE))?.time).toBe('')
  })

  it('names the agent the row says', () => {
    const row = { ...agentIn('working'), agent: 'codex' }
    expect(agentLine(row, NOW, NOW)?.phrase).toBe('codex is working…')
  })
})

describe('agentLine, without news', () => {
  it('keeps the working line one millisecond before the threshold', () => {
    expect(lineOf('working', ago(30 * MINUTE), NOW - STALL_MS + 1)).toEqual({
      tone: 'working',
      phrase: 'claude is working…',
      time: '30 min',
      stalled: false,
    })
  })

  it('says there is no news, muted, once the threshold is reached', () => {
    expect(lineOf('working', ago(30 * MINUTE), NOW - STALL_MS)).toEqual({
      tone: 'muted',
      phrase: 'claude is working… · no news',
      time: 'for 2 min · Ctrl-C interrupts',
      stalled: true,
    })
  })

  it('counts the minutes since the last news, not since the status changed', () => {
    expect(lineOf('working', ago(30 * MINUTE), NOW - 9 * MINUTE - 59_000)?.time).toBe('for 9 min · Ctrl-C interrupts')
  })

  it('waits two minutes', () => {
    expect(STALL_MS).toBe(2 * MINUTE)
  })

  it.each(['shell', 'waiting', 'failed'])('never calls a %s agent stalled', (status) => {
    expect(lineOf(status, null, NOW - 10 * STALL_MS)?.stalled).toBe(false)
  })

  it('keeps the phrase while the time runs', () => {
    const since = ago(MINUTE)
    const phrases = [0, MINUTE, 5 * MINUTE].map((later) => agentLine(agentIn('working', since), NOW + later, NOW + later))
    expect(phrases.map((line) => line?.phrase)).toEqual(['claude is working…', 'claude is working…', 'claude is working…'])
    expect(phrases.map((line) => line?.time)).toEqual(['1 min', '2 min', '6 min'])
  })

  it('keeps the stalled phrase while the minutes without news grow', () => {
    const lines = [STALL_MS, 4 * MINUTE].map((quiet) => lineOf('working', null, NOW - quiet))
    expect(lines.map((line) => line?.phrase)).toEqual(['claude is working… · no news', 'claude is working… · no news'])
    expect(lines.map((line) => line?.time)).toEqual(['for 2 min · Ctrl-C interrupts', 'for 4 min · Ctrl-C interrupts'])
  })
})

const agent = (id: number, text: string) => said(id, 'assistant', text)

const you = (id: number, text: string) => said(id, 'user', text)

describe('sendNews', () => {
  it.each([
    ['sending', null, 'Sending'],
    ['sent', null, 'Sent'],
    ['failed', 'the agent is gone', 'Not sent: the agent is gone'],
    ['failed', null, 'Not sent'],
  ] as const)('says a message %s with reason %o as %o', (state, reason, news) => {
    expect(sendNews({ state, reason })).toBe(news)
  })

  it('says nothing before anything is sent', () => {
    expect(sendNews(null)).toBe('')
  })
})

const sending = (state: Outgoing['state']): Outgoing => ({ text: 'go on', chips: [], state, reason: null })

describe('threadOf', () => {
  const messages = [agent(1, 'Which file?'), you(2, 'thread.ts'), agent(3, 'Fixed.')]

  it('keeps every message in order, keyed by its id', () => {
    const bubbles = threadOf(messages, null)
    expect(bubbles).toEqual(messages.map((message) => ({ kind: 'message', key: `m${message.id}`, message })))
  })

  it('puts the send shown after the messages', () => {
    const send = sending('sending')
    expect(threadOf(messages, send).at(-1)).toEqual({ kind: 'you', key: 'you', outgoing: send })
    expect(threadOf(messages, send)).toHaveLength(4)
  })

  it('draws nothing for an empty conversation and no send', () => {
    expect(threadOf([], null)).toEqual([])
  })
})

describe('readingNote', () => {
  it.each<[string, Reading, boolean, string | null]>([
    ['reading', { kind: 'loading' }, true, 'Reading the conversation…'],
    ['unreadable', { kind: 'unreadable', reason: 'pane 4 runs no agent' }, true, 'pane 4 runs no agent'],
    ['read and empty', { kind: 'read' }, true, 'No messages yet'],
    ['read with something to show', { kind: 'read' }, false, null],
  ])('says %s as %o', (_, reading, empty, note) => {
    expect(readingNote(reading, empty)).toBe(note)
  })
})

describe('atEnd', () => {
  it('margins 48 px', () => {
    expect(AT_END_MARGIN).toBe(48)
  })

  it.each([
    [1952, true],
    [1951, false],
    [2000, true],
    [0, false],
  ])('at scroll %i of a 2,800 px page in an 800 px window is %s', (scrollY, end) => {
    expect(atEnd(scrollY, 800, 2800)).toBe(end)
  })

  it('takes a page shorter than the window as at the end', () => {
    expect(atEnd(0, 800, 500)).toBe(true)
  })

  it('takes another margin', () => {
    expect(atEnd(1990, 800, 2800, 10)).toBe(true)
    expect(atEnd(1989, 800, 2800, 10)).toBe(false)
  })
})

describe('sentAnew', () => {
  it('takes a new send for one', () => {
    expect(sentAnew(null, sending('sending'))).toBe(true)
  })

  it('takes a Retry, a new send after a failed one, for one', () => {
    expect(sentAnew(sending('failed'), sending('sending'))).toBe(true)
  })

  it('takes the same send seen again for none', () => {
    const same = sending('sending')
    expect(sentAnew(same, same)).toBe(false)
  })

  it.each<[string, Outgoing | null, Outgoing | null]>([
    ['sending to sent', sending('sending'), sending('sent')],
    ['sending to failed', sending('sending'), sending('failed')],
    ['failed to nothing, an Edit', sending('failed'), null],
    ['nothing to nothing', null, null],
  ])('takes %s for no send', (_, before, after) => {
    expect(sentAnew(before, after)).toBe(false)
  })
})

describe('lastAnswer', () => {
  it("gives the agent's message when it is last", () => {
    const answer = agent(3, 'Fixed.')
    expect(lastAnswer(threadOf([you(2, 'fix it'), answer], null))).toBe(answer)
  })

  it('gives another role as an answer too', () => {
    const other = said(3, 'other', 'ran a tool')
    expect(lastAnswer(threadOf([other], null))).toBe(other)
  })

  it.each<[string, ReturnType<typeof threadOf>]>([
    ['your message', threadOf([agent(1, 'Which file?'), you(2, 'thread.ts')], null)],
    ['your send', threadOf([agent(1, 'Which file?')], sending('sent'))],
    ['nothing', []],
  ])('gives none when %s is last', (_, bubbles) => {
    expect(lastAnswer(bubbles)).toBeNull()
  })
})

describe('answeredAnew', () => {
  it.each<[string, ReturnType<typeof agent> | null, ReturnType<typeof agent> | null, boolean]>([
    ['a first answer', null, agent(1, 'Done.'), true],
    ['another answer', agent(1, 'Done.'), agent(2, 'Next.'), true],
    ['an answer that grew', agent(1, 'Do'), agent(1, 'Done.'), true],
    ['the same answer read again', agent(1, 'Done.'), agent(1, 'Done.'), false],
    ['no answer', agent(1, 'Done.'), null, false],
  ])('takes %s as %s', (_, before, after, anew) => {
    expect(answeredAnew(before, after)).toBe(anew)
  })
})

describe('the earlier messages', () => {
  it('are asked for within 400 px of the top', () => {
    expect([EARLIER_MARGIN, nearTop(400), nearTop(401), nearTop(0)]).toEqual([400, true, false, true])
  })

  it('take another margin', () => {
    expect([nearTop(10, 10), nearTop(11, 10)]).toEqual([true, false])
  })

  it('name the first and last ids shown', () => {
    expect(endsOf([agent(4, 'a'), you(5, 'b'), agent(6, 'c')])).toEqual({ first: 4, last: 6 })
    expect(endsOf([])).toEqual({ first: undefined, last: undefined })
  })

  it.each<[string, { first?: number; last?: number }, { first?: number; last?: number }, boolean]>([
    ['messages put first', { first: 41, last: 50 }, { first: 21, last: 50 }, true],
    ['messages put first and last', { first: 41, last: 50 }, { first: 21, last: 51 }, false],
    ['messages put last', { first: 41, last: 50 }, { first: 41, last: 52 }, false],
    ['a first page', {}, { first: 1, last: 20 }, false],
    ['a cleared thread', { first: 41, last: 50 }, {}, false],
  ])('tell %s apart', (_, before, after, earlier) => {
    expect(prepended(before, after)).toBe(earlier)
  })

  it.each<[string, Earlier['kind'], Earlier['kind'], boolean]>([
    ['the line showing up', 'idle', 'loading', true],
    ['the line failing', 'loading', 'failed', true],
    ['the line going away', 'loading', 'idle', true],
    ['the line as it was', 'loading', 'loading', false],
    ['no line', 'idle', 'idle', false],
  ])('move what is below on %s', (_, was, line, moved) => {
    const ends = { first: 41, last: 50 }
    expect(movedAbove(ends, ends, was, line)).toBe(moved)
  })

  it('move what is below when messages are put first, the line unchanged', () => {
    expect(movedAbove({ first: 41, last: 50 }, { first: 21, last: 50 }, 'idle', 'idle')).toBe(true)
  })
})

describe('landingAfter', () => {
  const change = (fields: Partial<Change>): Change => ({
    opened: false,
    sent: false,
    earlier: false,
    pinned: false,
    fresh: false,
    held: false,
    ...fields,
  })

  it.each<[string, Partial<Change>, Landing]>([
    ['opening, even away from the end', { opened: true, fresh: true }, 'end'],
    ['a send, even away from the end', { sent: true }, 'end'],
    ['a send with a new answer at the end', { sent: true, pinned: true, fresh: true }, 'end'],
    ['a new answer away from the end', { fresh: true }, 'stay'],
    ['any other change away from the end', {}, 'stay'],
    ['a new answer at the end', { pinned: true, fresh: true }, 'start'],
    ['any other change at the end', { pinned: true }, 'end'],
    ['earlier messages away from the end', { earlier: true }, 'keep'],
    ['earlier messages at the end', { earlier: true, pinned: true, fresh: true }, 'keep'],
    ['a send with earlier messages', { sent: true, earlier: true }, 'end'],
    ['opening with earlier messages', { opened: true, earlier: true }, 'end'],
    ['a new answer at the end, the new ones marked', { held: true, pinned: true, fresh: true }, 'stay'],
    ['any other change at the end, the new ones marked', { held: true, pinned: true }, 'stay'],
    ['a change away from the end, the new ones marked', { held: true, fresh: true }, 'stay'],
    ['a send, the new ones marked', { held: true, sent: true, pinned: true }, 'end'],
    ['opening, the new ones marked', { held: true, opened: true }, 'end'],
    ['earlier messages, the new ones marked', { held: true, earlier: true }, 'keep'],
  ])('lands after %s', (_, fields, landing) => {
    expect(landingAfter(change(fields))).toBe(landing)
  })
})

describe('reached', () => {
  it("takes a start 48 px above the composer's top as in sight, 47 px as not", () => {
    expect([reached(552, 600), reached(553, 600)]).toEqual([true, false])
  })

  it('takes a start above the view as passed', () => {
    expect(reached(-900, 600)).toBe(true)
  })

  it('takes a message that is not drawn as reached', () => {
    expect(reached(null, 600)).toBe(true)
  })

  it('takes another margin', () => {
    expect([reached(590, 600, 10), reached(591, 600, 10)]).toEqual([true, false])
  })
})

describe('startTop', () => {
  it("goes to a long message's start below", () => {
    expect(startTop(1000, 5000, 1600)).toBe(1600)
  })

  it('stops at the end when a short message starts past it', () => {
    expect(startTop(1000, 1200, 1600)).toBe(1200)
  })

  it('never goes back up to a start above', () => {
    expect(startTop(1000, 5000, 400)).toBe(1000)
  })
})

describe('compactHeader', () => {
  it.each([
    [0, false],
    [180, false],
    [181, true],
    [900, true],
  ])('at scroll %i past a header ending at 180 px is %s', (scrollY, compact) => {
    expect(compactHeader(scrollY, 180)).toBe(compact)
  })

  it('stays large while the header is not measured', () => {
    expect(compactHeader(400, 0)).toBe(false)
  })
})
