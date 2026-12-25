import type {
  AgentRow_Serialize as AgentRow,
  commands,
  Message_Serialize as Message,
  Messages_Serialize as Messages,
  Page as Asked,
  Toast,
} from './bindings'
import { Attachments, canRetry, type Chip, type Images, type Placed, toldOf } from './attach.svelte'
import { tap, type HapticsApi } from './haptics'
import {
  applied,
  arrived,
  continued,
  type Conversation,
  EMPTY,
  followFrom,
  type History,
  LAST,
  said,
  withEarlier,
} from './history'
import { digitOf, type KeyName } from './keys'
import { Questions, type Asker, type Question } from './question.svelte'
import { arrowsTo } from './questionTabs'
import { watched, type Answered } from './stale'
import { deliver, messageOf } from './toasts'
import { unseenAfter, type Unseen } from './unseen'
import { withSaid } from './voice.svelte'

export type SendText = typeof commands.send

export type PressKey = (pane: number, boot: string, keys: KeyName[]) => ReturnType<typeof commands.keys>

export type MarkSeen = typeof commands.markSeen

export type Clock = { after: (ms: number, then: () => void) => () => void; now: () => number }

export const INTERRUPT_WINDOW_MS = 3000

export const TAB_HOLD_MS = 1500

export const timers: Clock = {
  after: (ms, then) => {
    const timer = setTimeout(then, ms)
    return () => clearTimeout(timer)
  },
  now: () => Date.now(),
}

export type Reading = { kind: 'loading' } | { kind: 'read' } | { kind: 'unreadable'; reason: string }

export type Earlier = { kind: 'idle' } | { kind: 'loading' } | { kind: 'failed'; reason: string }

export type Outgoing = {
  text: string
  chips: Chip[]
  state: 'sending' | 'sent' | 'failed'
  reason: string | null
}

export const withUnsent = (unsent: string, draft: string) =>
  [unsent, draft].filter((part) => part !== '').join('\n\n')

type Unread = { kind: 'unreadable'; reason: string } | { kind: 'lost'; reason: string }

type Answer = { kind: 'page'; page: Messages } | Unread | { kind: 'gone' }

const unreadKind = (code: string) => {
  if (code === 'stale_boot') {
    return 'gone'
  }
  return code === 'failed' ? 'unreadable' : 'lost'
}

export const read = async (history: History, pane: number, boot: string, page: Asked): Promise<Answer> => {
  try {
    const answer = await history(pane, boot, page)
    if (answer.status === 'ok') {
      return { kind: 'page', page: answer.data }
    }
    const kind = unreadKind(answer.error.code)
    return kind === 'gone' ? { kind } : { kind, reason: answer.error.message }
  } catch (error) {
    return { kind: 'lost', reason: messageOf(error) }
  }
}

const kept = (shown: Reading, answer: Exclude<Answer, { kind: 'gone' }>): Reading => {
  if (answer.kind === 'page') {
    return { kind: 'read' }
  }
  if (answer.kind === 'unreadable') {
    return answer
  }
  return shown.kind === 'read' ? shown : { kind: 'unreadable', reason: answer.reason }
}

const grew = (before: Conversation, after: Conversation) => {
  const [was, now] = [before.messages.at(-1), after.messages.at(-1)]
  return was !== undefined && now !== undefined && was.id === now.id && was.text !== now.text
}

export const touches = (changed: { machine: number; pane: number | null }, machine: number | null, pane: number) =>
  changed.machine === machine && (changed.pane === null || changed.pane === pane)

export type Page = Pick<EventTarget, 'addEventListener' | 'removeEventListener'> & {
  visibilityState: DocumentVisibilityState
}

export const whileShown = (page: Page, start: () => (hidden?: boolean) => void) => {
  let stop: ((hidden?: boolean) => void) | null = null
  const look = () => {
    const shown = page.visibilityState === 'visible'
    if (shown && stop === null) {
      stop = start()
    } else if (!shown && stop !== null) {
      stop(true)
      stop = null
    }
  }
  look()
  page.addEventListener('visibilitychange', look)
  return () => {
    page.removeEventListener('visibilitychange', look)
    stop?.()
  }
}

export class Chat {
  readonly machine: number | null
  readonly pane: number
  draft = $state('')
  outgoing = $state<Outgoing | null>(null)
  lastNews = $state(0)
  reading = $state<Reading>({ kind: 'loading' })
  row = $state<AgentRow | null>(null)
  gone = $state(false)
  interrupting = $state(false)
  keysOpen = $state(false)
  conversation = $state.raw<Conversation>(EMPTY)
  earlier = $state<Earlier>({ kind: 'idle' })
  unseen = $state.raw<Unseen | null>(null)
  readonly attachments: Attachments
  readonly #questions: Questions
  #sendText: SendText
  #pressKey: PressKey
  #markSeen: MarkSeen
  #haptics: HapticsApi
  #clock: Clock
  #history: History
  #fresh = true
  #given = $state(false)
  #cancelExpiry: () => void = () => {}
  #following = false
  #absence: 'here' | 'away' | 'back' = 'here'
  #shown = false
  #questioning = false
  #tabbedFrom: { question: Question | null; at: number } | null = null
  #watchingDone = false
  #marked: string | null | undefined = undefined
  #asked = 0
  #busy = false
  #again = false
  #starting = false
  #heard: string | null | undefined = undefined
  #leftPastes: number[] = []
  #keysByWaiting = false

  constructor(
    machine: number | null,
    pane: number,
    history: History,
    sendText: SendText,
    pressKey: PressKey,
    markSeen: MarkSeen,
    images: Images,
    haptics: HapticsApi,
    clock: Clock,
    asker: Asker,
  ) {
    this.machine = machine
    this.pane = pane
    this.#history = history
    this.#sendText = sendText
    this.#pressKey = pressKey
    this.#markSeen = markSeen
    this.attachments = new Attachments(pane, images)
    this.#questions = new Questions(machine, pane, asker)
    this.#haptics = haptics
    this.#clock = clock
    this.lastNews = clock.now()
  }

  now() {
    return this.#clock.now()
  }

  get sending() {
    return this.outgoing?.state === 'sending'
  }

  get asking() {
    return this.row?.status === 'waiting'
  }

  get question() {
    return this.#questions.question
  }

  get shownSend(): Outgoing | null {
    const outgoing = this.outgoing
    return outgoing !== null && this.#given && outgoing.state !== 'failed' ? null : outgoing
  }

  get canSend() {
    const something = this.draft.trim() !== '' || this.attachments.chips.length > 0
    return something && this.#free()
  }

  get canSay() {
    return this.#free()
  }

  get canRetry() {
    return this.outgoing?.state === 'failed' && this.#free()
  }

  #free() {
    const attachments = this.attachments
    return !this.sending && !attachments.attaching && attachments.untaking && this.row !== null && !this.asking
  }

  get canPress() {
    return this.row !== null
  }

  see(machine: number | null, agents: AgentRow[] | null, starting = false, closing = false) {
    if (this.gone) {
      return
    }
    this.#starting ||= starting
    const elsewhere = machine !== this.machine
    const row = elsewhere ? null : this.#rowIn(agents)
    if ((row === null && this.#missing(elsewhere, agents, closing)) || this.#rebooted(row)) {
      return
    }
    this.#hear(row)
    this.row = row
    this.#ask()
    this.#review()
  }

  #hear(row: AgentRow | null) {
    if (row === null) {
      return
    }
    if (row.status !== this.#heard) {
      this.#heard = row.status
      this.#turnKeys(row.status)
      this.lastNews = this.#clock.now()
    }
  }

  #turnKeys(status: string | null) {
    if (status === 'waiting' && !this.keysOpen) {
      this.keysOpen = true
      this.#keysByWaiting = true
    } else if (status !== 'waiting' && this.#keysByWaiting) {
      this.#closeKeys()
    }
  }

  toggleKeys() {
    if (this.keysOpen) {
      this.#closeKeys()
    } else {
      this.keysOpen = true
    }
  }

  #closeKeys() {
    this.keysOpen = false
    this.#keysByWaiting = false
    this.#disarm()
  }

  async refresh() {
    const row = this.row
    if (this.gone || row === null) {
      return
    }
    if (this.#busy) {
      this.#again = true
      return
    }
    this.#busy = true
    while (this.#busy) {
      this.#again = false
      const number = ++this.#asked
      const page = this.#fresh ? LAST : followFrom(this.conversation)
      const back = this.#absence === 'back'
      const answer = await read(this.#history, this.pane, row.boot, page)
      if (number === this.#asked) {
        this.#received(answer, page, back)
      }
      this.#busy = this.#again
    }
  }

  #received(answer: Answer, page: Asked, back: boolean) {
    if (answer.kind !== 'page') {
      this.#unread(answer)
      return
    }
    const next = applied(this.conversation, answer.page, page)
    if (next === null) {
      this.#fresh = true
      this.#again = true
      return
    }
    const came = arrived(this.conversation, next)
    if (came.length > 0 || grew(this.conversation, next)) {
      this.lastNews = this.#clock.now()
    }
    this.#given ||= this.outgoing !== null && this.outgoing.state !== 'failed' && came.some(said)
    this.#mark(next, came, back)
    this.conversation = next
    this.#fresh = false
    this.reading = kept(this.reading, answer)
  }

  #mark(next: Conversation, came: Message[], back: boolean) {
    const absent = this.#absence !== 'here'
    this.unseen = continued(this.conversation, next) ? unseenAfter(this.unseen, came, absent) : null
    if (back) {
      this.#absence = 'here'
    }
  }

  sawNew() {
    this.unseen = null
  }

  #unread(answer: Exclude<Answer, { kind: 'page' }>) {
    if (answer.kind === 'gone') {
      this.leave()
    } else {
      this.reading = kept(this.reading, answer)
    }
  }

  async readEarlier() {
    const [first, row] = [this.conversation.messages[0], this.row]
    if (row === null || !this.conversation.moreBefore || first === undefined || this.earlier.kind !== 'idle') {
      return
    }
    this.earlier = { kind: 'loading' }
    const answer = await read(this.#history, this.pane, row.boot, { kind: 'before', id: first.id })
    if (!this.gone) {
      this.#tookEarlier(answer, first.id)
    }
  }

  #tookEarlier(answer: Answer, before: number) {
    if (answer.kind === 'gone') {
      this.leave()
    } else if (answer.kind === 'page') {
      this.conversation = withEarlier(this.conversation, answer.page, before)
      this.earlier = { kind: 'idle' }
    } else {
      this.earlier = { kind: 'failed', reason: answer.reason }
    }
  }

  async retryEarlier() {
    if (this.earlier.kind !== 'failed') {
      return
    }
    this.earlier = { kind: 'idle' }
    await this.readEarlier()
  }

  follow() {
    if (this.#absence === 'away') {
      this.#absence = 'back'
    }
    if (this.#shown) {
      void this.refresh()
    }
    this.#shown = true
    this.#following = true
    return (hidden = false) => {
      this.#following = false
      if (hidden) {
        this.#absence = 'away'
      }
    }
  }

  heardMessage() {
    if (this.#following) {
      void this.refresh()
    }
  }

  watchQuestion() {
    this.#questioning = true
    this.#ask()
    return () => {
      this.#questioning = false
      this.#ask()
    }
  }

  #ask() {
    const row = this.row
    this.#questions.want(this.#questioning && row?.status === 'waiting' ? { tab: row.tab, boot: row.boot } : null)
  }

  watchDone() {
    this.#watchingDone = true
    this.#review()
    return () => {
      this.#watchingDone = false
      this.#review()
    }
  }

  #review() {
    const row = this.row
    if (!this.#watchingDone || row?.status !== 'done') {
      this.#marked = undefined
    } else {
      const again =
        this.#marked === undefined || (this.#marked !== null && row.since !== null && row.since !== this.#marked)
      this.#marked = row.since ?? this.#marked ?? null
      if (again) {
        void deliver(() => this.#watched(this.#markSeen(this.pane, row.boot)))
      }
    }
  }

  async send() {
    const row = this.row
    if (!this.canSend || row === null) {
      return
    }
    const text = this.draft
    this.draft = ''
    await this.#deliver(text, row.boot)
  }

  hears() {
    const { pane, row, draft } = this
    return async (text: string) => {
      if (this.gone && row !== null) {
        return deliver(() => this.#sendText(pane, row.boot, withSaid(draft, text), []))
      }
      this.draft = withSaid(this.draft, text)
      await this.send()
      return null
    }
  }

  async retry() {
    const row = this.row
    if (this.canRetry && this.outgoing !== null && row !== null) {
      await this.#deliver(this.outgoing.text, row.boot)
    }
  }

  edit() {
    if (this.outgoing?.state !== 'failed') {
      return
    }
    this.draft = withUnsent(this.outgoing.text, this.draft)
    this.outgoing = null
  }

  async #deliver(text: string, boot: string) {
    const chips = this.attachments.take()
    const bubble: Outgoing = { text, chips, state: 'sending', reason: null }
    this.outgoing = bubble
    this.unseen = null
    this.#given = false
    const failed = await this.#handOver(text, chips, boot)
    if (this.gone) {
      void this.attachments.release(chips)
      return
    }
    if (failed === null) {
      this.#leftPastes = []
      this.lastNews = this.#clock.now()
      this.outgoing = { ...bubble, state: 'sent' }
      void this.refresh()
      return
    }
    this.attachments.giveBack(chips)
    this.outgoing = { ...bubble, state: 'failed', reason: failed }
  }

  async #handOver(text: string, chips: Chip[], boot: string): Promise<string | null> {
    for (const chip of chips.filter((chip) => chip.pasted === null)) {
      const failed = await this.attachments.paste(chip)
      if (failed !== null || this.gone) {
        return failed
      }
    }
    const afterPaste = [...this.#leftPastes, ...chips.flatMap((chip) => (chip.pasted === null ? [] : [chip.pasted.paste]))]
    return deliver(() => this.#watched(this.#sendText(this.pane, boot, text, afterPaste)))
  }

  #watched<T extends Answered>(answer: Promise<T>) {
    return watched(answer, () => this.leave())
  }

  async attach(): Promise<string | null> {
    return this.#attaching(() => this.attachments.attach())
  }

  async attachPasted(): Promise<string | null> {
    return this.#attaching(() => this.attachments.attachPasted())
  }

  async #attaching(attached: () => Promise<string | null>): Promise<string | null> {
    if (!this.canPress) {
      return null
    }
    const failed = await attached()
    if (this.gone) {
      void this.attachments.release()
    }
    return failed
  }

  async remove(id: number): Promise<Toast | null> {
    if (this.attachments.takingBack.includes(id)) {
      return null
    }
    const placed = this.attachments.chips.find((chip) => chip.id === id)?.pasted ?? null
    if (placed !== null) {
      return this.#takeBack(id, placed)
    }
    const failed = await this.attachments.remove(id)
    return failed === null ? null : { level: 'error', message: failed }
  }

  async #takeBack(id: number, placed: Placed): Promise<Toast | null> {
    const taken = await this.attachments.takeBack(id, placed)
    if (taken.kind === 'kept' && !canRetry(taken.why)) {
      this.attachments.drop(id)
      this.#leftPastes = [...this.#leftPastes, placed.paste]
    }
    return toldOf(taken, this.row?.agent ?? 'the agent')
  }

  #rowIn(agents: AgentRow[] | null) {
    return agents?.find((agent) => agent.pane === this.pane) ?? null
  }

  #missing(elsewhere: boolean, agents: AgentRow[] | null, closing: boolean) {
    if (elsewhere || (!closing && this.#lost(agents))) {
      this.leave()
      return true
    }
    return closing
  }

  #rebooted(row: AgentRow | null) {
    if (this.row !== null && row !== null && row.boot !== this.row.boot) {
      this.leave()
      return true
    }
    return false
  }

  #lost(agents: AgentRow[] | null) {
    return (agents !== null && !this.#starting) || this.row !== null
  }

  async press(key: KeyName): Promise<string | null> {
    if (!this.canPress) {
      return null
    }
    if (key === 'ctrl+c' && !this.interrupting) {
      void tap(this.#haptics)
      this.#arm()
      return null
    }
    return this.#send([key])
  }

  async pressOption(number: number): Promise<string | null> {
    const digit = digitOf(number)
    return digit === null ? null : this.press(digit)
  }

  async openTab(target: number): Promise<string | null> {
    const question = this.question
    const keys = arrowsTo(question?.card?.open ?? null, target)
    if (!this.canPress || keys.length === 0 || this.#holding(question)) {
      return null
    }
    const tabbed = { question, at: this.#clock.now() }
    this.#tabbedFrom = tabbed
    const failed = await this.#send(keys)
    if (failed !== null && this.#tabbedFrom === tabbed) {
      this.#tabbedFrom = null
    }
    return failed
  }

  #holding(question: Question | null) {
    const tabbed = this.#tabbedFrom
    return tabbed !== null && tabbed.question === question && this.#clock.now() - tabbed.at < TAB_HOLD_MS
  }

  async #send(keys: KeyName[]): Promise<string | null> {
    const row = this.row
    if (row === null) {
      return null
    }
    void tap(this.#haptics)
    this.#disarm()
    const failed = await deliver(() => this.#watched(this.#pressKey(this.pane, row.boot, keys)))
    return this.gone ? null : failed
  }

  #arm() {
    this.interrupting = true
    this.#cancelExpiry = this.#clock.after(INTERRUPT_WINDOW_MS, () => (this.interrupting = false))
  }

  #disarm() {
    this.#cancelExpiry()
    this.interrupting = false
  }

  leave() {
    this.gone = true
    this.row = null
    this.draft = ''
    this.outgoing = null
    this.unseen = null
    void this.attachments.release()
    this.#asked += 1
    this.#again = false
    this.#ask()
  }
}
