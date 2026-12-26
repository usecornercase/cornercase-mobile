export interface Kept {
  dismiss: (id: number) => void
  hold: (id: number) => void
  release: (id: number) => void
}

export const GRIP_PX = 10
export const AWAY_PX = 24
const FADE_PX = 96

export class ToastPull {
  #kept: () => Kept
  #pulled: { id: number; by: number } | null = $state.raw(null)
  #finger: number | null = $state.raw(null)
  #from = 0

  constructor(kept: () => Kept) {
    this.#kept = kept
  }

  shiftOf(id: number) {
    return this.#pulled?.id === id ? this.#pulled.by : 0
  }

  fadeOf(id: number) {
    return Math.max(0, 1 + this.shiftOf(id) / FADE_PX)
  }

  follows(id: number) {
    return this.#finger !== null && this.#pulled?.id === id
  }

  press(id: number, finger: number, y: number) {
    if (this.#finger !== null) {
      this.settle(this.#finger)
    }
    this.#finger = finger
    this.#from = y
    this.#pulled = { id, by: 0 }
    this.#kept().hold(id)
  }

  move(finger: number, y: number) {
    if (this.#finger !== finger || this.#pulled === null) {
      return false
    }
    const by = Math.min(0, y - this.#from)
    this.#pulled = { id: this.#pulled.id, by }
    return by <= -GRIP_PX
  }

  lift(finger: number) {
    if (this.#finger === finger && this.#pulled !== null && this.#pulled.by <= -AWAY_PX) {
      this.#finger = null
      this.#kept().dismiss(this.#pulled.id)
    } else {
      this.settle(finger)
    }
  }

  settle(finger: number) {
    if (this.#finger === finger && this.#pulled !== null) {
      this.#kept().release(this.#pulled.id)
      this.#finger = null
      this.#pulled = null
    }
  }
}
