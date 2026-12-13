import type {
  TodoItem_Serialize as TodoItem,
  TodosChanged_Serialize as TodosChanged,
  Toast,
  commands,
} from './bindings'
import { type Marks, settled, unsettled } from './marks'
import { deliver } from './toasts'

export type TodoCalls = Pick<typeof commands, 'todos' | 'todoAdd' | 'todoCheck'>

type Mark = { done: boolean; id: number; settled: boolean }

export class TodoState {
  readonly machine: number
  items = $state.raw<TodoItem[] | null>(null)
  draft = $state('')
  adding = $state(false)
  addError = $state<string | null>(null)
  unfolded = $state(false)
  #marks = $state.raw<Marks<Mark>>({})
  #calls: TodoCalls
  #tell: (toast: Toast) => void
  #nextMark = 0
  #seen = false

  constructor(machine: number, calls: TodoCalls, tell: (toast: Toast) => void) {
    this.machine = machine
    this.#calls = calls
    this.#tell = tell
  }

  get pending(): TodoItem[] {
    return (this.items ?? []).filter((item) => !item.done)
  }

  get checked(): TodoItem[] {
    return (this.items ?? []).filter((item) => item.done)
  }

  ticked(item: TodoItem) {
    return this.#marks[item.id]?.done ?? item.done
  }

  settling(item: TodoItem) {
    return item.done && !this.ticked(item)
  }

  async load() {
    let listed: TodoItem[] | null
    try {
      listed = await this.#calls.todos(this.machine)
    } catch {
      return
    }
    if (!this.#seen) {
      this.#adopt(listed)
    }
  }

  see(event: TodosChanged) {
    if (event.machine !== this.machine) {
      return
    }
    this.#seen = true
    this.#adopt(event.todos)
  }

  async add() {
    const text = this.draft.trim()
    if (this.adding || text === '') {
      return
    }
    this.adding = true
    this.addError = null
    const failed = await deliver(() => this.#calls.todoAdd(text))
    this.adding = false
    if (failed !== null) {
      this.addError = failed
    } else if (this.draft.trim() === text) {
      this.draft = ''
    }
  }

  async check(item: TodoItem) {
    if (this.settling(item)) {
      return
    }
    const done = !this.ticked(item)
    const id = ++this.#nextMark
    this.#marks = { ...this.#marks, [item.id]: { done, id, settled: false } }
    const failed = await deliver(() => this.#calls.todoCheck(item.id, done))
    this.#settle(item.id, id, failed)
  }

  #adopt(items: TodoItem[] | null) {
    this.items = items
    this.#marks = unsettled(this.#marks)
  }

  #settle(item: number, id: number, failed: string | null) {
    if (failed !== null) {
      this.#tell({ level: 'error', message: failed })
    }
    this.#marks = settled(this.#marks, String(item), id, failed !== null)
  }
}
