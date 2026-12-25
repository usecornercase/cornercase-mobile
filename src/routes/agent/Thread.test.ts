import { createRawSnippet } from 'svelte'
import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import type { Message_Serialize as Message } from '../../lib/bindings'
import { chatOf, line as botLine } from '../../lib/botsFakes'
import { Chat, timers, type Outgoing } from '../../lib/chat.svelte'
import { ok, page, said } from '../../lib/chatFakes'
import { LATER, ROW, SINCE, chatWith, clockAt, flat, lineChat, still, unasked, unattached, unmarked, unpressed, unread, unsent } from './agentFakes'
import AgentLine from './AgentLine.svelte'
import agentLineSource from './AgentLine.svelte?raw'
import Sent from './Sent.svelte'
import sentSource from './Sent.svelte?raw'
import type { Threaded } from '../../lib/thread'
import Thread from './Thread.svelte'
import threadSource from './Thread.svelte?raw'

type Props = { text: string; chips: string[]; state: Outgoing['state'] | null; reason: string | null }

const outgoing = (state: Outgoing['state'], fields: Partial<Outgoing> = {}): Outgoing => ({
  text: 'what is wrong here?',
  chips: [],
  state,
  reason: state === 'failed' ? 'nothing was sent' : null,
  ...fields,
})

const yours = (state: Props['state'], fields: Partial<Props> = {}): Props => ({
  text: 'what is wrong here?',
  chips: [],
  state,
  reason: state === 'failed' ? 'nothing was sent' : null,
  ...fields,
})

const bubble = (props: Props, chat: Chat | null = chatWith({ ...ROW, status: 'done' })) => {
  if (chat !== null && props.state !== null) {
    chat.outgoing = outgoing(props.state, { text: props.text, reason: props.reason })
  }
  return render(Sent, { props: { ...props, chat } }).body
}

const action = (body: string, name: string) =>
  body.match(new RegExp(`<button class="([^"]*)" type="button"([^>]*)>((?:(?!</button>)[^])*)${name}(?:<!---->|\\s)*</button>`))

describe('Sent', () => {
  it('shows the text in a bubble while it is sending, named as your message, with no actions', () => {
    const body = bubble(yours('sending'))
    expect(body).toMatch(/<article class="sent svelte-[\w-]+" aria-label="Your message, sending">/)
    expect(body).toMatch(/<p class="text svelte-[\w-]+">what is wrong here\?<\/p>/)
    expect(body).toMatch(/<p class="state svelte-[\w-]+"><span class="spinner[^]*?<\/span>(?:<!---->)?Sending…<\/p>/)
    expect(body).not.toContain('Retry')
    expect(body).not.toContain('Edit')
    expect(body).not.toContain('<ul')
  })

  it('says it was sent with a check, and offers nothing', () => {
    const body = bubble(yours('sent'))
    expect(body).toContain('aria-label="Your message, sent"')
    expect(body).toMatch(/<p class="state svelte-[\w-]+"><svg[^]*?<path d="M20 6 9 17l-5-5"><\/path>[^]*?<\/svg>(?:<!---->)?Sent<\/p>/)
    expect(body).not.toContain('class="spinner')
    expect(body).not.toContain('<button')
  })

  it('says why it was not sent and offers Retry and Edit, of 44 px, with their icons', () => {
    const body = bubble(yours('failed', { reason: 'it may have been sent, but no answer came back' }))
    expect(body).toContain('aria-label="Your message, not sent"')
    expect(body).toMatch(
      /<p class="state failed svelte-[\w-]+"><svg[^]*?<circle cx="12" cy="12" r="10"><\/circle>[^]*?<\/svg>(?:<!---->)?Not sent: it may have been sent, but no answer came back<\/p>/,
    )
    expect(action(body, 'Retry')?.[1]).toMatch(/^button plain svelte-[\w-]+$/)
    expect(action(body, 'Retry')?.[2]).toBe('')
    expect(action(body, 'Retry')?.[3]).toContain('<path d="M3 3v5h5"></path>')
    expect(action(body, 'Edit')?.[1]).toMatch(/^button plain svelte-[\w-]+$/)
    expect(action(body, 'Edit')?.[3]).toContain('<path d="m15 5 4 4"></path>')
    expect(body.indexOf('Not sent')).toBeLessThan(body.indexOf('Retry'))
    expect(body.indexOf('Retry')).toBeLessThan(body.indexOf('Edit'))
  })

  it('rests Retry while it cannot go, and leaves Edit', () => {
    const body = bubble(yours('failed'), chatWith(ROW))
    expect(action(body, 'Retry')?.[1]).toMatch(/^button plain svelte-[\w-]+ resting$/)
    expect(action(body, 'Retry')?.[2]).toBe(' disabled="" aria-disabled="true"')
    expect(action(body, 'Edit')?.[2]).toBe('')
  })

  it('shows the names of the images that went with it, even the same name twice', () => {
    const body = bubble(yours('sent', { chips: ['IMG_0042.jpg', 'pasted.png', 'pasted.png'] }))
    const names = [...body.matchAll(/<li class="chip svelte-[\w-]+">([^<]*)<\/li>/g)].map((found) => found[1])
    expect(names).toEqual(['IMG_0042.jpg', 'pasted.png', 'pasted.png'])
    expect(body.indexOf('what is wrong here?')).toBeLessThan(body.indexOf('IMG_0042.jpg'))
  })

  it('shows only the chips when only an image went', () => {
    const body = bubble(yours('sending', { text: '', chips: ['IMG_0042.jpg'] }))
    expect(body).not.toContain('class="text')
    expect(body).toMatch(/<div class="bubble svelte-[\w-]+">(?:<!--[^>]*-->|\s)*<ul class="chips svelte-[\w-]+">/)
    expect(body).toContain('IMG_0042.jpg')
  })

  it('says why an earlier message was not sent, with nothing to do about it', () => {
    const body = bubble(yours('failed', { reason: 'pane 12 is waiting' }), null)
    expect(body).toContain('aria-label="Your message, not sent"')
    expect(body).toMatch(/<p class="state failed svelte-[\w-]+"><svg[^]*?<\/svg>(?:<!---->)?Not sent: pane 12 is waiting<\/p>/)
    expect(body).not.toContain('<button')
  })

  it('says a message not sent for no known reason is not sent', () => {
    expect(bubble(yours('failed', { reason: null }), null)).toMatch(/(?:<!---->)?Not sent<\/p>/)
  })

  it('shows a message of yours read from cornercase as your message, with no state and nothing to do', () => {
    const body = bubble(yours(null), null)
    expect(body).toMatch(/<article class="sent svelte-[\w-]+" aria-label="Your message">/)
    expect(body).toMatch(/<p class="text svelte-[\w-]+">what is wrong here\?<\/p>/)
    expect(body).not.toContain('class="state')
    expect(body).not.toContain('<button')
    expect(sentSource).not.toContain('Not confirmed')
  })

  it('retries and edits through the chat, keeping the text as it was written', () => {
    expect(flat(sentSource)).toContain('resting={!chat.canRetry} onclick={() => void chat.retry()}>')
    expect(flat(sentSource)).toContain('onclick={() => chat.edit()}>')
    expect(flat(sentSource)).toContain('.text { margin: 0; overflow-wrap: anywhere; white-space: pre-wrap; }')
  })

  it('sits on the right', () => {
    expect(flat(sentSource)).toContain('align-items: flex-end;')
    expect(flat(sentSource)).toContain('align-self: flex-end;')
  })
})

const line = (chat: Chat, now = LATER) => render(AgentLine, { props: { chat, now } }).body

const region = (body: string) => body.match(/<p class="said svelte-[\w-]+" aria-live="polite">([^]*?)<\/p>/)?.[1]

const phrase = (text: string) => `<span class="phrase">${text}</span>`

describe('AgentLine', () => {
  it('says a working agent works, with its orbit and the time since it started outside the region', () => {
    const body = line(lineChat('working'))
    expect(body).toMatch(/<div class="line working svelte-[\w-]+">/)
    expect(body).toContain('aria-label="Working"')
    expect(body).toMatch(/<g class="orbit svelte-[\w-]+">/)
    expect(region(body)).toContain(phrase('claude is working…'))
    expect(region(body)).not.toContain('3 min')
    expect(body).toMatch(/<\/p> (?:<!--[^>]*-->)*<span class="time svelte-[\w-]+">· 3 min<\/span>/)
  })

  it('says a shell agent waits for a background command, timed and orbiting too', () => {
    const body = line(lineChat('shell'))
    expect(body).toMatch(/<g class="orbit svelte-[\w-]+">/)
    expect(region(body)).toContain(phrase('claude is waiting for a background command…'))
    expect(body).toMatch(/<span class="time svelte-[\w-]+">· 3 min<\/span>/)
  })

  it('shows no time when the start is not known', () => {
    const body = line(lineChat('working', null))
    expect(region(body)).toContain(phrase('claude is working…'))
    expect(body).not.toContain('class="time')
  })

  it('says a waiting agent waits for your answer, untimed', () => {
    const body = line(lineChat('waiting'))
    expect(body).toMatch(/<div class="line waiting svelte-[\w-]+">/)
    expect(region(body)).toContain(phrase('claude is waiting for your answer'))
    expect(body).not.toContain('class="time')
  })

  it('says a failed agent stopped, in the failure tone', () => {
    const body = line(lineChat('failed'))
    expect(body).toMatch(/<div class="line failed svelte-[\w-]+">/)
    expect(body).toContain('aria-label="Failed"')
    expect(region(body)).toContain(phrase('claude stopped with an error'))
    expect(flat(agentLineSource)).toContain('.failed { color: var(--failed); }')
  })

  it('mutes a working agent with no news for two minutes, and keeps the minutes out of the region', () => {
    const body = line(lineChat('working', ROW.since, clockAt(SINCE).clock), SINCE + 2 * 60_000)
    expect(body).toMatch(/<div class="line muted svelte-[\w-]+">/)
    expect(region(body)).toContain(phrase('claude is working… · no news'))
    expect(region(body)).not.toContain('min')
    expect(body).toMatch(/<span class="time svelte-[\w-]+">for 2 min · Ctrl-C interrupts<\/span>/)
    expect(flat(agentLineSource)).toContain('.muted, .muted .time { color: var(--muted); }')
  })

  it('keeps working one moment before two minutes without news', () => {
    expect(line(lineChat('working', ROW.since, clockAt(SINCE).clock), SINCE + 2 * 60_000 - 1)).toMatch(/<div class="line working svelte-[\w-]+">/)
  })

  it.each(['done', 'idle', 'pending', null])('draws nothing for a %o agent but keeps the region, hidden', (status) => {
    const body = line(lineChat(status))
    expect(body).toMatch(/<div class="line {2}svelte-[\w-]+ spoken">/)
    expect(body).not.toContain('<svg')
    expect(body).not.toContain('class="phrase"')
    expect(region(body)).toBe('<span class="spoken"></span> <span class="spoken"></span> <!--[-1--><!--]-->')
  })

  it('keeps the region while the agent is not seen yet', () => {
    const chat = new Chat(1, ROW.pane, unread, unsent, unpressed, unmarked, unattached, still, timers, unasked)
    expect(region(line(chat))).toBe('<span class="spoken"></span> <span class="spoken"></span> <!--[-1--><!--]-->')
  })

  it.each([
    [outgoing('sending'), 'Sending'],
    [outgoing('sent'), 'Sent'],
    [outgoing('failed', { reason: 'the agent is gone' }), 'Not sent: the agent is gone'],
  ])('says what happened to your message in the same region', (shown, news) => {
    const chat = lineChat('working')
    chat.outgoing = shown
    expect(region(line(chat))).toContain(`<span class="spoken">${news}</span> <span class="spoken"></span> <!--[0-->${phrase('claude is working…')}`)
  })

  it.each([
    [{ first: 43, count: 3 }, '3 new messages'],
    [{ first: 43, count: 1 }, '1 new message'],
  ])('says the new messages marked after the background in the same region', (unseen, news) => {
    const chat = lineChat('working')
    chat.unseen = unseen
    expect(region(line(chat))).toContain(`<span class="spoken"></span> <span class="spoken">${news}</span> <!--[0-->${phrase('claude is working…')}`)
  })
})

const ASKED = said(1, 'assistant', 'Shall I run the migration?', '2026-11-09T11:30:00.000Z')

const threadChat = (
  messages: Message[],
  sent: Outgoing | null = null,
  reading: Chat['reading'] = { kind: 'read' },
  moreBefore = false,
) => {
  const chat = lineChat('working')
  chat.conversation = { conversation: 'c1', messages, moreBefore }
  chat.outgoing = sent
  chat.reading = reading
  return chat
}

const tail = createRawSnippet(() => ({ render: () => '<div class="line"><p class="said" aria-live="polite"></p></div>' }))

const thread = (chat: Threaded) => render(Thread, { props: { chat, now: LATER, tail } }).body

const at = (body: string, mark: string) => {
  expect(body).toContain(mark)
  return body.indexOf(mark)
}

const count = (body: string, mark: string) => body.split(mark).length - 1

describe('Thread', () => {
  it('shows the conversation as cornercase gives it, then your send, then the line', () => {
    const messages = [ASKED, said(2, 'user', 'yes, run it'), said(3, 'assistant', 'Migrated.')]
    const body = thread(threadChat(messages, outgoing('sending', { text: 'and the seeds' })))
    const marks = ['Shall I run the migration?', 'yes, run it', 'Migrated.', 'and the seeds', '<p class="said']
    const places = marks.map((mark) => at(body, mark))
    expect(places).toEqual([...places].sort((one, other) => one - other))
    expect(count(body, '<article class="message')).toBe(2)
    expect(count(body, '<article class="sent')).toBe(2)
  })

  it('draws a message of yours as your bubble, without a state', () => {
    const body = thread(threadChat([said(2, 'user', 'yes, run it')]))
    expect(body).toContain('aria-label="Your message"')
    expect(body).not.toContain('class="state')
    expect(flat(threadSource)).toContain(
      "{:else if said(bubble.message)} <Sent text={bubble.message.text} chips={[]} state={null} reason={null} chat={null} />",
    )
  })

  it('draws each message of the agent, or of another role, as markdown with the time it was written', () => {
    const messages = [ASKED, said(2, 'other', 'Tests **pass**.', '2026-11-09T11:38:00.000Z')]
    const body = thread(threadChat(messages))
    expect([...body.matchAll(/<p class="written svelte-[\w-]+">([^<]*)<\/p>/g)].map((found) => found[1])).toEqual([
      '13 min',
      '5 min',
    ])
    expect(body).toContain('<strong')
    expect(flat(threadSource)).toContain('.written { margin: 0 0 var(--gap); color: var(--muted); font-size: 13px; }')
  })

  it('draws a toned entry as its plain text on a quiet line, muted for a notice and in the failure colour for an error', () => {
    const chat = chatOf()
    chat.lines = [botLine(1, 'notice', 'stopped'), botLine(2, 'error', 'the model\nrefused'), botLine(3, 'bot', 'Done **now**.')]
    const body = thread(chat)
    expect(body).toMatch(/<article class="message svelte-[\w-]+">(?:<!--[^>]*-->)*<p class="said notice svelte-[\w-]+">stopped<\/p>(?:<!--[^>]*-->)*<\/article>/)
    expect(body).toMatch(/<article class="message svelte-[\w-]+">(?:<!--[^>]*-->)*<p class="said failed svelte-[\w-]+">the model\nrefused<\/p>(?:<!--[^>]*-->)*<\/article>/)
    expect(count(body, '<p class="written')).toBe(1)
    expect(body).toContain('<strong')
    const source = flat(threadSource)
    expect(source).toContain('{#if tone !== undefined} <p class="said {tone}">{bubble.message.text}</p> {:else}')
    expect(source).toContain('.said { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }')
    expect(source).toContain('.notice { color: var(--muted); } .failed { color: var(--failed); }')
  })

  it('ends with the tail its screen gives, after the reading note', () => {
    expect(flat(threadSource)).toContain('{#if note !== null} <p class="reason">{note}</p> {/if} {@render tail()}')
    expect(flat(threadSource)).not.toContain('AgentLine')
  })

  it('has no gap line, no mark of more to come and no unconfirmed send', () => {
    const source = flat(threadSource)
    for (const gone of ['Earlier messages are on the machine', 'More to come', 'Not confirmed', '.gap', '.going']) {
      expect(source).not.toContain(gone)
    }
  })

  it('offers Retry and Edit on the send that failed', () => {
    expect(count(thread(threadChat([ASKED], outgoing('failed'))), 'Retry')).toBe(1)
    expect(thread(threadChat([ASKED]))).not.toContain('Retry')
  })

  it('shows the send the chat shows, sending while it is on its way', () => {
    expect(thread(threadChat([ASKED], outgoing('sending')))).toContain('Sending…')
    expect(flat(threadSource)).toContain('const bubbles = $derived(threadOf(chat.conversation.messages, chat.shownSend))')
  })

  it.each<[string, Chat['reading'], Message[], string]>([
    ['that it is reading', { kind: 'loading' }, [], 'Reading the conversation…'],
    ['why it cannot read', { kind: 'unreadable', reason: 'pane 12 runs no agent' }, [ASKED], 'pane 12 runs no agent'],
    ['that there is nothing yet', { kind: 'read' }, [], 'No messages yet'],
  ])('says %s after the conversation, muted, above the line', (_, reading, messages, text) => {
    const body = thread(threadChat(messages, null, reading))
    expect(body).toMatch(new RegExp(`<p class="reason svelte-[\\w-]+">${text}</p>`))
    expect(at(body, text)).toBeLessThan(at(body, '<p class="said'))
  })

  it('says nothing of the reading once something is shown', () => {
    expect(thread(threadChat([ASKED]))).not.toContain('class="reason')
    expect(thread(threadChat([], outgoing('sending')))).not.toContain('class="reason')
  })

  it('says it loads earlier messages at the top, with a spinner', () => {
    const chat = threadChat([ASKED], null, { kind: 'read' }, true)
    chat.earlier = { kind: 'loading' }
    const body = thread(chat)
    expect(body).toMatch(/<p class="earlier svelte-[\w-]+"><span class="spinner[^]*?<\/span>(?:<!---->)?Loading earlier messages…<\/p>/)
    expect(at(body, 'Loading earlier messages…')).toBeLessThan(at(body, 'Shall I run the migration?'))
  })

  it('says why earlier messages were not read, with Retry, and nothing else while idle', () => {
    const chat = threadChat([ASKED], null, { kind: 'read' }, true)
    expect(thread(chat)).not.toContain('class="earlier')
    chat.earlier = { kind: 'failed', reason: 'the connection dropped' }
    const body = thread(chat)
    expect(body).toContain('Earlier messages were not read: the connection dropped')
    expect(action(body, 'Retry')?.[2]).toBe(' aria-label="Retry earlier messages"')
    expect(action(body, 'Retry')?.[3]).toContain('<path d="M3 3v5h5"></path>')
    expect(at(body, 'Retry')).toBeLessThan(at(body, 'Shall I run the migration?'))
    expect(flat(threadSource)).toContain(
      '<Button tone="plain" label="Retry earlier messages" onclick={() => void chat.retryEarlier()}>',
    )
    expect(flat(threadSource)).toContain(
      '.earlier { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px; margin: 0; color: var(--muted); font-size: 13px; text-align: center; }',
    )
  })

  it('replaces a growing message in its place', async () => {
    const pages = [
      page([said(1, 'assistant', 'Reading thread.ts')]),
      page([said(1, 'assistant', 'Reading thread.ts and chat.svelte.ts')]),
    ]
    const history = () => Promise.resolve(ok(pages.shift() ?? page([])))
    const chat = new Chat(1, ROW.pane, history, unsent, unpressed, unmarked, unattached, still, timers, unasked)
    chat.see(1, [{ ...ROW, status: 'working' }])
    await chat.refresh()
    expect(thread(chat)).toContain('Reading thread.ts')
    await chat.refresh()
    const body = thread(chat)
    expect(body).toContain('Reading thread.ts and chat.svelte.ts')
    expect(count(body, '<article class="message')).toBe(1)
    expect(threadSource).not.toContain('{#key')
  })

  it('keys each bubble, so a growing message keeps its place', () => {
    expect(flat(threadSource)).toContain('{#each bubbles as bubble (bubble.key)}')
  })

  it("lands once drawn by the change: the end on opening and after a send, the place kept for earlier messages or a change of the earlier line, a new answer's start at the end, else the end, or nowhere away from it", () => {
    const source = flat(threadSource)
    expect(source).toContain(
      '$effect.pre(() => { void chat.reading const outgoing = chat.shownSend const answer = lastAnswer(bubbles) const ends = endsOf(chat.conversation.messages) const line = chat.earlier.kind const earlier = movedAbove(shownEnds, ends, shownLine, line) const was = drawn drawn = bubbles.length > 0 const sent = sentAnew(shownSend, outgoing) const fresh = answeredAnew(shownAnswer, answer) shownSend = outgoing shownAnswer = answer shownEnds = ends shownLine = line if (drawn) { const kept = earlier ? fromEnd(scroller()) : 0 const held = untrack(() => chat.unseen !== null) const landing = landingAfter({ opened: !was, sent, earlier, pinned: untrack(ending), fresh, held }) void tick().then(() => landed(landing, answer, kept)) } })',
    )
    expect(source).toContain(
      "const landed = (landing: Landing, answer: Message | null, kept: number) => { if (landing === 'end') { toEnd() } else if (landing === 'start' && answer !== null) { toStart(answer.id) } else if (landing === 'keep') { keepFromEnd(scroller(), kept) } else if (landing === 'stay') { pinned = ending() } moved() }",
    )
    expect(source).toContain('const toEnd = () => { const scrolling = scroller() scrolling.scrollTo({ top: scrolling.scrollHeight }) }')
    expect(source).toContain(
      'const ending = () => { const { scrollTop, clientHeight, scrollHeight } = scroller() return atEnd(scrollTop, clientHeight, scrollHeight) }',
    )
  })

  it('reads earlier messages near the top, as the box scrolls, as the page scrolls, and after each landing', () => {
    const source = flat(threadSource)
    expect(source).toContain('const look = () => { if (nearTop(scroller().scrollTop)) { void chat.readEarlier() } }')
    expect(source).toContain('const scrolled = () => { pinned = ending() left = fromEnd(scroller()) moved() }')
    expect(source).toContain(
      "$effect(() => { const paged = () => { if (!boxed) moved() } addEventListener('scroll', paged, { passive: true }) return () => removeEventListener('scroll', paged) })",
    )
  })

  it("puts a message's start under the bar, or the box's top, never past the end nor back up, and goes to the end without it", () => {
    const source = flat(threadSource)
    expect(source).toContain(
      'const seenTop = () => { const view = boxed && box !== undefined ? box.getBoundingClientRect() : { top: 0, bottom: innerHeight } return under(view, bar?.getBoundingClientRect() ?? null).top }',
    )
    expect(source).toContain(
      'const toStart = (id: number) => { const message = messages[id] if (message === undefined || message === null) { toEnd() return } const scrolling = scroller() const { scrollTop, scrollHeight, clientHeight } = scrolling const start = scrollTop + message.getBoundingClientRect().top - drop - seenTop() scrolling.scrollTo({ top: startTop(scrollTop, scrollHeight - clientHeight, start) }) }',
    )
    expect(source).toContain('<article class="message" bind:this={messages[bubble.message.id]}>')
  })

  it('holds its place while new messages are marked, and lets the mark go once the first is in sight above the composer', () => {
    const source = flat(threadSource)
    expect(source).toContain('foot = null,')
    expect(source).toContain('foot?: HTMLElement | null')
    expect(source).toContain('const seenBottom = () => foot?.getBoundingClientRect().top ?? innerHeight')
    expect(source).toContain(
      'const notice = () => { const unseen = chat.unseen if (unseen !== null && reached(messages[unseen.first]?.getBoundingClientRect().top ?? null, seenBottom())) { chat.sawNew() } }',
    )
    expect(source).toContain('const moved = () => { last = ending() look() notice() }')
  })

  it('jumps to the first new message and lets the mark go', () => {
    expect(flat(threadSource)).toContain(
      'export const toNew = () => { const unseen = chat.unseen if (unseen !== null) { toStart(unseen.first) lead(messages[unseen.first]) chat.sawNew() } }',
    )
    expect(flat(threadSource)).toContain(
      "const lead = (message: HTMLElement | null | undefined) => { if (message === null || message === undefined || typing()) return message.tabIndex = -1 message.addEventListener('blur', () => message.removeAttribute('tabindex'), { once: true }) message.focus({ preventScroll: true }) }",
    )
    expect(flat(threadSource)).not.toContain('tabindex="-1"')
    expect(flat(threadSource)).toContain('const typing = () => document.activeElement instanceof HTMLTextAreaElement')
    expect(flat(threadSource)).toContain('.message:focus { outline: none; }')
  })

  it('starts with nothing drawn, so the first conversation, send and answer it sees are told apart', () => {
    expect(flat(threadSource)).toContain(
      'let drawn = false let shownSend: Outgoing | null = null let shownAnswer: Message | null = null let shownEnds = endsOf([])',
    )
  })

  it('draws without the bar, which it only measures', () => {
    expect(flat(threadSource)).toContain('bar = null,')
    expect(thread(chatWith(ROW))).toMatch(/<div class="thread svelte-[\w-]+">/)
  })

  it('scrolls the page while the keyboard is closed, and itself while it is open', () => {
    expect(flat(threadSource)).toContain(
      'const scroller = () => (boxed && box !== undefined ? box : document.documentElement)',
    )
    expect(flat(threadSource)).toContain('.boxed { min-height: 0; margin-bottom: -100vh; overflow-y: auto; overscroll-behavior: contain; }')
    expect(thread(chatWith(ROW))).toMatch(/<div class="thread svelte-[\w-]+">/)
    expect(render(Thread, { props: { chat: chatWith(ROW), now: LATER, boxed: true, tail } }).body).toMatch(
      /<div class="thread svelte-[\w-]+ boxed">/,
    )
  })

  it('goes to its end as the keyboard opens, and as its box changes height while open only if it was at its end', () => {
    const source = flat(threadSource)
    expect(source).toContain('let wasBoxed = untrack(() => boxed) let pinned = true let left = 0')
    expect(source).toContain(
      '$effect(() => { void tall void brimmed if (boxed === wasBoxed && !(boxed && pinned)) return const closing = wasBoxed && !boxed wasBoxed = boxed if (closing && !pinned) keepFromEnd(scroller(), left) else toEnd() })',
    )
    expect(flat(threadSource)).toContain(
      'const resized = new ResizeObserver(() => { if (!boxed && last) toEnd() }) resized.observe(foot) return () => resized.disconnect()',
    )
  })

  it('keeps the place of a reader who scrolled up as the keyboard closes, by the distance from the end', () => {
    expect(flat(threadSource)).toContain(
      '<div class="thread" class:boxed bind:this={box} bind:clientHeight={tall} onscroll={scrolled}>',
    )
  })

  it('stacks your bubble on the right of the column', () => {
    expect(flat(threadSource)).toContain('.thread { display: flex; flex: 1; flex-direction: column;')
    expect(flat(threadSource)).toContain('.entries { display: flex; flex-direction: column; gap: var(--inset-wide); min-width: 0; }')
  })

  it('reaches behind the composer and the keys while the keyboard is open, with room at its end, so its end still sits above the composer', () => {
    const source = flat(threadSource)
    expect(source).toContain('.room { flex: none; height: calc(100vh - var(--inset-wide)); }')
    expect(source).toContain('{#if boxed} <div class="room" class:brimmed></div> {/if}')
    expect(thread(chatWith(ROW))).not.toContain('class="room')
    expect(render(Thread, { props: { chat: chatWith(ROW), now: LATER, boxed: true, tail } }).body).toMatch(/<div class="room svelte-[\w-]+">/)
  })

  it('takes 16 px more room at its end while the context line shows, since the composer reaches 16 px up', () => {
    expect(flat(threadSource)).toContain('.room.brimmed { height: 100vh; }')
    const props = { chat: chatWith(ROW), now: LATER, boxed: true, brimmed: true, tail }
    expect(render(Thread, { props }).body).toMatch(/<div class="room svelte-[\w-]+ brimmed">/)
  })

  it('moves its messages down with the composer by a transform while a finger takes the keys down, showing older ones above', () => {
    const props = { chat: chatWith(ROW), now: LATER, boxed: true, tail }
    expect(render(Thread, { props: { ...props, drop: 190 } }).body).toMatch(/<div class="entries svelte-[\w-]+" style="transform: translateY\(190px\);">/)
    expect(render(Thread, { props }).body).not.toContain('transform')
    expect(flat(threadSource)).toContain('.boxed .entries { will-change: transform; }')
  })
})
