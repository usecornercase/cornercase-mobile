import { describe, expect, it, vi } from 'vitest'
import { togglesMenu, watchMenuKey } from './menuKey'
import { Target } from './touchFakes'

const PRESSED = {
  key: 's',
  code: 'KeyS',
  ctrlKey: true,
  metaKey: true,
  altKey: false,
  shiftKey: false,
  isComposing: false,
}

describe('togglesMenu', () => {
  it.each([
    ['Control, Command and S', {}, true],
    ['an upper-case S', { key: 'S' }, true],
    ['the S key under another letter', { key: 'ß' }, true],
    ['the letter S on another key', { code: 'KeyO' }, true],
    ['no Control', { ctrlKey: false }, false],
    ['no Command', { metaKey: false }, false],
    ['Option too', { altKey: true }, false],
    ['Shift too', { shiftKey: true }, false],
    ['a word being composed', { isComposing: true }, false],
    ['another letter', { key: 'd', code: 'KeyD' }, false],
  ])('is %s: %s', (_, more, toggles) => {
    expect(togglesMenu({ ...PRESSED, ...more })).toBe(toggles)
  })
})

describe('watchMenuKey', () => {
  const pressed = (more: object) => {
    const page = new Target()
    const toggle = vi.fn()
    const stop = watchMenuKey(page, toggle)
    const preventDefault = vi.fn()
    page.fire('keydown', { ...PRESSED, ...more, preventDefault })
    return { page, toggle, preventDefault, stop }
  }

  it('listens to the keys in capture', () => {
    expect(pressed({}).page.options()).toEqual({ keydown: { capture: true } })
  })

  it('keeps the keys from the page and toggles the menu on Control, Command and S', () => {
    const { toggle, preventDefault } = pressed({})
    expect([toggle.mock.calls.length, preventDefault.mock.calls.length]).toEqual([1, 1])
  })

  it('leaves any other key alone', () => {
    const { toggle, preventDefault } = pressed({ key: 'd', code: 'KeyD' })
    expect([toggle.mock.calls.length, preventDefault.mock.calls.length]).toEqual([0, 0])
  })

  it('stops listening when stopped', () => {
    const { page, stop } = pressed({})
    stop()
    expect(page.listeners.size).toBe(0)
  })
})
