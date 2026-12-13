import type { Scheduled_Serialize as Entry } from './bindings'

export const NOW = new Date(2026, 11, 13, 12, 0).getTime()

export const seconds = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime() / 1000

export const entry = (id: number, more: Partial<Entry> = {}): Entry => ({
  id,
  label: `Entry ${id}`,
  project: 'acme-store',
  agent: 'claude',
  flow: null,
  state: 'pending',
  reason: null,
  at: seconds(13, 22),
  next: null,
  started: null,
  repeat: null,
  paused: false,
  routine: null,
  pane: null,
  unsent: false,
  waits: false,
  position: null,
  why: null,
  machine: null,
  result: false,
  ...more,
})

export const SAMPLE: Entry[] = [
  entry(30, { label: 'Nightly dependency bump', repeat: 'day 03:00', at: seconds(14, 3), next: seconds(14, 3) }),
  entry(31, {
    label: 'Nightly dependency bump',
    state: 'failed',
    reason: 'npm ci failed',
    routine: 30,
    at: seconds(13, 3),
    started: seconds(13, 3),
  }),
  entry(32, { label: '#212 Coupon codes ignore case', at: seconds(13, 22) }),
  entry(34, {
    label: 'Rewrite the receipts in MJML',
    flow: 'classic',
    waits: true,
    position: 2,
    at: seconds(13, 11),
  }),
  entry(35, { label: 'Triage new issues', repeat: 'weekday 09:00', at: seconds(14, 9), next: seconds(14, 9) }),
  entry(36, {
    label: 'Weekly dependency audit',
    project: 'weather-kit',
    repeat: 'monday 09:00',
    paused: true,
    at: seconds(14, 9),
  }),
  entry(37, {
    label: 'Triage new issues',
    state: 'removed',
    routine: 35,
    at: seconds(13, 9),
    started: seconds(13, 9),
    result: true,
  }),
]
