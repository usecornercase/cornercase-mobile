export type Cover = 'menu' | 'picker'

export class Covers {
  shown = $state<Cover | null>(null)
  anchor = $state<HTMLElement | null>(null)

  menu() {
    this.shown = 'menu'
  }

  picker(from: HTMLElement | null = null) {
    this.anchor = from
    this.shown = 'picker'
  }

  shut() {
    this.shown = null
  }
}
