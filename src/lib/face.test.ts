import { describe, expect, it } from 'vitest'
import demoBots from '../../crates/core/src/demo/data/bots.json'
import { bodyOf, faceIndex, faceOf } from './face'
import { rgb, tokyoNight } from './terminal/style'

describe('faceIndex', () => {
  it.each([
    ['prs', 5],
    ['reviewer', 5],
    ['standup', 11],
    ['librarian', 2],
    ['on-call', 14],
    ['oncall', 13],
    ['news', 3],
    ['releases', 4],
    ['año', 6],
    ['', 6],
  ])('picks the colour gpui picks for %j', (id, index) => {
    expect(faceIndex(id)).toBe(index)
  })

  it("gives the demo's four bots the blue, green, violet and amber of the mockup", () => {
    expect(demoBots.map((bot) => [bot.name, faceIndex(bot.id)])).toEqual([
      ['Reviewer', 4],
      ['Standup', 2],
      ['Librarian', 5],
      ['On call', 3],
    ])
  })
})

describe('bodyOf', () => {
  it('keeps a plain colour as it is', () => {
    expect(bodyOf(5)).toEqual(tokyoNight(5))
  })

  it('lifts a bright colour that equals its plain one a third of the way to white', () => {
    expect(tokyoNight(11)).toEqual(tokyoNight(3))
    expect(bodyOf(11)).toEqual([234, 201, 152])
  })
})

describe('faceOf', () => {
  it('lights the body a little towards white for the top of the gradient', () => {
    expect(faceOf('reviewer')).toEqual({ body: rgb(tokyoNight(5)), lit: 'rgb(199 172 248)' })
  })
})
