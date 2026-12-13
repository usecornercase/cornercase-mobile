import { describe, expect, it } from 'vitest'
import { entriesOf, listTime, merged, NOTHING, preview, rowName, THINKING, unreadBots } from './bots'
import { at, bot, line, NOW } from './botsFakes'

const said = (text: string, kind = 'bot') => bot('prs', { last: { kind, text, at: at(13, 9) } })

describe('preview', () => {
  it.each([
    ['# Two are blocked', 'Two are blocked'],
    ['### Heading', 'Heading'],
    ['> quoted', 'quoted'],
    ['- one', 'one'],
    ['* one', 'one'],
    ['+ one', 'one'],
    ['[ ] open', 'open'],
    ['[x] done', 'done'],
    ['- [ ] nested', 'nested'],
    ['**bold** and __this__ and ~~gone~~ and `code`', 'bold and this and gone and code'],
    ['#hashtag', '#hashtag'],
    ['  spread   out\twords ', 'spread out words'],
    ['\n\n   \nsecond line first', 'second line first'],
    ['first\nsecond', 'first'],
  ])('reads %j as %j', (text, shown) => {
    expect(preview(said(text))).toBe(shown)
  })

  it('puts You in front of what the user said', () => {
    expect(preview(said('review my PRs', 'you'))).toBe('You: review my PRs')
  })

  it('cuts a long line at 120 characters with an ellipsis', () => {
    const shown = preview(said(`${'a'.repeat(119)} ${'b'.repeat(10)}`))
    expect(shown).toBe(`${'a'.repeat(119)}…`)
    expect(preview(said('é'.repeat(120)))).toBe('é'.repeat(120))
    expect(preview(said('é'.repeat(121)))).toBe(`${'é'.repeat(120)}…`)
  })

  it('says the bot is thinking when nothing is unread', () => {
    expect(preview(bot('prs', { state: 'thinking' }))).toBe(THINKING)
  })

  it('keeps the last line of a thinking bot with something unread', () => {
    expect(preview(bot('prs', { state: 'thinking', unread: 1 }))).toBe('prs answered')
  })

  it.each([
    ['no last line', null],
    ['a last line of marks only', { kind: 'bot', text: '**\n  ', at: 1 }],
  ])('says there is nothing yet with %s', (_, last) => {
    expect(preview(bot('prs', { last }))).toBe(NOTHING)
  })
})

describe('rowName', () => {
  it('names the bot, its preview and its news', () => {
    expect(rowName(bot('prs'))).toBe('Prs, prs answered')
    expect(rowName(bot('prs', { unread: 2 }))).toBe('Prs, prs answered, new messages')
  })

  it('says a bot is working when its preview shows an answer instead of Thinking…', () => {
    expect(rowName(bot('prs', { state: 'thinking', unread: 1 }))).toBe('Prs, working, prs answered, new messages')
    expect(rowName(bot('prs', { state: 'thinking' }))).toBe('Prs, Thinking…')
  })
})

describe('unreadBots', () => {
  it('counts the bots with something unread, not the answers', () => {
    expect(unreadBots([bot('a', { unread: 3 }), bot('b'), bot('c', { unread: 1 })])).toBe(2)
  })

  it('counts none before the list came', () => {
    expect(unreadBots(null)).toBe(0)
  })
})

describe('listTime', () => {
  it.each([
    ['now', at(13, 12) - 30, 'now'],
    ['minutes ago', at(13, 11, 5), '55 min'],
    ['earlier today', at(13, 9), '09:00'],
    ['just after midnight', at(13, 0, 1), '00:01'],
    ['yesterday', at(12, 23, 59), 'Yesterday'],
    ['two days ago', at(11, 9), 'Fri'],
    ['six days ago', at(7, 9), 'Mon'],
    ['a week ago', at(6, 9), 'Dec 6'],
    ['weeks ago', at(20, 9) - 30 * 86_400, 'Nov 20'],
  ])('reads a line from %s', (_, when, shown) => {
    expect(listTime(when, NOW)).toBe(shown)
  })
})

describe('entriesOf', () => {
  it('turns each kind of line into a message of the thread, without the steps', () => {
    const lines = [
      line(1, 'notice', 'new conversation'),
      line(2, 'you', 'review my PRs'),
      line(3, 'step', 'cornercase status --json'),
      line(4, 'bot', 'Two are **blocked**.'),
      line(5, 'error', 'the agent stopped answering'),
      line(6, 'started', '▶ started claude'),
      line(7, 'dreamt', 'a later kind'),
    ]
    expect(entriesOf(lines).map((entry) => [entry.id, entry.role, entry.tone])).toEqual([
      [1, 'other', 'notice'],
      [2, 'user', undefined],
      [4, 'assistant', undefined],
      [5, 'other', 'failed'],
      [6, 'other', 'notice'],
      [7, 'other', 'notice'],
    ])
  })

  it('keeps the text and writes the time as an ISO time', () => {
    expect(entriesOf([line(4, 'bot', 'Two are blocked.', 1_794_560_130)])).toEqual([
      { id: 4, role: 'assistant', text: 'Two are blocked.', written: '2026-11-13T08:55:30.000Z' },
    ])
  })
})

describe('merged', () => {
  it('keeps each line once, the fresh one over the held one, by id', () => {
    const held = [line(1, 'you'), line(2, 'bot', 'old')]
    const fresh = [line(3, 'bot'), line(2, 'bot', 'new')]
    expect(merged(held, fresh).map((one) => [one.id, one.text])).toEqual([
      [1, 'line 1'],
      [2, 'new'],
      [3, 'line 3'],
    ])
  })
})
