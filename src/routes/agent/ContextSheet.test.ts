import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import type { ContextUse_Serialize as ContextUse } from '../../lib/bindings'
import { breakdown, contextUse } from '../../lib/contextFakes'
import { unmeasured } from './agentFakes'
import ContextSheet from './ContextSheet.svelte'

const NOW = 1_000_000

type Shown = { use?: ContextUse | null; readAt?: number | null; loading?: boolean; failed?: string | null }

const sheet = (shown: Shown) => {
  const context = unmeasured(4)
  context.use = shown.use ?? null
  context.readAt = shown.readAt ?? null
  context.loading = shown.loading ?? false
  context.failed = shown.failed ?? null
  const props = { context, now: NOW, oncancel: () => {}, onagain: () => {} }
  return render(ContextSheet, { props }).body.replace(/<!--[^>]*-->/g, '')
}

const texts = (body: string, kind: string) =>
  [...body.matchAll(new RegExp(`<p class="${kind} svelte-[\\w-]+"[^>]*>([^<]*)</p>`, 'g'))].map((match) => match[1])

const rows = (body: string) =>
  [...body.matchAll(/<p class="row svelte-[\w-]+( quiet)?">((?:<span[^>]*>[^<]*<\/span>)+)<\/p>/g)].map((match) => [
    match[1] === ' quiet',
    ...[...match[2].matchAll(/<span[^>]*>([^<]*)<\/span>/g)].map((part) => part[1]),
  ])

describe('the context sheet', () => {
  it('asks the agent with nothing read yet, Ask again resting', () => {
    const body = sheet({ loading: true })
    expect(body).toContain('aria-label="Context"')
    expect(body).toMatch(/<h2 class="title svelte-[\w-]+">Context<\/h2>/)
    expect(body).toMatch(/<p class="small note svelte-[\w-]+" aria-live="polite"><span class="spinner[^]*?<\/span>Asking the agent…<\/p>/)
    expect(body).toMatch(/<button class="button plain svelte-[\w-]+ resting" type="button" disabled="" aria-disabled="true"> Ask again/)
    expect(body).toMatch(/<button class="button primary svelte-[\w-]+" type="button">( )?Done/)
  })

  it('shows the percentage alone with its meter', () => {
    const body = sheet({ use: contextUse({ breakdown: null, percent: 14, age: null }) })
    expect(texts(body, 'line')).toEqual(['Claude Code · Opus 5.5', '14% of its window used'])
    expect(body).toMatch(/<span class="fill svelte-[\w-]+" style="width: 14%;">/)
    expect(body).not.toContain('class="parts')
    expect(body).toMatch(/<button class="button plain svelte-[\w-]+" type="button">( )?Ask again/)
  })

  it.each([
    [75, 'waiting'],
    [90, 'failed'],
  ])('tints its meter at %i %% as the chip', (percent, tone) => {
    const body = sheet({ use: contextUse({ breakdown: null, percent, age: null }) })
    expect(body).toMatch(new RegExp(`<span class="fill svelte-[\\w-]+ ${tone}" style="width: ${percent}%;">`))
  })

  it('breaks the context down into its parts, files and servers', () => {
    const body = sheet({ use: contextUse(), readAt: NOW - 20_000 })
    expect(texts(body, 'line')).toEqual(['Claude Code · Opus 5.5', '251.9k of 1M tokens · 25%'])
    expect(rows(body)).toEqual([
      [false, 'System prompt', '2.7k', '0.3%'],
      [false, 'Messages', '206.2k', '20.6%'],
      [true, 'Autocompact buffer', '33k', '3.3%'],
      [true, 'Free space', '715.1k', '71.5%'],
      [false, '…/web-shop/CLAUDE.md', '25', ''],
      [false, '…/web-shop/AGENTS.md', '8.5k', ''],
      [false, 'github · 0 of 3 loaded', '0', ''],
    ])
    expect(texts(body, 'small')).toEqual(['Not loaded: MCP tools 199.9k · System tools 19k'])
    expect(body).toMatch(/<h3 class="heading svelte-[\w-]+">Memory files<\/h3>/)
    expect(body).toMatch(/<h3 class="heading svelte-[\w-]+">MCP servers<\/h3>/)
    expect(texts(body, 'small note')).toEqual(['Read 20 s ago'])
  })

  it('says a breakdown without a conversation is what a new one starts with', () => {
    const body = sheet({ use: contextUse({ breakdown: breakdown({ conversation: null }) }) })
    expect(texts(body, 'small')).toContain('No conversation yet: this is what a new one starts with.')
  })

  it('gives the notice of an agent that does not say what fills its context', () => {
    const notice = 'Codex does not say what fills its context'
    const body = sheet({ use: contextUse({ title: 'Codex', model: 'gpt-5', breakdown: null, percent: 42, notice }) })
    expect(texts(body, 'small')).toEqual([notice])
  })

  it('says why the agent could not be read beside the last numbers', () => {
    const body = sheet({ use: contextUse({ error: 'claude exited without answering' }) })
    expect(texts(body, 'failed')).toEqual(['Context unavailable: claude exited without answering'])
    expect(body).toMatch(/<p class="failed svelte-[\w-]+" role="alert">/)
    expect(texts(body, 'line')).toContain('251.9k of 1M tokens · 25%')
  })

  it('says why the command failed, over the answer\'s own error', () => {
    const body = sheet({ use: contextUse({ error: 'old' }), failed: 'pane 4 runs no agent cornercase reads' })
    expect(texts(body, 'failed')).toEqual(['Context unavailable: pane 4 runs no agent cornercase reads'])
  })

  it('puts the shares in a column of their own, the files\' and servers\' tokens in the tokens\' column', () => {
    const body = sheet({ use: contextUse() })
    const shares = [...body.matchAll(/<span class="count share svelte-[\w-]+">([^<]*)<\/span>/g)].map((match) => match[1])
    expect(shares).toEqual(['0.3%', '20.6%', '3.3%', '71.5%', '', '', ''])
  })

  it('keeps the footnote as a polite live region, empty when nothing was read or asked', () => {
    const body = sheet({ use: contextUse({ age: null }), failed: 'no answer' })
    expect(body).toMatch(/<p class="small note svelte-[\w-]+" aria-live="polite">\s*<\/p>/)
  })

  it('dates the last read while asking again', () => {
    const body = sheet({ use: contextUse(), readAt: NOW - 720_000, loading: true })
    expect(body).toMatch(/<p class="small note svelte-[\w-]+" aria-live="polite"><span class="spinner[^]*?<\/span>Read 12 min ago · asking again…<\/p>/)
  })
})
