import type { AttachedImage_Serialize as AttachedImage, commands, Stays_Serialize as Stays, Toast } from './bindings'
import { messageOf } from './toasts'

export type AttachImage = typeof commands.attach

export type AttachPasted = typeof commands.attachPasted

export type AcceptPastes = typeof commands.acceptPastes

export type PasteAttached = typeof commands.pasteAttached

export type Unpaste = typeof commands.unpaste

export type Discard = typeof commands.discard

export type Images = {
  attach: AttachImage
  attachPasted: AttachPasted
  acceptPastes: AcceptPastes
  paste: PasteAttached
  unpaste: Unpaste
  discard: Discard
}

export type Placed = { paste: number; path: string }

export type Chip = { id: number; name: string; size: string; thumbnail: string | null; pasted: Placed | null }

export type TakenBack = { kind: 'removed' } | { kind: 'kept'; why: Stays | null } | { kind: 'failed'; reason: string }

const RETRIED: (Stays | null)[] = ['not-last', 'not-shown']

export const reasonOf = (why: Stays | null, agent: string) => {
  switch (why) {
    case 'unknown':
      return 'cornercase no longer knows this paste'
    case 'not-draft':
      return 'it was sent, cleared or left for over a minute'
    case 'typed':
      return 'something was typed, sent or pressed after it'
    case 'not-last':
      return 'remove the images pasted after it first'
    case 'not-alone':
      return `${agent} shows several pasted images, and cornercase can take one back only when it is alone`
    case 'not-shown':
      return `${agent} has not shown it yet; try again in a moment`
    default:
      return 'cornercase did not say why'
  }
}

export const staysOnTheMachine = (agent: string, why: Stays | null) =>
  `The image stays in ${agent}'s input on the machine: ${reasonOf(why, agent)}`

export const stillOnTheMachine = (agent: string, why: Stays | null) =>
  `The image is still in ${agent}'s input: ${reasonOf(why, agent)}`

export const canRetry = (why: Stays | null) => RETRIED.includes(why)

export const toldOf = (taken: TakenBack, agent: string): Toast | null => {
  if (taken.kind === 'removed') {
    return null
  }
  if (taken.kind === 'failed') {
    return { level: 'error', message: taken.reason }
  }
  const message = canRetry(taken.why) ? stillOnTheMachine(agent, taken.why) : staysOnTheMachine(agent, taken.why)
  return { level: 'info', message }
}

export const MAX_ATTACHED = 4

const UNITS = ['B', 'KiB', 'MiB', 'GiB']

const STEP = 1024

export const formatBytes = (bytes: number) => {
  let value = bytes
  let unit = 0
  while (value >= STEP && unit < UNITS.length - 1) {
    value /= STEP
    unit += 1
  }
  const shown = unit === 0 || value >= 10 ? String(Math.round(value)) : value.toFixed(1)
  return `${shown} ${UNITS[unit]}`
}

export const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1)

const chipOf = (image: AttachedImage): Chip => ({
  id: image.id,
  name: image.name,
  size: formatBytes(image.bytes),
  thumbnail: image.thumbnail,
  pasted: null,
})

export class Attachments {
  readonly pane: number
  attaching = $state(false)
  chips = $state<Chip[]>([])
  takingBack = $state<number[]>([])
  #images: Images

  constructor(pane: number, images: Images) {
    this.pane = pane
    this.#images = images
  }

  get full() {
    return this.chips.length >= MAX_ATTACHED
  }

  async attach(): Promise<string | null> {
    if (this.attaching || this.full) {
      return null
    }
    return this.#attached(this.#images.attach)
  }

  async attachPasted(): Promise<string | null> {
    if (this.attaching) {
      return null
    }
    return this.#attached(this.#images.attachPasted)
  }

  async accept(on: boolean): Promise<void> {
    await Promise.resolve()
      .then(() => this.#images.acceptPastes(on))
      .catch(() => null)
  }

  async #attached(asked: AttachImage): Promise<string | null> {
    this.attaching = true
    try {
      const answer = await asked(this.pane)
      if (answer.status === 'error') {
        return answer.error.message
      }
      if (answer.data !== null) {
        this.chips = [...this.chips, chipOf(answer.data)]
      }
      return null
    } catch (error) {
      return messageOf(error)
    } finally {
      this.attaching = false
    }
  }

  async paste(chip: Chip): Promise<string | null> {
    try {
      const answer = await this.#images.paste(this.pane, chip.id)
      if (answer.status === 'error') {
        return answer.error.message
      }
      chip.pasted = { paste: answer.data.paste, path: answer.data.path }
      return null
    } catch (error) {
      return messageOf(error)
    }
  }

  get untaking() {
    return this.takingBack.length === 0
  }

  async takeBack(id: number, placed: Placed): Promise<TakenBack> {
    this.takingBack = [...this.takingBack, id]
    try {
      const answer = await this.#images.unpaste(this.pane, placed.path)
      if (answer.status === 'error') {
        return { kind: 'failed', reason: answer.error.message }
      }
      if (!answer.data.removed) {
        return { kind: 'kept', why: answer.data.why }
      }
      this.drop(id)
      return { kind: 'removed' }
    } catch (error) {
      return { kind: 'failed', reason: messageOf(error) }
    } finally {
      this.takingBack = this.takingBack.filter((taken) => taken !== id)
    }
  }

  drop(id: number) {
    this.chips = this.chips.filter((chip) => chip.id !== id)
  }

  take(): Chip[] {
    const taken = this.chips
    this.chips = []
    return taken
  }

  giveBack(chips: Chip[]) {
    this.chips = [...chips, ...this.chips]
  }

  async remove(id: number): Promise<string | null> {
    const removed = this.chips.filter((chip) => chip.id === id)
    this.chips = this.chips.filter((chip) => chip.id !== id)
    return this.#discard(removed)
  }

  async release(chips = this.take()): Promise<string | null> {
    return this.#discard(chips)
  }

  async #discard(chips: Chip[]): Promise<string | null> {
    const ids = chips.filter((chip) => chip.pasted === null).map((chip) => chip.id)
    if (ids.length === 0) {
      return null
    }
    try {
      await this.#images.discard(ids)
      return null
    } catch (error) {
      return messageOf(error)
    }
  }
}
