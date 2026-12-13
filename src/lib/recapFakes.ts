import type { Range, RecapPlace_Serialize as Place, Recap_Serialize as Recap } from './bindings'
import { BOOT } from './chatFakes'
import { RecapState, type RecapCalls } from './recap.svelte'

export { answer, never, refusal } from './usageFakes'

export const NOW = Date.parse('2026-12-13T12:00:00.000Z')

export const WRITTEN_AT = '2026-12-13T11:56:00.000Z'

export const place = (label: string, more: Partial<Place> = {}): Place => ({
  label,
  pull: false,
  agent: 'claude',
  conversation: null,
  pane: null,
  boot: BOOT,
  url: null,
  ...more,
})

export const pull = (number: number, url: string | null = `https://example.com/acme/acme-store/pull/${number}`): Place =>
  place(`#${number}`, { pull: true, agent: null, boot: null, url })

export const MOCKUP_TEXT = [
  '## Needs you',
  '- [c1] asks how the cart should round its totals when several discounts apply.',
  '',
  '## In progress',
  '- [c2] added Apple Pay to the checkout; [p1] is open, e2e still running.',
  '- [c3] covers the new payment sheet with tests after `npm ci`.',
  '',
  '## Done today',
  '- [c4] moved the forecast cache to Swift 6; [p2] is open, checks passing.',
  '- [c5] fixed the flaky login test.',
].join('\n')

export const PLACES: Record<string, Place> = {
  c1: place('acme-store › fix-cart-totals › codex', { agent: 'codex', conversation: 'conv-13', pane: 13 }),
  c2: place('acme-store › main › checkout', { conversation: 'conv-4', pane: 4 }),
  c3: place('acme-store › main › tests', { pane: 6 }),
  c4: place('weather-kit › main › claude', { pane: 17 }),
  c5: place('acme-store › main › copy', { pane: 8 }),
  p1: pull(41),
  p2: pull(38, 'https://example.com/acme/weather-kit/pull/38'),
}

export const recap = (more: Partial<Recap> = {}): Recap => ({
  label: 'sun 13 dec',
  written_at: WRITTEN_AT,
  agent: 'claude',
  text: MOCKUP_TEXT,
  places: PLACES,
  empty: null,
  error: null,
  outdated: false,
  ...more,
})

export const stateOf = async (calls: RecapCalls['recap'], range: Range = 'now') => {
  const state = new RecapState(1, { recap: calls }, () => NOW)
  state.range = range
  await state.load(range)
  return state
}
