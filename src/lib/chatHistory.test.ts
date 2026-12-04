import { describe, expect, it } from 'vitest'
import type { Messages_Serialize as Messages } from './bindings'
import { BOOT, MACHINE, PANE, fakeHistory, fresh, gate, ok, page, refused, row, said, settle } from './chatFakes'
import type { History } from './history'

const FIRST = page([said(41, 'user', 'Fix the login'), said(42, 'assistant', 'Looking.')], true)

const answering = (...pages: Messages[]): (() => ReturnType<History>) => {
  return () => Promise.resolve(ok(pages.length > 1 ? (pages.shift() as Messages) : pages[0]))
}

const opened = async (history: History) => {
  const chat = fresh({ history })
  chat.see(MACHINE, [row(PANE, 'done')])
  await chat.refresh()
  return chat
}

const texts = (chat: ReturnType<typeof fresh>) => chat.conversation.messages.map((message) => message.text)

describe('Chat, opening the conversation', () => {
  it('reads the newest page once its row is seen and shows it', async () => {
    const history = fakeHistory({ last: answering(FIRST) })
    const chat = await opened(history)
    expect(history).toHaveBeenCalledExactlyOnceWith(PANE, BOOT, { kind: 'last' })
    expect(texts(chat)).toEqual(['Fix the login', 'Looking.'])
    expect(chat.conversation.moreBefore).toBe(true)
    expect(chat.reading).toEqual({ kind: 'read' })
  })

  it('reads nothing before its row is seen', async () => {
    const history = fakeHistory()
    await fresh({ history }).refresh()
    expect(history).not.toHaveBeenCalled()
  })
})

describe('Chat, reading again', () => {
  it('asks from the message before the last one and merges what came', async () => {
    const grown = page([said(42, 'assistant', 'Looking. Found it.'), said(43, 'assistant', 'Fixed.')])
    const history = fakeHistory({ last: answering(FIRST), after: answering(grown) })
    const chat = await opened(history)
    await chat.refresh()
    expect(history).toHaveBeenLastCalledWith(PANE, BOOT, { kind: 'after', id: 41 })
    expect(texts(chat)).toEqual(['Fix the login', 'Looking. Found it.', 'Fixed.'])
    expect(chat.conversation.moreBefore).toBe(true)
  })

  it('reads the newest page again from another conversation and replaces the thread', async () => {
    const cleared = page([said(1, 'user', 'Start over')], false, 'c2')
    const history = fakeHistory({ last: answering(FIRST, cleared), after: answering(cleared) })
    const chat = await opened(history)
    await chat.refresh()
    expect(history.mock.calls.map(([, , asked]) => asked.kind)).toEqual(['last', 'after', 'last'])
    expect(texts(chat)).toEqual(['Start over'])
    expect(chat.conversation.conversation).toBe('c2')
  })

  it('reads the newest page again when the answer is empty', async () => {
    const moved = page([said(3, 'assistant', 'Moved.')])
    const history = fakeHistory({ last: answering(FIRST, moved), after: answering(page([])) })
    const chat = await opened(history)
    await chat.refresh()
    expect(texts(chat)).toEqual(['Moved.'])
  })

  it('keeps what is shown over a read that was lost', async () => {
    const history = fakeHistory({
      last: answering(FIRST),
      after: () => Promise.resolve(refused('the read dropped', 'dropped')),
    })
    const chat = await opened(history)
    await chat.refresh()
    expect(texts(chat)).toEqual(['Fix the login', 'Looking.'])
    expect(chat.reading).toEqual({ kind: 'read' })
  })

  it('takes nothing from an answer that comes after it is left', async () => {
    const answer = gate<ReturnType<typeof ok<Messages>>>()
    const chat = fresh({ history: fakeHistory({ last: () => answer.promise }) })
    chat.see(MACHINE, [row(PANE, 'done')])
    const reading = chat.refresh()
    chat.leave()
    answer.open(ok(FIRST))
    await reading
    expect(chat.conversation.messages).toEqual([])
  })
})

describe('Chat, earlier messages', () => {
  const EARLIER = page([said(39, 'user', 'Hello'), said(40, 'assistant', 'Hi.')], false)

  it('reads the page before the first message and puts it first', async () => {
    const history = fakeHistory({ last: answering(FIRST), before: answering(EARLIER) })
    const chat = await opened(history)
    await chat.readEarlier()
    expect(history).toHaveBeenLastCalledWith(PANE, BOOT, { kind: 'before', id: 41 })
    expect(texts(chat)).toEqual(['Hello', 'Hi.', 'Fix the login', 'Looking.'])
    expect(chat.conversation.moreBefore).toBe(false)
    expect(chat.earlier).toEqual({ kind: 'idle' })
  })

  it('reads nothing when there is nothing before', async () => {
    const history = fakeHistory({ last: answering(page([said(1, 'user', 'Hi')], false)) })
    const chat = await opened(history)
    await chat.readEarlier()
    expect(history).toHaveBeenCalledTimes(1)
  })

  it('reads nothing when no message is shown', async () => {
    const history = fakeHistory({ last: answering(page([], true)) })
    const chat = await opened(history)
    await chat.readEarlier()
    expect(history).toHaveBeenCalledTimes(1)
  })

  it('reads one page at a time', async () => {
    const answer = gate<ReturnType<typeof ok<Messages>>>()
    const history = fakeHistory({ last: answering(FIRST), before: () => answer.promise })
    const chat = await opened(history)
    const first = chat.readEarlier()
    expect(chat.earlier).toEqual({ kind: 'loading' })
    await chat.readEarlier()
    answer.open(ok(EARLIER))
    await first
    expect(history).toHaveBeenCalledTimes(2)
  })

  it('reads nothing once it is left, and takes nothing that comes after', async () => {
    const answer = gate<ReturnType<typeof ok<Messages>>>()
    const history = fakeHistory({ last: answering(FIRST), before: () => answer.promise })
    const chat = await opened(history)
    const reading = chat.readEarlier()
    chat.leave()
    answer.open(ok(EARLIER))
    await reading
    await chat.readEarlier()
    expect(texts(chat)).toEqual(['Fix the login', 'Looking.'])
    expect(history).toHaveBeenCalledTimes(2)
  })

  it('says why they were not read and reads them again only on Retry', async () => {
    const before = answering(EARLIER)
    let failing = true
    const history = fakeHistory({
      last: answering(FIRST),
      before: () => (failing ? Promise.resolve(refused('the machine is not reachable', 'dropped')) : before()),
    })
    const chat = await opened(history)
    await chat.readEarlier()
    expect(chat.earlier).toEqual({ kind: 'failed', reason: 'the machine is not reachable' })
    await chat.readEarlier()
    expect(history).toHaveBeenCalledTimes(2)
    failing = false
    await chat.retryEarlier()
    expect(texts(chat)).toEqual(['Hello', 'Hi.', 'Fix the login', 'Looking.'])
    expect(chat.earlier).toEqual({ kind: 'idle' })
  })

  it('does nothing on Retry when nothing failed', async () => {
    const history = fakeHistory({ last: answering(FIRST), before: answering(EARLIER) })
    const chat = await opened(history)
    await chat.retryEarlier()
    expect(history).toHaveBeenCalledTimes(1)
  })

  it('changes nothing when they come after the thread was replaced', async () => {
    const answer = gate<ReturnType<typeof ok<Messages>>>()
    const cleared = page([said(1, 'user', 'Start over')], false, 'c2')
    const history = fakeHistory({
      last: answering(FIRST, cleared),
      after: answering(cleared),
      before: () => answer.promise,
    })
    const chat = await opened(history)
    const reading = chat.readEarlier()
    await chat.refresh()
    answer.open(ok(EARLIER))
    await reading
    await settle()
    expect(texts(chat)).toEqual(['Start over'])
  })
})

describe('Chat, a read after the server restarted', () => {
  const STALE = () => Promise.resolve(refused('the cornercase server restarted since the command was prepared', 'stale_boot'))

  it('leaves when the newest page is refused', async () => {
    const chat = await opened(fakeHistory({ last: STALE }))
    expect([chat.gone, chat.row, chat.reading]).toEqual([true, null, { kind: 'loading' }])
  })

  it('leaves when the earlier page is refused', async () => {
    const chat = await opened(fakeHistory({ last: answering(FIRST), before: STALE }))
    await chat.readEarlier()
    expect([chat.gone, chat.row]).toEqual([true, null])
  })

  it('reads with the boot its row came with', async () => {
    const history = fakeHistory()
    const chat = fresh({ history })
    chat.see(MACHINE, [{ ...row(PANE, 'done'), boot: 'b7' }])
    await chat.refresh()
    expect(history).toHaveBeenCalledExactlyOnceWith(PANE, 'b7', { kind: 'last' })
  })
})
