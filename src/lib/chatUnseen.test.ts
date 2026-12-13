import { describe, expect, it } from 'vitest'
import type { Message_Serialize as Message } from './bindings'
import { fakeHistory, gate, ok, page, refused, said, seen, settle } from './chatFakes'
import type { History } from './history'

type Read = ReturnType<History>

const theirs = (id: number, text = `reply ${id}`) => said(id, 'assistant', text)

const yours = (id: number) => said(id, 'user', `ask ${id}`)

const FIRST = [yours(41), theirs(42)]

const read = (...messages: Message[]): Read => Promise.resolve(ok(page(messages)))

const LOST: Read = Promise.resolve(refused('the socket was half-open', 'not_connected'))

const followed = async (afters: Read[], lasts: Read[] = [read(...FIRST)]) => {
  const history = fakeHistory({ last: () => lasts.shift() ?? LOST, after: () => afters.shift() ?? LOST })
  const chat = seen({ history })
  await chat.refresh()
  const stop = chat.follow()
  return { chat, stop }
}

const back = async (afters: Read[], lasts?: Read[]) => {
  const { chat, stop } = await followed(afters, lasts)
  stop(true)
  chat.follow()
  await settle()
  return { chat }
}

describe('Chat, the new messages after the background', () => {
  it('marks what the agent wrote while the page was hidden, read on the return', async () => {
    const { chat } = await back([read(theirs(42), theirs(43), theirs(44))])
    expect(chat.unseen).toEqual({ first: 43, count: 2 })
  })

  it('counts a page read while still hidden, then adds the return', async () => {
    const { chat, stop } = await followed([read(theirs(42), theirs(43)), read(theirs(43), theirs(44))])
    stop(true)
    await chat.refresh()
    expect(chat.unseen).toEqual({ first: 43, count: 1 })
    chat.follow()
    await settle()
    expect(chat.unseen).toEqual({ first: 43, count: 2 })
  })

  it('marks nothing read in sight', async () => {
    const { chat } = await followed([read(theirs(42), theirs(43))])
    await chat.refresh()
    expect(chat.unseen).toBeNull()
  })

  it('marks nothing when the screen was only left', async () => {
    const { chat, stop } = await followed([read(theirs(42), theirs(43))])
    stop()
    chat.follow()
    await settle()
    expect(chat.unseen).toBeNull()
  })

  it('ends the absence with a return that brings nothing new', async () => {
    const { chat } = await back([read(theirs(42)), read(theirs(42), theirs(43))])
    expect(chat.unseen).toBeNull()
    await chat.refresh()
    expect(chat.unseen).toBeNull()
  })

  it('keeps the absence over a read lost on the return', async () => {
    const { chat } = await back([LOST, read(theirs(42), theirs(43))])
    expect(chat.unseen).toBeNull()
    await chat.refresh()
    expect(chat.unseen).toEqual({ first: 43, count: 1 })
  })

  it('keeps the absence over a read begun before the return', async () => {
    const answer = gate<Awaited<Read>>()
    const { chat, stop } = await followed([answer.promise, read(theirs(42), theirs(43))])
    stop(true)
    void chat.refresh()
    chat.follow()
    answer.open(ok(page([theirs(42)])))
    await settle()
    expect(chat.unseen).toEqual({ first: 43, count: 1 })
  })

  it('adds what comes in sight while the mark waits', async () => {
    const { chat } = await back([read(theirs(42), theirs(43)), read(theirs(43), theirs(44))])
    await chat.refresh()
    expect(chat.unseen).toEqual({ first: 43, count: 2 })
  })
})

describe('Chat, the mark of new messages going', () => {
  const marked = () => back([read(theirs(42), theirs(43)), read(theirs(43), theirs(44))])

  it('goes once they were seen, and what comes in sight after is not marked', async () => {
    const { chat } = await marked()
    chat.sawNew()
    await chat.refresh()
    expect(chat.unseen).toBeNull()
  })

  it('goes with a send', async () => {
    const { chat } = await marked()
    chat.draft = 'Ship it'
    await chat.send()
    expect(chat.unseen).toBeNull()
  })

  it('goes when the chat is left', async () => {
    const { chat } = await marked()
    chat.leave()
    expect(chat.unseen).toBeNull()
  })

  it('goes when a page replaces the thread', async () => {
    const { chat } = await back([read(theirs(42), theirs(43)), read(theirs(60), theirs(61))])
    await chat.refresh()
    expect(chat.unseen).toBeNull()
  })
})

describe('Chat, no mark after the background', () => {
  it('for your own message', async () => {
    const { chat } = await back([read(theirs(42), yours(43))])
    expect(chat.unseen).toBeNull()
  })

  it('for a last message that only grew', async () => {
    const { chat } = await back([read(theirs(42, 'Looking. Found it.'))])
    expect(chat.unseen).toBeNull()
  })

  it('when nothing was shown before', async () => {
    const { chat } = await back([], [read(), read(theirs(1))])
    expect(chat.conversation.messages).toEqual([theirs(1)])
    expect(chat.unseen).toBeNull()
  })

  it('for another conversation', async () => {
    const cleared = Promise.resolve(ok(page([theirs(1)], false, 'c2')))
    const { chat } = await back([cleared], [read(...FIRST), cleared])
    expect(chat.conversation.conversation).toBe('c2')
    expect(chat.unseen).toBeNull()
  })

  it('for a page that replaced the thread', async () => {
    const { chat } = await back([read(theirs(60), theirs(61))])
    expect(chat.conversation.messages.map((message) => message.id)).toEqual([60, 61])
    expect(chat.unseen).toBeNull()
  })
})
