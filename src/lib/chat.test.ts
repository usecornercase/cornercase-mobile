import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'
import type { AttachImage } from './attach.svelte'
import type { AgentRow_Serialize as AgentRow, Messages_Serialize as Messages } from './bindings'
import { Chat, INTERRUPT_WINDOW_MS, read, timers, touches, whileShown, type PressKey } from './chat.svelte'
import {
  MACHINE,
  BOOT,
  PANE,
  row,
  ok,
  page,
  said,
  refused,
  gate,
  fakeHistory,
  sentOk,
  pressedOk,
  attachedOk,
  discardedOk,
  still,
  fakeClock,
  type Calls,
  fresh,
  seen,
  ready,
  settle,
  PASTED,
  attached,
  THUMBNAIL,
  FakePage,
} from './chatFakes'
import type { History } from './history'
import type { KeyName } from './keys'

const one = (text: string) => ok(page([said(1, 'assistant', text)]))

const texts = (chat: Chat) => chat.conversation.messages.map((message) => message.text)

describe('read', () => {
  it('hands the page over', async () => {
    expect(await read(() => Promise.resolve(one('Done.')), PANE, BOOT, { kind: 'last' })).toEqual({
      kind: 'page',
      page: page([said(1, 'assistant', 'Done.')]),
    })
  })

  it("tells cornercase's refusal as unreadable, with its reason", async () => {
    expect(await read(() => Promise.resolve(refused('pane 12 runs no agent')), PANE, BOOT, { kind: 'last' })).toEqual({
      kind: 'unreadable',
      reason: 'pane 12 runs no agent',
    })
  })

  it.each<[string, History, string]>([
    ['a dropped connection', () => Promise.resolve(refused('the connection dropped', 'dropped')), 'the connection dropped'],
    ['no machine', () => Promise.resolve(refused('no machine is connected', 'not_connected')), 'no machine is connected'],
    ['a rejected call', () => Promise.reject(new Error('IPC is gone')), 'IPC is gone'],
  ])('tells %s as lost on the way, with its reason', async (_, history, reason) => {
    expect(await read(history, PANE, BOOT, { kind: 'last' })).toEqual({ kind: 'lost', reason })
  })

  it('tells a refusal for a stale boot as gone', async () => {
    const stale = () => Promise.resolve(refused('the cornercase server restarted since the command was prepared', 'stale_boot'))
    expect(await read(stale, PANE, BOOT, { kind: 'last' })).toEqual({ kind: 'gone' })
  })

  it('asks for the pane and the page given', async () => {
    const history = fakeHistory()
    await read(history, PANE, BOOT, { kind: 'before', id: 41 })
    expect(history.mock.calls).toEqual([[PANE, BOOT, { kind: 'before', id: 41 }]])
  })
})

describe('touches', () => {
  it.each<[string, number, number | null, boolean]>([
    ['the status of its pane', 7, PANE, true],
    ['a drop, which may hide any pane', 7, null, true],
    ['the status of another pane', 7, 30, false],
    ['the status of its pane on another machine', 8, PANE, false],
    ['a drop on another machine', 8, null, false],
  ])('tells %s', (_, machine, pane, touched) => {
    expect(touches({ machine, pane }, 7, PANE)).toBe(touched)
  })

  it('touches nothing without a machine', () => {
    expect(touches({ machine: 7, pane: PANE }, null, PANE)).toBe(false)
  })

  it('takes the last message of a pane, which always names one', () => {
    const changed: { machine: number; pane: number } = { machine: 7, pane: PANE }
    expect(touches(changed, 7, PANE)).toBe(true)
  })
})

describe('Chat, its field', () => {
  it('starts empty, loading, and unable to send', () => {
    const chat = ready()
    expect([chat.draft, chat.sending, chat.reading, chat.canSend]).toEqual(['', false, { kind: 'loading' }, false])
  })

  it.each([
    ['blank text', ' \n\t', 'done', false],
    ['text', 'go on', 'done', true],
    ['text to an agent asking on its screen', 'go on', 'waiting', false],
    ['text to an agent without a status', 'go on', null, true],
  ])('with %s can send or not', (_, draft, status, canSend) => {
    const chat = ready(sentOk, status)
    chat.draft = draft
    expect(chat.canSend).toBe(canSend)
  })

  it('cannot send before its row is seen', () => {
    const chat = fresh()
    chat.draft = 'go on'
    expect(chat.canSend).toBe(false)
  })

  it('tells when the agent is asking on its screen', () => {
    expect([ready(sentOk, 'waiting').asking, ready(sentOk, 'done').asking]).toEqual([true, false])
  })

  it('sends the text as typed to its pane, and empties once sent', async () => {
    const sendText = vi.fn(sentOk)
    const chat = ready(sendText)
    chat.draft = '- not a flag\n'
    await chat.send()
    expect(sendText.mock.calls).toEqual([[PANE, BOOT, '- not a flag\n', []]])
    expect([chat.draft, chat.sending]).toEqual(['', false])
  })

  it('is sending, and cannot send again, until the answer', async () => {
    const answer = gate<{ status: 'ok'; data: null }>()
    const sendText = vi.fn(() => answer.promise)
    const chat = ready(sendText)
    chat.draft = 'go on'
    const sent = chat.send()
    expect([chat.sending, chat.canSend]).toEqual([true, false])
    await chat.send()
    answer.open(ok(null))
    await sent
    expect(sendText).toHaveBeenCalledTimes(1)
  })

  it('empties the field even when the send fails', async () => {
    const chat = ready(() => Promise.resolve(refused('nothing was sent')))
    chat.draft = 'go on'
    await chat.send()
    expect([chat.draft, chat.sending]).toEqual(['', false])
  })

  it.each([
    ['blank text', ' ', 'done'],
    ['an agent asking on its screen', 'go on', 'waiting'],
  ])('does not send %s, and keeps it', async (_, draft, status) => {
    const sendText = vi.fn(sentOk)
    const chat = ready(sendText, status)
    chat.draft = draft
    await chat.send()
    expect(sendText).not.toHaveBeenCalled()
    expect([chat.draft, chat.outgoing]).toEqual([draft, null])
  })
})

describe('Chat, its attachments', () => {
  it('attaches an image to its pane and shows its chip', async () => {
    const attachImage = vi.fn(attachedOk)
    const chat = seen({ attachImage })
    expect(await chat.attach()).toBeNull()
    expect(attachImage.mock.calls).toEqual([[PANE]])
    expect(chat.attachments.chips).toEqual([
      { id: 1, name: 'IMG_0042.jpg', size: '47 KiB', thumbnail: THUMBNAIL, pasted: null },
    ])
  })

  it('gives the reason the image was not attached', async () => {
    const chat = seen({ attachImage: () => Promise.resolve(refused('no machine is connected', 'not_connected')) })
    expect(await chat.attach()).toBe('no machine is connected')
    expect(chat.attachments.chips).toEqual([])
  })

  it.each<[string, (chat: Chat) => void]>([
    ['before its row is seen', () => {}],
    ['once gone', (chat) => chat.see(MACHINE, [row(3, 'working')])],
  ])('attaches nothing %s', async (_, leave) => {
    const attachImage = vi.fn(attachedOk)
    const chat = fresh({ attachImage })
    leave(chat)
    expect(await chat.attach()).toBeNull()
    expect(attachImage).not.toHaveBeenCalled()
  })

  it('sends the text after the pasted image, and drops the chip once sent', async () => {
    const sendText = vi.fn(sentOk)
    const chat = await attached(sendText)
    chat.draft = 'what is wrong here?'
    await chat.send()
    expect(sendText.mock.calls).toEqual([[PANE, BOOT, 'what is wrong here?', [101]]])
    expect([chat.draft, chat.attachments.chips]).toEqual(['', []])
  })

  it('can send the image alone with an empty field', async () => {
    const sendText = vi.fn(sentOk)
    const chat = await attached(sendText)
    expect(chat.canSend).toBe(true)
    await chat.send()
    expect(sendText.mock.calls).toEqual([[PANE, BOOT, '', [101]]])
  })

  it('gives the chip back when the send fails', async () => {
    const chat = await attached(() => Promise.resolve(refused('nothing was sent', 'not_sent')))
    await chat.send()
    expect(chat.attachments.chips.length).toBe(1)
  })

  it('keeps a chip attached while the send was on its way', async () => {
    const answer = gate<{ status: 'ok'; data: null }>()
    const chat = await attached(() => answer.promise)
    const sent = chat.send()
    await chat.attach()
    answer.open(ok(null))
    await sent
    expect(chat.attachments.chips.length).toBe(1)
  })

  it('cannot send an image to an agent asking on its screen', async () => {
    expect((await attached(sentOk, 'waiting')).canSend).toBe(false)
  })

  it('drops its chips once gone, and forgets their images on the phone', async () => {
    const discard = vi.fn(discardedOk)
    const chat = seen({ discard })
    await chat.attach()
    chat.see(MACHINE, null)
    expect(chat.attachments.chips).toEqual([])
    expect(discard.mock.calls).toEqual([[[1]]])
  })
})

describe('Chat, an image pasted in its field', () => {
  it('attaches it to its pane and shows its chip', async () => {
    const attachPasted = vi.fn(attachedOk)
    const attachImage = vi.fn(attachedOk)
    const chat = seen({ attachImage, attachPasted })
    expect(await chat.attachPasted()).toBeNull()
    expect([attachPasted.mock.calls, attachImage.mock.calls]).toEqual([[[PANE]], []])
    expect(chat.attachments.chips.map((chip) => chip.id)).toEqual([1])
  })

  it.each<[string, (chat: Chat) => void]>([
    ['before its row is seen', () => {}],
    ['once gone', (chat) => chat.see(MACHINE, [row(3, 'working')])],
  ])('attaches nothing %s', async (_, leave) => {
    const attachPasted = vi.fn(attachedOk)
    const chat = fresh({ attachPasted })
    leave(chat)
    expect(await chat.attachPasted()).toBeNull()
    expect(attachPasted).not.toHaveBeenCalled()
  })

  it('cannot send while it is read, and sends it once attached', async () => {
    const pasted = gate<typeof PASTED>()
    const sendText = vi.fn(sentOk)
    const chat = seen({ sendText, attachPasted: () => pasted.promise })
    chat.draft = 'look'
    const attaching = chat.attachPasted()
    expect(chat.canSend).toBe(false)
    pasted.open(PASTED)
    await attaching
    expect(chat.canSend).toBe(true)
    await chat.send()
    expect(sendText.mock.calls).toEqual([[PANE, BOOT, 'look', [101]]])
  })

  it('forgets on the phone an image that arrives after the agent went away', async () => {
    const pasted = gate<typeof PASTED>()
    const discard = vi.fn(discardedOk)
    const chat = seen({ discard, attachPasted: () => pasted.promise })
    const attaching = chat.attachPasted()
    chat.see(MACHINE, [row(3, 'working')])
    pasted.open(PASTED)
    await attaching
    expect([chat.attachments.chips, discard.mock.calls]).toEqual([[], [[[1]]]])
  })
})

const attachingAnother = async (calls: Calls = {}) => {
  const picked = gate<typeof PASTED>()
  const attachImage = vi.fn<AttachImage>().mockResolvedValueOnce(PASTED).mockReturnValueOnce(picked.promise)
  const chat = seen({ ...calls, attachImage })
  await chat.attach()
  const attaching = chat.attach()
  const attached = async () => {
    picked.open(PASTED)
    await attaching
  }
  return { chat, attached }
}

describe('Chat, while an image is being attached', () => {
  it('cannot send, sends nothing, and keeps the text and every chip', async () => {
    const sendText = vi.fn(sentOk)
    const { chat, attached } = await attachingAnother({ sendText })
    chat.draft = 'what is wrong here?'
    expect(chat.canSend).toBe(false)
    await chat.send()
    expect(sendText).not.toHaveBeenCalled()
    await attached()
    expect([chat.draft, chat.attachments.chips.length]).toEqual(['what is wrong here?', 2])
  })

  it.each<KeyName>(['enter', 'esc', 'down', '1'])('still sends %s', async (key) => {
    const pressKey = vi.fn(pressedOk)
    const { chat } = await attachingAnother({ pressKey })
    await chat.press(key)
    expect(pressKey.mock.calls).toEqual([[PANE, BOOT, [key]]])
  })

  it('sends again once the image is attached, with every chip', async () => {
    const sendText = vi.fn(sentOk)
    const { chat, attached } = await attachingAnother({ sendText })
    chat.draft = 'and these?'
    await attached()
    expect(chat.canSend).toBe(true)
    await chat.send()
    expect(sendText.mock.calls).toEqual([[PANE, BOOT, 'and these?', [101, 101]]])
    expect(chat.attachments.chips).toEqual([])
  })

})

describe('Chat, its reading', () => {
  it('shows that the conversation was read, or the reason it cannot be read', async () => {
    const history = vi
      .fn<History>()
      .mockResolvedValueOnce(one('All done.'))
      .mockResolvedValue(refused('this agent keeps no record'))
    const chat = ready(sentOk, 'done', history)
    await chat.refresh()
    expect([chat.reading, texts(chat)]).toEqual([{ kind: 'read' }, ['All done.']])
    await chat.refresh()
    expect(chat.reading).toEqual({ kind: 'unreadable', reason: 'this agent keeps no record' })
  })

  it('keeps what is shown when a read fails on the way', async () => {
    const history = vi
      .fn<History>()
      .mockResolvedValueOnce(one('All done.'))
      .mockResolvedValueOnce(refused('the connection dropped', 'dropped'))
      .mockRejectedValue(new Error('IPC is gone'))
    const chat = ready(sentOk, 'done', history)
    await chat.refresh()
    await chat.refresh()
    await chat.refresh()
    expect([chat.reading, texts(chat)]).toEqual([{ kind: 'read' }, ['All done.']])
  })

  it('shows why a read failed on the way while nothing was read', async () => {
    const chat = ready(sentOk, 'done', () => Promise.resolve(refused('the connection dropped', 'dropped')))
    await chat.refresh()
    expect(chat.reading).toEqual({ kind: 'unreadable', reason: 'the connection dropped' })
  })

  it('reads nothing before its row is seen', async () => {
    const history = fakeHistory()
    const chat = fresh({ history })
    await chat.refresh()
    expect([history.mock.calls.length, chat.reading]).toEqual([0, { kind: 'loading' }])
  })

  it('reads once more, not twice, for two events during a read', async () => {
    const first = gate<ReturnType<typeof ok<Messages>>>()
    const history = vi.fn<History>().mockReturnValueOnce(first.promise).mockResolvedValue(one('second'))
    const chat = ready(sentOk, 'done', history)
    const reading = chat.refresh()
    await Promise.all([chat.refresh(), chat.refresh()])
    expect(history).toHaveBeenCalledTimes(1)
    first.open(one('first'))
    await reading
    expect(history).toHaveBeenCalledTimes(2)
    expect(texts(chat)).toEqual(['second'])
  })

  it('shows the answer of a read before the one queued behind it', async () => {
    const first = gate<ReturnType<typeof ok<Messages>>>()
    const second = gate<ReturnType<typeof ok<Messages>>>()
    const history = vi.fn<History>().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const chat = ready(sentOk, 'done', history)
    const reading = chat.refresh()
    void chat.refresh()
    first.open(one('first'))
    await settle()
    expect(texts(chat)).toEqual(['first'])
    second.open(one('second'))
    await reading
    expect(texts(chat)).toEqual(['second'])
  })

  it('reads again once a read has settled', async () => {
    const history = fakeHistory()
    const chat = ready(sentOk, 'done', history)
    await chat.refresh()
    await chat.refresh()
    expect(history).toHaveBeenCalledTimes(2)
  })

  it('drops a late answer from before the agent went away, and reads no more', async () => {
    const first = gate<ReturnType<typeof ok<Messages>>>()
    const history = vi.fn<History>().mockReturnValueOnce(first.promise).mockResolvedValue(one('other'))
    const chat = ready(sentOk, 'done', history)
    const reading = chat.refresh()
    void chat.refresh()
    chat.see(MACHINE, [row(3, 'working')])
    first.open(one('old'))
    await reading
    await chat.refresh()
    expect([chat.reading, texts(chat)]).toEqual([{ kind: 'loading' }, []])
    expect(history).toHaveBeenCalledTimes(1)
  })
})

describe('Chat, its row', () => {
  it('follows its row as it changes', () => {
    const chat = ready()
    chat.see(MACHINE, [row(PANE, 'working')])
    expect([chat.row?.status, chat.gone]).toEqual(['working', false])
  })

  it('waits while the agents are not known, before its row is seen', () => {
    const chat = fresh()
    chat.see(MACHINE, null)
    expect([chat.row, chat.gone]).toEqual([null, false])
    chat.see(MACHINE, [row(PANE, 'done')])
    expect([chat.row?.status, chat.gone]).toEqual(['done', false])
  })

  it.each<[string, AgentRow[] | null]>([
    ['its row is missing', [row(3, 'working')]],
    ['the agents stop being known once its row was seen', null],
  ])('is gone when %s, and loses the draft', (_, agents) => {
    const chat = ready()
    chat.draft = 'go on'
    chat.see(MACHINE, agents)
    expect([chat.gone, chat.row, chat.draft, chat.canSend]).toEqual([true, null, '', false])
  })

  it('is gone when the agents are known without its row', () => {
    const chat = fresh()
    chat.see(MACHINE, [row(3, 'working')])
    expect(chat.gone).toBe(true)
  })

  it.each<[string, number | null, AgentRow[] | null]>([
    ['another machine lists a row with its pane', 2, [row(PANE, 'done')]],
    ['another machine has not sent its agents yet', 2, null],
    ['no machine is active', null, null],
  ])('is gone when %s, before or after its row was seen', (_, machine, agents) => {
    const unseen = fresh()
    const seen = ready()
    unseen.see(machine, agents)
    seen.see(machine, agents)
    expect([unseen.gone, unseen.row, seen.gone, seen.row]).toEqual([true, null, true, null])
  })

  it('waits for the row of an agent it started, even once it stops being asked to', () => {
    const chat = fresh()
    chat.see(MACHINE, [row(3, 'working')], true)
    chat.see(MACHINE, [row(3, 'working')])
    expect([chat.row, chat.gone]).toEqual([null, false])
    chat.see(MACHINE, [row(PANE, 'working')])
    expect([chat.row?.status, chat.gone]).toEqual(['working', false])
  })

  it.each<[string, number, AgentRow[] | null]>([
    ['its row goes once seen', MACHINE, [row(3, 'working')]],
    ['another machine becomes active', 2, [row(PANE, 'done')]],
  ])('is gone when it started the agent and %s', (_, machine, agents) => {
    const chat = fresh()
    chat.see(MACHINE, [row(PANE, 'working')], true)
    chat.see(machine, agents, true)
    expect([chat.gone, chat.row]).toEqual([true, null])
  })

  it('is gone for good when a row of its pane comes with another boot', () => {
    const chat = ready()
    chat.see(MACHINE, [{ ...row(PANE, 'done'), boot: 'b2' }])
    const left = [chat.gone, chat.row]
    chat.see(MACHINE, [row(PANE, 'done')])
    expect([...left, chat.gone, chat.row]).toEqual([true, null, true, null])
  })

  it('stays gone when a row with its pane comes back', () => {
    const chat = ready()
    chat.see(MACHINE, null)
    chat.see(MACHINE, [row(PANE, 'done')])
    expect([chat.gone, chat.row]).toEqual([true, null])
  })
})

type Pressed = Awaited<ReturnType<PressKey>>

describe('Chat, its keys', () => {
  it('sends a key to its pane, and gives no reason once sent', async () => {
    const pressKey = vi.fn(pressedOk)
    expect(await seen({ pressKey }).press('down')).toBeNull()
    expect(pressKey.mock.calls).toEqual([[PANE, BOOT, ['down']]])
  })

  it('sends keys pressed quickly in the order pressed, without waiting for an answer', async () => {
    const answers = [gate<Pressed>(), gate<Pressed>(), gate<Pressed>()]
    const pressKey = vi.fn<PressKey>()
    answers.forEach((answer) => pressKey.mockReturnValueOnce(answer.promise))
    const chat = seen({ pressKey })
    const pressed = [chat.press('down'), chat.press('down'), chat.press('enter')]
    expect(pressKey.mock.calls).toEqual([
      [PANE, BOOT, ['down']],
      [PANE, BOOT, ['down']],
      [PANE, BOOT, ['enter']],
    ])
    answers[2].open(ok(null))
    answers[0].open(refused('nothing was sent', 'not_sent'))
    answers[1].open(ok(null))
    expect(await Promise.all(pressed)).toEqual(['nothing was sent', null, null])
  })

  it('sends a key while a send is on its way, without waiting for it', async () => {
    const answer = gate<{ status: 'ok'; data: null }>()
    const pressKey = vi.fn(pressedOk)
    const chat = seen({ sendText: () => answer.promise, pressKey })
    chat.draft = 'go on'
    const sent = chat.send()
    expect([chat.sending, chat.canPress]).toEqual([true, true])
    expect(await chat.press('enter')).toBeNull()
    expect(pressKey.mock.calls).toEqual([[PANE, BOOT, ['enter']]])
    answer.open(ok(null))
    await sent
  })

  it.each<[string, PressKey, string]>([
    ["cornercase's reason", () => Promise.resolve(refused('no pane 12')), 'no pane 12'],
    ['a key skipped', () => Promise.resolve(refused('nothing was sent', 'not_sent')), 'nothing was sent'],
    [
      'a key left unanswered',
      () => Promise.resolve(refused('it may have been sent, but no answer came back', 'unanswered')),
      'it may have been sent, but no answer came back',
    ],
    [
      'no machine',
      () => Promise.resolve(refused('no machine is connected', 'not_connected')),
      'no machine is connected',
    ],
    ['a rejected call', () => Promise.reject(new Error('IPC is gone')), 'IPC is gone'],
  ])('gives %s when a key fails', async (_, pressKey, failed) => {
    expect(await seen({ pressKey }).press('esc')).toBe(failed)
  })

  it.each<[string, string | null]>([
    ['done', 'done'],
    ['working', 'working'],
    ['asking on its screen', 'waiting'],
    ['without a status', null],
  ])('can press keys to an agent %s', (_, status) => {
    expect(seen({}, status).canPress).toBe(true)
  })

  it.each<[string, (chat: Chat) => void]>([
    ['before its row is seen', () => {}],
    ['once gone', (chat) => chat.see(MACHINE, [row(3, 'working')])],
    ['once another machine is active', (chat) => chat.see(2, [row(PANE, 'done')])],
  ])('sends no key, and taps nothing, %s', async (_, after) => {
    const pressKey = vi.fn(pressedOk)
    const haptics = still()
    const chat = fresh({ pressKey, haptics })
    after(chat)
    const pressed = [await chat.press('enter'), await chat.press('ctrl+c'), await chat.press('ctrl+c')]
    expect([chat.canPress, chat.interrupting, pressed]).toEqual([false, false, [null, null, null]])
    expect(pressKey).not.toHaveBeenCalled()
    expect(haptics.impactFeedback).not.toHaveBeenCalled()
  })

  it('taps lightly for every key sent and for arming Ctrl-C', async () => {
    const haptics = still()
    const chat = seen({ haptics })
    await chat.press('down')
    await chat.press('ctrl+c')
    await chat.press('ctrl+c')
    expect(vi.mocked(haptics.impactFeedback).mock.calls).toEqual([['light'], ['light'], ['light']])
  })

  it('sends the key when the tap fails', async () => {
    const pressKey = vi.fn(pressedOk)
    const chat = seen({ pressKey, haptics: { impactFeedback: () => Promise.reject(new Error('no plugin')) } })
    expect(await chat.press('tab')).toBeNull()
    expect(pressKey.mock.calls).toEqual([[PANE, BOOT, ['tab']]])
  })
})

describe('Chat, its Ctrl-C', () => {
  const armed = () => {
    const { clock, tick } = fakeClock()
    const pressKey = vi.fn(pressedOk)
    return { chat: seen({ pressKey, clock }), pressKey, tick }
  }

  it('arms on the first tap and sends nothing', async () => {
    const { chat, pressKey } = armed()
    expect(await chat.press('ctrl+c')).toBeNull()
    expect(chat.interrupting).toBe(true)
    expect(pressKey).not.toHaveBeenCalled()
  })

  it('sends ctrl+c once on a second tap within the window, and disarms', async () => {
    const { chat, pressKey, tick } = armed()
    await chat.press('ctrl+c')
    tick(INTERRUPT_WINDOW_MS - 1)
    expect(await chat.press('ctrl+c')).toBeNull()
    expect([chat.interrupting, pressKey.mock.calls]).toEqual([false, [[PANE, BOOT, ['ctrl+c']]]])
  })

  it('gives the reason when the confirmed ctrl+c fails', async () => {
    const chat = seen({ pressKey: () => Promise.resolve(refused('nothing was sent', 'not_sent')) })
    await chat.press('ctrl+c')
    expect(await chat.press('ctrl+c')).toBe('nothing was sent')
  })

  it('disarms once the window is over, and the next tap arms again', async () => {
    const { chat, pressKey, tick } = armed()
    await chat.press('ctrl+c')
    tick(INTERRUPT_WINDOW_MS)
    expect(chat.interrupting).toBe(false)
    await chat.press('ctrl+c')
    expect([chat.interrupting, pressKey.mock.calls]).toEqual([true, []])
  })

  it('disarms when another key is pressed, which is sent', async () => {
    const { chat, pressKey } = armed()
    await chat.press('ctrl+c')
    expect(await chat.press('down')).toBeNull()
    expect([chat.interrupting, pressKey.mock.calls]).toEqual([false, [[PANE, BOOT, ['down']]]])
  })

  it.each<[string, KeyName]>([
    ['another key', 'down'],
    ['the confirming tap', 'ctrl+c'],
  ])('forgets the window of an arming disarmed by %s', async (_, key) => {
    const { chat, tick } = armed()
    await chat.press('ctrl+c')
    tick(1000)
    await chat.press(key)
    tick(1000)
    await chat.press('ctrl+c')
    tick(INTERRUPT_WINDOW_MS - 1000)
    expect(chat.interrupting).toBe(true)
    tick(1000)
    expect(chat.interrupting).toBe(false)
  })

  it('sends one ctrl+c for three quick taps, and stays armed', async () => {
    const { chat, pressKey } = armed()
    await chat.press('ctrl+c')
    await chat.press('ctrl+c')
    await chat.press('ctrl+c')
    expect([chat.interrupting, pressKey.mock.calls]).toEqual([true, [[PANE, BOOT, ['ctrl+c']]]])
  })
})

describe('timers', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('runs a callback once its time has passed, unless cancelled', () => {
    vi.useFakeTimers()
    const kept = vi.fn()
    const cancelled = vi.fn()
    timers.after(INTERRUPT_WINDOW_MS, kept)
    timers.after(INTERRUPT_WINDOW_MS, cancelled)()
    vi.advanceTimersByTime(INTERRUPT_WINDOW_MS - 1)
    expect(kept).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect([kept.mock.calls.length, cancelled.mock.calls.length]).toEqual([1, 0])
  })

  it("tells the phone's time", () => {
    vi.useFakeTimers({ now: Date.parse('2026-11-09T21:30:00.000Z') })
    expect(timers.now()).toBe(Date.parse('2026-11-09T21:30:00.000Z'))
  })
})

const followed = (status: string | null, history: Mock<History> = fakeHistory()) => {
  const { clock, tick, pending } = fakeClock()
  const chat = seen({ history, clock }, status)
  void chat.refresh()
  const stop = chat.follow()
  return { chat, stop, tick, pending, history }
}

describe('Chat, while it is followed', () => {
  it('reads once when its row is seen and the screen starts following, not once more for the start', async () => {
    const { history } = followed('working')
    await settle()
    expect(history).toHaveBeenCalledExactlyOnceWith(PANE, BOOT, { kind: 'last' })
  })

  it('reads nothing as it first starts following', async () => {
    const history = fakeHistory()
    seen({ history }, 'working').follow()
    await settle()
    expect(history).not.toHaveBeenCalled()
  })

  it('reads once more when the screen comes back into sight', async () => {
    const { chat, stop, history } = followed('working')
    await settle()
    stop()
    chat.follow()
    await settle()
    expect(history).toHaveBeenCalledTimes(2)
  })

  it('never reads on a timer', async () => {
    const { tick, pending, history } = followed('working')
    await settle()
    tick(60_000)
    await settle()
    expect([pending(), history.mock.calls.length]).toEqual([0, 1])
  })

  it('reads again when cornercase says the last message changed', async () => {
    const { chat, history } = followed('working')
    await settle()
    chat.heardMessage()
    await settle()
    expect(history).toHaveBeenCalledTimes(2)
  })

  it('reads nothing for the last message while it is not followed', async () => {
    const history = fakeHistory()
    const chat = seen({ history }, 'working')
    chat.heardMessage()
    await settle()
    expect(history).not.toHaveBeenCalled()
  })

  it('reads nothing for the last message once it is told to stop', async () => {
    const { chat, stop, history } = followed('working')
    await settle()
    stop()
    chat.heardMessage()
    await settle()
    expect(history).toHaveBeenCalledTimes(1)
  })

  it('reads nothing for the last message once the agent is gone', async () => {
    const { chat, history } = followed('working')
    await settle()
    chat.see(MACHINE, [row(3, 'working')])
    chat.heardMessage()
    await settle()
    expect([chat.gone, history.mock.calls.length]).toEqual([true, 1])
  })

  it('reads once more, not once per event, behind a slow read', async () => {
    const first = gate<ReturnType<typeof ok<Messages>>>()
    const history = vi.fn<History>().mockReturnValueOnce(first.promise).mockResolvedValue(one('second'))
    const { chat } = followed('working', history)
    chat.heardMessage()
    chat.heardMessage()
    chat.heardMessage()
    expect(history).toHaveBeenCalledTimes(1)
    first.open(one('first'))
    await settle()
    await settle()
    expect(history).toHaveBeenCalledTimes(2)
    expect(texts(chat)).toEqual(['second'])
  })
})

const watched = (visibilityState: DocumentVisibilityState) => {
  const page = new FakePage(visibilityState)
  const stop = vi.fn()
  const start = vi.fn(() => stop)
  const leave = whileShown(page, start)
  return { page, start, stop, leave }
}

describe('whileShown', () => {
  it('starts at once on a page that shows', () => {
    const { start, stop } = watched('visible')
    expect([start.mock.calls.length, stop.mock.calls.length]).toEqual([1, 0])
  })

  it('waits for a hidden page to show', () => {
    const { page, start } = watched('hidden')
    expect(start).not.toHaveBeenCalled()
    page.turn('visible')
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('stops when the page hides and starts again when it shows', () => {
    const { page, start, stop } = watched('visible')
    page.turn('hidden')
    page.turn('hidden')
    expect(stop).toHaveBeenCalledTimes(1)
    page.turn('visible')
    page.turn('visible')
    expect(start).toHaveBeenCalledTimes(2)
  })

  it('stops and stops listening when it is left', () => {
    const { page, start, stop, leave } = watched('visible')
    leave()
    page.turn('hidden')
    page.turn('visible')
    expect([start.mock.calls.length, stop.mock.calls.length, page.listening]).toEqual([1, 1, 0])
  })

  it('tells the page hid when it stops for that, and nothing when it is left', () => {
    const { page, stop, leave } = watched('visible')
    page.turn('hidden')
    page.turn('visible')
    leave()
    expect(stop.mock.calls).toEqual([[true], []])
  })

  it('stops nothing when it is left while the page is hidden', () => {
    const { stop, leave } = watched('hidden')
    leave()
    expect(stop).not.toHaveBeenCalled()
  })
})
