import { CLAIM, decided, EDGE, leans, listening, touched, type EdgeState, type Listened } from './backSwipe'
import { timers, type Clock } from './chat.svelte'
import type { Platform } from './platform'
import type { Point } from './terminal/pinch'

export const OPEN_WIDTH = 152

export const STAY = 0.5

export const LONG_PRESS_MS = 500

export type RowStep = { state: EdgeState; offset: number }

export type RowEnding = 'open' | 'shut' | 'tap' | 'none'

export type RowGesture = 'swipe' | 'hold'

export const rowGesture = (on: Platform): RowGesture => (on === 'ios' ? 'swipe' : 'hold')

const sideways = ([dx, dy]: Point, open: boolean) => leans([-dx, dy]) || (open && leans([dx, dy]))

const far = (from: Point, [x, y]: Point) => Math.hypot(x - from[0], y - from[1]) >= CLAIM

const clamped = (offset: number) => Math.min(0, Math.max(-OPEN_WIDTH, offset))

export class RowSwipe {
  #fingers: number[] = []
  #state: EdgeState = 'cancelled'
  #open = false
  #edge = false
  #from: Point = [0, 0]
  #moved: Point = [0, 0]
  #offset = 0

  press(id: number, point: Point, open: boolean): EdgeState {
    this.#fingers = [...this.#fingers, id]
    if (this.#fingers.length > 1) return this.#drop()
    this.#state = 'pending'
    this.#edge = point[0] <= EDGE
    this.#open = open
    this.#from = point
    this.#moved = [0, 0]
    this.#offset = this.#rest()
    return this.#state
  }

  move(id: number, [x, y]: Point): RowStep {
    if (!this.#fingers.includes(id)) return this.#step()
    const moved: Point = [x - this.#from[0], y - this.#from[1]]
    this.#moved = moved
    if (this.#state === 'pending') this.#state = this.#decided(moved)
    if (this.#state === 'claimed') this.#offset = clamped(this.#rest() + moved[0])
    return this.#step()
  }

  lift(id: number): RowEnding {
    if (!this.#fingers.includes(id)) return 'none'
    this.#fingers = this.#fingers.filter((finger) => finger !== id)
    const { state, offset } = this.#step()
    this.#drop()
    if (state === 'pending') return 'tap'
    if (state !== 'claimed') return 'none'
    return offset <= -OPEN_WIDTH * STAY ? 'open' : 'shut'
  }

  get holds() {
    if (this.#edge) return false
    return this.#state === 'claimed' || (this.#state === 'pending' && sideways(this.#moved, this.#open))
  }

  cancel() {
    this.#fingers = []
    this.#drop()
  }

  #decided(moved: Point): EdgeState {
    if (this.#edge) return far([0, 0], moved) ? 'cancelled' : 'pending'
    return decided(moved, (point) => sideways(point, this.#open))
  }

  #rest() {
    return this.#open ? -OPEN_WIDTH : 0
  }

  #drop(): EdgeState {
    this.#state = 'cancelled'
    this.#offset = this.#rest()
    return this.#state
  }

  #step(): RowStep {
    return { state: this.#state, offset: this.#offset }
  }
}

export class LongPress {
  #onheld: () => void
  #clock: Pick<Clock, 'after'>
  #finger: number | null = null
  #from: Point = [0, 0]
  #held = false
  #stop: () => void = () => undefined

  constructor(onheld: () => void, clock: Pick<Clock, 'after'> = timers) {
    this.#onheld = onheld
    this.#clock = clock
  }

  press(id: number, point: Point) {
    if (this.#finger !== null) return this.cancel()
    this.#finger = id
    this.#from = point
    this.#held = false
    this.#stop = this.#clock.after(LONG_PRESS_MS, () => this.#hold())
  }

  move(id: number, point: Point) {
    if (id === this.#finger && !this.#held && far(this.#from, point)) this.cancel()
  }

  lift(id: number) {
    if (id !== this.#finger) return false
    const held = this.#held
    this.cancel()
    return held
  }

  cancel() {
    this.#stop()
    this.#finger = null
    this.#held = false
  }

  #hold() {
    this.#held = true
    this.#onheld()
  }
}

export type RowWatching = {
  open: () => boolean
  ondrag: (offset: number | null) => void
  onsettle: (open: boolean) => void
}

const settled = (ending: RowEnding, open: boolean) => {
  if (ending === 'open') return true
  if (ending === 'shut' || (ending === 'tap' && open)) return false
  return null
}

const each = (event: Event, touch: (id: number, point: Point) => void) => {
  for (const { identifier, clientX, clientY } of touched(event as TouchEvent)) touch(identifier, [clientX, clientY])
}

export const watchRowSwipe = (target: Listened, watching: RowWatching) => {
  const swipe = new RowSwipe()
  const moved = (event: Event) => {
    each(event, (id, point) => {
      const { state, offset } = swipe.move(id, point)
      watching.ondrag(state === 'claimed' ? offset : null)
    })
    if (swipe.holds) event.preventDefault()
  }
  const lifted = (event: Event) =>
    each(event, (id) => {
      const open = settled(swipe.lift(id), watching.open())
      watching.ondrag(null)
      if (open !== null) {
        event.preventDefault()
        watching.onsettle(open)
      }
    })
  const cancelled = () => {
    swipe.cancel()
    watching.ondrag(null)
  }
  return listening(target, [
    ['touchstart', (event) => each(event, (id, point) => swipe.press(id, point, watching.open())), { passive: true }],
    ['touchmove', moved, { passive: false }],
    ['touchend', lifted, {}],
    ['touchcancel', cancelled, {}],
  ])
}

export const watchLongPress = (target: Listened, onheld: () => void, clock: Pick<Clock, 'after'> = timers) => {
  const press = new LongPress(onheld, clock)
  const lifted = (event: Event) =>
    each(event, (id) => {
      if (press.lift(id)) event.preventDefault()
    })
  const stop = listening(target, [
    ['touchstart', (event) => each(event, (id, point) => press.press(id, point)), { passive: true }],
    ['touchmove', (event) => each(event, (id, point) => press.move(id, point)), { passive: true }],
    ['touchend', lifted, {}],
    ['touchcancel', () => press.cancel(), {}],
  ])
  return () => {
    stop()
    press.cancel()
  }
}
