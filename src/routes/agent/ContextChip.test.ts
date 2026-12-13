import { describe, expect, it } from 'vitest'
import { pullRequest } from '../../lib/pullFakes'
import agentSource from './Agent.svelte?raw'
import { ROW, flat, header } from './agentFakes'
import chatHeaderSource from './ChatHeader.svelte?raw'
import chipSource from './ContextChip.svelte?raw'

const measured = { ...ROW, context: 62 }
const both = { ...measured, pull_request: pullRequest({ number: 41, checks: 'pending', failed: [] }) }

const CHIP = /<button class="chip svelte-[\w-]+" type="button" aria-label="Context 62% used">/

describe('ChatHeader, with the context use of its agent', () => {
  it('shows the chip after the pull request\'s', () => {
    const body = header(false, both)
    const pull = body.indexOf('aria-label="Pull request 41, checks running"')
    const context = body.search(CHIP)
    expect(pull).toBeGreaterThan(-1)
    expect(context).toBeGreaterThan(pull)
  })

  it('shows it alone without a pull request, the gauge, the word and the number', () => {
    const body = header(false, measured)
    expect(body).toMatch(/<div class="chips svelte-[\w-]+">(?:<!--[^>]*-->| )*<button class="chip svelte-[\w-]+" type="button" aria-label="Context 62% used">/)
    expect(body).toMatch(/<span class="gauge svelte-[\w-]+"><svg [^>]*>(?:(?!<\/svg>)[^])*?<path d="m12 14 4-4">/)
    expect(body).toMatch(/<span class="name svelte-[\w-]+">Context<\/span> <span class="value svelte-[\w-]+">62%<\/span>/)
  })

  it('draws no row with neither', () => {
    expect(header(false, ROW)).not.toContain('class="chips')
  })

  it('says a compacted context in place of the number', () => {
    const body = header(false, { ...ROW, compacted: true })
    expect(body).toContain('aria-label="Context compacted"')
    expect(body).toMatch(/<span class="value svelte-[\w-]+">compacted<\/span>/)
  })

  it('tints the number orange from 75 % and red from 90 %, as cornercase-terminal', () => {
    expect(header(false, { ...ROW, context: 74 })).toMatch(/<span class="value svelte-[\w-]+">74%<\/span>/)
    expect(header(false, { ...ROW, context: 75 })).toMatch(/<span class="value svelte-[\w-]+ warning">75%<\/span>/)
    expect(header(false, { ...ROW, context: 90 })).toMatch(/<span class="value svelte-[\w-]+ critical">90%<\/span>/)
    const source = flat(chipSource)
    expect(source).toContain('.value.warning { color: var(--waiting); }')
    expect(source).toContain('.value.critical { color: var(--failed); }')
  })

  it('takes the chip out of sight with the large header while the phone keyboard is open', () => {
    expect(header(true, measured)).toMatch(/<div class="chips svelte-[\w-]+ spoken">/)
  })

  it('opens the sheet from the chip, only over the chat whose state it measured', () => {
    expect(flat(chatHeaderSource)).toContain('{#if context !== null} <ContextChip chip={context} onopen={oncontext} /> {/if}')
    const source = flat(agentSource)
    expect(source).toContain('filling = context gauge = from void context.ask(row.boot)')
    expect(source).toContain(
      '{#if filling === context} {@const boot = row.boot} <ContextSheet {context} {now} anchor={gauge} oncancel={() => (filling = null)} onagain={() => void context.ask(boot)} /> {/if}',
    )
  })
})
