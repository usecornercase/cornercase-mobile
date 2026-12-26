import { describe, expect, it } from 'vitest'
import { CLAIM } from './backSwipe'
import { PULL, PullRefresh, turned, watchPullRefresh } from './pullRefresh'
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

  it('says how far it is pulled only once it is a pull, never above where it started', () => {
    const pull = new PullRefresh()
    pull.press(1, [X, Y], true)
    pull.move(1, [X, Y + CLAIM - 1])
    expect(pull.pulled).toBe(0)
    pull.move(1, [X, Y + 40])
    expect(pull.pulled).toBe(40)
    pull.move(1, [X, Y - 5])
    expect(pull.pulled).toBe(0)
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

describe('the arrow of a pull', () => {
  it.each([
    [0, 0],
    [PULL / 2, -180],
    [PULL, -360],
    [PULL * 2, -360],
  ])('pulled %i px is turned %i degrees', (px, degrees) => {
    expect(turned(px)).toBe(degrees)
  })
})

const watched = (atTop = true) => {
  const target = new Target()
  const top = { at: atTop }
  let refreshed = 0
  const shown: number[] = []
  const stop = watchPullRefresh(target, { top: () => top.at, onpull: (px) => shown.push(px), onrefresh: () => refreshed++ })
  const node = Object.assign(new Target(), { isConnected: true })
  const touch = (name: string, y = Y) => {
    const event = { target: node, changedTouches: [{ identifier: 1, clientX: X, clientY: y }], timeStamp: 0 }
    node.fire(name, event)
    if (node.isConnected) target.fire(name, event)
  }
  const pull = () => {
    touch('touchstart')
    touch('touchmove', Y + CLAIM)
    touch('touchmove', Y + PULL)
  }
  return { target, node, top, stop, touch, pull, refreshed: () => refreshed, shown }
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

  it('tells how far it is pulled as the finger moves, and nothing pulled once lifted', () => {
    const watch = watched()
    watch.pull()
    watch.touch('touchmove', Y + PULL - 10)
    watch.touch('touchend', Y + PULL - 10)
    expect(watch.shown).toEqual([0, CLAIM, PULL, PULL - 10, 0])
  })

  it.each([
    ['the page leaves the top', (watch: ReturnType<typeof watched>) => {
      watch.top.at = false
      watch.touch('touchmove', Y + PULL)
    }],
    ['the touch is cancelled', (watch: ReturnType<typeof watched>) => watch.touch('touchcancel')],
    ['it stops watching', (watch: ReturnType<typeof watched>) => watch.stop()],
  ])('shows nothing pulled once %s', (_, end) => {
    const watch = watched()
    watch.pull()
    end(watch)
    expect(watch.shown.at(-1)).toBe(0)
  })

  it('goes on with a pull whose line went away under the finger, once', () => {
    const watch = watched()
    watch.pull()
    watch.node.isConnected = false
    watch.touch('touchmove', Y + PULL + 5)
    watch.touch('touchend', Y + PULL + 5)
    expect(watch.shown).toEqual([0, CLAIM, PULL, PULL + 5, 0])
    expect(watch.refreshed()).toBe(1)
  })

  it('stops listening when stopped, to the page and to what the finger is on', () => {
    const { target, node, stop, touch } = watched()
    touch('touchstart')
    stop()
    expect(target.listeners.size + node.listeners.size).toBe(0)
  })
})
