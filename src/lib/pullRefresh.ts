import { decided, leans, listening, touched, type EdgeState, type Listened } from './backSwipe'
import type { Point } from './terminal/pinch'

export const PULL = 72

const downward = ([dx, dy]: Point) => leans([dy, dx])

export class PullRefresh {
  #fingers: number[] = []
  #state: EdgeState = 'cancelled'
  #from: Point = [0, 0]
  #pulled = 0

  press(id: number, point: Point, top: boolean) {
    this.#fingers = [...this.#fingers, id]
    this.#state = top && this.#fingers.length === 1 ? 'pending' : 'cancelled'
    this.#from = point
    this.#pulled = 0
  }

  move(id: number, [x, y]: Point) {
    if (!this.#fingers.includes(id)) return
    const moved: Point = [x - this.#from[0], y - this.#from[1]]
    if (this.#state === 'pending') this.#state = decided(moved, downward)
    this.#pulled = moved[1]
  }

  lift(id: number) {
    if (!this.#fingers.includes(id)) return false
    this.#fingers = this.#fingers.filter((finger) => finger !== id)
    const pulled = this.#state === 'claimed' && this.#pulled >= PULL
    this.#state = 'cancelled'
    return pulled
  }

  cancel() {
    this.#fingers = []
    this.#state = 'cancelled'
  }
}

export type PullWatching = { top: () => boolean; onrefresh: () => void }

const fingers = (event: Event) =>
  touched(event as TouchEvent).map(({ identifier, clientX, clientY }) => ({
    id: identifier,
    point: [clientX, clientY] as Point,
  }))

export const watchPullRefresh = (target: Listened, watching: PullWatching) => {
  const pull = new PullRefresh()
  const pressed = (event: Event) => {
    for (const { id, point } of fingers(event)) pull.press(id, point, watching.top())
  }
  const moved = (event: Event) => {
    for (const { id, point } of fingers(event)) pull.move(id, point)
  }
  const lifted = (event: Event) => {
    for (const { id } of fingers(event)) if (pull.lift(id) && watching.top()) watching.onrefresh()
  }
  return listening(target, [
    ['touchstart', pressed, { passive: true }],
    ['touchmove', moved, { passive: true }],
    ['touchend', lifted, { passive: true }],
    ['touchcancel', () => pull.cancel(), { passive: true }],
  ])
}
