import type { Route } from './router.svelte'

export const WIDE = 720

export const ROOMY = 1000

export type Nav = 'drawer' | 'rail' | 'sidebar'

export const twoPanes = (width: number) => width >= WIDE

export const roomy = (width: number) => width >= ROOMY

export const navOf = (split: boolean, roomy: boolean, folded: boolean): Nav => {
  if (!split) {
    return 'drawer'
  }
  return roomy && !folded ? 'sidebar' : 'rail'
}

export const splits = (wide: boolean, base: Route['name'], fullTerminal: boolean) =>
  wide && base === 'home' && !fullTerminal

export type Sized = Pick<EventTarget, 'addEventListener' | 'removeEventListener'> & { innerWidth?: number }

export class Layout {
  #wide = $state(false)
  #roomy = $state(false)
  #full = $state(false)
  #folded = $state(false)

  get wide() {
    return this.#wide
  }

  get roomy() {
    return this.#roomy
  }

  get full() {
    return this.#full
  }

  get folded() {
    return this.#folded
  }

  toggleFull() {
    this.#full = !this.#full
  }

  toggleFolded() {
    this.#folded = !this.#folded
  }

  watch(screen: Sized) {
    const read = () => {
      const width = screen.innerWidth ?? 0
      this.#wide = twoPanes(width)
      this.#roomy = roomy(width)
    }
    read()
    screen.addEventListener('resize', read)
    return () => screen.removeEventListener('resize', read)
  }
}

export const layout = new Layout()
