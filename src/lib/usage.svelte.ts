import type { AccountUsage_Serialize as AccountUsage, Usage_Serialize as Usage, commands } from './bindings'
import { CHOICES_UNANSWERED, ask } from './startForm.svelte'

export type UsageCalls = Pick<typeof commands, 'usage'>

export type Scope = 'machine' | 'every'

export type Shown = { usage: Usage | null; reading: boolean; error: string | null }

export const FRESH_FOR = 60_000

const NOTHING: Shown = { usage: null, reading: false, error: null }

export class UsageState {
  readonly machine: number
  #shown = $state.raw<Record<Scope, Shown>>({ machine: NOTHING, every: NOTHING })
  #fresh: Record<Scope, number | null> = { machine: null, every: null }
  #calls: UsageCalls
  #now: () => number

  constructor(machine: number, calls: UsageCalls, now: () => number = Date.now) {
    this.machine = machine
    this.#calls = calls
    this.#now = now
  }

  of(scope: Scope): Shown {
    return this.#shown[scope]
  }

  get accounts(): AccountUsage[] {
    return this.#shown.machine.usage?.accounts ?? []
  }

  async load(scope: Scope) {
    const at = this.#fresh[scope]
    if (at !== null && this.#now() - at < FRESH_FOR) {
      return
    }
    await this.retry(scope)
  }

  async retry(scope: Scope) {
    if (this.#shown[scope].reading) {
      return
    }
    this.#set(scope, { reading: true })
    if (this.#shown[scope].usage === null) {
      await this.#cached(scope)
    }
    const fresh = await ask(() => this.#calls.usage(scope === 'every', false), CHOICES_UNANSWERED)
    if (fresh.ok) {
      this.#fresh[scope] = this.#now()
      this.#set(scope, { usage: fresh.data, error: null, reading: false })
    } else {
      this.#set(scope, { error: fresh.error, reading: false })
    }
  }

  async #cached(scope: Scope) {
    const cached = await ask(() => this.#calls.usage(scope === 'every', true), CHOICES_UNANSWERED)
    if (cached.ok) {
      this.#set(scope, { usage: cached.data })
    }
  }

  #set(scope: Scope, change: Partial<Shown>) {
    this.#shown = { ...this.#shown, [scope]: { ...this.#shown[scope], ...change } }
  }
}
