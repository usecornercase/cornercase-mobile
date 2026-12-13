import { describe, expect, it, vi } from 'vitest'
import type { Toast } from './bindings'
import { TodoState, type TodoCalls } from './todo.svelte'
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
