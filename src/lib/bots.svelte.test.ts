import { describe, expect, it, vi } from 'vitest'
import { BotsState } from './bots.svelte'
import { bot, CALLS, heard, later, line, LIST } from './botsFakes'

const loaded = async (calls = CALLS) => {
  const state = new BotsState(1, calls)
  await state.load()
  return state
}

describe('BotsState, the list', () => {
  it('has no list before it is read', () => {
    const state = new BotsState(1, CALLS)
    expect([state.bots, state.unread]).toEqual([null, 0])
  })

  it('adopts the list the getter gives for its own machine and counts the bots with news', async () => {
    const bots = vi.fn(() => Promise.resolve(LIST))
    const state = await loaded({ ...CALLS, bots })
    expect(bots.mock.calls).toEqual([[1]])
    expect([state.bots, state.unread]).toEqual([LIST, 1])
  })

  it('keeps an event seen before the getter answers', async () => {
    const read = later<typeof LIST | null>()
    const state = new BotsState(1, { ...CALLS, bots: () => read.promise })
    const loading = state.load()
    state.see({ machine: 1, bots: [bot('newer')] })
    read.settle(LIST)
    await loading
    expect(state.bots).toEqual([bot('newer')])
  })

  it('keeps nothing when the getter fails', async () => {
    const state = await loaded({ ...CALLS, bots: () => Promise.reject(new Error('gone')) })
    expect(state.bots).toBeNull()
  })

  it('ignores the list of another machine and forgets its own after a restart', async () => {
    const state = await loaded()
    state.see({ machine: 2, bots: [] })
    expect(state.bots).toEqual(LIST)
    state.see({ machine: 1, bots: null })
    expect(state.bots).toBeNull()
  })

  it('finds a bot by its id', async () => {
    const state = await loaded()
    expect(state.find('standup')).toEqual(LIST[1])
    expect(state.find('ghost')).toBeNull()
  })
})

describe('BotsState, what is heard', () => {
  it('changes the state of the bot until the next list', async () => {
    const state = await loaded()
    state.hear(heard({ bot: 'standup', state: 'thinking' }))
    expect(state.find('standup')?.state).toBe('thinking')
    expect(state.find('reviewer')).toEqual(LIST[0])
  })

  it('ignores a state for another machine or with no list yet', async () => {
    const state = await loaded()
    state.hear(heard({ machine: 2, bot: 'standup', state: 'thinking' }))
    expect(state.bots).toEqual(LIST)
    const empty = new BotsState(1, CALLS)
    empty.hear(heard({ state: 'thinking' }))
    expect(empty.bots).toBeNull()
  })

  it('passes a line to the chat that is open', async () => {
    const state = await loaded()
    const chat = state.chat('reviewer')
    chat.hear(heard({ line: line(1, 'you') }))
    state.hear(heard({ line: line(2, 'bot') }))
    expect(chat.lines.map((one) => one.id)).toEqual([1, 2])
  })
})

describe('BotsState, the chat', () => {
  it('keeps one chat for the bot that is open and makes a new one for another', async () => {
    const state = await loaded()
    const first = state.chat('reviewer')
    expect(state.chat('reviewer')).toBe(first)
    const other = state.chat('standup')
    expect(other).not.toBe(first)
    expect([other.machine, other.bot]).toEqual([1, 'standup'])
  })

  it('reads again after the machine reopened its agents, only for its own machine', async () => {
    const botHistory = vi.fn(CALLS.botHistory)
    const state = await loaded({ ...CALLS, botHistory })
    const stop = state.chat('reviewer').follow()
    await vi.waitFor(() => expect(botHistory).toHaveBeenCalledTimes(1))
    state.reopened(2)
    state.reopened(1)
    await vi.waitFor(() => expect(botHistory).toHaveBeenCalledTimes(2))
    expect(botHistory.mock.calls[1]).toEqual(['reviewer', { kind: 'after', id: 2 }])
    stop()
  })
})
