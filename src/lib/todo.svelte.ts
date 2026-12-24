import type {
  TodoItem_Serialize as TodoItem,
  TodosChanged_Serialize as TodosChanged,
  Toast,
  commands,
} from './bindings'
import { type Marks, settled, unsettled } from './marks'
import { deliver } from './toasts'

export type TodoCalls = Pick<typeof commands, 'todos' | 'todoAdd' | 'todoCheck' | 'todoEdit'>

export type Editing = { id: number; from: string; draft: string; error: string | null }

export const GONE = 'The item you were editing is no longer on the list.'

type Mark = { done: boolean; id: number; settled: boolean }

type Retext = { text: string; id: number; settled: boolean }

export class TodoState {
  readonly machine: number
  items = $state.raw<TodoItem[] | null>(null)
  draft = $state('')
  adding = $state(false)
  addError = $state<string | null>(null)
  unfolded = $state(false)
  editing = $state<Editing | null>(null)
  #marks = $state.raw<Marks<Mark>>({})
  #texts = $state.raw<Marks<Retext>>({})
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
    return this.#shown().filter((item) => !item.done)
  }

  get checked(): TodoItem[] {
    return this.#shown().filter((item) => item.done)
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

  edit(item: TodoItem) {
    if (this.editing !== null) {
      void this.saveEdit(this.editing.id)
    }
    this.editing = { id: item.id, from: item.text, draft: item.text, error: null }
  }

  cancelEdit() {
    this.editing = null
  }

  async saveEdit(item: number) {
    const edited = this.editing
    if (edited?.id !== item) {
      return
    }
    this.editing = null
    const text = edited.draft.trim()
    if (text === '' || text === edited.from) {
      return
    }
    const id = ++this.#nextMark
    this.#texts = { ...this.#texts, [edited.id]: { text, id, settled: false } }
    const failed = await deliver(() => this.#calls.todoEdit(edited.id, text))
    this.#texts = settled(this.#texts, String(edited.id), id, failed !== null)
    if (failed !== null) {
      this.#unsaved({ ...edited, error: failed })
    }
  }

  #unsaved(edited: Editing) {
    if (this.editing === null && this.#holds(edited.id)) {
      this.editing = edited
    } else {
      this.#tell({ level: 'error', message: edited.error ?? '' })
    }
  }

  #holds(id: number) {
    return this.items?.some((item) => item.id === id) ?? false
  }

  #shown(): TodoItem[] {
    return (this.items ?? []).map((item) => ({ ...item, text: this.#texts[item.id]?.text ?? item.text }))
  }

  #adopt(items: TodoItem[] | null) {
    this.items = items
    this.#marks = unsettled(this.#marks)
    this.#texts = unsettled(this.#texts)
    if (this.editing !== null && !this.#holds(this.editing.id)) {
      this.editing = null
      this.#tell({ level: 'error', message: GONE })
    }
  }

  #settle(item: number, id: number, failed: string | null) {
    if (failed !== null) {
      this.#tell({ level: 'error', message: failed })
    }
    this.#marks = settled(this.#marks, String(item), id, failed !== null)
  }
}
