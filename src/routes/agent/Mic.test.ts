import { render } from 'svelte/server'
import { afterEach, describe, expect, it } from 'vitest'
import type { Chat } from '../../lib/chat.svelte'
import { timers } from '../../lib/chat.svelte'
import { offer, Voice } from '../../lib/voice.svelte'
import { CHIPS, ROW, chatWith, flat, still } from './agentFakes'
import Composer from './Composer.svelte'
import shellSource from './ComposerShell.svelte?raw'
import LockHint from './LockHint.svelte'
import Mic from './Mic.svelte'
import micSource from './Mic.svelte?raw'
import VoiceLine from './VoiceLine.svelte'

const never = () => new Promise<never>(() => {})

const voiceIn = (phase: Voice['phase'] = 'idle') => {
  const voice = new Voice(
    { voiceStart: never, voiceStop: never, voiceCancel: never },
    still as unknown as ConstructorParameters<typeof Voice>[1],
    timers,
    () => ({ canSay: true, draft: '', hears: () => () => Promise.resolve(null) }),
    () => {},
  )
  voice.phase = phase
  return voice
}

const plain = (body: string) => body.replace(/<!--[^>]*-->/g, '')

const composer = (chat: Chat) =>
  plain(
    render(Composer, {
      props: { chat, agent: 'claude', line: null, oncontext: () => {}, onfailed: () => {}, ontoast: () => {}, onnews: () => {} },
    }).body,
  )

const done = (draft = '', status = 'done') => chatWith({ ...ROW, status }, draft)

const has = (body: string, name: string) => body.includes(`aria-label="${name}"`)

const shows = (chat: Chat) => {
  const body = composer(chat)
  return { mic: has(body, 'Hold to talk'), send: has(body, 'Send') }
}

afterEach(() => {
  offer.on = false
})

describe('Composer, its mic', () => {
  it('is not there on a phone that cannot transcribe, where Send always is', () => {
    expect(shows(done())).toEqual({ mic: false, send: true })
    expect(shows(done('go on'))).toEqual({ mic: false, send: true })
  })

  it("takes Send's place while there is nothing to send, and stands beside it otherwise", () => {
    offer.on = true
    expect(shows(done())).toEqual({ mic: true, send: false })
    expect(shows(done('  '))).toEqual({ mic: true, send: false })
    expect(shows(done('go on'))).toEqual({ mic: true, send: true })
    const pictured = done()
    pictured.attachments.chips = CHIPS
    expect(shows(pictured)).toEqual({ mic: true, send: true })
  })

  it('comes before Send, which hides under a finger that talks', () => {
    offer.on = true
    const body = composer(done('go on'))
    expect(body.indexOf('Hold to talk')).toBeLessThan(body.indexOf('aria-label="Send"'))
    expect(flat(shellSource)).toContain('class="tail" class:talking={voice.showing} class:locked={voice.handsFree}')
    expect(flat(shellSource)).toContain('.talking .send { visibility: hidden; }')
  })

  it('keeps the buttons and the field from being used under what it says', () => {
    const source = flat(shellSource)
    expect(source).toContain('<div class="lead" inert={voice.showing}')
    expect(source).toContain('inert={closed}')
    expect(source).toContain("closed = $derived(voice.phase === 'transcribing' || voice.handsFree)")
    expect(source).toContain("if (closed) { foot?.querySelector('textarea')?.blur() }")
  })

  it('throws out what is being said when another chat takes the place of this one', () => {
    expect(flat(shellSource)).toContain('$effect(() => { void listener return () => voice.close() })')
  })

  it('rests while the agent takes no text', () => {
    offer.on = true
    expect(composer(done('', 'waiting'))).toMatch(/aria-label="Hold to talk" disabled=""/)
    expect(composer(done())).not.toMatch(/aria-label="Hold to talk" disabled=""/)
  })
})

describe('Mic', () => {
  const drawn = (voice: Voice, free: boolean) => plain(render(Mic, { props: { voice, free } }).body)

  it('stays pressable while it is held even if the agent stops taking text, or its release would be lost', () => {
    expect(drawn(voiceIn('idle'), false)).toContain('disabled=""')
    expect(drawn(voiceIn('listening'), false)).not.toContain('disabled=""')
    expect(drawn(voiceIn('listening'), true)).toMatch(/<button class="mic svelte-[\w-]+ listening"/)
  })

  it('is busy while the phone transcribes', () => {
    expect(drawn(voiceIn('transcribing'), true)).toContain('aria-busy="true"')
    expect(drawn(voiceIn('listening'), true)).not.toContain('aria-busy')
  })

  it('keeps the finger wherever it goes, and the field focused', () => {
    const source = flat(micSource)
    expect(source).toContain('event.currentTarget.setPointerCapture(event.pointerId)')
    expect(source).toContain('onpointercancel={(event) => its(event, () => voice.drop())}')
    expect(source).toContain('onmousedown={(event) => event.preventDefault()}')
    expect(source).toContain('oncontextmenu={(event) => event.preventDefault()}')
    expect(source).toContain('touch-action: none;')
  })

  it('follows only the finger that holds it', () => {
    const source = flat(micSource)
    expect(source).toContain('finger = event.pointerId')
    expect(source).toContain('if (event.pointerId === finger) { act() }')
    expect(source).toContain('onpointerup={(event) => its(event, () => void voice.release())}')
  })

  it('leaves no tap behind for the button that takes its place as the finger lifts, but takes one on Send', () => {
    expect(flat(micSource)).toContain('if (!sends) { event.preventDefault() }')
    expect(flat(micSource)).toContain('ontouchend={lift}')
  })

  it('is Send once locked, for a new tap and not for the finger that locked it', () => {
    const voice = voiceIn('listening')
    expect(drawn(voice, true)).toContain('aria-label="Hold to talk"')
    voice.locked = true
    expect(drawn(voice, true)).toContain('aria-label="Send"')
    const source = flat(micSource)
    expect(source).toContain('sends = voice.handsFree')
    expect(source).toContain('if (voice.handsFree && (sends || event.detail === 0)) { void voice.finish()')
    expect(flat(shellSource)).toContain('.locked .send { display: none; }')
  })

  it('stops listening when the app leaves the screen or the chat closes', () => {
    expect(flat(micSource)).toContain("document.addEventListener('visibilitychange', away)")
    expect(flat(micSource)).toContain("document.removeEventListener('visibilitychange', away) held.close()")
  })
})

describe('VoiceLine', () => {
  const drawn = (voice: Voice) => plain(render(VoiceLine, { props: { voice, room: 88 } }).body)

  it('shows the time and how to cancel while it listens', () => {
    const voice = voiceIn('listening')
    voice.seconds = 65
    const body = drawn(voice)
    expect(body).toContain('1:05')
    expect(body).toContain('Slide to cancel')
    expect(body).toMatch(/<div class="voice svelte-[\w-]+" style="right: 88px;">/)
  })

  it('fades how to cancel and moves it with the finger', () => {
    const voice = voiceIn('listening')
    voice.slid = 48
    expect(drawn(voice)).toContain('style="transform: translateX(-24px); opacity: 0.5;"')
  })

  it('offers a button to cancel once locked, since the finger is gone', () => {
    const voice = voiceIn('listening')
    expect(drawn(voice)).not.toContain('<button')
    voice.locked = true
    expect(drawn(voice)).toMatch(/<button class="throw[^>]*>\s*Cancel/)
    expect(drawn(voice)).not.toContain('Slide to cancel')
  })

  it('says it transcribes once let go', () => {
    const body = drawn(voiceIn('transcribing'))
    expect(body).toContain('Transcribing…')
    expect(body).not.toContain('Slide to cancel')
  })
})

describe('LockHint', () => {
  const drawn = (risen: number) => plain(render(LockHint, { props: { x: 320, y: 700, risen } }).body)

  it('stands over the mic, rises with the finger and fades its arrow', () => {
    expect(drawn(0)).toContain('style="left: 320px; top: 700px; --risen: 0px;"')
    expect(drawn(36)).toContain('--risen: 36px;')
    expect(drawn(36)).toContain('style="opacity: 0.5;"')
  })

  it('shows only while the mic is held', () => {
    expect(flat(shellSource)).toContain("voice.phase === 'listening' && !voice.locked ? tail?.getBoundingClientRect() : undefined")
  })
})
