import { SvelteSet } from 'svelte/reactivity'
import type { Answer } from './addMachine.svelte'
import type { commands } from './bindings'
import { runs, type Entry } from './scheduled'
import { CHOICES_UNANSWERED, ask } from './startForm.svelte'
import type { Told } from './toasts'

export type QueueCalls = Pick<typeof commands, 'queueRun' | 'queuePause' | 'queueResume'>

type Call = () => Promise<Answer<null>>

export class Scheduling {
  #busy = new SvelteSet<number>()
  #answered = new SvelteSet<number>()
  #lists = 0
  #calls: QueueCalls
  #toast: (toast: Told) => void

  constructor(calls: QueueCalls, toast: (toast: Told) => void) {
    this.#calls = calls
    this.#toast = toast
  }

  busy(id: number) {
    return this.#busy.has(id)
  }

  async run(entry: Entry, entries: Entry[]) {
    const id = runs(entry, entries)
    if (id !== null) {
      await this.#act(entry.id, () => this.#calls.queueRun(id))
    }
  }

  async pause(routine: Entry) {
    const calls = this.#calls
    await this.#act(routine.id, () => (routine.paused ? calls.queueResume(routine.id) : calls.queuePause(routine.id)))
  }

  seen() {
    this.#lists += 1
    this.#answered.forEach((id) => this.#busy.delete(id))
    this.#answered.clear()
  }

  async #act(id: number, call: Call) {
    if (this.#busy.has(id)) {
      return
    }
    this.#busy.add(id)
    const lists = this.#lists
    const reply = await ask(call, CHOICES_UNANSWERED)
    if (!reply.ok) {
      this.#busy.delete(id)
      this.#toast({ level: 'error', message: reply.error })
    } else if (lists === this.#lists) {
      this.#answered.add(id)
    } else {
      this.#busy.delete(id)
    }
  }
}
