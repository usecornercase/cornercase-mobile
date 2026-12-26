import type {
  TodoItem_Serialize as TodoItem,
  TodosChanged_Serialize as TodosChanged,
  Toast,
  commands,
} from './bindings'
import { type Marks, settled, unsettled } from './marks'
import { deliver } from './toasts'

export type TodoCalls = Pick<typeof commands, 'todos' | 'todoAdd' | 'todoCheck' | 'todoEdit'>

export type Editing = { id: number; from: string; draft: string; done: boolean; tapped: boolean }

export const GONE = 'The item you were editing is no longer on the list.'
export const CHANGED = 'The item changed on the machine while you edited it, so it was not saved.'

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
    return this.#shown().filter((item) => !this.#off(item))
  }

  get checked(): TodoItem[] {
    return this.#shown().filter((item) => this.#off(item))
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
    const from = this.#fed(item.id)?.text ?? item.text
    this.editing = { id: item.id, from, draft: item.text, done: item.done, tapped: true }
  }

  cancelEdit() {
    this.editing = null
  }

  async saveEdit(item: number) {
    const edited = this.editing
    if (edited?.id !== item) {
      return
    }
    const text = edited.draft.trim()
    const same = text === '' || text === this.#wanted(edited)
    if (!same && this.#changed(edited)) {
      edited.from = this.#fed(item)?.text ?? ''
      this.#tell({ level: 'error', message: CHANGED })
      return
    }
    this.editing = null
    if (!same) {
      await this.#save(edited, text)
    }
  }

  async #save(edited: Editing, text: string) {
    const id = ++this.#nextMark
    this.#texts = { ...this.#texts, [edited.id]: { text, id, settled: false } }
    const failed = await deliver(() => this.#calls.todoEdit(edited.id, text))
    const replaced = (this.#texts[edited.id]?.id ?? id) !== id
    this.#texts = settled(this.#texts, String(edited.id), id, failed !== null)
    if (failed !== null && !replaced) {
      this.#unsaved(edited, failed)
    }
  }

  #unsaved(edited: Editing, reason: string) {
    this.#tell({ level: 'error', message: reason })
    if (this.editing === null && this.#fed(edited.id) !== undefined) {
      this.editing = { ...edited, tapped: false }
    }
  }

  #fed(id: number) {
    return this.items?.find((item) => item.id === id)
  }

  #wanted({ id, from }: Editing) {
    return this.#texts[id]?.text ?? from
  }

  #changed({ id, from }: Editing) {
    return this.#texts[id] === undefined && this.#fed(id)?.text !== from
  }

  #off(item: TodoItem) {
    return this.editing?.id === item.id ? this.editing.done : item.done
  }

  #shown(): TodoItem[] {
    return (this.items ?? []).map((item) => ({ ...item, text: this.#texts[item.id]?.text ?? item.text }))
  }

  #adopt(items: TodoItem[] | null) {
    this.items = items
    this.#marks = unsettled(this.#marks)
    const before = this.#texts
    const unread = Object.entries(unsettled(before)).filter(([id, { text }]) => this.#fed(Number(id))?.text !== text)
    this.#texts = Object.fromEntries(unread)
    if (this.editing !== null) {
      this.#follow(this.editing, this.editing.id in before && !(this.editing.id in this.#texts))
    }
  }

  #follow(edited: Editing, saved: boolean) {
    const fed = this.#fed(edited.id)
    if (fed === undefined) {
      this.editing = null
      this.#tell({ level: 'error', message: GONE })
    } else if (saved) {
      edited.from = fed.text
    }
  }

  #settle(item: number, id: number, failed: string | null) {
    if (failed !== null) {
      this.#tell({ level: 'error', message: failed })
    }
    this.#marks = settled(this.#marks, String(item), id, failed !== null)
  }
}
