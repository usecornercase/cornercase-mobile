import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import type { Chat } from '../../lib/chat.svelte'
import { contextLine } from '../../lib/contextUse'
import { ROW, chatWith, flat } from './agentFakes'
import Composer from './Composer.svelte'
import composerSource from './Composer.svelte?raw'
import shellSource from './ComposerShell.svelte?raw'
import lineSource from './ContextLine.svelte?raw'
import agentSource from './Agent.svelte?raw'

const done = () => chatWith({ ...ROW, status: 'done' })

const draw = (context: number | null, chat: Chat = done()) =>
  render(Composer, {
    props: {
      chat,
      agent: 'claude',
      line: contextLine({ context }),
      oncontext: () => {},
      onfailed: () => {},
      ontoast: () => {},
      onnews: () => {},
    },
  }).body.replace(/<!--[^>]*-->/g, '')

const LINE = /<button class="line svelte-[\w-]+( critical)?" type="button" aria-label="([^"]+)">(.*?)<\/button>/

describe('Composer, the context line', () => {
  it('draws no band without a line, the composer as before', () => {
    const body = draw(null)
    expect(body).toMatch(/<div class="composer svelte-[\w-]+" style="--below: 0px;">/)
    expect(body).not.toContain('brimmed')
    expect(body).not.toContain('class="brim')
    expect(draw(74)).not.toContain('class="brim')
  })

  it('takes the band above the capsule from 75 %, a ring filled to the share and its words', () => {
    const body = draw(84)
    expect(body).toMatch(/<div class="composer svelte-[\w-]+ brimmed" style="--below: 0px;">/)
    expect(body.indexOf('class="brim')).toBeGreaterThan(-1)
    expect(body.indexOf('class="brim')).toBeLessThan(body.indexOf('class="capsule'))
    const line = body.match(LINE)
    expect(line?.[1]).toBeUndefined()
    expect(line?.[2]).toBe('Context 84% used, near its end')
    expect(line?.[3]).toContain('stroke-dasharray="84 100"')
    expect(line?.[3]).toMatch(/<\/svg> <span aria-hidden="true">Context 84%<\/span>/)
  })

  it('turns critical from 90 % and fills the ring no further than full', () => {
    expect(draw(93).match(LINE)?.[1]).toBe(' critical')
    expect(draw(120).match(LINE)?.[3]).toContain('stroke-dasharray="100 100"')
  })

  it('stays above the new messages\' button', () => {
    const chat = done()
    chat.see(1, [ROW])
    chat.unseen = { first: 43, count: 3 }
    const body = draw(84, chat)
    expect(body.indexOf('class="brim')).toBeLessThan(body.indexOf('class="news'))
  })

  it('is orange, red when critical, and opens the sheet without taking the field\'s focus', () => {
    const source = flat(lineSource)
    expect(source).toContain('color: var(--waiting);')
    expect(source).toContain('.line.critical { color: var(--failed); }')
    expect(source).toContain('onmousedown={(event) => event.preventDefault()}')
    expect(source).toContain('onclick={(event) => onopen(event.currentTarget)}')
  })

  it('keeps its focus ring inside the band, which the composer clips at its top', () => {
    expect(flat(lineSource)).toContain('.line:focus-visible { outline-offset: -2px; }')
  })

  it('moves neither the thread nor the capsule: the band takes the room above the composer', () => {
    const source = flat(shellSource)
    const band =
      '.brimmed { margin-top: calc(-1 * var(--inset-wide)); padding-top: 0; --over-composer: calc(132px - var(--inset-wide)); } .brim { display: flex; flex: none; height: calc(var(--inset-wide) + var(--gap)); margin-bottom: calc(-1 * var(--gap)); }'
    expect(source).toContain(band)
    expect(source.indexOf('.composer {')).toBeLessThan(source.indexOf('.brimmed {'))
    expect(flat(composerSource)).toContain('brim={line === null ? undefined : brim}')
  })

  it('tells the thread the band shows, so its end clears the band while the keyboard is open', () => {
    const source = flat(agentSource)
    expect(source).toContain('const line = $derived(row === null ? null : contextLine(row))')
    expect(source).toContain('boxed={seen !== null} brimmed={line !== null}')
    expect(source).toContain('{line} oncontext={measure}')
  })
})

describe('BotComposer, shares the shell without the context line', () => {
  it('passes no brim, so the shell draws no band and keeps its paddings', async () => {
    const bot = (await import('../bots/BotComposer.svelte?raw')).default
    expect(bot).not.toContain('brim')
    expect(bot).not.toContain('ContextLine')
  })
})
