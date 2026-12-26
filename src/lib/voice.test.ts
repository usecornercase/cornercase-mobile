import { describe, expect, it, vi } from 'vitest'
import type { CommandError, Toast, VoiceStart } from './bindings'
import { fakeClock, ready, sentOk } from './chatFakes'
import { chatOf } from './botsFakes'
import { CANCEL_PX, CLOSED, HOLD, LOCK_PX, SHORT_MS, SILENCE, STOPPED, timeOf, Voice, VoiceOffer, withSaid, type Listener } from './voice.svelte'

type Answer<T> = { status: 'ok'; data: T } | { status: 'error'; error: CommandError }

const ok = <T>(data: T): Answer<T> => ({ status: 'ok', data })

const refused = (message: string): Answer<never> => ({ status: 'error', error: { code: 'voice', message } })

const setUp = (start: Promise<Answer<VoiceStart>> = Promise.resolve(ok('listening')), text = 'run the tests') => {
  const { clock, tick, pending } = fakeClock()
  const calls = {
    voiceStart: vi.fn(() => start),
    voiceStop: vi.fn((): Promise<Answer<string>> => Promise.resolve(ok(text))),
    voiceCancel: vi.fn((): Promise<Answer<null>> => Promise.resolve(ok(null))),
  }
  const said: string[] = []
  const listener: Listener = {
    canSay: true,
    draft: '',
    hears: () => (words) => {
      said.push(words)
      return Promise.resolve(null)
    },
  }
  const told: Toast[] = []
  const impactFeedback = vi.fn(() => Promise.resolve(ok(null)))
  const haptics = { impactFeedback } as unknown as ConstructorParameters<typeof Voice>[1]
  const voice = new Voice(calls, haptics, clock, () => listener, (toast) => told.push(toast))
  return { voice, calls, listener, said, told, impactFeedback, tick, pending }
}

const at = (x: number, y = 600) => ({ x, y })

const later = <T>() => {
  let answer: (value: T) => void = () => {}
  const promise = new Promise<T>((resolve) => (answer = resolve))
  return { promise, answer }
}

describe('Voice, held and let go', () => {
  it('listens while held and hands over what was said once let go', async () => {
    const { voice, calls, said, told, tick } = setUp()
    await voice.press(at(300))
    expect(voice.phase).toBe('listening')
    tick(2000)
    const stopping = voice.release()
    expect(voice.phase).toBe('transcribing')
    expect(voice.showing).toBe(true)
    await stopping
    expect([said, told, voice.phase]).toEqual([['run the tests'], [], 'idle'])
    expect(calls.voiceCancel).not.toHaveBeenCalled()
  })

  it('counts the seconds only while it listens', async () => {
    const { voice, tick, pending } = setUp()
    await voice.press(at(300))
    expect(voice.seconds).toBe(0)
    tick(1000)
    tick(1000)
    expect(voice.seconds).toBe(2)
    await voice.release()
    expect(pending()).toBe(0)
  })

  it('taps lightly once it listens, not when it is touched', async () => {
    const start = later<Answer<VoiceStart>>()
    const { voice, impactFeedback } = setUp(start.promise)
    const pressing = voice.press(at(300))
    expect([voice.phase, voice.showing]).toEqual(['starting', false])
    expect(impactFeedback).not.toHaveBeenCalled()
    start.answer(ok('listening'))
    await pressing
    expect(impactFeedback).toHaveBeenCalledTimes(1)
  })

  it('sends nothing and says so when nothing was heard', async () => {
    const { voice, said, told, tick } = setUp(undefined, '  ')
    await voice.press(at(300))
    tick(2000)
    await voice.release()
    expect([said, told]).toEqual([[], [SILENCE]])
  })

  it('takes no second press while it starts, listens or transcribes', async () => {
    const { voice, calls, tick } = setUp()
    const first = voice.press(at(300))
    await voice.press(at(300))
    await first
    await voice.press(at(300))
    tick(2000)
    const stopping = voice.release()
    await voice.press(at(300))
    await stopping
    expect(calls.voiceStart).toHaveBeenCalledTimes(1)
  })
})

describe('Voice, a short tap', () => {
  it('says to hold it when let go before it listens, and stops listening', async () => {
    const start = later<Answer<VoiceStart>>()
    const { voice, calls, said, told } = setUp(start.promise)
    const pressing = voice.press(at(300))
    await voice.release()
    expect(calls.voiceCancel).toHaveBeenCalledTimes(1)
    start.answer(ok('cancelled'))
    await pressing
    expect([said, told, voice.phase]).toEqual([[], [HOLD], 'idle'])
    expect(calls.voiceCancel).toHaveBeenCalledTimes(1)
  })

  it('stops a phone that listens all the same after it was let go', async () => {
    const start = later<Answer<VoiceStart>>()
    const { voice, calls, told } = setUp(start.promise)
    const pressing = voice.press(at(300))
    await voice.release()
    start.answer(ok('listening'))
    await pressing
    expect([told, voice.phase, calls.voiceCancel.mock.calls.length]).toEqual([[HOLD], 'idle', 2])
  })

  it.each([
    [SHORT_MS - 1, 'voiceCancel' as const, [HOLD]],
    [SHORT_MS, 'voiceStop' as const, []],
  ])('after %i ms calls %s', async (ms, called, expected) => {
    const { voice, calls, told, tick } = setUp()
    await voice.press(at(300))
    tick(ms)
    await voice.release()
    expect(calls[called]).toHaveBeenCalledTimes(1)
    expect(told).toEqual(expected)
  })
})

describe('Voice, cancelled', () => {
  it('follows the finger to the left and cancels once far enough, sending nothing', async () => {
    const { voice, calls, said, told, impactFeedback, tick } = setUp()
    await voice.press(at(300))
    tick(2000)
    voice.move(at(330))
    expect(voice.slid).toBe(0)
    voice.move(at(300 - CANCEL_PX + 1))
    expect([voice.slid, voice.phase]).toEqual([CANCEL_PX - 1, 'listening'])
    voice.move(at(300 - CANCEL_PX))
    expect(voice.showing).toBe(false)
    await voice.release()
    expect([said, told]).toEqual([[], []])
    expect(calls.voiceCancel).toHaveBeenCalledTimes(1)
    expect(calls.voiceStop).not.toHaveBeenCalled()
    expect(impactFeedback).toHaveBeenCalledTimes(2)
  })

  it('takes a press again only once the phone has stopped listening', async () => {
    const { voice, calls } = setUp()
    const cancelled = later<Answer<null>>()
    calls.voiceCancel.mockReturnValue(cancelled.promise)
    await voice.press(at(300))
    voice.drop()
    await voice.press(at(300))
    expect(calls.voiceStart).toHaveBeenCalledTimes(1)
    cancelled.answer(ok(null))
    await vi.waitFor(() => expect(voice.phase).toBe('idle'))
    await voice.press(at(300))
    expect([calls.voiceStart.mock.calls.length, voice.slid]).toEqual([2, 0])
  })

  it('is dropped when the phone takes the touch away, without a word', async () => {
    const { voice, calls, said, told } = setUp()
    await voice.press(at(300))
    voice.drop()
    await voice.release()
    expect([said, told]).toEqual([[], []])
    expect(calls.voiceCancel).toHaveBeenCalledTimes(1)
  })

  it('still hands over what was said when it is dropped after being let go', async () => {
    const { voice, said, tick } = setUp()
    await voice.press(at(300))
    tick(2000)
    const stopping = voice.release()
    voice.drop()
    await stopping
    expect(said).toEqual(['run the tests'])
  })
})

describe('Voice, locked', () => {
  const locked = async (start?: Promise<Answer<VoiceStart>>) => {
    const made = setUp(start)
    await made.voice.press(at(300))
    made.voice.move(at(300, 600 - LOCK_PX))
    await made.voice.release()
    return made
  }

  it('follows the finger up and locks once far enough, with a tap in the hand', async () => {
    const { voice, impactFeedback } = setUp()
    await voice.press(at(300))
    voice.move(at(300, 640))
    expect(voice.risen).toBe(0)
    voice.move(at(290, 600 - LOCK_PX + 1))
    expect([voice.risen, voice.slid, voice.locked]).toEqual([LOCK_PX - 1, 0, false])
    voice.move(at(290, 600 - LOCK_PX))
    expect([voice.locked, voice.phase]).toEqual([true, 'listening'])
    expect(impactFeedback).toHaveBeenCalledTimes(2)
  })

  it('goes on once let go, whatever the finger does, until it is sent', async () => {
    const { voice, calls, said, told, tick } = await locked()
    voice.move(at(0))
    tick(5000)
    expect([voice.phase, voice.seconds, voice.locked]).toEqual(['listening', 5, true])
    expect([calls.voiceStop.mock.calls.length, calls.voiceCancel.mock.calls.length]).toEqual([0, 0])
    const stopping = voice.finish()
    expect([voice.phase, voice.locked]).toEqual(['transcribing', false])
    await stopping
    expect([said, told, voice.phase]).toEqual([['run the tests'], [], 'idle'])
  })

  it('takes the way the finger goes most, so a slide to the left that rises still cancels', async () => {
    const { voice, calls } = setUp()
    await voice.press(at(300))
    voice.move(at(300 - CANCEL_PX, 600 - LOCK_PX))
    expect([voice.locked, voice.showing, calls.voiceCancel.mock.calls.length]).toEqual([false, false, 1])
  })

  it('can be locked before the phone listens, and taps only once it does', async () => {
    const start = later<Answer<VoiceStart>>()
    const { voice, calls, told, impactFeedback } = setUp(start.promise)
    const pressing = voice.press(at(300))
    voice.move(at(300, 600 - LOCK_PX))
    await voice.release()
    expect(impactFeedback).not.toHaveBeenCalled()
    start.answer(ok('listening'))
    await pressing
    expect([voice.phase, voice.locked, told]).toEqual(['listening', true, []])
    expect(calls.voiceCancel).not.toHaveBeenCalled()
    expect(impactFeedback).toHaveBeenCalledTimes(1)
  })

  it('forgets the lock when the phone had to ask for the microphone', async () => {
    const { voice, told } = setUp(Promise.resolve(ok('asked')))
    const pressing = voice.press(at(300))
    voice.move(at(300, 600 - LOCK_PX))
    await pressing
    expect([voice.phase, voice.locked, told]).toEqual(['idle', false, [HOLD]])
  })

  it('is thrown out by Cancel, and the next one starts unlocked', async () => {
    const { voice, calls, said, told } = await locked()
    voice.drop()
    await vi.waitFor(() => expect(voice.phase).toBe('idle'))
    expect([calls.voiceCancel.mock.calls.length, said, told]).toEqual([1, [], []])
    await voice.press(at(300))
    expect([voice.locked, voice.risen]).toEqual([false, 0])
  })

  it('leaves what was heard in the field when the app leaves the screen', async () => {
    const { voice, listener, said, told } = await locked()
    voice.hide()
    await vi.waitFor(() => expect(voice.phase).toBe('idle'))
    expect([listener.draft, said, told]).toEqual(['run the tests', [], [STOPPED]])
  })

  it('is thrown out when its chat closes, and says so once', async () => {
    const { voice, calls, said, told } = await locked()
    voice.close()
    voice.close()
    await vi.waitFor(() => expect(voice.phase).toBe('idle'))
    expect([calls.voiceCancel.mock.calls.length, said, told]).toEqual([1, [], [CLOSED]])
  })

  it('has nothing to finish while it is held', async () => {
    const { voice, calls } = setUp()
    await voice.press(at(300))
    await voice.finish()
    expect([voice.phase, calls.voiceStop.mock.calls.length]).toEqual(['listening', 0])
  })
})

describe('Voice, held while the app or the chat goes', () => {
  it.each(['hide', 'close'] as const)('throws it out without a word on %s', async (going) => {
    const { voice, calls, listener, told } = setUp()
    await voice.press(at(300))
    voice[going]()
    await vi.waitFor(() => expect(voice.phase).toBe('idle'))
    expect([calls.voiceCancel.mock.calls.length, listener.draft, told]).toEqual([1, '', []])
  })
})

describe('Voice, refused', () => {
  it('says to hold it again once the phone has asked for the microphone, which took the touch away', async () => {
    const start = later<Answer<VoiceStart>>()
    const { voice, told } = setUp(start.promise)
    const pressing = voice.press(at(300))
    voice.drop()
    start.answer(ok('asked'))
    await pressing
    expect([told, voice.phase]).toEqual([[HOLD], 'idle'])
  })

  it('says why the phone may not listen, and can be pressed again', async () => {
    const { voice, calls, told } = setUp(Promise.resolve(refused('allow it the microphone')))
    await voice.press(at(300))
    expect(told).toEqual([{ level: 'error', message: 'allow it the microphone' }])
    await voice.press(at(300))
    expect(calls.voiceStart).toHaveBeenCalledTimes(2)
  })

  it('says why nothing was transcribed, and sends nothing', async () => {
    const { voice, calls, said, told, tick } = setUp()
    calls.voiceStop.mockRejectedValue(new Error('the phone stopped listening'))
    await voice.press(at(300))
    tick(2000)
    await voice.release()
    expect([said, told, voice.phase]).toEqual([[], [{ level: 'error', message: 'the phone stopped listening' }], 'idle'])
  })
})

describe('Voice, which the phone stops hearing by itself', () => {
  it('leaves what was heard in the field, unsent, and says so', async () => {
    const { voice, calls, listener, said, told, tick } = setUp()
    listener.draft = 'look:'
    await voice.press(at(300))
    tick(2000)
    await voice.ended()
    expect([listener.draft, said, told]).toEqual(['look: run the tests', [], [STOPPED]])
    await voice.release()
    expect([voice.phase, calls.voiceStop.mock.calls.length]).toEqual(['idle', 1])
  })

  it('does so too when it stops before it is seen to listen', async () => {
    const start = later<Answer<VoiceStart>>()
    const { voice, told, pending } = setUp(start.promise)
    const pressing = voice.press(at(300))
    await voice.ended()
    start.answer(ok('listening'))
    await pressing
    expect([voice.phase, told, pending()]).toEqual(['idle', [STOPPED], 0])
  })

  it('says why, when it tells', async () => {
    const { voice, calls, told } = setUp()
    calls.voiceStop.mockResolvedValue(refused('cannot listen'))
    await voice.press(at(300))
    await voice.ended()
    expect(told).toEqual([{ level: 'error', message: 'cannot listen' }])
  })

  it('changes nothing once let go', async () => {
    const { voice, said, told, tick } = setUp()
    await voice.press(at(300))
    tick(2000)
    const stopping = voice.release()
    await voice.ended()
    await stopping
    expect([said, told]).toEqual([['run the tests'], []])
  })
})

describe('Voice, whom it speaks to', () => {
  it('is whoever was on the screen when it was let go, though another is by the time it is transcribed', async () => {
    const { clock, tick } = fakeClock()
    const stopped = later<Answer<string>>()
    const calls = {
      voiceStart: () => Promise.resolve(ok<VoiceStart>('listening')),
      voiceStop: () => stopped.promise,
      voiceCancel: () => Promise.resolve(ok(null)),
    }
    const heard: string[] = []
    const agent = (name: string): Listener => ({
      canSay: true,
      draft: '',
      hears: () => (text) => {
        heard.push(`${name}: ${text}`)
        return Promise.resolve(name === 'first' ? 'the agent is gone' : null)
      },
    })
    let shown = agent('first')
    const told: Toast[] = []
    const haptics = { impactFeedback: () => Promise.resolve(ok(null)) } as unknown as ConstructorParameters<typeof Voice>[1]
    const voice = new Voice(calls, haptics, clock, () => shown, (toast) => told.push(toast))
    await voice.press(at(300))
    tick(2000)
    const stopping = voice.release()
    shown = agent('second')
    stopped.answer(ok('push it'))
    await stopping
    expect([heard, told]).toEqual([['first: push it'], [{ level: 'error', message: 'the agent is gone' }]])
  })
})

describe('VoiceOffer', () => {
  it.each([
    ['a phone that transcribes', () => Promise.resolve(ok(true)), true],
    ['a phone that does not', () => Promise.resolve(ok(false)), false],
    ['a refusal', () => Promise.resolve(refused('no')), false],
    ['no app behind', () => Promise.reject(new Error('no app')), false],
  ])('for %s', async (_, voiceOffered, on) => {
    const offer = new VoiceOffer()
    await offer.ask({ voiceOffered })
    expect(offer.on).toBe(on)
  })
})

describe('what was said and the draft', () => {
  it('goes after the draft, a space apart', () => {
    expect(withSaid('', 'run the tests')).toBe('run the tests')
    expect(withSaid('  ', 'run the tests')).toBe('run the tests')
    expect(withSaid('look at this:', 'the button is off')).toBe('look at this: the button is off')
    expect(withSaid('look at this:\n', 'the button is off')).toBe('look at this:\nthe button is off')
    expect(withSaid('看这里', '修复登录')).toBe('看这里修复登录')
  })

  it('is sent to an agent at once, after what was typed', async () => {
    const send = vi.fn(sentOk)
    const chat = ready(send)
    chat.draft = 'first'
    await chat.hears()('run the tests')
    expect(send.mock.calls.map((call) => call[2])).toEqual(['first run the tests'])
    expect(chat.draft).toBe('')
  })

  it('stays in the field while the agent asks, since it takes no text then', async () => {
    const send = vi.fn(sentOk)
    const chat = ready(send, 'waiting')
    expect(chat.canSay).toBe(false)
    await chat.hears()('run the tests')
    expect(send).not.toHaveBeenCalled()
    expect(chat.draft).toBe('run the tests')
  })

  it('is still sent once the chat is left, with what was typed, and tells why when it is not', async () => {
    const send = vi.fn(sentOk)
    const chat = ready(send)
    chat.draft = 'first'
    const hand = chat.hears()
    chat.leave()
    expect(await hand('run the tests')).toBeNull()
    expect(send.mock.calls.map((call) => call[2])).toEqual(['first run the tests'])
    expect(chat.draft).toBe('')
    send.mockResolvedValue(refused('the agent is gone'))
    expect(await hand('run the tests')).toBe('the agent is gone')
  })

  it('is sent to a bot too, and stays in the field while it cannot be reached', async () => {
    const botSay = vi.fn(() => new Promise<never>(() => {}))
    const chat = chatOf({ botSay })
    expect(chat.canSay).toBe(true)
    void chat.hears()('review it')
    expect(botSay).toHaveBeenCalledWith('reviewer', 'review it')
    const away = chatOf({ botSay }, false)
    expect(away.canSay).toBe(false)
    await away.hears()('review it')
    expect(away.draft).toBe('review it')
    expect(botSay).toHaveBeenCalledTimes(1)
  })
})

describe('timeOf', () => {
  it.each([
    [0, '0:00'],
    [7, '0:07'],
    [75, '1:15'],
    [600, '10:00'],
  ])('writes %i s as %s', (seconds, time) => {
    expect(timeOf(seconds)).toBe(time)
  })
})
