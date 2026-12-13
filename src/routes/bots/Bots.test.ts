import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import type { Bot_Serialize as Bot } from '../../lib/bindings'
import { BotsState } from '../../lib/bots.svelte'
import { CALLS, LIST, NOW, at, bot } from '../../lib/botsFakes'
import BotRow from './BotRow.svelte'
import rowSource from './BotRow.svelte?raw'
import Bots from './Bots.svelte'
import botsSource from './Bots.svelte?raw'

const flat = (text: string) => text.replace(/\s+/g, ' ')

const stateOf = (bots: Bot[] | null) => {
  const state = new BotsState(1, CALLS)
  state.bots = bots
  return state
}

const screen = (bots: Bot[] | null, connected = true) =>
  render(Bots, { props: { bots: stateOf(bots), connected, onopen: () => {} } }).body

const row = (shown: Bot) => render(BotRow, { props: { bot: shown, now: NOW, onopen: () => {} } }).body

const NOTE = (text: string) => new RegExp(`<p class="note svelte-[\\w-]+">(?:<!--[^>]*-->)*${text}</p>`)

const FOOT =
  "Bots live outside the projects, each with its own chat and memory. Opening one shows the same chat as the agents'."

describe('Bots', () => {
  it('titles the screen Bots and lists a row for each bot, in the order of the feed', () => {
    const body = screen(LIST)
    expect(body).toMatch(/<h1 class="title svelte-[\w-]+">Bots<\/h1>/)
    const names = [...body.matchAll(/<span class="name svelte-[\w-]+">([^<]*)<\/span>/g)].map((found) => found[1])
    expect(names).toEqual(['Reviewer', 'Standup', 'Librarian'])
  })

  it('says it is getting the bots, with a spinner, while the list is not here and the phone is connected', () => {
    const body = screen(null)
    expect(body).toMatch(/<p class="note svelte-[\w-]+"><span class="spinner[^]*?<\/span>(?:<!---->)?Getting the bots…<\/p>/)
  })

  it('says it is not connected while the list is not here', () => {
    const body = screen(null, false)
    expect(body).toMatch(NOTE('Not connected to the machine. Its bots show once it connects.'))
    expect(body).not.toContain('Getting the bots')
  })

  it('says how to make one on an empty list', () => {
    expect(screen([])).toMatch(NOTE('No bots on this machine yet. Make one there with cornercase bot new.'))
  })

  it('always ends with the muted foot', () => {
    for (const body of [screen(LIST), screen(null), screen([])]) {
      expect(body).toMatch(new RegExp(`<p class="foot svelte-[\\w-]+">\\s*${FOOT}\\s*</p>`))
    }
    expect(flat(botsSource)).toContain('.foot { margin: auto 0 0; padding-top: 16px; color: var(--muted); font-size: 14px; }')
  })

  it('opens the chat of the bot tapped', () => {
    expect(flat(botsSource)).toContain('<BotRow {bot} {now} onopen={() => onopen(bot.id)} />')
  })

  it('ticks its clock every 15 seconds, so the times move on', () => {
    expect(botsSource).toContain('const TICK_MS = 15_000')
    expect(flat(botsSource)).toContain(
      '$effect(() => { const timer = setInterval(() => (now = Date.now()), TICK_MS) return () => clearInterval(timer) })',
    )
  })
})

describe('BotRow', () => {
  it('is one button across the row, named by the bot, its preview and its news', () => {
    const body = row(LIST[0])
    expect(body).toMatch(
      /<button class="row svelte-[\w-]+ fresh" type="button" aria-label="Reviewer, working, Left three comments on #41, new messages">/,
    )
    expect(row(LIST[1])).toContain('aria-label="Standup, Yesterday: 4 PRs merged"')
  })

  it('is at least 68 px tall, the face 12 px from its top and bottom, with a rule under it', () => {
    const source = flat(rowSource)
    expect(source).toContain('min-height: 68px; padding: 12px var(--gutter);')
    expect(source).toContain('.item { margin: 0 calc(-1 * var(--gutter)); border-bottom: 1px solid var(--border); }')
  })

  it('starts with the face of its bot, working while it thinks', () => {
    expect(row(LIST[0])).toMatch(/<span class="face svelte-[\w-]+" aria-hidden="true" style="--size: 44px;">/)
    expect(row(LIST[0])).toContain('aria-label="Working"')
    expect(row(LIST[1])).not.toContain('aria-label="Working"')
  })

  it('puts the time of the last line on the right of the name, muted and small', () => {
    expect(row(LIST[0])).toMatch(/<span class="time svelte-[\w-]+">5 min<\/span>/)
    expect(row(LIST[1])).toMatch(/<span class="time svelte-[\w-]+">09:00<\/span>/)
    expect(row(bot('old', { last: { kind: 'bot', text: 'hi', at: at(12, 9) } }))).toContain('>Yesterday</span>')
    expect(flat(rowSource)).toContain('.time { flex: none; color: var(--muted); font-size: 13px; }')
  })

  it('shows no time for a bot that never said anything', () => {
    const body = row(bot('quiet', { last: null }))
    expect(body).not.toContain('class="time')
    expect(body).toMatch(/<span class="preview svelte-[\w-]+">No messages yet<\/span>/)
  })

  it('shows a muted preview, in the text colour with a blue dot at the row\'s end when the bot has news', () => {
    expect(row(LIST[1])).toMatch(/<span class="preview svelte-[\w-]+">Yesterday: 4 PRs merged<\/span>/)
    expect(row(LIST[1])).not.toContain('class="dot')
    expect(row(LIST[0]).replace(/<!--[^>]*-->/g, '')).toMatch(/<\/span><\/span> <span class="dot svelte-[\w-]+"><\/span><\/button>/)
    const source = flat(rowSource)
    expect(source).toContain('color: var(--muted); font-size: 14px; text-overflow: ellipsis; white-space: nowrap; }')
    expect(source).toContain('.fresh .preview { color: var(--text); }')
    expect(source).toContain('.dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--brand); }')
  })

  it('says it thinks in place of the preview while nothing is unread', () => {
    const body = row(bot('busy', { state: 'thinking' }))
    expect(body).toMatch(/<span class="preview svelte-[\w-]+">Thinking…<\/span>/)
    expect(body).toContain('aria-label="Busy, Thinking…"')
  })

  it('writes the name in 600, cut with an ellipsis', () => {
    expect(flat(rowSource)).toContain(
      '.name { flex: 1; min-width: 0; overflow: hidden; color: var(--text); font-size: 16px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }',
    )
  })
})
