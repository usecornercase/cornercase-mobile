import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import { MOCKUP } from '../../lib/usageFakes'
import UsageNote from './UsageNote.svelte'
import noteSource from './UsageNote.svelte?raw'

const note = (agent: string, chosen: string, accounts = MOCKUP) =>
  render(UsageNote, { props: { accounts, agent, chosen } }).body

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

  it('colours only the percentages near the cap', () => {
    const body = note('claude', 'personal')
    expect(body).toMatch(/<span class="svelte-[\w-]+ near">81%<\/span>/)
    expect(body).toMatch(/<span class="svelte-[\w-]+">19%<\/span>/)
  })

  it('names an agent without accounts by its title', () => {
    expect(text(note('codex', ''))).toBe('Codex: 22% of 5 h, 9% of the week')
  })

  it('tells only the others when the chosen account has no limits', () => {
    expect(text(note('claude', 'side-projects'))).toBe('work is at 81% of its week')
  })

  it('shows nothing while nothing is known', () => {
    expect(text(note('claude', 'personal', []))).toBe('')
    expect(note('claude', 'personal', [])).not.toContain('<p')
  })

  it.each(['margin: 0;', 'color: var(--muted);', 'font-size: 13px;', '.near { color: var(--waiting); }'])(
    'holds %s',
    (piece) => {
      expect(flat(noteSource)).toContain(piece)
    },
  )
})
