import { rgb, tokyoNight, type Rgb } from './terminal/style'

export const FACE_COLOURS = [1, 2, 3, 4, 5, 6, 9, 10, 11, 12, 13, 14]

const SEED = 5381
const SHINE = 0.18
const BRIGHT_LIFT = 0.32
const BRIGHT = 8
const WHITE: Rgb = [255, 255, 255]

export type Face = { body: string; lit: string }

export const faceIndex = (id: string) => {
  const hash = Array.from(new TextEncoder().encode(id)).reduce((sum, byte) => (Math.imul(sum, 33) ^ byte) >>> 0, SEED)
  return FACE_COLOURS[hash % FACE_COLOURS.length]
}

const mixed = (colour: Rgb, toward: Rgb, amount: number): Rgb =>
  colour.map((channel, at) => Math.round(channel + (toward[at] - channel) * amount)) as Rgb

const same = (one: Rgb, other: Rgb) => one.every((channel, at) => channel === other[at])

export const bodyOf = (index: number): Rgb => {
  const own = tokyoNight(index)
  const lifted = index > BRIGHT && same(own, tokyoNight(index - BRIGHT))
  return lifted ? mixed(own, WHITE, BRIGHT_LIFT) : own
}

export const faceOf = (id: string): Face => {
  const body = bodyOf(faceIndex(id))
  return { body: rgb(body), lit: rgb(mixed(body, WHITE, SHINE)) }
}
