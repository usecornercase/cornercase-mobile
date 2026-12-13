import { describe, expect, it } from 'vitest'
import { page, said } from './chatFakes'
import { applied, arrived, continued, type Conversation, EMPTY, followFrom, LAST, said as byYou, withEarlier } from './history'

const shown = (ids: number[], conversation: string | null = 'c1', moreBefore = true): Conversation => ({
  conversation,
  messages: ids.map((id) => said(id, 'assistant', `reply ${id}`)),
  moreBefore,
})

const ids = (conversation: Conversation | null) => conversation?.messages.map((message) => message.id)

describe('the page to follow from', () => {
  it('is the newest page when nothing is shown', () => {
    expect(followFrom(EMPTY)).toEqual(LAST)
  })

  it('starts at the message before the last one shown, which may grow', () => {
    expect(followFrom(shown([40, 41, 42]))).toEqual({ kind: 'after', id: 41 })
  })
})

describe('a page applied to what is shown', () => {
  it('replaces everything when the newest page was asked', () => {
    const newest = page([said(7, 'user', 'hi')], false, 'c2')
    expect(applied(shown([1, 2]), newest, LAST)).toEqual({ conversation: 'c2', messages: newest.messages, moreBefore: false })
  })

  it('replaces the newest message in place and appends the newer ones', () => {
    const grown = page([said(42, 'assistant', 'reply 42, longer'), said(43, 'user', 'go on')], false)
    const next = applied(shown([40, 41, 42]), grown, { kind: 'after', id: 41 })
    expect(next?.messages.map((message) => message.text)).toEqual(['reply 40', 'reply 41', 'reply 42, longer', 'go on'])
    expect(next?.moreBefore).toBe(true)
  })

  it('asks for the newest page again from another conversation', () => {
    const other = page([said(42, 'assistant', 'fresh')], false, 'c2')
    expect(applied(shown([41, 42]), other, { kind: 'after', id: 41 })).toBeNull()
  })

  it('asks for the newest page again when the answer is empty, since the ids moved', () => {
    expect(applied(shown([41, 42]), page([]), { kind: 'after', id: 41 })).toBeNull()
  })

  it('takes the page as it is when more came than one page holds', () => {
    const later = page([said(70, 'assistant', 'much later')], true)
    expect(applied(shown([41, 42]), later, { kind: 'after', id: 41 })).toEqual({
      conversation: 'c1',
      messages: later.messages,
      moreBefore: true,
    })
  })

  it('keeps the known conversation when the answer names none', () => {
    const unnamed = page([said(42, 'assistant', 'same')], false, null)
    expect(applied(shown([41, 42]), unnamed, { kind: 'after', id: 41 })?.conversation).toBe('c1')
  })

  it('takes the conversation the answer names when none was known', () => {
    const named = page([said(2, 'assistant', 'named')], false, 'c9')
    expect(applied(shown([1, 2], null), named, { kind: 'after', id: 1 })?.conversation).toBe('c9')
  })
})

describe('an earlier page', () => {
  it('goes before what is shown and says whether there is more', () => {
    const earlier = page([said(39, 'user', 'first'), said(40, 'assistant', 'second')], false)
    const next = withEarlier(shown([41, 42]), earlier, 41)
    expect(ids(next)).toEqual([39, 40, 41, 42])
    expect(next.moreBefore).toBe(false)
  })

  it('leaves out what is not before the first message shown', () => {
    const overlapping = page([said(40, 'user', 'a'), said(41, 'assistant', 'b')], true)
    expect(ids(withEarlier(shown([41, 42]), overlapping, 41))).toEqual([40, 41, 42])
  })

  it('is ignored once the thread was replaced', () => {
    const thread = shown([60, 61])
    expect(withEarlier(thread, page([said(40, 'user', 'old')]), 41)).toBe(thread)
  })

  it('is ignored from another conversation', () => {
    const thread = shown([41, 42])
    expect(withEarlier(thread, page([said(40, 'user', 'old')], false, 'c2'), 41)).toBe(thread)
  })
})

describe('the messages that arrived', () => {
  it('are those newer than the last one shown', () => {
    expect(ids({ ...EMPTY, messages: arrived(shown([41, 42]), shown([41, 42, 43, 44])) })).toEqual([43, 44])
  })

  it('are all of them in another conversation', () => {
    expect(ids({ ...EMPTY, messages: arrived(shown([41, 42]), shown([1, 2], 'c2')) })).toEqual([1, 2])
  })

  it('are all of them when nothing was shown', () => {
    expect(ids({ ...EMPTY, messages: arrived(EMPTY, shown([1, 2])) })).toEqual([1, 2])
  })
})

describe('a thread that goes on', () => {
  it('holds the last message shown', () => {
    expect(continued(shown([41, 42]), shown([41, 42, 43]))).toBe(true)
  })

  it('holds it grown', () => {
    const grown = { ...shown([41]), messages: [said(41, 'assistant', 'reply 41, longer'), said(42, 'assistant', 'b')] }
    expect(continued(shown([41]), grown)).toBe(true)
  })

  it('is no thread when nothing was shown', () => {
    expect(continued(EMPTY, shown([1, 2]))).toBe(false)
  })

  it('is not another conversation', () => {
    expect(continued(shown([41, 42]), shown([41, 42, 43], 'c2'))).toBe(false)
  })

  it('is not a page that replaced the thread', () => {
    expect(continued(shown([41, 42]), shown([60, 61]))).toBe(false)
  })
})

describe('a message said by you', () => {
  it('is one with the user role', () => {
    expect([said(1, 'user', 'a'), said(2, 'assistant', 'b'), said(3, 'other', 'c')].map(byYou)).toEqual([true, false, false])
  })
})
