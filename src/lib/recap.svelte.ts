import type { Range, Recap_Serialize as Recap, commands } from './bindings'
import { CHOICES_UNANSWERED, ask } from './startForm.svelte'

export type RecapCalls = Pick<typeof commands, 'recap'>

export type Shown = { recap: Recap | null; reading: boolean; error: string | null }

export const FRESH_FOR = 60_000

const UNREAD: Shown = { recap: null, reading: false, error: null }

const unread = (): Record<Range, Shown> => ({ now: UNREAD, yesterday: UNREAD, week: UNREAD })

export class RecapState {
  readonly machine: number
  range = $state<Range>('now')
  #shown = $state.raw(unread())
  #answered: Partial<Record<Range, number>> = {}
  #calls: RecapCalls
  #now: () => number

  constructor(machine: number, calls: RecapCalls, now: () => number = Date.now) {
    this.machine = machine
    this.#calls = calls
    this.#now = now
  }

  of(range: Range): Shown {
    return this.#shown[range]
  }

  async load(range: Range) {
    const answered = this.#answered[range]
    if (answered === undefined || this.#now() - answered >= FRESH_FOR) {
      await this.ask(range, false)
    }
  }

  async ask(range: Range, fresh: boolean) {
    if (this.#shown[range].reading) {
      return
    }
    this.#change(range, { reading: true })
    const reply = await ask(() => this.#calls.recap(range, fresh), CHOICES_UNANSWERED)
    if (!reply.ok) {
      this.#change(range, { reading: false, error: reply.error })
      return
    }
    this.#answered[range] = this.#now()
    this.#change(range, { reading: false, error: null, recap: reply.data })
  }

  #change(range: Range, change: Partial<Shown>) {
    this.#shown = { ...this.#shown, [range]: { ...this.#shown[range], ...change } }
  }
}
