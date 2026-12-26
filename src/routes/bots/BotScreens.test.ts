import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import { BotsState } from '../../lib/bots.svelte'
import { CALLS, LIST } from '../../lib/botsFakes'
import type { Route } from '../../lib/router.svelte'
import BotScreens from './BotScreens.svelte'
import screensSource from './BotScreens.svelte?raw'

const flat = (text: string) => text.replace(/\s+/g, ' ')

const drawn = (route: Extract<Route, { name: 'bots' | 'bot' }>) => {
  const bots = new BotsState(1, CALLS)
  bots.bots = LIST
  return render(BotScreens, {
    props: {
      route,
      bots,
      connected: true,
      backTo: 'Bots',
      onback: () => {},
      onopen: () => {},
      onfailed: () => {},
      ontoast: () => {},
    },
  }).body
}

describe('BotScreens', () => {
  it('shows the list on the bots route', () => {
    const body = drawn({ name: 'bots' })
    expect(body).toMatch(/<h1 class="title svelte-[\w-]+">Bots<\/h1>/)
    expect(body).not.toContain('aria-label="Back to Bots"')
  })

  it("shows the chat of the bot the route names, with the list's bot and the state's chat", () => {
    const body = drawn({ name: 'bot', bot: 'standup' })
    expect(body).toContain('aria-label="Back to Bots"')
    expect(body).toMatch(/<h1 class="title svelte-[\w-]+">Standup<\/h1>/)
    expect(flat(screensSource)).toContain(
      '<Bot bot={bots.find(route.bot)} listed={bots.bots !== null} chat={bots.chat(route.bot)} {connected} {backTo} {below} {topmost} {onback} {onfailed} {ontoast} />',
    )
    expect(flat(screensSource)).toContain('<Bots {bots} {connected} {below} {onopen} />')
  })
})
