import type {
  BotHeard_Serialize as BotHeard,
  BotHistory_Serialize as BotHistory,
  BotLine_Serialize as BotLine,
  BotPage,
  commands,
} from './bindings'
import { entriesOf, merged } from './bots'
import { type Earlier, type Outgoing, type Reading, withUnsent } from './chat.svelte'
import type { Threaded } from './thread'
import { deliver, messageOf } from './toasts'
import { withSaid } from './voice.svelte'

export type BotChatCalls = Pick<typeof commands, 'botHistory' | 'botSay' | 'botStop' | 'botSeen'>

export const LAST = 200

type Read = { kind: 'lines'; lines: BotLine[] } | { kind: 'unread'; reason: string }

const IDLE: Earlier = { kind: 'idle' }

export class BotChat implements Threaded {
  readonly machine: number
  readonly bot: string
  lines = $state.raw<BotLine[]>([])
  reading = $state<Reading>({ kind: 'loading' })
  cut = $state(false)
  draft = $state('')
  outgoing = $state<Outgoing | null>(null)
  reachable = $state(false)
  readonly earlier = IDLE
  readonly unseen = null
  #calls: BotChatCalls
  #following = false
  #busy = false
  #again = false
  #sentAfter = 0
  #marked: number | null = null
  #wanted = 0
  #marking = false

  constructor(machine: number, bot: string, calls: BotChatCalls) {
    this.machine = machine
    this.bot = bot
    this.#calls = calls
  }

  get conversation() {
    return { messages: entriesOf(this.lines) }
  }

  get sending() {
    return this.outgoing?.state === 'sending'
  }

  get shownSend(): Outgoing | null {
    const outgoing = this.outgoing
    const answered = this.lines.some((line) => line.kind === 'you' && line.id > this.#sentAfter)
    return outgoing?.state === 'sending' && answered ? null : outgoing
  }

  get canSend() {
    return this.draft.trim() !== '' && this.#free()
  }

  get canSay() {
    return this.#free()
  }

  get canRetry() {
    return this.outgoing?.state === 'failed' && this.#free()
  }

  #free() {
    return this.reachable && !this.sending
  }

  #last() {
    return this.lines.at(-1)?.id ?? 0
  }

  see(reachable: boolean) {
    this.reachable = reachable
  }

  readEarlier() {}

  retryEarlier() {}

  sawNew() {}

  follow() {
    this.#following = true
    void this.refresh()
    return () => {
      this.#following = false
    }
  }

  reopened() {
    if (this.#following) {
      void this.refresh()
    }
  }

  hear(event: BotHeard) {
    const line = event.line
    if (event.machine !== this.machine || event.bot !== this.bot || line === null) {
      return
    }
    const held = this.lines.some((one) => one.id === line.id)
    if (held || this.reading.kind !== 'read' || line.id === this.#last() + 1) {
      this.lines = merged(this.lines, [line])
    } else if (this.#following) {
      void this.refresh()
    }
  }

  async refresh() {
    if (this.#busy) {
      this.#again = true
      return
    }
    this.#busy = true
    while (this.#busy) {
      this.#again = false
      await this.#read()
      this.#busy = this.#again
    }
  }

  async #read() {
    const first = this.reading.kind !== 'read'
    const page: BotPage = first ? { kind: 'last' } : { kind: 'after', id: this.#last() }
    const read = await this.#history(page)
    if (read.kind === 'unread') {
      this.reading = first ? { kind: 'unreadable', reason: read.reason } : this.reading
      return
    }
    this.lines = merged(this.lines, read.lines)
    if (first) {
      this.cut = read.lines.length >= LAST
      this.reading = { kind: 'read' }
    }
  }

  async #history(page: BotPage): Promise<Read> {
    try {
      const answer = await this.#calls.botHistory(this.bot, page)
      return answer.status === 'ok' ? lined(answer.data) : { kind: 'unread', reason: answer.error.message }
    } catch (error) {
      return { kind: 'unread', reason: messageOf(error) }
    }
  }

  async send() {
    if (!this.canSend) {
      return
    }
    const text = this.draft
    this.draft = ''
    await this.#deliver(text)
  }

  hears() {
    return async (text: string) => {
      this.draft = withSaid(this.draft, text)
      await this.send()
      return null
    }
  }

  async retry() {
    if (this.canRetry && this.outgoing !== null) {
      await this.#deliver(this.outgoing.text)
    }
  }

  edit() {
    if (this.outgoing?.state !== 'failed') {
      return
    }
    this.draft = withUnsent(this.outgoing.text, this.draft)
    this.outgoing = null
  }

  async #deliver(text: string) {
    const bubble: Outgoing = { text, chips: [], state: 'sending', reason: null }
    this.outgoing = bubble
    this.#sentAfter = this.#last()
    let said: BotLine | null = null
    const failed = await deliver(async () => {
      const answer = await this.#calls.botSay(this.bot, text)
      said = answer.status === 'ok' ? answer.data : null
      return answer
    })
    if (failed !== null) {
      this.outgoing = { ...bubble, state: 'failed', reason: failed }
      return
    }
    this.lines = said === null ? this.lines : merged(this.lines, [said])
    this.outgoing = null
  }

  stop() {
    return deliver(() => this.#calls.botStop(this.bot))
  }

  async markSeen(unread: number) {
    this.#wanted = unread
    if (unread <= 0) {
      this.#marked = null
      return
    }
    if (unread === this.#marked || this.#marking) {
      return
    }
    this.#marking = true
    this.#marked = unread
    const failed = await deliver(() => this.#calls.botSeen(this.bot))
    this.#marking = false
    this.#marked = failed === null ? this.#marked : null
    if (this.#wanted !== unread) {
      await this.markSeen(this.#wanted)
    }
  }
}

const lined = (history: BotHistory): Read => ({ kind: 'lines', lines: history.lines })
