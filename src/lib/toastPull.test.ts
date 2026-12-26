import { describe, expect, it } from 'vitest'
import { AWAY_PX, GRIP_PX, ToastPull } from './toastPull.svelte'

const FINGER = 7
const Y = 100

const setUp = () => {
  const calls: string[] = []
  const pull = new ToastPull(() => ({
    dismiss: (id) => calls.push(`dismiss ${id}`),
    hold: (id) => calls.push(`hold ${id}`),
    release: (id) => calls.push(`release ${id}`),
  }))
  pull.press(1, FINGER, Y)
  return { pull, calls }
}

describe('ToastPull', () => {
  it('stops the time of the toast under the finger, and only moves that one', () => {
    const { pull, calls } = setUp()
    pull.move(FINGER, Y - 20)
    expect([pull.shiftOf(1), pull.shiftOf(2)]).toEqual([-20, 0])
    expect([pull.follows(1), pull.follows(2)]).toEqual([true, false])
    expect(calls).toEqual(['hold 1'])
  })

  it('fades as it goes up', () => {
    const { pull } = setUp()
    pull.move(FINGER, Y - 48)
    expect([pull.fadeOf(1), pull.fadeOf(2)]).toEqual([0.5, 1])
    pull.move(FINGER, Y - 500)
    expect(pull.fadeOf(1)).toBe(0)
  })

  it('takes the finger only once it has gone up enough not to be a tap', () => {
    const { pull } = setUp()
    expect([pull.move(FINGER, Y - GRIP_PX + 1), pull.move(FINGER, Y - GRIP_PX)]).toEqual([false, true])
  })

  it('does not go down', () => {
    const { pull, calls } = setUp()
    expect(pull.move(FINGER, Y + 60)).toBe(false)
    expect(pull.shiftOf(1)).toBe(0)
    pull.lift(FINGER)
    expect(calls).toEqual(['hold 1', 'release 1'])
  })

  it('is dismissed where the finger left it once far enough', () => {
    const { pull, calls } = setUp()
    pull.move(FINGER, Y - AWAY_PX)
    pull.lift(FINGER)
    expect(calls).toEqual(['hold 1', 'dismiss 1'])
    expect([pull.shiftOf(1), pull.follows(1)]).toEqual([-AWAY_PX, false])
  })

  it.each([
    ['let go short of it', AWAY_PX - 1, 'lift'],
    ['brought back', 0, 'lift'],
    ['taken away by the system', AWAY_PX * 2, 'settle'],
  ] as const)('goes back and starts its time again when %s', (_, up, ending) => {
    const { pull, calls } = setUp()
    pull.move(FINGER, Y - AWAY_PX * 2)
    pull.move(FINGER, Y - up)
    pull[ending](FINGER)
    expect(calls).toEqual(['hold 1', 'release 1'])
    expect([pull.shiftOf(1), pull.follows(1)]).toEqual([0, false])
  })

  it('leaves a tap as it was', () => {
    const { pull, calls } = setUp()
    pull.lift(FINGER)
    expect(calls).toEqual(['hold 1', 'release 1'])
  })

  it('hears only the finger that holds it', () => {
    const { pull, calls } = setUp()
    expect(pull.move(8, Y - 50)).toBe(false)
    pull.lift(8)
    expect([pull.shiftOf(1), calls]).toEqual([0, ['hold 1']])
  })

  it('lets go of a toast that went from under the finger, whose lift never comes', () => {
    const { pull, calls } = setUp()
    pull.press(2, 8, Y)
    pull.move(8, Y - 30)
    pull.lift(8)
    expect(calls).toEqual(['hold 1', 'release 1', 'hold 2', 'dismiss 2'])
  })

  it('takes another toast once done', () => {
    const { pull, calls } = setUp()
    pull.move(FINGER, Y - 50)
    pull.lift(FINGER)
    pull.settle(FINGER)
    pull.press(2, 8, Y)
    pull.move(8, Y - 30)
    expect([pull.shiftOf(2), calls]).toEqual([-30, ['hold 1', 'dismiss 1', 'hold 2']])
  })
})
