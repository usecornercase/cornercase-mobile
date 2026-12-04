import type { Toast, ToastLevel } from './bindings'

export type Action = { label: string; run: () => void }

export type Told = Toast & { action?: Action }

export type Shown = Told & { id: number; count: number; at: number; held?: boolean }

export type Stack = { items: Shown[]; next: number }

const LIMIT = 3

const LIFETIME: Record<ToastLevel, number> = { info: 4000, error: 8000 }

export const ACTION_LIFETIME = 8000

export const empty: Stack = { items: [], next: 1 }

const endOf = (shown: Shown) => shown.at + (shown.action ? ACTION_LIFETIME : LIFETIME[shown.level])

const alive = (items: Shown[], now: number) => items.filter((shown) => shown.held === true || now < endOf(shown))

const same = (shown: Shown, toast: Told) =>
  !shown.action && !toast.action && shown.level === toast.level && shown.message === toast.message

const renewed = (shown: Shown, now: number): Shown => ({ ...shown, count: shown.count + 1, at: now })

export const push = (stack: Stack, toast: Told, now: number): Stack => {
  const items = alive(stack.items, now)
  if (items.some((shown) => same(shown, toast))) {
    return { ...stack, items: items.map((shown) => (same(shown, toast) ? renewed(shown, now) : shown)) }
  }
  const added = { level: toast.level, message: toast.message, action: toast.action, id: stack.next, count: 1, at: now }
  return { items: [...items, added].slice(-LIMIT), next: stack.next + 1 }
}

export const expire = (stack: Stack, now: number): Stack => ({ ...stack, items: alive(stack.items, now) })

export const dismiss = (stack: Stack, id: number): Stack => ({
  ...stack,
  items: stack.items.filter((shown) => shown.id !== id),
})

export const hold = (stack: Stack, id: number): Stack => ({
  ...stack,
  items: stack.items.map((shown) => (shown.id === id ? { ...shown, held: true } : shown)),
})

export const release = (stack: Stack, id: number, now: number): Stack => ({
  ...stack,
  items: stack.items.map((shown) => (shown.id === id && shown.held === true ? { ...shown, held: false, at: now } : shown)),
})

export const nextExpiry = (stack: Stack): number | null => {
  const ends = stack.items.filter((shown) => shown.held !== true).map(endOf)
  return ends.length === 0 ? null : Math.min(...ends)
}

const hasMessage = (error: unknown): error is { message: string } =>
  typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string'

export const messageOf = (error: unknown) => (hasMessage(error) ? error.message : String(error))

type Answer = { status: 'ok' } | { status: 'error'; error: { message: string } }

export const deliver = async (call: () => Promise<Answer>): Promise<string | null> => {
  try {
    const sent = await call()
    return sent.status === 'ok' ? null : sent.error.message
  } catch (error) {
    return messageOf(error)
  }
}
