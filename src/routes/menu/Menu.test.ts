import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import type { AgentRow_Serialize as AgentRow, ConnectionView_Serialize } from '../../lib/bindings'
import { row } from '../../lib/chatFakes'
import type { EntryId } from '../../lib/menu'
import Menu from './Menu.svelte'
import menuSource from './Menu.svelte?raw'

const CONNECTED: ConnectionView_Serialize = { state: 'connected', route: 'ws://192.168.1.20:7000/' }

const menu = (
  agents: AgentRow[] | null = [row(1, 'waiting'), row(2, 'failed'), row(3, 'working')],
  connection: ConnectionView_Serialize = CONNECTED,
  machineName = 'Studio',
  demo = false,
  failed = 0,
  current: EntryId = 'agents',
  todos = 0,
  unread = 0,
) =>
  render(Menu, {
    props: {
      machineName,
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

describe('Menu', () => {
  describe('the machine card', () => {
    it('is a button to the picker, anchored under it, with the dot, the name, the state and the switch', () => {
      expect(menu()).toMatch(
        /^<!--\[--><button class="card svelte-[\w-]+" type="button" aria-haspopup="dialog"><span class="dot done svelte-[\w-]+"><\/span><!----> <span class="lines svelte-[\w-]+"><span class="title svelte-[\w-]+"><span class="name svelte-[\w-]+">Studio<\/span> <!--\[-1--><!--\]--><\/span> <span class="state svelte-[\w-]+">Connected · via 192.168.1.20:7000<\/span><\/span> <span class="switch svelte-[\w-]+"><svg[^>]*width="20"[^]*?<path d="m7 15 5 5 5-5">/,
      )
      expect(flat(menuSource)).toContain('onclick={(event) => onmachines(event.currentTarget)}')
    })

    it.each<[ConnectionView_Serialize, string]>([
      [{ state: 'connecting' }, 'Connecting…'],
      [{ state: 'offline' }, 'No network'],
      [{ state: 'retrying', in_ms: 2000, error: { code: 'timeout', message: 'timed out' } }, 'Retrying in 2 s'],
    ])('tells the state of the machine while $state', (connection, text) => {
      expect(menu(null, connection)).toMatch(new RegExp(`<span class="state svelte-[\\w-]+">${text}</span>`))
    })

    it('reads Machines with no machine named', () => {
      expect(menu(null, { state: 'none' }, '')).toMatch(/<span class="name svelte-[\w-]+">Machines<\/span>/)
    })

    it('tags the demo', () => {
      expect(menu(null, { state: 'connected', route: '' }, 'Demo machine', true)).toMatch(
        /Demo machine<\/span> <!--\[0?--><span class="tag svelte-[\w-]+">Demo<\/span>/,
      )
    })

    it('counts down a retry with its own clock', () => {
      expect(flat(menuSource)).toContain(
        'const clock = retryClock(() => connection) const shown = $derived(status(connection, clock.elapsed))',
      )
    })
  })

  describe('the entries', () => {
    it('lists Agents, current, with its icon, in a navigation named Menu', () => {
      expect(menu()).toMatch(
        /<nav class="entries svelte-[\w-]+" aria-label="Menu"><ul class="list svelte-[\w-]+"><!--\[--><li><button class="entry svelte-[\w-]+ current" type="button" aria-current="page"><svg[^>]*width="24"[^]*?<rect x="3" y="3" width="7" height="7" rx="1"><\/rect>[^]*?<span class="label svelte-[\w-]+">Agents<\/span>/,
      )
    })

    it('badges Agents with the count of those that need the user, and says it to readers', () => {
      expect(menu()).toMatch(
        /<span class="badge svelte-[\w-]+" aria-hidden="true">2<\/span> <span class="spoken">, 2 need you<\/span>/,
      )
      expect(menu([row(1, 'waiting')])).toContain('<span class="spoken">, 1 needs you</span>')
    })

    it.each([
      ['none needs the user', [row(1, 'working'), row(2, 'done')]],
      ['the agents are not back yet', null],
    ])('shows no badge while %s', (_, agents) => {
      expect(menu(agents)).not.toMatch(/badge|spoken/)
    })

    it('lists Bots after Agents, with the robot and no note while nothing is new', () => {
      expect(menu()).toMatch(
        /<span class="label svelte-[\w-]+">Agents<\/span>[^]*?<\/li><li><button class="entry svelte-[\w-]+" type="button"><svg[^>]*width="24"[^]*?<rect x="4" y="8" width="16" height="12" rx="2"><\/rect>[^]*?<span class="label svelte-[\w-]+">Bots<\/span> <!--\[-1--><!--\]--> <!--\[-1--><!--\]--> <!--\[-1--><!--\]--> <!--\[-1--><!--\]--><\/button>/,
      )
    })

    it('notes how many bots have new messages beside Bots, muted, and says it to readers', () => {
      expect(menu(null, CONNECTED, 'Studio', false, 0, 'agents', 0, 1)).toMatch(
        /Bots<\/span> <!--\[-1--><!--\]--> <!--\[0?--><span class="note svelte-[\w-]+" aria-hidden="true">1 new<\/span> <span class="spoken">, 1 bot with new messages<\/span>/,
      )
      expect(menu(null, CONNECTED, 'Studio', false, 0, 'agents', 0, 2)).toContain('<span class="spoken">, 2 bots with new messages</span>')
    })

    it('marks Bots current on its screen', () => {
      const body = menu(null, CONNECTED, 'Studio', false, 0, 'bots')
      expect(body).toMatch(/<button class="entry svelte-[\w-]+ current" type="button" aria-current="page">[^]*?Bots<\/span>/)
      expect(body.match(/aria-current/g)).toHaveLength(1)
    })

    it('lists Recap after Bots, with its four lines and no badge', () => {
      expect(menu()).toMatch(
        /<span class="label svelte-[\w-]+">Bots<\/span>[^]*?<\/li><li><button class="entry svelte-[\w-]+" type="button"><svg[^>]*width="24"[^]*?<line x1="4" y1="18" x2="12" y2="18"><\/line>[^]*?<span class="label svelte-[\w-]+">Recap<\/span> <!--\[-1--><!--\]--> <!--\[-1--><!--\]--> <!--\[-1--><!--\]--> <!--\[-1--><!--\]--><\/button>/,
      )
    })

    it('lists TODO after Scheduled, with its box, its check and its three lines', () => {
      expect(menu()).toMatch(
        /Scheduled<\/span>[^]*?<\/li><li><button class="entry svelte-[\w-]+" type="button"><svg[^>]*width="24"[^]*?<rect x="3" y="5" width="6" height="6" rx="1"><\/rect>[^]*?<path d="M13 18h8"><\/path>[^]*?<span class="label svelte-[\w-]+">TODO<\/span> <!--\[-1--><!--\]--> <!--\[-1--><!--\]--> <!--\[-1--><!--\]--> <!--\[-1--><!--\]--><\/button>/,
      )
    })

    it('counts the items left to do on TODO, plain, and says it to readers', () => {
      expect(menu(null, CONNECTED, 'Studio', false, 0, 'agents', 5)).toMatch(
        /TODO<\/span> <!--\[-1--><!--\]--> <!--\[-1--><!--\]--> <!--\[-1--><!--\]--> <!--\[0?--><span class="count svelte-[\w-]+" aria-hidden="true">5<\/span> <span class="spoken">, 5 to do<\/span>/,
      )
    })

    it('shows no count on TODO with nothing left to do', () => {
      expect(menu(null, CONNECTED, 'Studio', false, 0, 'agents', 0)).not.toMatch(/class="count|to do/)
    })

    it('marks TODO current on its screen', () => {
      const body = menu(null, CONNECTED, 'Studio', false, 0, 'todo')
      expect(body).toMatch(/<button class="entry svelte-[\w-]+ current" type="button" aria-current="page">[^]*?TODO<\/span>/)
      expect(body.match(/aria-current/g)).toHaveLength(1)
    })

    it('marks Recap current and not Agents when the recap is open', () => {
      const body = menu(null, CONNECTED, 'Studio', false, 0, 'recap')
      expect(body).toMatch(/<button class="entry svelte-[\w-]+ current" type="button" aria-current="page">[^]*?Recap<\/span>/)
      expect(body).toMatch(/<button class="entry svelte-[\w-]+" type="button"><svg[^]*?Agents<\/span>/)
      expect(body.match(/aria-current/g)).toHaveLength(1)
    })

    it('lists Scheduled after Recap with its clock', () => {
      expect(menu()).toMatch(
        /Recap<\/span>[^]*?<\/li><li><button class="entry svelte-[\w-]+" type="button"><svg[^>]*width="24"[^]*?<circle cx="12" cy="12" r="10"><\/circle>[^]*?<path d="M12 6v6l4 2"><\/path>[^]*?<span class="label svelte-[\w-]+">Scheduled<\/span>/,
      )
    })

    it.each([
      [1, '1 failed'],
      [2, '2 failed'],
    ])('notes %i failed scheduled entries beside Scheduled, as text readers say', (failed, text) => {
      expect(menu(null, CONNECTED, 'Studio', false, failed)).toMatch(
        new RegExp(`Scheduled</span> <!--\\[-1--><!--\\]--> <!--\\[-1--><!--\\]--> <!--\\[0?--><span class="note failed svelte-[\\w-]+">${text}</span>`),
      )
    })

    it('notes nothing without a failed entry, and never beside Agents', () => {
      expect(menu(null)).not.toContain('class="note')
      expect(menu([row(1, 'waiting')], CONNECTED, 'Studio', false, 3).match(/class="note/g)).toHaveLength(1)
    })

    it('marks Scheduled as the current entry on its screen', () => {
      const body = menu(null, CONNECTED, 'Studio', false, 0, 'scheduled')
      expect(body).toMatch(/<button class="entry svelte-[\w-]+ current" type="button" aria-current="page">[^]*?Scheduled</)
      expect(body).not.toMatch(/current"[^>]*>[^]*?Agents</)
    })

    it('tells which entry was chosen', () => {
      expect(flat(menuSource)).toContain('onclick={() => onentry(entry.id)}')
    })
  })

  it.each([
    'min-height: 64px; padding: var(--inset); border: 1px solid var(--border); border-radius: var(--radius-card); background: var(--raised);',
    '.name { font-size: 17px; font-weight: 600; }',
    '.state { color: var(--muted); font-size: 14px; }',
    '.switch { display: flex; flex: none; color: var(--soft); }',
    '.entries { margin-top: var(--inset-wide); }',
    'min-height: 48px; padding: 0 var(--inset);',
    '.entry.current { background: var(--selected); color: var(--text); }',
    ':global(html.pointing) .entry:not(.current):hover { background: var(--hover); }',
    'min-width: 22px; height: 22px;',
    'background: var(--waiting); color: var(--glass); font-size: 13px; font-weight: 700;',
    '.count { color: var(--muted); font-size: 15px; }',
    '.note { flex: none; color: var(--muted); font-size: 15px; }',
    '.note.failed { color: var(--failed); }',
  ])('holds %s', (text) => {
    expect(flat(menuSource)).toContain(text)
  })
})
