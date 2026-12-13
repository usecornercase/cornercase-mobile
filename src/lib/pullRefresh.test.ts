import { describe, expect, it } from 'vitest'
import { CLAIM } from './backSwipe'
import { PULL, PullRefresh, watchPullRefresh } from './pullRefresh'
import { Target } from './touchFakes'

const X = 200

const Y = 100

const pulled = (dy: number, top = true) => {
  const pull = new PullRefresh()
  pull.press(1, [X, Y], top)
  pull.move(1, [X, Y + CLAIM])
  pull.move(1, [X, Y + dy])
  return pull
}

describe('a pull to refresh', () => {
  it(`asks again once pulled ${PULL} px down from the top`, () => {
    expect(pulled(PULL).lift(1)).toBe(true)
  })

  it('does not ask when pulled a pixel short', () => {
    expect(pulled(PULL - 1).lift(1)).toBe(false)
  })

  it('does not ask when pressed away from the top', () => {
    expect(pulled(PULL * 2, false).lift(1)).toBe(false)
  })

  it('does not ask when pulled back up before the lift', () => {
    const pull = pulled(PULL)
    pull.move(1, [X, Y + PULL - 1])
    expect(pull.lift(1)).toBe(false)
  })

  it.each([
    ['sideways', [CLAIM * 2, CLAIM]],
    ['upwards', [0, -CLAIM]],
  ])('is cancelled for good by a first move %s', (_, [dx, dy]) => {
    const pull = new PullRefresh()
    pull.press(1, [X, Y], true)
    pull.move(1, [X + dx, Y + dy])
    pull.move(1, [X, Y + PULL * 2])
    expect(pull.lift(1)).toBe(false)
  })

  it('is cancelled by a second finger', () => {
    const pull = new PullRefresh()
    pull.press(1, [X, Y], true)
    pull.press(2, [X + 50, Y], true)
    pull.move(1, [X, Y + CLAIM])
    pull.move(1, [X, Y + PULL])
    expect([pull.lift(2), pull.lift(1)]).toEqual([false, false])
  })

  it('is cancelled when the touch is', () => {
    const pull = pulled(PULL)
    pull.cancel()
    expect(pull.lift(1)).toBe(false)
  })

  it('ignores a finger it never saw', () => {
    const pull = pulled(PULL)
    pull.move(9, [X, Y - 500])
    expect([pull.lift(9), pull.lift(1)]).toEqual([false, true])
  })

  it('starts again with the next finger', () => {
    const pull = pulled(PULL)
    pull.lift(1)
    pull.press(2, [X, Y], true)
    pull.move(2, [X, Y + CLAIM])
    pull.move(2, [X, Y + PULL])
    expect(pull.lift(2)).toBe(true)
  })
})

const watched = (atTop = true) => {
  const target = new Target()
  const top = { at: atTop }
  let refreshed = 0
  const stop = watchPullRefresh(target, { top: () => top.at, onrefresh: () => refreshed++ })
  const touch = (name: string, y = Y) =>
    target.fire(name, { changedTouches: [{ identifier: 1, clientX: X, clientY: y }], timeStamp: 0 })
  const pull = () => {
    touch('touchstart')
    touch('touchmove', Y + CLAIM)
    touch('touchmove', Y + PULL)
  }
  return { target, top, stop, touch, pull, refreshed: () => refreshed }
}

describe('watchPullRefresh', () => {
  it('listens to every touch as passive', () => {
    const passive = { passive: true }
    expect(watched().target.options()).toEqual({
      touchstart: passive,
      touchmove: passive,
      touchend: passive,
      touchcancel: passive,
    })
  })

  it('asks again once when a pull from the top is lifted', () => {
    const watch = watched()
    watch.pull()
    watch.touch('touchend', Y + PULL)
    watch.touch('touchend', Y + PULL)
    expect(watch.refreshed()).toBe(1)
  })

  it('asks nothing when the page left the top before the lift', () => {
    const watch = watched()
    watch.pull()
    watch.top.at = false
    watch.touch('touchend', Y + PULL)
    expect(watch.refreshed()).toBe(0)
  })

  it('asks nothing for a pull pressed away from the top', () => {
    const watch = watched(false)
    watch.pull()
    watch.top.at = true
    watch.touch('touchend', Y + PULL)
    expect(watch.refreshed()).toBe(0)
  })

  it('asks nothing after a cancelled touch', () => {
    const watch = watched()
    watch.pull()
    watch.touch('touchcancel')
    watch.touch('touchend', Y + PULL)
    expect(watch.refreshed()).toBe(0)
  })

  it('stops listening when stopped', () => {
    const { target, stop } = watched()
    stop()
    expect(target.listeners.size).toBe(0)
  })
})
