import type { TodoItem_Serialize as TodoItem, Toast } from './bindings'
import { TodoState, type TodoCalls } from './todo.svelte'
import { answer } from './usageFakes'

export { answer, never, refusal } from './usageFakes'

export const item = (id: number, text: string, done = false): TodoItem => ({ id, text, done })

export const LIST: TodoItem[] = [
  item(1, 'Show the order number on the confirmation page'),
  item(2, 'Try the recap at Monday’s stand-up'),
  item(5, 'Clean the old worktrees'),
  item(6, 'Move the forecast cache to Swift 6', true),
  item(7, 'Round the cart totals to the cent', true),
]

export const CALLS: TodoCalls = {
  todos: () => Promise.resolve(LIST),
  todoAdd: () => answer(null),
  todoCheck: () => answer(null),
  todoEdit: () => answer(null),
}

export const stateOf = async (calls: Partial<TodoCalls> = {}, told: Toast[] = []) => {
  const state = new TodoState(1, { ...CALLS, ...calls }, (toast) => told.push(toast))
  await state.load()
  return state
}
