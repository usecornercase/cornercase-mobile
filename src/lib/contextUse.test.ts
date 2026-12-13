import { describe, expect, it } from 'vitest'
import { breakdown, category, contextUse } from './contextFakes'
import {
  categoryRows,
  contextChip,
  contextLine,
  fileName,
  filled,
  footnote,
  headline,
  meterTone,
  notLoaded,
  serverLine,
  severity,
  share,
  tokens,
  total,
} from './contextUse'

const NOW = 1_000_000

describe('the severity of context', () => {
  it('is normal below 75 %, a warning from 75 % and critical from 90 %', () => {
    expect([0, 74, 75, 89, 90, 100, 120].map(severity)).toEqual([
      'normal',
      'normal',
      'warning',
      'warning',
      'critical',
      'critical',
      'critical',
    ])
  })
})

describe("the sheet's meter", () => {
  it('stays blue below 75 %, then takes the colour of the severity', () => {
    expect([74, 75, 89, 90].map(meterTone)).toEqual(['accent', 'waiting', 'waiting', 'failed'])
  })
})

describe('the context chip', () => {
  it('shows the percentage of the window used', () => {
    expect(contextChip({ context: 62, compacted: false })).toEqual({
      value: '62%',
      severity: 'normal',
      spoken: 'Context 62% used',
    })
  })

  it('takes the severity of its percentage', () => {
    expect([74, 75, 89, 90].map((context) => contextChip({ context, compacted: false })?.severity)).toEqual([
      'normal',
      'warning',
      'warning',
      'critical',
    ])
  })

  it('says a pane without a percentage was just compacted', () => {
    expect(contextChip({ context: null, compacted: true })).toEqual({
      value: 'compacted',
      severity: 'normal',
      spoken: 'Context compacted',
    })
  })

  it('is left out with neither', () => {
    expect(contextChip({ context: null, compacted: false })).toBeNull()
  })
})

describe('the context line', () => {
  it('is left out without a percentage and below 75 %', () => {
    expect([contextLine({ context: null }), contextLine({ context: 74 })]).toEqual([null, null])
  })

  it('says the share used from 75 %, near its end', () => {
    expect(contextLine({ context: 75 })).toEqual({
      percent: 75,
      text: 'Context 75%',
      severity: 'warning',
      spoken: 'Context 75% used, near its end',
    })
  })

  it('stays a warning up to 89 % and turns critical from 90 %', () => {
    expect([89, 90, 100].map((context) => contextLine({ context })?.severity)).toEqual([
      'warning',
      'critical',
      'critical',
    ])
  })
})

describe('the numbers of the sheet', () => {
  it('count tokens as cornercase does', () => {
    expect([999, 1_000, 6_002, 251_853, 1_000_000].map(tokens)).toEqual(['999', '1k', '6k', '251.9k', '1M'])
  })

  it('give a share of the window with one decimal, a window of 0 counted as 1', () => {
    expect([share(206_247, 1_000_000), share(3, 0)]).toEqual(['20.6%', '300.0%'])
  })
})

describe('the lines of the sheet', () => {
  it('name the agent and its model', () => {
    expect(headline(contextUse())).toBe('Claude Code · Opus 5.5')
    expect(headline(contextUse({ title: null, model: null }))).toBe('Agent')
  })

  it('give the total of a breakdown, else the percentage, else that it was compacted', () => {
    const shown = [
      contextUse(),
      contextUse({ breakdown: null, percent: 14 }),
      contextUse({ breakdown: null, percent: null, compacted: true }),
      contextUse({ breakdown: null, percent: null }),
    ].map(total)
    expect(shown).toEqual(['251.9k of 1M tokens · 25%', '14% of its window used', 'Compacted', null])
  })

  it('fill the meter with the breakdown\'s percentage, else the answer\'s', () => {
    const shown = [
      contextUse({ percent: 26 }),
      contextUse({ breakdown: null, percent: 14 }),
      contextUse({ breakdown: null, percent: null }),
    ].map(filled)
    expect(shown).toEqual([25, 14, null])
  })
})

describe('the parts of a breakdown', () => {
  it('are the used, buffer and free categories in their order, the last two quiet', () => {
    const read = breakdown({
      categories: [...breakdown().categories, category('Plans', 40, 'later'), category('Skills', 6_002, 'used')],
    })
    expect(categoryRows(read)).toEqual([
      { name: 'System prompt', tokens: '2.7k', share: '0.3%', quiet: false },
      { name: 'Messages', tokens: '206.2k', share: '20.6%', quiet: false },
      { name: 'Autocompact buffer', tokens: '33k', share: '3.3%', quiet: true },
      { name: 'Free space', tokens: '715.1k', share: '71.5%', quiet: true },
      { name: 'Skills', tokens: '6k', share: '0.6%', quiet: false },
    ])
  })

  it('name what is not loaded', () => {
    const one = breakdown({ categories: [category('MCP tools (deferred)', 199_872, 'deferred')] })
    const none = breakdown({ categories: [category('Messages', 4, 'used')] })
    expect([notLoaded(none), notLoaded(one), notLoaded(breakdown())]).toEqual([
      null,
      'Not loaded: MCP tools 199.9k',
      'Not loaded: MCP tools 199.9k · System tools 19k',
    ])
  })

  it('cut a memory file to its last two folders', () => {
    const paths = ['CLAUDE.md', 'web-shop/CLAUDE.md', '/home/ana/web-shop/AGENTS.md']
    expect(paths.map(fileName)).toEqual(['CLAUDE.md', 'web-shop/CLAUDE.md', '…/web-shop/AGENTS.md'])
  })

  it('say how many tools of a server are loaded', () => {
    expect(serverLine({ name: 'github', tools: 3, loaded: 0, tokens: 0 })).toBe('github · 0 of 3 loaded')
  })
})

describe('the footnote', () => {
  it('says when it was read and whether it is asked again', () => {
    const shown = [
      footnote(null, true, NOW),
      footnote(NOW - 720_000, true, NOW),
      footnote(NOW, false, NOW),
      footnote(NOW - 20_000, false, NOW),
      footnote(null, false, NOW),
    ]
    expect(shown).toEqual([
      'Asking the agent…',
      'Read 12 min ago · asking again…',
      'Read just now',
      'Read 20 s ago',
      '',
    ])
  })
})
