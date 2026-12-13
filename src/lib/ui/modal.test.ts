import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Target } from '../touchFakes'
import { FOCUSABLE, hold, modalKey, watchModalKeys, type Page } from './modal'

class Element {
  focus = vi.fn()
  isConnected = true
  items: Element[] = []

  querySelectorAll(selector: string) {
    return selector === FOCUSABLE ? this.items : []
  }
}

class FakePage extends Target {
  activeElement: Element | null = null
}

const asDialog = (element: Element) => element as unknown as HTMLElement

const pressed = (key: string, shiftKey = false) => ({
  key,
  shiftKey,
  preventDefault: vi.fn(),
  stopPropagation: vi.fn(),
})

const asKey = (event: ReturnType<typeof pressed>) => event as unknown as KeyboardEvent

const dialogWith = (count: number) => {
  const dialog = new Element()
  dialog.items = Array.from({ length: count }, () => new Element())
  return dialog
}

beforeEach(() => {
  vi.stubGlobal('HTMLElement', Element)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('modalKey', () => {
  describe('with focus fallen to the body and both buttons disabled (#96)', () => {
    const body = new Element()

    it('moves Tab to the dialog', () => {
      const dialog = dialogWith(0)
      const event = pressed('Tab')
      modalKey(asKey(event), asDialog(dialog), body as never, () => {})
      expect(event.preventDefault).toHaveBeenCalled()
      expect(dialog.focus).toHaveBeenCalled()
    })

    it('cancels on Escape and stops the key there', () => {
      const oncancel = vi.fn()
      const event = pressed('Escape')
      modalKey(asKey(event), asDialog(dialogWith(0)), body as never, oncancel)
      expect(oncancel).toHaveBeenCalledOnce()
      expect(event.preventDefault).toHaveBeenCalled()
      expect(event.stopPropagation).toHaveBeenCalled()
    })
  })

  describe('with items in the dialog', () => {
    it.each([
      ['Tab from outside them focuses the first', false, null, 0],
      ['Shift+Tab from outside them focuses the last', true, null, 2],
      ['Tab from the last wraps to the first', false, 2, 0],
      ['Shift+Tab from the first wraps to the last', true, 0, 2],
      ['Tab from the first goes to the second', false, 0, 1],
    ] as const)('%s', (_, shift, from, to) => {
      const dialog = dialogWith(3)
      const active = from === null ? new Element() : dialog.items[from]
      modalKey(asKey(pressed('Tab', shift)), asDialog(dialog), active as never, () => {})
      expect(dialog.items.map((item) => item.focus.mock.calls.length)).toEqual([0, 1, 2].map((at) => (at === to ? 1 : 0)))
    })

    it('counts the focus only on an element', () => {
      const dialog = dialogWith(2)
      modalKey(asKey(pressed('Tab', true)), asDialog(dialog), { nodeName: 'text' } as never, () => {})
      expect(dialog.items[1].focus).toHaveBeenCalled()
    })
  })

  it('lets other keys pass', () => {
    const oncancel = vi.fn()
    const event = pressed('Enter')
    const dialog = dialogWith(1)
    modalKey(asKey(event), asDialog(dialog), null, oncancel)
    const calls = [oncancel, event.preventDefault, event.stopPropagation, dialog.focus, dialog.items[0].focus]
    expect(calls.map((spy) => spy.mock.calls.length)).toEqual([0, 0, 0, 0, 0])
  })
})

describe('watchModalKeys', () => {
  it('listens to the keys on the page, in capture, whatever has the focus', () => {
    const page = new FakePage()
    const dialog = dialogWith(1)
    page.activeElement = new Element()
    watchModalKeys(page as unknown as Page, asDialog(dialog), () => {})
    expect(page.options()).toEqual({ keydown: { capture: true } })
    page.fire('keydown', pressed('Tab'))
    expect(dialog.items[0].focus).toHaveBeenCalled()
  })

  it('reads the focus at each key', () => {
    const page = new FakePage()
    const dialog = dialogWith(2)
    watchModalKeys(page as unknown as Page, asDialog(dialog), () => {})
    page.activeElement = dialog.items[0]
    page.fire('keydown', pressed('Tab'))
    expect(dialog.items[1].focus).toHaveBeenCalled()
  })

  it('stops listening when stopped', () => {
    const page = new FakePage()
    const stop = watchModalKeys(page as unknown as Page, asDialog(dialogWith(0)), () => {})
    stop()
    expect(page.listeners.size).toBe(0)
  })
})

describe('hold', () => {
  const held = (before: Element | null) => {
    const page = new FakePage()
    page.activeElement = before
    const dialog = dialogWith(0)
    const oncancel = vi.fn()
    const stop = hold(asDialog(dialog), oncancel, page as unknown as Page)
    return { page, dialog, oncancel, stop }
  }

  it('focuses the dialog without scrolling and hears Escape', () => {
    const { page, dialog, oncancel } = held(null)
    expect(dialog.focus).toHaveBeenCalledWith({ preventScroll: true })
    page.fire('keydown', pressed('Escape'))
    expect(oncancel).toHaveBeenCalledOnce()
  })

  it('stops listening and gives the focus back to what had it', () => {
    const before = new Element()
    const { page, stop } = held(before)
    stop()
    expect(page.listeners.size).toBe(0)
    expect(before.focus).toHaveBeenCalledWith({ preventScroll: true })
  })

  it('gives no focus back to an element gone from the page', () => {
    const before = new Element()
    before.isConnected = false
    held(before).stop()
    expect(before.focus).not.toHaveBeenCalled()
  })

  it('gives no focus back to what is not an element', () => {
    const before = { focus: vi.fn(), isConnected: true }
    held(before as never).stop()
    expect(before.focus).not.toHaveBeenCalled()
  })
})
