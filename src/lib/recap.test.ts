import { describe, expect, it } from 'vitest'
import type { AgentRow_Serialize as AgentRow } from './bindings'
import { BOOT, row } from './chatFakes'
import { pullRequest } from './pullFakes'
import { type Block, type Piece, blocks, target, written } from './recap'
import { MOCKUP_TEXT, NOW, PLACES, place, pull, recap } from './recapFakes'

const words = (pieces: Piece[]) =>
  pieces.map((piece) => (piece.kind === 'place' ? `<${piece.place.label}>` : piece.value)).join('')

const shown = (block: Block) => [block.kind, words(block.pieces)]

const agent = (pane: number, more: Partial<AgentRow> = {}): AgentRow => ({ ...row(pane, 'working'), agent: 'claude', ...more })

describe('blocks', () => {
  const mockup = blocks(MOCKUP_TEXT, PLACES)

  it('reads the mockup as three headings with their tones and five lines', () => {
    expect(mockup.map(shown)).toEqual([
      ['heading', 'Needs you'],
      ['line', '<acme-store › fix-cart-totals › codex> asks how the cart should round its totals when several discounts apply.'],
      ['heading', 'In progress'],
      ['line', '<acme-store › main › checkout> added Apple Pay to the checkout; <#41> is open, e2e still running.'],
      ['line', '<acme-store › main › tests> covers the new payment sheet with tests after npm ci.'],
      ['heading', 'Done today'],
      ['line', '<weather-kit › main › claude> moved the forecast cache to Swift 6; <#38> is open, checks passing.'],
      ['line', '<acme-store › main › copy> fixed the flaky login test.'],
    ])
    expect(mockup.flatMap((block) => (block.kind === 'heading' ? [block.tone] : []))).toEqual(['needs', 'progress', 'done'])
  })

  it('splits two places of one line into place pieces with their ids', () => {
    const pieces = mockup[3].pieces
    expect(pieces.filter((piece) => piece.kind === 'place').map((piece) => piece.id)).toEqual(['c2', 'p1'])
    expect(pieces[0]).toEqual({ kind: 'place', id: 'c2', place: PLACES.c2, strong: false })
  })

  it('keeps a code span apart', () => {
    expect(mockup[4].pieces).toContainEqual({ kind: 'code', value: 'npm ci' })
  })

  it('leaves an id it does not know as written', () => {
    expect(blocks('- [c9] and [c1]', PLACES).map(shown)).toEqual([['line', '[c9] and <acme-store › fix-cart-totals › codex>']])
  })

  it('marks bold text and a place inside it as strong', () => {
    const [line] = blocks('**[c3] failed** twice', PLACES)
    expect(line.pieces).toEqual([
      { kind: 'place', id: 'c3', place: PLACES.c3, strong: true },
      { kind: 'text', value: ' failed', strong: true },
      { kind: 'text', value: ' twice', strong: false },
    ])
  })

  it('reads the closing line of now as one more line', () => {
    expect(blocks('## Done today\n- [c4] shipped.\n\nClosed halfway: [c3] [c5]', PLACES).map(shown)).toEqual([
      ['heading', 'Done today'],
      ['line', '<weather-kit › main › claude> shipped.'],
      ['line', 'Closed halfway: <acme-store › main › tests> <acme-store › main › copy>'],
    ])
  })

  it.each([
    ['## Done', 'done'],
    ['## On you', 'needs'],
    ['## In progress', 'progress'],
    ['##  needs YOU ', 'needs'],
    ['## acme-store', null],
    ['## Necesita tu atención', null],
  ])('gives %s the tone %s', (text, tone) => {
    expect(blocks(text, {})).toEqual([{ kind: 'heading', tone, pieces: expect.any(Array) }])
  })

  it('makes one line of an item with two paragraphs and drops what has no text', () => {
    expect(blocks('- first\n\n  second\n\n---', {}).map(shown)).toEqual([['line', 'first second']])
  })
})

describe('target', () => {
  const conversation = place('acme-store › main › checkout', { conversation: 'conv-4', pane: 4 })

  it('follows the conversation over the pane', () => {
    const agents = [agent(4), agent(9, { conversation: 'conv-4' })]
    expect(target(conversation, agents)).toEqual({ kind: 'agent', pane: 9 })
  })

  it('follows the pane of the same boot when no row has the conversation', () => {
    expect(target(conversation, [agent(4)])).toEqual({ kind: 'agent', pane: 4 })
  })

  it('opens nothing for a pane of another boot', () => {
    expect(target(conversation, [agent(4, { boot: 'other' })])).toBeNull()
  })

  it('does not take the same conversation of another agent', () => {
    expect(target(place('x', { conversation: 'conv-4', pane: null }), [agent(9, { agent: 'codex', conversation: 'conv-4' })])).toBeNull()
  })

  it('does not match two places without a conversation by it', () => {
    expect(target(place('x', { pane: null }), [agent(9)])).toBeNull()
  })

  it('opens the workspace of the row whose pull request has the URL', () => {
    const url = 'https://example.com/acme/acme-store/pull/41'
    const agents = [agent(4, { workspace: 2, project_name: 'acme-store', workspace_name: 'main', workspace_count: 2, pull_request: pullRequest({ url }) })]
    expect(target(pull(41, url), agents)).toEqual({ kind: 'pull', workspace: 2, title: 'acme-store › main', boot: BOOT })
  })

  it('opens the browser for a pull request no row has', () => {
    expect(target(pull(38, 'https://example.com/pull/38'), [agent(4)])).toEqual({ kind: 'link', url: 'https://example.com/pull/38' })
  })

  it.each([null, 'file:///etc/passwd'])('opens nothing for a pull request at %s', (url) => {
    expect(target(pull(38, url), [agent(4)])).toBeNull()
  })
})

describe('written', () => {
  it.each([
    [recap(), false, "Written by claude 4 min ago from your agents' conversations."],
    [recap(), true, "Written by claude 4 min ago from your agents' conversations. Tap a name to open its agent."],
    [recap({ agent: null }), false, "Written 4 min ago from your agents' conversations."],
    [recap({ written_at: null }), false, "Written by claude from your agents' conversations."],
    [recap({ agent: null, written_at: null }), false, "Written from your agents' conversations."],
    [
      recap({ outdated: true }),
      true,
      "Written by claude 4 min ago from your agents' conversations. Tap a name to open its agent. Some of it has changed since.",
    ],
    [recap({ written_at: '2026-12-13T11:59:40.000Z' }), false, "Written by claude just now from your agents' conversations."],
  ])('writes the foot of %o (tappable %s)', (shown, tappable, sentence) => {
    expect(written(shown, NOW, tappable)).toBe(sentence)
  })
})
