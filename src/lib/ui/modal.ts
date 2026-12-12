import { listening, type Listened } from '../backSwipe'
import { cycled } from './popover'

export const FOCUSABLE = 'button:not(:disabled), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

export type Page = Listened & { activeElement: Element | null }

const trapped = (event: KeyboardEvent, dialog: HTMLElement, active: Element | null) => {
  const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)]
  const now = active instanceof HTMLElement ? active : null
  const next = cycled(items, now, event.shiftKey) ?? dialog
  event.preventDefault()
  next.focus()
}

export const modalKey = (event: KeyboardEvent, dialog: HTMLElement, active: Element | null, oncancel: () => void) => {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    oncancel()
  }
  if (event.key === 'Tab') {
    trapped(event, dialog, active)
  }
}

export const watchModalKeys = (page: Page, dialog: HTMLElement, oncancel: () => void) =>
  listening(page, [
    ['keydown', (event) => modalKey(event as KeyboardEvent, dialog, page.activeElement, oncancel), { capture: true }],
  ])

export const hold = (dialog: HTMLElement, oncancel: () => void, page: Page = document) => {
  const before = page.activeElement
  dialog.focus({ preventScroll: true })
  const stop = watchModalKeys(page, dialog, oncancel)
  return () => {
    stop()
    if (before instanceof HTMLElement && before.isConnected) {
      before.focus({ preventScroll: true })
    }
  }
}
