import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import type { AgentRow_Serialize as AgentRow, ConnectionView_Serialize } from '../../lib/bindings'
import { row } from '../../lib/chatFakes'
import type { EntryId } from '../../lib/menu'
import Rail from './Rail.svelte'
import railSource from './Rail.svelte?raw'

const CONNECTED: ConnectionView_Serialize = { state: 'connected', route: 'ws://192.168.1.20:7000/' }

type Drawn = {
  agents?: AgentRow[] | null
  connection?: ConnectionView_Serialize
  demo?: boolean
  failed?: number
  current?: EntryId
  todos?: number
  unread?: number
}

const rail = ({
  agents = [row(1, 'waiting'), row(2, 'failed'), row(3, 'working')],
  connection = CONNECTED,
  demo = false,
  failed = 0,
  current = 'agents',
  todos = 0,
  unread = 0,
}: Drawn = {}) =>
  render(Rail, {
    props: {
      machineName: demo ? 'Demo machine' : 'Studio',
      demo,
      connection,
      agents,
      todos,
      unread,
      current,
      failed,
      onmachines: () => {},
      onentry: () => {},
    },
  }).body

const flat = (text: string) => text.replace(/\s+/g, ' ')

describe('Rail', () => {
  describe('the machine', () => {
    it('is a button to the picker, named with the machine and its state, holding the dot in its box', () => {
      expect(rail()).toMatch(
        /^<!--\[--><button class="machine svelte-[\w-]+" type="button" aria-haspopup="dialog" aria-label="Studio, Connected · via 192.168.1.20:7000"><span class="box svelte-[\w-]+"><span class="dot done svelte-[\w-]+"><\/span><!----><\/span><\/button> <span class="rule svelte-[\w-]+" aria-hidden="true"><\/span>/,
      )
      expect(flat(railSource)).toContain('onclick={(event) => onmachines(event.currentTarget)}')
    })

    it.each<[ConnectionView_Serialize, string, string]>([
      [{ state: 'connecting' }, 'Connecting…', 'working'],
      [{ state: 'offline' }, 'No network', 'failed'],
    ])('tells the state while $state', (connection, text, tone) => {
      const body = rail({ connection })
      expect(body).toContain(`aria-label="Studio, ${text}"`)
      expect(body).toMatch(new RegExp(`<span class="dot ${tone}[ "]`))
    })

    it('says the demo', () => {
      expect(rail({ demo: true })).toContain('aria-label="Demo machine, Demo, Connected')
    })
  })

  describe('the entries', () => {
    it('draws one button per entry in a navigation named Menu, each with its icon and its spoken name', () => {
      const body = rail()
      expect(body).toMatch(/<nav class="entries" aria-label="Menu"><ul class="list svelte-[\w-]+">/)
      expect(body.match(/<button class="entry/g)).toHaveLength(5)
      expect(body.match(/<svg[^>]*width="24"/g)).toHaveLength(5)
      for (const label of ['Agents', 'Bots', 'Recap', 'Scheduled', 'TODO']) {
        expect(body).toContain(`<span class="spoken">${label}</span>`)
      }
      expect(body).not.toContain('class="label')
    })

    it.each<EntryId>(['agents', 'bots', 'recap', 'scheduled', 'todo'])('marks %s current, and only it', (current) => {
      const body = rail({ current, agents: null })
      expect(body.match(/aria-current="page"/g)).toHaveLength(1)
      expect(body).toMatch(
        new RegExp(
          `<button class="entry svelte-[\\w-]+ current" type="button" aria-current="page">[^]*?<span class="spoken">${{ agents: 'Agents', bots: 'Bots', recap: 'Recap', scheduled: 'Scheduled', todo: 'TODO' }[current]}</span>`,
        ),
      )
    })

    it('badges Agents with the count of those that need the user, and says it', () => {
      expect(rail()).toMatch(
        /Agents<\/span> <!--\[0?--><span class="badge svelte-[\w-]+" aria-hidden="true">2<\/span> <span class="spoken">, 2 need you<\/span>/,
      )
    })

    it.each([
      ['none needs the user', [row(1, 'working')]],
      ['the agents are not back yet', null],
    ])('shows no badge while %s', (_, agents) => {
      expect(rail({ agents })).not.toMatch(/class="badge|need you/)
    })

    it('badges Scheduled in the failed tone with the failed entries, and says it', () => {
      expect(rail({ agents: null, failed: 1 })).toMatch(
        /Scheduled<\/span> <!--\[-1--><!--\]--> <!--\[0?--><span class="badge failed svelte-[\w-]+" aria-hidden="true">1<\/span> <span class="spoken">, 1 failed<\/span>/,
      )
    })

    it('shows no count on TODO but says it', () => {
      const body = rail({ agents: null, todos: 5 })
      expect(body).toContain('<span class="spoken">, 5 to do</span>')
      expect(body).not.toMatch(/class="(badge|count)/)
    })

    it('shows no count on Bots but says how many have news', () => {
      const body = rail({ agents: null, unread: 2 })
      expect(body).toMatch(/Bots<\/span> <!--\[-1--><!--\]--> <!--\[-1--><!--\]--> <!--\[0?--><span class="spoken">, 2 bots with new messages<\/span>/)
      expect(body).not.toMatch(/class="(badge|count)/)
      expect(rail({ agents: null })).not.toContain('with new messages')
    })

    it('tells which entry was chosen', () => {
      expect(flat(railSource)).toContain('onclick={() => onentry(entry.id)} ontouchstart={() => {}}')
    })
  })

  it.each([
    'width: 48px; height: 48px; padding: 0; border: 0; background: none; }',
    'width: 32px; height: 32px; border: 1px solid var(--edge); border-radius: var(--radius-control); background: var(--raised);',
    '.rule { flex: none; width: 32px; height: 1px; margin: 10px 0; background: var(--border); }',
    '.list { display: flex; flex-direction: column; gap: 6px;',
    '.entry { position: relative;',
    'border-radius: var(--radius-card); background: none; color: var(--soft);',
    '.entry.current { background: var(--selected); color: var(--text); }',
    ':global(html.pointing) .entry:not(.current):hover { background: var(--hover); }',
    ':global(html.pointing) .machine:hover .box {',
    'position: absolute; top: 4px; right: 4px; box-sizing: border-box; min-width: 16px; height: 16px; padding: 0 4px;',
    'background: var(--waiting); box-shadow: 0 0 0 2px var(--menu); color: var(--glass); font-size: 11px; font-weight: 700; line-height: 16px;',
    '.badge.failed { background: var(--failed); }',
  ])('holds %s', (text) => {
    expect(flat(railSource)).toContain(text)
  })
})
