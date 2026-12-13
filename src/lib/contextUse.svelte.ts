import type { ContextUse_Serialize as ContextUse, commands } from './bindings'
import { CHOICES_UNANSWERED, ask } from './startForm.svelte'

export type ContextCalls = { read: typeof commands.contextUse }

const SECOND = 1_000

export class ContextState {
  readonly pane: number
  use = $state.raw<ContextUse | null>(null)
  readAt = $state<number | null>(null)
  loading = $state(false)
  failed = $state<string | null>(null)
  #calls: ContextCalls
  #now: () => number

  constructor(pane: number, calls: ContextCalls, now: () => number = Date.now) {
    this.pane = pane
    this.#calls = calls
    this.#now = now
  }

  async ask(boot: string) {
    if (this.loading) {
      return
    }
    this.loading = true
    this.failed = null
    if (this.use === null) {
      await this.#read(boot, true)
    }
    this.failed = await this.#read(boot, false)
    this.loading = false
  }

  async #read(boot: string, cached: boolean): Promise<string | null> {
    const answer = await ask(() => this.#calls.read(this.pane, boot, cached), CHOICES_UNANSWERED)
    if (!answer.ok) {
      return answer.error
    }
    this.use = answer.data
    if (answer.data.age !== null) {
      this.readAt = this.#now() - answer.data.age * SECOND
    }
    return null
  }
}
