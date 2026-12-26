import type { commands, Toast } from './bindings'
import type { Clock } from './chat.svelte'
import { tap, type HapticsApi } from './haptics'
import { messageOf } from './toasts'

export type VoiceCalls = Pick<typeof commands, 'voiceStart' | 'voiceStop' | 'voiceCancel'>

export interface Listener {
  canSay: boolean
  draft: string
  hears(): (text: string) => Promise<string | null>
}

type Offering = Pick<typeof commands, 'voiceOffered'>

type Result<T> = { status: 'ok'; data: T } | { status: 'error'; error: { message: string } }

export interface Point {
  x: number
  y: number
}

export const CANCEL_PX = 96
export const LOCK_PX = 72
export const SHORT_MS = 400

const told = (message: string): Toast => ({ level: 'info', message })

export const HOLD = told('Hold the mic to talk, and let go to send')
export const SILENCE = told('Nothing was heard, so nothing was sent')

export const STOPPED: Toast = {
  level: 'error',
  message: 'The phone stopped listening, so nothing was sent. What it heard is in the field.',
}

export const CLOSED: Toast = {
  level: 'error',
  message: 'The chat closed while you were talking, so nothing was sent.',
}

const UNSPACED = /[\s\u3000-\u30ff\u3400-\u9fff\uff00-\uff60]$/

export const withSaid = (draft: string, said: string) =>
  draft.trim() === '' ? said : `${draft}${UNSPACED.test(draft) ? '' : ' '}${said}`

export const timeOf = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

const answered = async <T>(call: () => Promise<Result<T>>): Promise<Result<T>> => {
  try {
    return await call()
  } catch (error) {
    return { status: 'error', error: { message: messageOf(error) } }
  }
}

export class VoiceOffer {
  on = $state(false)

  async ask(calls: Offering) {
    const answer = await answered(calls.voiceOffered)
    this.on = answer.status === 'ok' && answer.data
  }
}

export const offer = new VoiceOffer()

export class Voice {
  phase = $state<'idle' | 'starting' | 'listening' | 'cancelling' | 'transcribing'>('idle')
  seconds = $state(0)
  slid = $state(0)
  risen = $state(0)
  locked = $state(false)
  #calls: VoiceCalls
  #haptics: HapticsApi
  #clock: Clock
  #shown: () => Listener
  #listener: Listener
  #tell: (toast: Toast) => void
  #held = false
  #ended = false
  #from: Point = { x: 0, y: 0 }
  #since = 0
  #stopCounting: () => void = () => {}

  constructor(
    calls: VoiceCalls,
    haptics: HapticsApi,
    clock: Clock,
    shown: () => Listener,
    tell: (toast: Toast) => void,
  ) {
    this.#calls = calls
    this.#haptics = haptics
    this.#clock = clock
    this.#shown = shown
    this.#listener = shown()
    this.#tell = tell
  }

  get showing() {
    return this.phase === 'listening' || this.phase === 'transcribing'
  }

  get handsFree() {
    return this.locked && this.phase === 'listening'
  }

  async press(at: Point) {
    if (this.phase !== 'idle') {
      return
    }
    this.phase = 'starting'
    this.#held = true
    this.#ended = false
    this.#from = at
    this.#listener = this.#shown()
    this.slid = 0
    this.risen = 0
    const answer = await answered(this.#calls.voiceStart)
    if (answer.status === 'error') {
      this.#fail(answer.error.message)
    } else if (answer.data !== 'listening') {
      this.#turn('idle')
      this.hint()
    } else if (!this.#held && !this.locked) {
      await this.#cancel()
      this.hint()
    } else {
      this.#listen()
      if (this.#ended) {
        await this.ended()
      }
    }
  }

  move(at: Point) {
    if (!this.#held || this.locked) {
      return
    }
    const left = this.#from.x - at.x
    const up = this.#from.y - at.y
    this.slid = left > up ? Math.max(0, left) : 0
    this.risen = left > up ? 0 : Math.max(0, up)
    if (this.risen >= LOCK_PX) {
      this.#lock()
    } else if (this.slid >= CANCEL_PX && this.phase === 'listening') {
      void tap(this.#haptics)
      this.drop()
    }
  }

  #lock() {
    this.locked = true
    if (this.phase === 'listening') {
      void tap(this.#haptics)
    }
  }

  async release() {
    this.#held = false
    if (this.locked) {
      return
    }
    if (this.phase === 'starting') {
      await answered(this.#calls.voiceCancel)
    } else if (this.phase === 'listening') {
      await this.#letGo()
    }
  }

  async #letGo() {
    if (this.#clock.now() - this.#since < SHORT_MS) {
      await this.#cancel()
      this.hint()
    } else {
      await this.#transcribe(this.#listener.hears())
    }
  }

  async finish() {
    if (this.handsFree) {
      await this.#transcribe(this.#listener.hears())
    }
  }

  drop() {
    this.#held = false
    this.locked = false
    if (this.phase === 'starting') {
      void answered(this.#calls.voiceCancel)
    } else if (this.phase === 'listening') {
      void this.#cancel()
    }
  }

  hide() {
    if (this.locked) {
      void this.ended()
    } else {
      this.drop()
    }
  }

  close() {
    if (this.locked) {
      this.#tell(CLOSED)
    }
    this.drop()
  }

  async ended() {
    this.#ended = true
    if (this.phase === 'listening') {
      const listener = this.#listener
      await this.#transcribe((text) => {
        listener.draft = withSaid(listener.draft, text)
        this.#tell(STOPPED)
        return Promise.resolve(null)
      })
    }
  }

  hint() {
    this.#tell(HOLD)
  }

  #listen() {
    this.phase = 'listening'
    this.#since = this.#clock.now()
    this.#count()
    void tap(this.#haptics)
  }

  #count() {
    const spent = this.#clock.now() - this.#since
    this.seconds = Math.floor(spent / 1000)
    this.#stopCounting = this.#clock.after(1000 - (spent % 1000), () => this.#count())
  }

  async #cancel() {
    this.#stopCounting()
    this.#turn('cancelling')
    await answered(this.#calls.voiceCancel)
    this.#turn('idle')
  }

  async #transcribe(hand: (text: string) => Promise<string | null>) {
    this.#stopCounting()
    this.#turn('transcribing')
    const answer = await answered(this.#calls.voiceStop)
    if (answer.status === 'error') {
      this.#fail(answer.error.message)
      return
    }
    this.#turn('idle')
    const text = answer.data.trim()
    if (text === '') {
      this.#tell(SILENCE)
    } else {
      this.#sent(await hand(text))
    }
  }

  #sent(failed: string | null) {
    if (failed !== null) {
      this.#tell({ level: 'error', message: failed })
    }
  }

  #turn(phase: 'idle' | 'cancelling' | 'transcribing') {
    this.#held = false
    this.locked = false
    this.phase = phase
  }

  #fail(message: string) {
    this.#turn('idle')
    this.#tell({ level: 'error', message })
  }
}
