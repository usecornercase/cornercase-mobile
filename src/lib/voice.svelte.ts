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

export const CANCEL_PX = 96
export const SHORT_MS = 400

const told = (message: string): Toast => ({ level: 'info', message })

export const HOLD = told('Hold the mic to talk, and let go to send')
export const SILENCE = told('Nothing was heard, so nothing was sent')

export const STOPPED: Toast = {
  level: 'error',
  message: 'The phone stopped listening, so nothing was sent. What it heard is in the field.',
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
  #calls: VoiceCalls
  #haptics: HapticsApi
  #clock: Clock
  #listener: () => Listener
  #tell: (toast: Toast) => void
  #held = false
  #ended = false
  #from = 0
  #since = 0
  #stopCounting: () => void = () => {}

  constructor(
    calls: VoiceCalls,
    haptics: HapticsApi,
    clock: Clock,
    listener: () => Listener,
    tell: (toast: Toast) => void,
  ) {
    this.#calls = calls
    this.#haptics = haptics
    this.#clock = clock
    this.#listener = listener
    this.#tell = tell
  }

  get showing() {
    return this.phase === 'listening' || this.phase === 'transcribing'
  }

  async press(x: number) {
    if (this.phase !== 'idle') {
      return
    }
    this.phase = 'starting'
    this.#held = true
    this.#ended = false
    this.#from = x
    const answer = await answered(this.#calls.voiceStart)
    if (answer.status === 'error') {
      this.#fail(answer.error.message)
    } else if (answer.data !== 'listening') {
      this.phase = 'idle'
      this.hint()
    } else if (!this.#held) {
      await this.#cancel()
      this.hint()
    } else {
      this.#listen()
      if (this.#ended) {
        await this.ended()
      }
    }
  }

  move(x: number) {
    if (this.phase !== 'listening') {
      return
    }
    this.slid = Math.max(0, this.#from - x)
    if (this.slid >= CANCEL_PX) {
      void tap(this.#haptics)
      this.drop()
    }
  }

  async release() {
    this.#held = false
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
      await this.#transcribe(this.#listener().hears())
    }
  }

  drop() {
    this.#held = false
    if (this.phase === 'starting') {
      void answered(this.#calls.voiceCancel)
    } else if (this.phase === 'listening') {
      void this.#cancel()
    }
  }

  async ended() {
    this.#ended = true
    if (this.phase === 'listening') {
      const listener = this.#listener()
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
    this.slid = 0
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
    this.phase = 'cancelling'
    await answered(this.#calls.voiceCancel)
    this.phase = 'idle'
  }

  async #transcribe(hand: (text: string) => Promise<string | null>) {
    this.#stopCounting()
    this.phase = 'transcribing'
    const answer = await answered(this.#calls.voiceStop)
    if (answer.status === 'error') {
      this.#fail(answer.error.message)
      return
    }
    this.phase = 'idle'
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

  #fail(message: string) {
    this.phase = 'idle'
    this.#tell({ level: 'error', message })
  }
}
