import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import type { Bot_Serialize as Bot } from '../../lib/bindings'
import type { BotChat } from '../../lib/botChat.svelte'
import { LIST, bot, chatOf, line } from '../../lib/botsFakes'
import BotView from './Bot.svelte'
import botSource from './Bot.svelte?raw'
import BotComposer from './BotComposer.svelte'
import composerSource from './BotComposer.svelte?raw'

const flat = (text: string) => text.replace(/\s+/g, ' ')

const IDLE = bot('reviewer', { name: 'Reviewer' })

const THINKING = LIST[0]

const chatWith = (lines = [line(1, 'you', 'review #41'), line(2, 'bot', 'Left **three** comments.')]) => {
  const chat = chatOf()
  chat.lines = lines
  chat.reading = { kind: 'read' }
  return chat
}

const draw = (shown: Bot | null, chat: BotChat = chatWith(), listed = true, connected = true) =>
  render(BotView, {
    props: { bot: shown, listed, chat, connected, backTo: 'Bots', onback: () => {}, onfailed: () => {}, ontoast: () => {} },
  }).body

const STOP = /<button class="button plain svelte-[\w-]+" type="button">(?:<!--[^>]*-->| )*Stop(?:<!--[^>]*-->)*<\/button>/

describe('Bot, its header', () => {
  it('goes back to Bots and names the bot beside its face, at 32 px', () => {
    const body = draw(IDLE)
    expect(body).toContain('aria-label="Back to Bots"')
    expect(body).toMatch(/<header class="head svelte-[\w-]+"><span class="face svelte-[\w-]+" aria-hidden="true" style="--size: 32px;">/)
    expect(body).toMatch(/<h1 class="title svelte-[\w-]+">Reviewer<\/h1>/)
  })

  it('marks the face working while the bot thinks', () => {
    expect(draw(THINKING)).toMatch(/<header class="head[^]*?aria-label="Working"[^]*?<\/header>/)
    expect(draw(IDLE)).not.toContain('aria-label="Working"')
  })

  it('names it by its id until the list is here', () => {
    expect(draw(null, chatWith(), false)).toMatch(/<h1 class="title svelte-[\w-]+">reviewer<\/h1>/)
  })
})

describe('Bot, its thread', () => {
  it('draws your lines as your bubble and the bot\'s as markdown, in the agents\' thread', () => {
    const body = draw(IDLE)
    expect(body).toContain('aria-label="Your message"')
    expect(body).toContain('<strong')
    expect(flat(botSource)).toContain('<Thread {chat} {now} boxed={seen !== null} {drop} bar={null} {foot}>')
  })

  it('says earlier messages stay on the machine when the read was cut', () => {
    const chat = chatWith()
    chat.cut = true
    expect(draw(IDLE, chat)).toMatch(/<p class="cut svelte-[\w-]+">Earlier messages are on the machine\.<\/p>/)
    expect(draw(IDLE)).not.toContain('Earlier messages are on the machine')
  })

  it('ends with the working dot, Thinking… and Stop while the bot thinks', () => {
    const body = draw(THINKING)
    expect(body).toMatch(/<div class="line svelte-[\w-]+">(?:<!--[^>]*-->)*<svg class="dot[^"]*" role="img" aria-label="Working"/)
    expect(body).toContain('<span>Thinking…</span>')
    expect(body).toMatch(STOP)
    expect(draw(IDLE)).not.toContain('Thinking…')
    expect(draw(IDLE)).not.toMatch(STOP)
  })

  it('tells VoiceOver how a send goes, in the line', () => {
    const chat = chatWith()
    chat.outgoing = { text: 'and #42?', chips: [], state: 'sending', reason: null }
    expect(draw(IDLE, chat)).toMatch(/<p class="said svelte-[\w-]+" aria-live="polite"><span class="spoken">Sending<\/span>/)
  })

  it('stops the bot on Stop, and shows why when it could not', () => {
    expect(flat(botSource)).toContain('const stop = async () => { const failed = await chat.stop() if (failed !== null) { onfailed(failed) } }')
    expect(flat(botSource)).toContain('<Button tone="plain" onclick={() => void stop()}>Stop</Button>')
  })
})

describe('Bot, gone', () => {
  it('says the bot is no longer on the machine, with no thread and no composer', () => {
    const body = draw(null)
    expect(body).toMatch(/<p class="gone svelte-[\w-]+">This bot is no longer on the machine\.<\/p>/)
    expect(body).not.toContain('class="thread')
    expect(body).not.toContain('class="composer')
  })

  it('is not gone while the list is not here yet', () => {
    const body = draw(null, chatWith(), false)
    expect(body).not.toContain('no longer on the machine')
    expect(body).toContain('class="composer')
  })
})

describe('Bot, while shown', () => {
  it('follows the chat while the page shows, as the agents\' chat does', () => {
    expect(flat(botSource)).toContain(
      '$effect(() => { const followed = chat return untrack(() => whileShown(document, () => { shown = true const stop = followed.follow() return () => { shown = false stop() } }), ) })',
    )
  })

  it('marks the bot seen while shown, whenever it has something unread', () => {
    expect(flat(botSource)).toContain('$effect(() => { if (shown && bot !== null) { void chat.markSeen(bot.unread) } })')
  })

  it('lets the chat send only while connected and the bot is on the machine', () => {
    expect(flat(botSource)).toContain('$effect(() => chat.see(connected && bot !== null))')
  })

  it('ticks its clock every 15 seconds', () => {
    expect(botSource).toContain('const TICK_MS = 15_000')
    expect(flat(botSource)).toContain('const timer = setInterval(() => (now = Date.now()), TICK_MS)')
  })

  it('sits in the agents\' pane, which follows the phone keyboard', () => {
    expect(flat(botSource)).toContain('<ChatPane {below} {topmost}> {#snippet children(seen, drop, typing)}')
    expect(flat(botSource)).toContain('<BotComposer bind:foot {chat} {name} {below} {seen} {drop} {typing} {ontoast} />')
  })
})

describe('BotComposer', () => {
  const composer = (chat: BotChat) =>
    render(BotComposer, { props: { chat, name: 'Reviewer', ontoast: () => {} } }).body.replace(/<!--[^>]*-->/g, '')

  it('asks for a message to the bot in the agents\' capsule, with no attaching and no keys', () => {
    const body = composer(chatWith())
    expect(body).toMatch(/<textarea class="area svelte-[\w-]+" rows="1" aria-label="Message" placeholder="Message Reviewer"/)
    expect(body).toMatch(/<div class="capsule svelte-[\w-]+"><div class="lead svelte-[\w-]+"><\/div> <div class="field svelte-[\w-]+ alone">/)
    expect(body).not.toContain('Attach image')
    expect(body).not.toContain('aria-label="Keys"')
  })

  it('lights Send for typed text while it can go, and rests it otherwise', () => {
    const chat = chatWith()
    chat.draft = 'and #42?'
    expect(composer(chat)).toMatch(/<button class="send svelte-[\w-]+ lit" type="button" aria-label="Send"/)
    expect(composer(chatOf({}, false))).toMatch(/<button class="send svelte-[\w-]+" type="button" aria-label="Send" disabled="" aria-disabled="true"/)
  })

  it('sends on Send and on Cmd+Return or Ctrl+Return', () => {
    const source = flat(composerSource)
    expect(source).toContain('onsend={() => void chat.send()}')
    expect(source).toContain(
      '<TextArea bare label="Message" placeholder="Message {name}" bind:value={chat.draft} onkeydown={(event) => sendOnKey(event, chat)} />',
    )
  })
})
