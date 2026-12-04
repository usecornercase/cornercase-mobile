import type { Size_Deserialize } from '../bindings'

export type Opened = { status: 'ok' } | { status: 'error'; error: unknown }

export type Calls = {
  open: (size: Size_Deserialize, fit: boolean) => Promise<Opened>
  fit: (fit: boolean) => Promise<unknown>
  close: () => Promise<unknown>
  failed: (error: unknown) => void
}

const keyOf = (size: Size_Deserialize) => `${size.cols}x${size.rows}`

export class Opening {
  #calls: Calls
  #turn: Promise<unknown>
  #wanted = ''
  #fit = false
  #left = false

  constructor(listening: Promise<unknown>, calls: Calls) {
    this.#calls = calls
    this.#turn = listening
  }

  open(size: Size_Deserialize, fit: boolean) {
    const key = keyOf(size)
    if (this.#left) {
      return
    }
    if (key === this.#wanted) {
      this.#refit(fit)
      return
    }
    this.#wanted = key
    this.#fit = fit
    this.#turn = this.#turn.then(() => this.#send(size, fit, key)).catch(this.#calls.failed)
  }

  pause() {
    if (this.#left || this.#wanted === '') {
      return
    }
    this.#wanted = ''
    this.#turn = this.#turn.then(() => this.#calls.close()).catch(this.#calls.failed)
  }

  leave() {
    this.#left = true
    this.#calls.close().catch(this.#calls.failed)
  }

  #refit(fit: boolean) {
    if (fit === this.#fit) {
      return
    }
    this.#fit = fit
    this.#turn = this.#turn.then(() => this.#calls.fit(fit)).catch(this.#calls.failed)
  }

  async #send(size: Size_Deserialize, fit: boolean, key: string) {
    if (this.#left || key !== this.#wanted) {
      return
    }
    const result = await this.#calls.open(size, fit)
    if (this.#left) {
      await this.#calls.close()
    } else if (result.status === 'error') {
      this.#forget(key)
      this.#calls.failed(result.error)
    }
  }

  #forget(key: string) {
    if (key === this.#wanted) {
      this.#wanted = ''
    }
  }
}
