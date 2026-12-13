import type { AgentRow_Serialize as AgentRow, Message_Serialize as Message } from './bindings'
import { elapsed, span } from './board'
import type { Earlier, Outgoing, Reading } from './chat.svelte'
import { said } from './history'
import type { Unseen } from './unseen'

export const STALL_MS = 120_000

export type LineTone = 'working' | 'waiting' | 'failed' | 'muted'

export type AgentLine = { tone: LineTone; phrase: string; time: string; stalled: boolean }

type Said = { tone: LineTone; doing: string; timed: boolean }

const SAID: Record<string, Said> = {
  working: { tone: 'working', doing: 'is working…', timed: true },
  shell: { tone: 'working', doing: 'is waiting for a background command…', timed: true },
  waiting: { tone: 'waiting', doing: 'is waiting for your answer', timed: false },
  failed: { tone: 'failed', doing: 'stopped with an error', timed: false },
}

const stalledLine = (row: AgentRow, quiet: number): AgentLine => ({
  tone: 'muted',
  phrase: `${row.agent} ${SAID.working.doing} · no news`,
  time: `for ${span(quiet)} · Ctrl-C interrupts`,
  stalled: true,
})

export const agentLine = (row: AgentRow, now: number, lastNews: number): AgentLine | null => {
  const said = SAID[row.status ?? '']
  if (said === undefined) {
    return null
  }
  if (row.status === 'working' && now - lastNews >= STALL_MS) {
    return stalledLine(row, now - lastNews)
  }
  const time = said.timed ? elapsed(row.since, now) : ''
  return { tone: said.tone, phrase: `${row.agent} ${said.doing}`, time, stalled: false }
}

export const sendNews = (outgoing: Pick<Outgoing, 'state' | 'reason'> | null) => {
  if (outgoing === null) {
    return ''
  }
  if (outgoing.state === 'failed') {
    return outgoing.reason === null ? 'Not sent' : `Not sent: ${outgoing.reason}`
  }
  return outgoing.state === 'sending' ? 'Sending' : 'Sent'
}

export type Entry = Message & { tone?: 'notice' | 'failed' }

export type Resendable = { canRetry: boolean; retry: () => Promise<unknown>; edit: () => void }

export type Threaded = Resendable & {
  conversation: { messages: Entry[] }
  shownSend: Outgoing | null
  reading: Reading
  earlier: Earlier
  unseen: Unseen | null
  readEarlier: () => unknown
  retryEarlier: () => unknown
  sawNew: () => void
}

export type Bubble =
  | { kind: 'message'; key: string; message: Entry }
  | { kind: 'you'; key: 'you'; outgoing: Outgoing }

export const AT_END_MARGIN = 48

export const EARLIER_MARGIN = 400

export const threadOf = (messages: Entry[], send: Outgoing | null): Bubble[] => {
  const bubbles: Bubble[] = messages.map((message) => ({ kind: 'message', key: `m${message.id}`, message }))
  return send === null ? bubbles : [...bubbles, { kind: 'you', key: 'you', outgoing: send }]
}

export const readingNote = (reading: Reading, empty: boolean) => {
  if (reading.kind === 'loading') {
    return 'Reading the conversation…'
  }
  if (reading.kind === 'unreadable') {
    return reading.reason
  }
  return empty ? 'No messages yet' : null
}

export const atEnd = (scrollY: number, viewport: number, height: number, margin = AT_END_MARGIN) =>
  scrollY + viewport >= height - margin

export const reached = (top: number | null, bottom: number, margin = AT_END_MARGIN) =>
  top === null || top <= bottom - margin

export const nearTop = (scrollTop: number, margin = EARLIER_MARGIN) => scrollTop <= margin

export type Landing = 'end' | 'start' | 'stay' | 'keep'

export type Change = {
  opened: boolean
  sent: boolean
  earlier: boolean
  pinned: boolean
  fresh: boolean
  held: boolean
}

type Ends = { first?: number; last?: number }

export const endsOf = (messages: Message[]): Ends => ({ first: messages[0]?.id, last: messages.at(-1)?.id })

export const answeredAnew = (before: Message | null, after: Message | null) =>
  after !== null && (after.id !== before?.id || after.text !== before.text)

export const prepended = (before: Ends, after: Ends) =>
  before.first !== undefined && after.first !== undefined && after.first < before.first && after.last === before.last

export const movedAbove = (before: Ends, after: Ends, was: Earlier['kind'], line: Earlier['kind']) =>
  prepended(before, after) || was !== line

export const sentAnew = (before: Outgoing | null, after: Outgoing | null) =>
  after !== null && after !== before && after.state === 'sending'

export const lastAnswer = (bubbles: Bubble[]): Entry | null => {
  const last = bubbles.at(-1)
  return last?.kind === 'message' && !said(last.message) ? last.message : null
}

export const landingAfter = ({ opened, sent, earlier, pinned, fresh, held }: Change): Landing => {
  if (opened || sent) {
    return 'end'
  }
  if (earlier) {
    return 'keep'
  }
  if (held || !pinned) {
    return 'stay'
  }
  return fresh ? 'start' : 'end'
}

export const startTop = (scrollTop: number, end: number, start: number) => Math.min(end, Math.max(scrollTop, start))

export const compactHeader = (scrollY: number, headerHeight: number) => headerHeight > 0 && scrollY > headerHeight
