<script lang="ts">
  import { tick, untrack, type Snippet } from 'svelte'
  import type { Message_Serialize as Message } from '../../lib/bindings'
  import { elapsed } from '../../lib/board'
  import type { Earlier, Outgoing } from '../../lib/chat.svelte'
  import { fromEnd, keepFromEnd } from '../../lib/fromEnd'
  import { said } from '../../lib/history'
  import { under } from '../../lib/reveal'
  import {
    answeredAnew,
    atEnd,
    endsOf,
    landingAfter,
    lastAnswer,
    movedAbove,
    nearTop,
    reached,
    readingNote,
    sentAnew,
    startTop,
    threadOf,
    type Landing,
    type Threaded,
  } from '../../lib/thread'
  import Button from '../../lib/ui/Button.svelte'
  import Icon from '../../lib/ui/Icon.svelte'
  import Markdown from '../../lib/ui/Markdown.svelte'
  import Spinner from '../../lib/ui/Spinner.svelte'
  import Sent from './Sent.svelte'

  let {
    chat,
    now,
    boxed = false,
    brimmed = false,
    drop = 0,
    bar = null,
    foot = null,
    tail,
  }: {
    chat: Threaded
    now: number
    boxed?: boolean
    brimmed?: boolean
    drop?: number
    bar?: HTMLElement | null
    foot?: HTMLElement | null
    tail: Snippet
  } = $props()

  const bubbles = $derived(threadOf(chat.conversation.messages, chat.shownSend))
  const note = $derived(readingNote(chat.reading, bubbles.length === 0))

  let box = $state<HTMLElement>()
  let tall = $state(0)
  const messages: Record<number, HTMLElement | null> = {}

  const scroller = () => (boxed && box !== undefined ? box : document.documentElement)

  const toEnd = () => {
    const scrolling = scroller()
    scrolling.scrollTo({ top: scrolling.scrollHeight })
  }

  const ending = () => {
    const { scrollTop, clientHeight, scrollHeight } = scroller()
    return atEnd(scrollTop, clientHeight, scrollHeight)
  }

  const look = () => {
    if (nearTop(scroller().scrollTop)) {
      void chat.readEarlier()
    }
  }

  const seenTop = () => {
    const view = boxed && box !== undefined ? box.getBoundingClientRect() : { top: 0, bottom: innerHeight }
    return under(view, bar?.getBoundingClientRect() ?? null).top
  }

  const seenBottom = () => foot?.getBoundingClientRect().top ?? innerHeight

  const notice = () => {
    const unseen = chat.unseen
    if (unseen !== null && reached(messages[unseen.first]?.getBoundingClientRect().top ?? null, seenBottom())) {
      chat.sawNew()
    }
  }

  let last = true

  const moved = () => {
    last = ending()
    look()
    notice()
  }

  const toStart = (id: number) => {
    const message = messages[id]
    if (message === undefined || message === null) {
      toEnd()
      return
    }
    const scrolling = scroller()
    const { scrollTop, scrollHeight, clientHeight } = scrolling
    const start = scrollTop + message.getBoundingClientRect().top - drop - seenTop()
    scrolling.scrollTo({ top: startTop(scrollTop, scrollHeight - clientHeight, start) })
  }

  const landed = (landing: Landing, answer: Message | null, kept: number) => {
    if (landing === 'end') {
      toEnd()
    } else if (landing === 'start' && answer !== null) {
      toStart(answer.id)
    } else if (landing === 'keep') {
      keepFromEnd(scroller(), kept)
    } else if (landing === 'stay') {
      pinned = ending()
    }
    moved()
  }

  const typing = () => document.activeElement instanceof HTMLTextAreaElement

  const lead = (message: HTMLElement | null | undefined) => {
    if (message === null || message === undefined || typing()) return
    message.tabIndex = -1
    message.addEventListener('blur', () => message.removeAttribute('tabindex'), { once: true })
    message.focus({ preventScroll: true })
  }

  export const toNew = () => {
    const unseen = chat.unseen
    if (unseen !== null) {
      toStart(unseen.first)
      lead(messages[unseen.first])
      chat.sawNew()
    }
  }

  let drawn = false
  let shownSend: Outgoing | null = null
  let shownAnswer: Message | null = null
  let shownEnds = endsOf([])
  let shownLine: Earlier['kind'] = 'idle'
  let wasBoxed = untrack(() => boxed)
  let pinned = true
  let left = 0

  const scrolled = () => {
    pinned = ending()
    left = fromEnd(scroller())
    moved()
  }

  $effect.pre(() => {
    void chat.reading
    const outgoing = chat.shownSend
    const answer = lastAnswer(bubbles)
    const ends = endsOf(chat.conversation.messages)
    const line = chat.earlier.kind
    const earlier = movedAbove(shownEnds, ends, shownLine, line)
    const was = drawn
    drawn = bubbles.length > 0
    const sent = sentAnew(shownSend, outgoing)
    const fresh = answeredAnew(shownAnswer, answer)
    shownSend = outgoing
    shownAnswer = answer
    shownEnds = ends
    shownLine = line
    if (drawn) {
      const kept = earlier ? fromEnd(scroller()) : 0
      const held = untrack(() => chat.unseen !== null)
      const landing = landingAfter({ opened: !was, sent, earlier, pinned: untrack(ending), fresh, held })
      void tick().then(() => landed(landing, answer, kept))
    }
  })

  $effect(() => {
    const paged = () => {
      if (!boxed) moved()
    }
    addEventListener('scroll', paged, { passive: true })
    return () => removeEventListener('scroll', paged)
  })

  $effect(() => {
    void tall
    void brimmed
    if (boxed === wasBoxed && !(boxed && pinned)) return
    const closing = wasBoxed && !boxed
    wasBoxed = boxed
    if (closing && !pinned) keepFromEnd(scroller(), left)
    else toEnd()
  })

  $effect(() => {
    if (foot === null) return
    const resized = new ResizeObserver(() => {
      if (!boxed && last) toEnd()
    })
    resized.observe(foot)
    return () => resized.disconnect()
  })
</script>

<div class="thread" class:boxed bind:this={box} bind:clientHeight={tall} onscroll={scrolled}>
  <div class="entries" style:transform={drop > 0 ? `translateY(${drop}px)` : undefined}>
    {#if chat.earlier.kind === 'loading'}
      <p class="earlier"><Spinner />Loading earlier messages…</p>
    {:else if chat.earlier.kind === 'failed'}
      <div class="earlier">
        <p class="unread">Earlier messages were not read: {chat.earlier.reason}</p>
        <Button tone="plain" label="Retry earlier messages" onclick={() => void chat.retryEarlier()}><Icon name="rotate-ccw" size={16} />Retry</Button>
      </div>
    {/if}
    {#each bubbles as bubble (bubble.key)}
      {#if bubble.kind === 'you'}
        {@const { text, chips, state, reason } = bubble.outgoing}
        <Sent {text} chips={chips.map((chip) => chip.name)} {state} {reason} {chat} />
      {:else if said(bubble.message)}
        <Sent text={bubble.message.text} chips={[]} state={null} reason={null} chat={null} />
      {:else}
        {@const written = elapsed(bubble.message.written, now)}
        {@const tone = bubble.message.tone}
        <article class="message" bind:this={messages[bubble.message.id]}>
          {#if tone !== undefined}
            <p class="said {tone}">{bubble.message.text}</p>
          {:else}
            {#if written !== ''}
              <p class="written">{written}</p>
            {/if}
            <Markdown text={bubble.message.text} />
          {/if}
        </article>
      {/if}
    {/each}
    {#if note !== null}
      <p class="reason">{note}</p>
    {/if}
    {@render tail()}
    {#if boxed}
      <div class="room" class:brimmed></div>
    {/if}
  </div>
</div>

<style>
  .thread {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .entries {
    display: flex;
    flex-direction: column;
    gap: var(--inset-wide);
    min-width: 0;
  }

  .boxed {
    min-height: 0;
    margin-bottom: -100vh;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .boxed .entries {
    will-change: transform;
  }

  .room {
    flex: none;
    height: calc(100vh - var(--inset-wide));
  }

  .room.brimmed {
    height: 100vh;
  }

  .message {
    min-width: 0;
  }

  .message:focus {
    outline: none;
  }

  .written {
    margin: 0 0 var(--gap);
    color: var(--muted);
    font-size: 13px;
  }

  .reason {
    margin: 0;
    color: var(--muted);
  }

  .said {
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .notice {
    color: var(--muted);
  }

  .failed {
    color: var(--failed);
  }

  .earlier {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 6px;
    margin: 0;
    color: var(--muted);
    font-size: 13px;
    text-align: center;
  }

  .unread {
    margin: 0;
  }
</style>
