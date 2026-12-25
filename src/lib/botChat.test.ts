import { describe, expect, it, vi } from 'vitest'
import type { BotChatCalls } from './botChat.svelte'
import { LAST } from './botChat.svelte'
import chatSource from './botChat.svelte.ts?raw'
import { answer, chatOf, heard, history, later, line, never, refusal } from './botsFakes'

type Said = Awaited<ReturnType<BotChatCalls['botSay']>>
type Read = Awaited<ReturnType<BotChatCalls['botHistory']>>

const CHAT_HISTORY = () => history([line(1, 'you'), line(2, 'bot')])

const ids = (chat: ReturnType<typeof chatOf>) => chat.lines.map((one) => one.id)

const followed = async (calls: Partial<BotChatCalls> = {}, reachable = true) => {
  const chat = chatOf(calls, reachable)
  chat.follow()
  await vi.waitFor(() => expect(chat.reading.kind).not.toBe('loading'))
  return chat
}

describe('BotChat, the first read', () => {
  it('reads the last lines and draws them as the thread, without steps', async () => {
    const botHistory = vi.fn(() => history([line(1, 'you'), line(2, 'step'), line(3, 'bot')]))
    const chat = await followed({ botHistory })
    expect(botHistory.mock.calls).toEqual([['reviewer', { kind: 'last' }]])
    expect(chat.reading).toEqual({ kind: 'read' })
    expect(chat.conversation.messages.map((message) => message.id)).toEqual([1, 3])
    expect(chat.cut).toBe(false)
  })

  it('says why the chat cannot be read', async () => {
    const chat = await followed({ botHistory: () => refusal('no bot reviewer') })
    expect(chat.reading).toEqual({ kind: 'unreadable', reason: 'no bot reviewer' })
  })

  it('says why when the read throws', async () => {
    const chat = await followed({ botHistory: () => Promise.reject(new Error('dropped')) })
    expect(chat.reading).toEqual({ kind: 'unreadable', reason: 'dropped' })
  })

  it('knows the chat was cut when it got the most lines it asks for', async () => {
    const lines = Array.from({ length: LAST }, (_, at) => line(at + 1, 'bot'))
    const chat = await followed({ botHistory: () => history(lines) })
    expect(chat.cut).toBe(true)
  })

  it('has no earlier page, no unseen mark and nothing to do for them', () => {
    const chat = chatOf()
    chat.readEarlier()
    chat.retryEarlier()
    chat.sawNew()
    expect([chat.earlier, chat.unseen]).toEqual([{ kind: 'idle' }, null])
  })
})

describe('BotChat, following', () => {
  it('reads what came after the last line when it is shown again', async () => {
    const botHistory = vi.fn(CHAT_HISTORY)
    const chat = await followed({ botHistory })
    const stop = chat.follow()
    await vi.waitFor(() => expect(botHistory).toHaveBeenCalledTimes(2))
    expect(botHistory.mock.calls[1]).toEqual(['reviewer', { kind: 'after', id: 2 }])
    stop()
  })

  it('keeps the lines it held when a later read fails', async () => {
    let calls = 0
    const chat = await followed({
      botHistory: () => (++calls === 1 ? history([line(1, 'you')]) : refusal('busy')),
    })
    chat.follow()
    await vi.waitFor(() => expect(calls).toBe(2))
    expect([ids(chat), chat.reading]).toEqual([[1], { kind: 'read' }])
  })

  it('reads once more, not twice at once, when asked while reading', async () => {
    const read = later<Read>()
    const botHistory = vi.fn(() => read.promise)
    const chat = chatOf({ botHistory })
    chat.follow()
    void chat.refresh()
    void chat.refresh()
    expect(botHistory).toHaveBeenCalledTimes(1)
    read.settle({ status: 'ok', data: { lines: [line(1, 'you')] } })
    await vi.waitFor(() => expect(botHistory).toHaveBeenCalledTimes(2))
  })
})

describe('BotChat, what is heard', () => {
  it('holds no $derived, which would freeze once the screen that made the chat is gone', () => {
    expect(chatSource).not.toContain('$derived')
  })

  it('draws a line heard after the conversation was read', async () => {
    const chat = await followed()
    expect(chat.conversation.messages.map((message) => message.id)).toEqual([1, 2])
    chat.hear(heard({ line: line(3, 'bot') }))
    expect(chat.conversation.messages.map((message) => message.id)).toEqual([1, 2, 3])
  })

  it('adds the next line and replaces one it holds', async () => {
    const chat = await followed()
    chat.hear(heard({ line: line(3, 'bot', 'first') }))
    chat.hear(heard({ line: line(3, 'bot', 'again') }))
    expect(chat.lines.map((one) => [one.id, one.text])).toEqual([
      [1, 'line 1'],
      [2, 'line 2'],
      [3, 'again'],
    ])
  })

  it('reads after the last line it holds when the ids jump', async () => {
    const botHistory = vi.fn(CHAT_HISTORY)
    const chat = await followed({ botHistory })
    chat.hear(heard({ line: line(5, 'bot') }))
    await vi.waitFor(() => expect(botHistory).toHaveBeenCalledTimes(2))
    expect(botHistory.mock.calls[1]).toEqual(['reviewer', { kind: 'after', id: 2 }])
    expect(ids(chat)).toEqual([1, 2])
  })

  it('waits to be shown before it reads a jump', async () => {
    const botHistory = vi.fn(CHAT_HISTORY)
    const chat = chatOf({ botHistory })
    const stop = chat.follow()
    await vi.waitFor(() => expect(chat.reading.kind).toBe('read'))
    stop()
    chat.hear(heard({ line: line(7, 'bot') }))
    expect([botHistory.mock.calls.length, ids(chat)]).toEqual([1, [1, 2]])
  })

  it('merges a line heard before the first read answers', async () => {
    const read = later<Read>()
    const chat = chatOf({ botHistory: () => read.promise })
    chat.follow()
    chat.hear(heard({ line: line(3, 'bot') }))
    read.settle({ status: 'ok', data: { lines: [line(1, 'you'), line(2, 'bot')] } })
    await vi.waitFor(() => expect(chat.reading.kind).toBe('read'))
    expect(ids(chat)).toEqual([1, 2, 3])
  })

  it.each([
    ['another machine', heard({ machine: 2, line: line(3, 'bot') })],
    ['another bot', heard({ bot: 'standup', line: line(3, 'bot') })],
    ['a state alone', heard({ state: 'thinking' })],
  ])('ignores %s', async (_, event) => {
    const chat = await followed()
    chat.hear(event)
    expect(ids(chat)).toEqual([1, 2])
  })

  it('reads after the last line once the machine reopened, while shown', async () => {
    const botHistory = vi.fn(CHAT_HISTORY)
    const chat = await followed({ botHistory })
    chat.reopened()
    await vi.waitFor(() => expect(botHistory).toHaveBeenCalledTimes(2))
    expect(botHistory.mock.calls[1]).toEqual(['reviewer', { kind: 'after', id: 2 }])
  })
})

describe('BotChat, sending', () => {
  it('sends only a text while the bot is there and nothing is on its way', () => {
    const chat = chatOf()
    expect(chat.canSend).toBe(false)
    chat.draft = '  '
    expect(chat.canSend).toBe(false)
    chat.draft = 'and #42?'
    expect(chat.canSend).toBe(true)
    chat.see(false)
    expect(chat.canSend).toBe(false)
  })

  it('shows the bubble at once, then takes the line cornercase gave', async () => {
    const said = later<Said>()
    const botSay = vi.fn(() => said.promise)
    const chat = await followed({ botSay })
    chat.draft = 'and #42?'
    const sending = chat.send()
    expect([chat.draft, chat.shownSend?.state, chat.shownSend?.text, chat.canSend]).toEqual(['', 'sending', 'and #42?', false])
    expect(botSay.mock.calls).toEqual([['reviewer', 'and #42?']])
    said.settle({ status: 'ok', data: line(3, 'you', 'and #42?') })
    await sending
    expect([chat.outgoing, ids(chat)]).toEqual([null, [1, 2, 3]])
  })

  it('never draws the bubble twice once its line came first through the events', async () => {
    const chat = await followed({ botSay: never })
    chat.draft = 'and #42?'
    void chat.send()
    chat.hear(heard({ line: line(3, 'you', 'and #42?') }))
    expect([chat.outgoing?.state, chat.shownSend]).toEqual(['sending', null])
  })

  it('keeps the bubble for a line of the bot that came while it was sent', async () => {
    const chat = await followed({ botSay: never })
    chat.draft = 'and #42?'
    void chat.send()
    chat.hear(heard({ line: line(3, 'bot', 'still answering') }))
    expect(chat.shownSend?.state).toBe('sending')
  })

  it('offers Retry and Edit when the send fails, and Retry sends the same text', async () => {
    const answers = [refusal('no bot reviewer'), answer(line(3, 'you', 'and #42?'))]
    const botSay = vi.fn(() => answers.shift() ?? never())
    const chat = await followed({ botSay })
    chat.draft = 'and #42?'
    await chat.send()
    expect([chat.shownSend?.state, chat.shownSend?.reason, chat.canRetry]).toEqual(['failed', 'no bot reviewer', true])
    await chat.retry()
    expect(botSay.mock.calls).toEqual([
      ['reviewer', 'and #42?'],
      ['reviewer', 'and #42?'],
    ])
    expect(chat.outgoing).toBeNull()
  })

  it('says why a send threw', async () => {
    const chat = await followed({ botSay: () => Promise.reject(new Error('dropped')) })
    chat.draft = 'hi'
    await chat.send()
    expect(chat.outgoing?.reason).toBe('dropped')
  })

  it('puts a failed text back in front of the draft on Edit', async () => {
    const chat = await followed({ botSay: () => refusal('offline') })
    chat.draft = 'and #42?'
    await chat.send()
    chat.draft = 'also #43'
    chat.edit()
    expect([chat.draft, chat.outgoing]).toEqual(['and #42?\n\nalso #43', null])
  })

  it('does nothing on Retry or Edit without a failed send', async () => {
    const botSay = vi.fn(never)
    const chat = await followed({ botSay })
    chat.draft = 'kept'
    chat.edit()
    await chat.retry()
    void chat.send()
    expect([chat.draft, botSay.mock.calls.length]).toEqual(['', 1])
    chat.edit()
    expect(chat.outgoing?.state).toBe('sending')
  })

  it('keeps a failed send while the machine is away', async () => {
    const chat = await followed({ botSay: () => refusal('offline') })
    chat.draft = 'hi'
    await chat.send()
    chat.see(false)
    expect(chat.canRetry).toBe(false)
  })
})

describe('BotChat, stopping', () => {
  it('stops the turn and gives back why it could not', async () => {
    const botStop = vi.fn(() => refusal('no bot reviewer'))
    const chat = chatOf({ botStop })
    expect(await chat.stop()).toBe('no bot reviewer')
    expect(botStop.mock.calls).toEqual([['reviewer']])
    expect(await chatOf().stop()).toBeNull()
  })
})

describe('BotChat, marking seen', () => {
  it('marks the answers seen once per count, never at zero', async () => {
    const botSeen = vi.fn(() => answer(null))
    const chat = chatOf({ botSeen })
    await chat.markSeen(0)
    await chat.markSeen(2)
    await chat.markSeen(2)
    await chat.markSeen(3)
    expect(botSeen.mock.calls).toEqual([['reviewer'], ['reviewer']])
  })

  it('never marks twice at a time, and marks the count that came meanwhile', async () => {
    const seen = later<Awaited<ReturnType<BotChatCalls['botSeen']>>>()
    const botSeen = vi.fn(() => seen.promise)
    const chat = chatOf({ botSeen })
    const marking = chat.markSeen(1)
    void chat.markSeen(2)
    expect(botSeen).toHaveBeenCalledTimes(1)
    seen.settle({ status: 'ok', data: null })
    await marking
    expect(botSeen).toHaveBeenCalledTimes(2)
  })

  it('marks the same count again once it fell to zero in between', async () => {
    const botSeen = vi.fn(() => answer(null))
    const chat = chatOf({ botSeen })
    await chat.markSeen(1)
    await chat.markSeen(0)
    await chat.markSeen(1)
    expect(botSeen.mock.calls).toEqual([['reviewer'], ['reviewer']])
  })

  it('marks the same count again after a mark failed', async () => {
    const botSeen = vi.fn(() => refusal('offline'))
    const chat = chatOf({ botSeen })
    await chat.markSeen(1)
    await chat.markSeen(1)
    expect(botSeen).toHaveBeenCalledTimes(2)
  })
})
