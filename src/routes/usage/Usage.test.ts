import { render } from 'svelte/server'
import { describe, expect, it, vi } from 'vitest'
import type { Usage_Serialize } from '../../lib/bindings'
import { UsageState, type Scope } from '../../lib/usage.svelte'
import {
  CODEX,
  NOW,
  PERSONAL,
  WORK,
  account,
  answer,
  limit,
  machine,
  never,
  refusal,
  stateOf,
  usage,
} from '../../lib/usageFakes'
import cardSource from './AccountCard.svelte?raw'
import Usage from './Usage.svelte'
import usageSource from './Usage.svelte?raw'

const screen = (state: UsageState, scope: Scope = 'machine') =>
  render(Usage, {
    props: { usage: state, machineName: 'Studio', connected: true, backTo: 'Agents', onback: () => {}, scope, now: NOW },
  }).body

const shownWith = (read: Usage_Serialize, every = false) => stateOf(() => answer(read), every)

const text = (body: string) =>
  body
    .replace(/<!--.*?-->/gs, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const flat = (source: string) => source.replace(/\s+/g, ' ')

const VPS_WORK = account({ agent: 'codex', title: 'Codex', limits: [limit('week', 5)] })

const EVERY = usage(
  [{ ...WORK, also_on: ['vps'] }, PERSONAL, CODEX],
  [
    machine('vps', { accounts: [VPS_WORK] }),
    machine('mini', { state: 'unreachable', seen: '2026-12-13T11:55:00.000Z', read_at: null, error: 'refused' }),
  ],
)

describe('Usage', () => {
  describe('the machine', () => {
    it('has its bar, back to Agents, and the control on the machine', async () => {
      const body = screen(await shownWith(usage()))
      expect(body).toMatch(/<h1 class="title[^"]*">Usage<\/h1>/)
      expect(body).toMatch(
        /<div class="actions svelte-[\w-]+" role="group" aria-label="Whose limits"><!--\[--><button class="action svelte-[\w-]+" type="button" aria-pressed="true">Studio\s*(?:<!--[^>]*-->)*<\/button><button class="action svelte-[\w-]+" type="button" aria-pressed="false">Every machine\s*(?:<!--[^>]*-->)*<\/button>/,
      )
    })

    it('shows a card per account, as the mockup', async () => {
      const body = text(screen(await shownWith(usage())))
      expect(body).toContain(
        'Claude Code · work , agents start with it max just now session (5h) 34% · resets in 2h 14m week 81% · resets in 3d 4h week · Opus 12% · resets in 3d 4h',
      )
      expect(body).toContain('Claude Code · personal pro just now session (5h) 8% · resets in 4h 23m week 19% · resets in 3d 4h')
      expect(body).toContain('Codex plus just now session (5h) 22% · resets in 3h 41m week 9% · resets in 4d 10h')
    })

    it('names each card, marks the active one with the green dot and each limit by its severity', async () => {
      const body = screen(await shownWith(usage()))
      expect(body).toMatch(/<section aria-label="Claude Code · work"><div class="glass/)
      expect(body).toMatch(/<span class="dot done svelte-[\w-]+"><\/span><!--\]--> <!---->\s*<h2 class="name svelte-[\w-]+">Claude Code · work/)
      expect(body.match(/class="dot done/g)).toHaveLength(1)
      expect(body.match(/<li class="waiting svelte-[\w-]+">/g)).toHaveLength(1)
      expect(body.match(/<li class="done svelte-[\w-]+">/g)).toHaveLength(6)
      expect(body.match(/<span class="fill svelte-[\w-]+ waiting"/g)).toHaveLength(1)
      expect(body.match(/<span class="meter svelte-[\w-]+" aria-hidden="true">/g)).toHaveLength(7)
    })

    it('turns a critical limit red, its value and its meter', async () => {
      const body = screen(await shownWith(usage([account({ limits: [limit('week', 50, null, 'critical')] })])))
      expect(body).toMatch(/<li class="failed svelte-[\w-]+">/)
      expect(body).toMatch(/<span class="fill svelte-[\w-]+ failed"/)
    })

    it('ends with the note on the dot and on what was asked', async () => {
      expect(text(screen(await shownWith(usage())))).toMatch(
        /The green dot is the account agents start with\. Asked to claude and codex on Studio, once per account; it costs no tokens\.$/,
      )
      expect(text(screen(await shownWith(usage([]))))).toMatch(
        /No plan limits on this machine\. The green dot is the account agents start with\.$/,
      )
    })

    it('shows a limit with no reset by its percentage alone', async () => {
      const body = text(screen(await shownWith(usage([account({ limits: [limit('session (5h)', 0)] })]))))
      expect(body).toContain('session (5h) 0%')
      expect(body).not.toContain('resets')
    })

    it('says which accounts were not asked yet, are being read, failed or have notes', async () => {
      const accounts = [
        account({ read_at: null }),
        account({ agent: 'codex', title: 'Codex', loading: true, read_at: null }),
        account({ account: 'x', label: 'x', error: 'could not run claude', limits: [limit('week', 3)] }),
        account({ account: 'y', label: 'y', notice: 'not signed in', extra: 'extra usage: 1 EUR' }),
      ]
      const body = text(screen(await shownWith(usage(accounts))))
      expect(body).toContain('Claude Code Not asked yet')
      expect(body).toContain('Codex reading…')
      expect(body).toContain('Claude Code · x just now Usage unavailable: could not run claude week 3%')
      expect(body).toContain('Claude Code · y just now not signed in extra usage: 1 EUR')
    })
  })

  describe('the reads', () => {
    it('says it reads the limits the first time', () => {
      const state = new UsageState(1, { usage: never })
      void state.load('machine')
      expect(screen(state)).toMatch(/<p class="note svelte-[\w-]+"><span class="spinner[^]*Reading the limits…<\/p>/)
    })

    it('turns the spinner in the bar while it reads over what it shows', async () => {
      const calls = vi.fn((_every: boolean, cached: boolean) => (cached ? answer(usage()) : never()))
      const state = new UsageState(1, { usage: calls }, () => NOW)
      void state.load('machine')
      await vi.waitFor(() => expect(state.of('machine').usage).not.toBeNull())
      expect(screen(state)).toMatch(/<span class="busy svelte-[\w-]+"><span class="spinner/)
    })

    it('offers to try again when nothing could be read', async () => {
      const body = screen(await stateOf(() => refusal('cornercase did not answer.')))
      expect(body).toMatch(
        /<div class="failed svelte-[\w-]+"><p class="note reason svelte-[\w-]+">cornercase did not answer.<\/p> <button class="button plain[^>]*>[^]*Try again/,
      )
      expect(flat(usageSource)).toContain('const retry = () => void usage.retry(scope)')
    })

    it('keeps the cards under the reason when a fresh read failed', async () => {
      const body = screen(await stateOf((_every, cached) => (cached ? answer(usage()) : refusal('timed out'))))
      expect(body).toMatch(/<p class="note reason svelte-[\w-]+">timed out<\/p>/)
      expect(body).not.toContain('Try again')
      expect(body).toContain('Claude Code · work')
    })

    it('reads the scope it shows while connected, out of the reactive scope', () => {
      expect(flat(usageSource)).toContain(
        '$effect(() => { const wanted = scope if (connected) { untrack(() => void usage.load(wanted)) } })',
      )
    })
  })

  describe('every machine', () => {
    it('shows the machine, then each linked machine under its name', async () => {
      const body = screen(await shownWith(EVERY, true), 'every')
      expect(body).toMatch(/aria-pressed="false">Studio\s*(?:<!--[^>]*-->)*<\/button><button[^>]*aria-pressed="true">Every machine/)
      expect(text(body)).toMatch(/^.*Studio Claude Code · work .* vps Codex just now week 5% .*mini seen 5 min ago refused/)
    })

    it('says on which machines a merged account was seen', async () => {
      expect(text(screen(await shownWith(EVERY, true), 'every'))).toContain('max just now on Studio, vps session (5h)')
    })

    it('names the linked machines in the note', async () => {
      expect(text(screen(await shownWith(EVERY, true), 'every'))).toContain(
        'Asked to claude and codex on Studio and vps, once per account',
      )
    })

    it('heads the cards with their machine, one level under it', async () => {
      const body = screen(await shownWith(EVERY, true), 'every')
      expect(body).toMatch(/<h2 class="shelf svelte-[\w-]+">Studio<\/h2>/)
      expect(body).toMatch(/<h3 class="name svelte-[\w-]+">Claude Code · work/)
      expect(body).not.toMatch(/<h2 class="name/)
    })

    it('says when no other machine is linked', async () => {
      expect(text(screen(await shownWith(usage(), true), 'every'))).toContain('No other machine is linked to Studio.')
    })
  })

  it.each([
    'padding: var(--gap) var(--gutter) 40px;',
    '.cards, .part { display: flex; flex-direction: column; gap: 12px; }',
    'font-size: 15px; font-weight: 600;',
    '.reason { color: var(--failed);',
    '.foot { display: block; margin-top: auto; font-size: 14px; }',
    'min-height: calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom));',
  ])('holds %s', (piece) => {
    expect(flat(usageSource)).toContain(piece)
  })

  it.each([
    'padding: var(--inset-wide);',
    'font-size: 16px; font-weight: 600;',
    '.plan::first-letter { text-transform: uppercase; }',
    'margin-left: auto; color: var(--muted); font-size: 13px;',
    '.waiting .value { color: var(--waiting); }',
    '.failed .value { color: var(--failed); }',
    '.error { color: var(--failed);',
  ])('its card holds %s', (piece) => {
    expect(flat(cardSource)).toContain(piece)
  })
})
