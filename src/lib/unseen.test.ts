import { describe, expect, it } from 'vitest'
import { said } from './chatFakes'
import { newName, unseenAfter, unseenNews } from './unseen'

const theirs = (id: number) => said(id, 'assistant', `reply ${id}`)

const yours = (id: number) => said(id, 'user', `ask ${id}`)

describe('unseenAfter', () => {
  it('marks nothing in sight when nothing waits', () => {
    expect(unseenAfter(null, [theirs(43), theirs(44)], false)).toBeNull()
  })

  it("marks the agent's first message and counts them when away", () => {
    expect(unseenAfter(null, [theirs(43), theirs(44), theirs(45)], true)).toEqual({ first: 43, count: 3 })
  })

  it('leaves your messages out', () => {
    expect(unseenAfter(null, [yours(43), theirs(44), yours(45), theirs(46)], true)).toEqual({ first: 44, count: 2 })
  })

  it('marks nothing when only yours came', () => {
    expect(unseenAfter(null, [yours(43)], true)).toBeNull()
  })

  it('keeps a waiting mark when only yours came', () => {
    const waiting = { first: 43, count: 2 }
    expect(unseenAfter(waiting, [yours(45)], false)).toBe(waiting)
  })

  it.each([true, false])('adds to a waiting mark, away %s, keeping its first', (absent) => {
    expect(unseenAfter({ first: 43, count: 2 }, [theirs(45), theirs(46)], absent)).toEqual({ first: 43, count: 4 })
  })

  it('returns the mark as it is when nothing came', () => {
    const waiting = { first: 43, count: 2 }
    expect(unseenAfter(waiting, [], true)).toBe(waiting)
  })
})

describe('unseenNews', () => {
  it('says nothing when none waits', () => {
    expect(unseenNews(null)).toBe('')
  })

  it('says how many, one or several', () => {
    expect([unseenNews({ first: 43, count: 1 }), unseenNews({ first: 43, count: 3 })]).toEqual([
      '1 new message',
      '3 new messages',
    ])
  })
})

describe('newName', () => {
  it('names one message', () => {
    expect(newName(1)).toBe('1 new message, go to the first')
  })

  it('names several', () => {
    expect(newName(3)).toBe('3 new messages, go to the first')
  })
})
