import { SvelteMap } from 'svelte/reactivity'
import type { AgentModels } from './bindings'
import type { Choices, Reply } from './startForm.svelte'

export type ModelsReader = (agent: string) => Promise<Reply<AgentModels>>

export const ANOTHER_MODEL = ' another'

export const modelChoice = (models: string[], model: string, another: boolean) => {
  const typed = model.trim()
  return another || (typed !== '' && !models.includes(typed)) ? ANOTHER_MODEL : typed
}

export class StartModels {
  #read: ModelsReader
  #known = new SvelteMap<string, Choices<string>>()
  #generation = 0

  constructor(read: ModelsReader) {
    this.#read = read
  }

  async read(agent: string) {
    const kind = this.#known.get(agent)?.kind
    if (agent === '' || kind === 'loading' || kind === 'ready') {
      return
    }
    const generation = this.#generation
    this.#known.set(agent, { kind: 'loading' })
    const reply = await this.#read(agent)
    if (generation === this.#generation) {
      this.#known.set(agent, reply.ok ? { kind: 'ready', items: reply.data.models } : { kind: 'failed', reason: reply.error })
    }
  }

  of(agent: string): string[] {
    const known = this.#known.get(agent)
    return known?.kind === 'ready' ? known.items : []
  }

  forget() {
    this.#generation += 1
    this.#known.clear()
  }
}
