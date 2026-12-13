import type { Shown_Serialize as Shown, commands } from './bindings'
import { CHOICES_UNANSWERED, ask } from './startForm.svelte'

export type ShowCalls = Pick<typeof commands, 'queueShow'>

export type RunShown = { run: Shown | null; reading: boolean; error: string | null }

export class RunState {
  readonly machine: number
  readonly id: number
  #shown = $state.raw<RunShown>({ run: null, reading: false, error: null })
  #loaded = false
  #stopped = false
  #calls: ShowCalls

  constructor(machine: number, id: number, calls: ShowCalls) {
    this.machine = machine
    this.id = id
    this.#calls = calls
  }

  get shown(): RunShown {
    return this.#shown
  }

  async load() {
    if (this.#loaded) {
      return
    }
    this.#loaded = true
    await this.retry()
  }

  async retry() {
    if (this.#shown.reading || this.#stopped) {
      return
    }
    this.#shown = { ...this.#shown, reading: true, error: null }
    const reply = await ask(() => this.#calls.queueShow(this.id), CHOICES_UNANSWERED)
    if (this.#stopped) {
      return
    }
    this.#shown = reply.ok
      ? { run: reply.data, reading: false, error: null }
      : { ...this.#shown, reading: false, error: reply.error }
  }

  stop() {
    this.#stopped = true
  }
}
