import { describe, expect, it, vi } from 'vitest'
import type { Toast } from './bindings'
import { GONE, TodoState, type TodoCalls } from './todo.svelte'
import { CALLS, LIST, answer, item, never, refusal, stateOf } from './todoFakes'

type Sent = Awaited<ReturnType<TodoCalls['todoAdd']>>

const later = <T>() => {
  let settle: (value: T) => void = () => {}
  const promise = new Promise<T>((resolve) => (settle = resolve))
  return { promise, settle }
}

describe('TodoState, the list', () => {
  it('has no list before it is read', () => {
    const state = new TodoState(1, CALLS, () => {})
    expect(state.items).toBeNull()
    expect([state.pending, state.checked]).toEqual([[], []])
  })

  it('adopts the list the getter gives for its own machine', async () => {
    const todos = vi.fn<TodoCalls['todos']>(() => Promise.resolve(LIST))
    const state = await stateOf({ todos })
    expect(todos.mock.calls).toEqual([[1]])
    expect(state.items).toEqual(LIST)
  })

  it('keeps an event seen before the getter answers', async () => {
    const read = later<typeof LIST | null>()
    const state = new TodoState(1, { ...CALLS, todos: () => read.promise }, () => {})
    const loading = state.load()
    state.see({ machine: 1, todos: [item(9, 'Newer')] })
    read.settle(LIST)
    await loading
    expect(state.items).toEqual([item(9, 'Newer')])
  })

  it('keeps nothing when the getter fails', async () => {
    const state = await stateOf({ todos: () => Promise.reject(new Error('gone')) })
    expect(state.items).toBeNull()
  })

  it('ignores the list of another machine', async () => {
    const state = await stateOf()
    state.see({ machine: 2, todos: [] })
    expect(state.items).toEqual(LIST)
  })

  it('forgets the list after a restart', async () => {
    const state = await stateOf()
    state.see({ machine: 1, todos: null })
    expect(state.items).toBeNull()
  })

  it('splits the list into pending and checked, in its order', async () => {
    const state = await stateOf()
    expect(state.pending.map((shown) => shown.id)).toEqual([1, 2, 5])
    expect(state.checked.map((shown) => shown.id)).toEqual([6, 7])
  })
})

describe('TodoState, adding', () => {
  it('sends the trimmed draft and empties it', async () => {
    const todoAdd = vi.fn<TodoCalls['todoAdd']>(() => answer(null))
    const state = await stateOf({ todoAdd })
    state.draft = '  Write the release notes '
    await state.add()
    expect(todoAdd.mock.calls).toEqual([['Write the release notes']])
    expect([state.draft, state.adding, state.addError]).toEqual(['', false, null])
  })

  it.each(['', '   '])('sends nothing for the draft %j', async (draft) => {
    const todoAdd = vi.fn<TodoCalls['todoAdd']>(() => answer(null))
    const state = await stateOf({ todoAdd })
    state.draft = draft
    await state.add()
    expect(todoAdd).not.toHaveBeenCalled()
  })

  it('sends one add at a time', async () => {
    const todoAdd = vi.fn<TodoCalls['todoAdd']>(never)
    const state = await stateOf({ todoAdd })
    state.draft = 'Ship it'
    void state.add()
    void state.add()
    expect(state.adding).toBe(true)
    expect(todoAdd).toHaveBeenCalledTimes(1)
  })

  it('keeps the draft and says why when the add fails', async () => {
    const state = await stateOf({ todoAdd: () => refusal('the todo needs a text') })
    state.draft = 'Ship it'
    await state.add()
    expect([state.draft, state.adding, state.addError]).toEqual(['Ship it', false, 'the todo needs a text'])
  })

  it('clears the last failure on the next add', async () => {
    const state = await stateOf()
    state.addError = 'no machine is connected'
    state.draft = 'Ship it'
    await state.add()
    expect(state.addError).toBeNull()
  })

  it('keeps what was typed while the add was on its way', async () => {
    const sent = later<Sent>()
    const state = await stateOf({ todoAdd: () => sent.promise })
    state.draft = 'Ship it'
    const adding = state.add()
    state.draft = 'Ship it today'
    sent.settle({ status: 'ok', data: null })
    await adding
    expect(state.draft).toBe('Ship it today')
  })
})

describe('TodoState, editing', () => {
  const typed = async (draft: string, calls: Partial<TodoCalls> = {}, told: Toast[] = []) => {
    const state = await stateOf(calls, told)
    state.edit(LIST[0])
    if (state.editing !== null) {
      state.editing.draft = draft
    }
    return state
  }

  const shown = (state: TodoState) => state.pending[0].text

  it('opens the item with its text', async () => {
    const state = await stateOf()
    state.edit(LIST[1])
    expect(state.editing).toEqual({ id: 2, from: LIST[1].text, draft: LIST[1].text, error: null })
  })

  it('sends the trimmed text, closes the field and shows the text at once', async () => {
    const todoEdit = vi.fn<TodoCalls['todoEdit']>(never)
    const state = await typed('  Ship it ', { todoEdit })
    void state.saveEdit(1)
    expect(todoEdit.mock.calls).toEqual([[1, 'Ship it']])
    expect([state.editing, shown(state)]).toEqual([null, 'Ship it'])
  })

  it.each(['', '  ', LIST[0].text, ` ${LIST[0].text} `])('sends nothing for the text %j', async (draft) => {
    const todoEdit = vi.fn<TodoCalls['todoEdit']>(() => answer(null))
    const state = await typed(draft, { todoEdit })
    await state.saveEdit(1)
    expect(todoEdit).not.toHaveBeenCalled()
    expect([state.editing, shown(state)]).toEqual([null, LIST[0].text])
  })

  it('leaves the item as it was when cancelled, and has nothing left to save', async () => {
    const todoEdit = vi.fn<TodoCalls['todoEdit']>(() => answer(null))
    const state = await typed('Ship it', { todoEdit })
    state.cancelEdit()
    await state.saveEdit(1)
    expect(todoEdit).not.toHaveBeenCalled()
    expect([state.editing, shown(state)]).toEqual([null, LIST[0].text])
  })

  it('saves the open item when another one is opened, and only the one that is open', async () => {
    const todoEdit = vi.fn<TodoCalls['todoEdit']>(() => answer(null))
    const state = await typed('Ship it', { todoEdit })
    state.edit(LIST[1])
    await state.saveEdit(1)
    expect(todoEdit.mock.calls).toEqual([[1, 'Ship it']])
    expect(state.editing?.id).toBe(2)
  })

  it('keeps the saved text until the next list, then follows the list', async () => {
    const state = await typed('Ship it')
    await state.saveEdit(1)
    expect(shown(state)).toBe('Ship it')
    state.see({ machine: 1, todos: LIST })
    expect(shown(state)).toBe(LIST[0].text)
  })

  it('opens the field again with what was typed and why when the edit fails', async () => {
    const told: Toast[] = []
    const state = await typed('Ship it', { todoEdit: () => refusal('busy') }, told)
    await state.saveEdit(1)
    expect(state.editing).toEqual({ id: 1, from: LIST[0].text, draft: 'Ship it', error: 'busy' })
    expect([shown(state), told]).toEqual([LIST[0].text, []])
  })

  it('tells why in a toast when another item is being edited by then', async () => {
    const sent = later<Sent>()
    const told: Toast[] = []
    const state = await typed('Ship it', { todoEdit: () => sent.promise }, told)
    const saving = state.saveEdit(1)
    state.edit(LIST[1])
    sent.settle({ status: 'error', error: { code: 'failed', message: 'busy' } })
    await saving
    expect(state.editing?.id).toBe(2)
    expect(told).toEqual([{ level: 'error', message: 'busy' }])
  })

  it('keeps what is typed through a new list that still has the item', async () => {
    const state = await typed('Ship it')
    state.see({ machine: 1, todos: [item(1, 'Changed at the desk'), item(2, 'Other')] })
    expect(state.editing?.draft).toBe('Ship it')
  })

  it.each([
    ['the item goes', [LIST[1]]],
    ['the machine restarts', null],
  ])('closes the field and says so when %s', async (_, todos) => {
    const told: Toast[] = []
    const state = await typed('Ship it', {}, told)
    state.see({ machine: 1, todos })
    expect(state.editing).toBeNull()
    expect(told).toEqual([{ level: 'error', message: GONE }])
  })
})

describe('TodoState, checking', () => {
  it('checks a pending item off at once', async () => {
    const todoCheck = vi.fn<TodoCalls['todoCheck']>(never)
    const state = await stateOf({ todoCheck })
    void state.check(LIST[0])
    expect(todoCheck.mock.calls).toEqual([[1, true]])
    expect(state.ticked(LIST[0])).toBe(true)
  })

  it('puts a checked item back', async () => {
    const todoCheck = vi.fn<TodoCalls['todoCheck']>(() => answer(null))
    const state = await stateOf({ todoCheck })
    await state.check(LIST[3])
    expect(todoCheck.mock.calls).toEqual([[6, false]])
    expect(state.ticked(LIST[3])).toBe(false)
  })

  it('turns the box back and tells why when the check fails', async () => {
    const told: Toast[] = []
    const state = await stateOf({ todoCheck: () => refusal('there is no todo 1') }, told)
    await state.check(LIST[0])
    expect(state.ticked(LIST[0])).toBe(false)
    expect(told).toEqual([{ level: 'error', message: 'there is no todo 1' }])
  })

  it('keeps a confirmed mark until the next list, then follows the list', async () => {
    const state = await stateOf()
    await state.check(LIST[0])
    expect(state.ticked(LIST[0])).toBe(true)
    state.see({ machine: 1, todos: LIST })
    expect(state.ticked(LIST[0])).toBe(false)
  })

  it('keeps a mark still on its way through a new list', async () => {
    const state = await stateOf({ todoCheck: never })
    void state.check(LIST[0])
    state.see({ machine: 1, todos: LIST })
    expect(state.ticked(LIST[0])).toBe(true)
  })

  it('sends no done for an item the list still shows checked while it is put back', async () => {
    const todoCheck = vi.fn<TodoCalls['todoCheck']>(never)
    const state = await stateOf({ todoCheck })
    void state.check(LIST[3])
    await state.check(LIST[3])
    expect(todoCheck).toHaveBeenCalledOnce()
    expect(state.settling(LIST[3])).toBe(true)
  })

  it('lets a checked item be put back again once the last try failed', async () => {
    const todoCheck = vi.fn<TodoCalls['todoCheck']>(() => refusal('busy'))
    const state = await stateOf({ todoCheck })
    await state.check(LIST[3])
    expect(state.settling(LIST[3])).toBe(false)
    await state.check(LIST[3])
    expect(todoCheck).toHaveBeenCalledTimes(2)
    expect(todoCheck).toHaveBeenLastCalledWith(6, false)
  })

  it('lets a second tap win over the first', async () => {
    const first = later<Sent>()
    const todoCheck = vi.fn<TodoCalls['todoCheck']>(() => answer(null)).mockImplementationOnce(() => first.promise)
    const told: Toast[] = []
    const state = await stateOf({ todoCheck }, told)
    const tapped = state.check(LIST[0])
    await state.check(LIST[0])
    first.settle({ status: 'error', error: { code: 'failed', message: 'busy' } })
    await tapped
    expect(state.ticked(LIST[0])).toBe(false)
    expect(told).toEqual([{ level: 'error', message: 'busy' }])
  })
})
