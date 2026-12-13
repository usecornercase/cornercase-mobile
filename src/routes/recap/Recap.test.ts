import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import type { AgentRow_Serialize as AgentRow, Range, Recap_Serialize } from '../../lib/bindings'
import { row } from '../../lib/chatFakes'
import { pullRequest } from '../../lib/pullFakes'
import { RecapState } from '../../lib/recap.svelte'
import { NOW, answer, never, recap, refusal, stateOf } from '../../lib/recapFakes'
import Recap from './Recap.svelte'
import recapSource from './Recap.svelte?raw'
import RecapText from './RecapText.svelte'
import textSource from './RecapText.svelte?raw'

const agent = (pane: number, more: Partial<AgentRow> = {}): AgentRow => ({ ...row(pane, 'working'), agent: 'claude', ...more })

const BOARD: AgentRow[] = [
  agent(13, { agent: 'codex', conversation: 'conv-13' }),
  agent(4, { workspace: 2, pull_request: pullRequest({ url: 'https://example.com/acme/acme-store/pull/41' }) }),
  agent(6),
  agent(17),
  agent(8),
]

const screen = (state: RecapState, more: { agents?: AgentRow[] | null; connected?: boolean } = {}) =>
  render(Recap, {
    props: {
      recap: state,
      agents: more.agents === undefined ? BOARD : more.agents,
      machineName: 'Studio',
      connected: more.connected ?? true,
      onagent: () => {},
      onpull: () => {},
      now: NOW,
    },
  }).body

const shownWith = (read: Recap_Serialize, range: Range = 'now') => stateOf(() => answer(read), range)

const text = (body: string) =>
  body
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const flat = (source: string) => source.replace(/\s+/g, ' ')

const reading = (range: Range = 'now') => {
  const state = new RecapState(1, { recap: never }, () => NOW)
  state.range = range
  void state.load(range)
  return state
}

describe('Recap', () => {
  describe('the mockup', () => {
    it('has the title, Write again with its icon and the control on Now', async () => {
      const body = screen(await shownWith(recap()))
      expect(body).toMatch(/<h1 class="title svelte-[\w-]+">Recap<\/h1>/)
      expect(body).toMatch(/<button class="button link svelte-[\w-]+" type="button">[^]*?<path d="M21 3v5h-5"><\/path>[^]*?Write again/)
      expect(body).toMatch(
        /aria-label="Which recap"><!--\[--><button class="action svelte-[\w-]+" type="button" aria-pressed="true">Now[^]*?aria-pressed="false">Yesterday[^]*?aria-pressed="false">Week/,
      )
    })

    it('draws the three sections with their dots', async () => {
      const body = screen(await shownWith(recap()))
      const dots = [...body.matchAll(/<span class="dot (\w+) svelte-[\w-]+" aria-hidden="true">/g)].map((found) => found[1])
      expect(dots).toEqual(['needs', 'progress', 'done'])
      expect(body.match(/<h2 class="section/g)).toHaveLength(3)
      expect(body.match(/<p class="line/g)).toHaveLength(5)
    })

    it('makes a place a button, a pull request a bold one, and keeps the code span', async () => {
      const body = screen(await shownWith(recap()))
      expect(body).toMatch(/<button type="button" class="place svelte-[\w-]+">acme-store › fix-cart-totals › codex<\/button>/)
      expect(body).toMatch(/<button type="button" class="place svelte-[\w-]+ pull">#41<\/button>/)
      expect(body).toMatch(/<code class="svelte-[\w-]+">npm ci<\/code>/)
    })

    it('ends with who wrote it, when, and that a name opens its agent', async () => {
      expect(text(screen(await shownWith(recap())))).toMatch(
        /Written by claude 4 min ago from your agents' conversations\. Tap a name to open its agent\.$/,
      )
    })
  })

  describe('a place', () => {
    it('is plain text once its agent has left the board', async () => {
      const body = screen(await shownWith(recap()), { agents: BOARD.filter((shown) => shown.pane !== 6) })
      expect(body).toMatch(/<span class="gone svelte-[\w-]+">acme-store › main › tests<\/span>/)
    })

    it('opens nothing at all without the agents, and the foot leaves out the hint', async () => {
      const read = recap({ places: { ...recap().places, p1: { ...recap().places.p1, url: null }, p2: { ...recap().places.p2, url: null } } })
      const body = screen(await shownWith(read), { agents: null })
      expect(body).not.toMatch(/class="place/)
      expect(text(body)).toMatch(/from your agents' conversations\.$/)
    })
  })

  describe('the states', () => {
    it('says it is getting the recap the first time, and that it may take a minute', () => {
      const body = text(screen(reading()))
      expect(body).toContain('Getting the recap… Studio writes a new one when the last is old, which can take a minute.')
      expect(body).not.toContain('Written')
    })

    it('keeps the text and spins Write again while it writes again', async () => {
      const state = await stateOf((_range, fresh) => (fresh ? never() : answer(recap())))
      void state.ask('now', true)
      const body = screen(state)
      expect(body).toMatch(/<button class="button link svelte-[\w-]+ busy" type="button" disabled="" aria-busy="true"><!--\[0--><span class="spinner/)
      expect(body).not.toContain('M21 3v5h-5')
      expect(body).toContain('class="place')
    })

    it('rests Write again and shows nothing under the control when not connected', () => {
      const body = screen(new RecapState(1, { recap: never }, () => NOW), { connected: false })
      expect(body).toMatch(/<button class="button link svelte-[\w-]+ resting" type="button" disabled="" aria-disabled="true">/)
      expect(text(body)).toBe('Recap Write again Now Yesterday Week')
    })

    it('says the label over the text of yesterday only', async () => {
      const label = 'yesterday · sat 12 dec'
      expect(text(screen(await shownWith(recap({ label }), 'yesterday')))).toContain(`Week ${label} Needs you`)
      expect(text(screen(await shownWith(recap({ label: 'sun 13 dec' }))))).not.toContain('sun 13 dec')
    })

    it("says cornercase's sentence when there is nothing to sum up, with no foot", async () => {
      const empty = 'Nothing to sum up: no agent conversation in the last 24 hours.'
      const body = text(screen(await shownWith(recap({ text: null, places: {}, empty }))))
      expect(body).toBe(`Recap Write again Now Yesterday Week ${empty}`)
    })

    it('says why it could not write again over the last text, which keeps its foot', async () => {
      const body = screen(await shownWith(recap({ error: 'Not logged in', outdated: true })))
      expect(body).toMatch(/<p class="note reason svelte-[\w-]+">Could not write it again: Not logged in<\/p>/)
      expect(text(body)).toMatch(/Tap a name to open its agent\. Some of it has changed since\.$/)
    })

    it('says no recap was written yet, where to choose its agent, and offers to try again', async () => {
      const failed = recap({ text: null, places: {}, written_at: null, agent: null, error: 'could not run claude' })
      const body = screen(await shownWith(failed))
      expect(body).toMatch(/<p class="note reason svelte-[\w-]+">No recap yet: could not run claude<\/p>/)
      expect(text(body)).toBe(
        'Recap Write again Now Yesterday Week No recap yet: could not run claude An agent on Studio writes the recap. Choose it in cornercase › Settings › Agents › Recap on that computer. Try again',
      )
    })

    it('says why the command failed with Try again beside it when nothing is shown', async () => {
      const body = screen(await stateOf(() => refusal('the running cornercase server has no recap')))
      expect(body).toMatch(
        /<div class="failed svelte-[\w-]+"><p class="note reason svelte-[\w-]+">the running cornercase server has no recap<\/p> <button class="button plain/,
      )
    })

    it('rests Write again during the first read, since a tap would do nothing', () => {
      expect(screen(reading())).toMatch(/<button class="button link svelte-[\w-]+ resting" type="button" disabled="" aria-disabled="true"><!--\[-1--><!--\]--> <!--\[0--><svg/)
    })

    it('shows that Try again reads, in place of the reason it showed', async () => {
      let failing = true
      const state = await stateOf(() => (failing ? refusal('cornercase did not answer.') : never()))
      failing = false
      void state.ask('now', false)
      const body = text(screen(state))
      expect(body).toContain('Getting the recap…')
      expect(body).not.toContain('cornercase did not answer.')
      expect(body).not.toContain('Try again')
    })

    it('leaves out the reason of an earlier read while not connected, since the bar says why', async () => {
      const state = await stateOf(() => refusal('cornercase did not answer.'))
      expect(text(screen(state, { connected: false }))).toBe('Recap Write again Now Yesterday Week')
    })

    it('spins the Try again of No recap yet while it reads, and rests it while not connected', async () => {
      const failed = recap({ text: null, places: {}, written_at: null, agent: null, error: 'could not run claude' })
      let first = true
      const state = await stateOf(() => (first ? answer(failed) : never()))
      expect(screen(state, { connected: false })).toMatch(
        /<button class="button plain svelte-[\w-]+ resting" type="button" disabled="" aria-disabled="true">(?:<!--[^>]*-->\s*)*Try again/,
      )
      first = false
      void state.ask('now', false)
      expect(screen(state)).toMatch(/<button class="button plain svelte-[\w-]+ busy" type="button" disabled="" aria-busy="true"><!--\[0--><span class="spinner[^]*?Try again/)
    })

    it('says why the command failed over the text it keeps', async () => {
      const state = await stateOf((_range, fresh) => (fresh ? refusal('a recap of now is already being written') : answer(recap())))
      await state.ask('now', true)
      const body = screen(state)
      expect(body).toMatch(/<p class="note reason svelte-[\w-]+">a recap of now is already being written<\/p>/)
      expect(body).toContain('class="place')
    })
  })

  describe('the source', () => {
    it.each([
      'const wanted = recap.range if (connected) { untrack(() => void recap.load(wanted)) }',
      'const again = () => void recap.ask(recap.range, true)',
      'const retry = () => void recap.ask(recap.range, false)',
      '<Segmented label="Which recap" options={RANGES} bind:value={recap.range} />',
      'min-height: calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom));',
      'padding: calc(var(--below) + var(--inset)) var(--gutter) 40px;',
      'margin: auto calc(-1 * var(--gutter)) 0;',
      'border-top: 1px solid var(--border);',
    ])('holds %s', (part) => {
      expect(flat(recapSource)).toContain(part)
    })
  })
})

describe('RecapText', () => {
  it('opens an agent, a workspace on its pull request, or a link, by its target', () => {
    expect(flat(textSource)).toContain(
      "if (to.kind === 'agent') { onagent(to.pane) } else if (to.kind === 'pull') { onpull(to.workspace, to.title, to.boot) } else { void follow(opener, to.url) }",
    )
  })

  it.each([
    'font-size: 15px; line-height: 22px;',
    '.needs { background: var(--waiting); }',
    '.progress { background: var(--working); }',
    '.done { background: var(--done); }',
    'width: 6px; height: 6px; border-radius: 50%;',
    'font-family: var(--font-mono); font-size: 14px;',
    'display: inline; padding: 0; border: 0; background: none; color: var(--accent); font: inherit;',
  ])('holds %s', (part) => {
    expect(flat(textSource)).toContain(part)
  })

  it('draws a heading in another language without a dot', () => {
    const body = render(RecapText, {
      props: { blocks: [{ kind: 'heading', tone: null, pieces: [{ kind: 'text', value: 'Hecho', strong: false }] }], agents: [], onagent: () => {}, onpull: () => {} },
    }).body
    expect(body).toMatch(/<h2 class="section svelte-[\w-]+"><!--\[-1--><!--\]--> <span>/)
  })
})
