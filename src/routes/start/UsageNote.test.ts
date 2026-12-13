import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import { MOCKUP, account, limit } from '../../lib/usageFakes'
import UsageNote from './UsageNote.svelte'
import noteSource from './UsageNote.svelte?raw'

const note = (agent: string, chosen: string, accounts = MOCKUP, raised = false) =>
  render(UsageNote, { props: { accounts, agent, chosen, raised } }).body

const text = (body: string) =>
  body
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()

const flat = (source: string) => source.replace(/\s+/g, ' ')

describe('UsageNote', () => {
  it('says the use of the chosen account, then the other near its cap, as the mockup', () => {
    expect(text(note('claude', 'personal'))).toBe('personal: 8% of 5 h, 19% of the week · work is at 81% of its week')
  })

  it('colours only the percentages from a warning', () => {
    const body = note('claude', 'personal')
    expect(body).toMatch(/<span class="waiting svelte-[\w-]+">81%<\/span>/)
    expect(body).toMatch(/<span class="done svelte-[\w-]+">19%<\/span>/)
  })

  it('turns a critical percentage red', () => {
    const body = note('claude', '', [account({ limits: [limit('week', 50, null, 'critical')] })])
    expect(body).toMatch(/<span class="failed svelte-[\w-]+">50%<\/span>/)
  })

  it('names an agent without accounts by its title', () => {
    expect(text(note('codex', ''))).toBe('Codex: 22% of 5 h, 9% of the week')
  })

  it('tells only the others when the chosen account has no limits', () => {
    expect(text(note('claude', 'side-projects'))).toBe('work is at 81% of its week')
  })

  it('tells apart two accounts near their cap with the same label', () => {
    const twin = (name: string) => account({ account: name, label: 'work', limits: [limit('week', 90, null, 'critical')] })
    expect(text(note('claude', '', [twin('a'), twin('b')]))).toBe('work is at 90% of its week · work is at 90% of its week')
  })

  it('takes the place of the empty line under the picker when told there is room', () => {
    expect(note('claude', 'personal', MOCKUP, true)).toMatch(/<p class="note svelte-[\w-]+ raised">/)
    expect(note('claude', 'personal')).toMatch(/<p class="note svelte-[\w-]+">/)
  })

  it('shows nothing while nothing is known', () => {
    expect(text(note('claude', 'personal', []))).toBe('')
    expect(note('claude', 'personal', [])).not.toContain('<p')
  })

  it.each([
    'margin: 0; padding-bottom: 22px; color: var(--muted); font-size: 13px;',
    '.note.raised { margin-top: calc(-16px - var(--gap)); }',
    '.waiting { color: var(--waiting); }',
    '.failed { color: var(--failed); }',
  ])(
    'holds %s',
    (piece) => {
      expect(flat(noteSource)).toContain(piece)
    },
  )
})
