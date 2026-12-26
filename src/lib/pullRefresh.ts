import { decided, leans, listening, touched, type EdgeState, type Listened, type Listener } from './backSwipe'
import type { Point } from './terminal/pinch'

export const PULL = 72

export const turned = (pulled: number) => (pulled === 0 ? 0 : -360 * Math.min(pulled / PULL, 1))

const downward = ([dx, dy]: Point) => leans([dy, dx])

export class PullRefresh {
  #fingers: number[] = []
  #state: EdgeState = 'cancelled'
  #from: Point = [0, 0]
  #pulled = 0

  get pulled() {
    return this.#state === 'claimed' ? Math.max(0, this.#pulled) : 0
  }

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
    const far = this.pulled >= PULL
    this.#state = 'cancelled'
    return far
  }

  cancel() {
    this.#fingers = []
    this.#state = 'cancelled'
  }
}

export type PullWatching = { top: () => boolean; onpull: (pulled: number) => void; onrefresh: () => void }

const fingers = (event: Event) =>
  touched(event as TouchEvent).map(({ identifier, clientX, clientY }) => ({
    id: identifier,
    point: [clientX, clientY] as Point,
  }))

const whenRemoved = (node: Node, [name, listener, options]: Listener): Listener => [
  name,
  (event) => {
    if (!node.isConnected) listener(event)
  },
  options,
]

export const watchPullRefresh = (target: Listened, watching: PullWatching) => {
  const pull = new PullRefresh()
  let forget = () => {}
  const show = () => watching.onpull(watching.top() ? pull.pulled : 0)
  const pressed = (event: Event) => {
    for (const { id, point } of fingers(event)) pull.press(id, point, watching.top())
    const node = event.target as Node
    forget()
    forget = listening(node, following.map((listener) => whenRemoved(node, listener)))
    show()
  }
  const moved = (event: Event) => {
    for (const { id, point } of fingers(event)) pull.move(id, point)
    show()
  }
  const lifted = (event: Event) => {
    for (const { id } of fingers(event)) if (pull.lift(id) && watching.top()) watching.onrefresh()
    show()
  }
  const cancel = () => {
    pull.cancel()
    show()
  }
  const following: Listener[] = [
    ['touchmove', moved, { passive: true }],
    ['touchend', lifted, { passive: true }],
    ['touchcancel', cancel, { passive: true }],
  ]
  const stop = listening(target, [['touchstart', pressed, { passive: true }], ...following])
  return () => {
    stop()
    forget()
    cancel()
  }
}
