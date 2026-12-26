<script lang="ts">
  import * as haptics from '@tauri-apps/plugin-haptics'
  import { tick, type Snippet } from 'svelte'
  import { commands, events, type Toast } from '../../lib/bindings'
  import { timers } from '../../lib/chat.svelte'
  import { measured, stacks } from '../../lib/composerRows'
  import Icon from '../../lib/ui/Icon.svelte'
  import Spinner from '../../lib/ui/Spinner.svelte'
  import { offer, Voice, type Listener } from '../../lib/voice.svelte'
  import LockHint from './LockHint.svelte'
  import Mic from './Mic.svelte'
  import VoiceLine from './VoiceLine.svelte'

  let {
    below = 0,
    seen = null,
    drop = 0,
    typing = false,
    foot = $bindable(null),
    text,
    images = false,
    canSend,
    sending,
    onsend,
    listener,
    ontoast,
    brim,
    above,
    lead,
    children,
  }: {
    below?: number
    seen?: number | null
    drop?: number
    typing?: boolean
    foot?: HTMLElement | null
    text: string
    images?: boolean
    canSend: boolean
    sending: boolean
    onsend: () => void
    listener: Listener
    ontoast: (toast: Toast) => void
    brim?: Snippet
    above?: Snippet
    lead?: Snippet
    children: Snippet
  } = $props()

  const resting = $derived(!canSend && !sending)
  const sendable = $derived(!offer.on || images || text.trim() !== '')

  let capsuleWidth = $state(0)
  let leadWidth = $state(0)
  let tailWidth = $state(0)
  let textWidth = $state(0)

  const reached = (capsule: HTMLElement) =>
    capsule.addEventListener('mousedown', (event) => {
      if ((event.target as Element).closest('button, textarea') === null) {
        event.preventDefault()
        capsule.querySelector('textarea')?.focus()
      }
    })

  const stacked = $derived(stacks(text, textWidth, capsuleWidth - leadWidth - tailWidth, seen))

  const send = async () => {
    onsend()
    await tick()
    if (typing) {
      foot?.querySelector('textarea')?.blur()
    }
  }

  const voice = new Voice(
    commands,
    haptics,
    timers,
    () => listener,
    (toast) => ontoast(toast),
  )

  let tail = $state<HTMLElement | null>(null)

  const closed = $derived(voice.phase === 'transcribing' || voice.handsFree)
  const mic = $derived(voice.phase === 'listening' && !voice.locked ? tail?.getBoundingClientRect() : undefined)

  $effect(() => void offer.ask(commands))

  $effect(() => {
    void listener
    return () => voice.close()
  })

  $effect(() => {
    const listening = events.voiceEnded.listen(() => void voice.ended())
    return () => void listening.then((stop) => stop())
  })

  $effect(() => {
    if (closed) {
      foot?.querySelector('textarea')?.blur()
    }
  })
</script>

<div
  class="composer"
  class:keyboard={seen !== null}
  class:leaving={drop > 0}
  class:brimmed={brim !== undefined}
  style:--below="{below}px"
  style:--seen={seen === null ? undefined : `${seen}px`}
  style:transform={drop > 0 ? `translateY(${drop}px)` : undefined}
  bind:this={foot}
>
  {#if brim !== undefined}
    <div class="brim">{@render brim()}</div>
  {/if}
  {@render above?.()}
  <div class="capsule" class:stacked bind:clientWidth={capsuleWidth} {@attach (capsule) => void reached(capsule)}>
    <div class="lead" inert={voice.showing} bind:offsetWidth={leadWidth}>
      {@render lead?.()}
    </div>
    <div class="field" class:alone={lead === undefined} inert={closed}>
      {@render children()}
    </div>
    {#if voice.showing}
      <VoiceLine {voice} room={tailWidth} />
    {/if}
    <div
      class="tail"
      class:talking={voice.showing}
      class:locked={voice.handsFree}
      bind:offsetWidth={tailWidth}
      bind:this={tail}
    >
      {#if offer.on}
        <Mic {voice} free={listener.canSay} />
      {/if}
      {#if sendable}
        <button
          class="send"
          class:lit={canSend}
          type="button"
          aria-label="Send"
          disabled={!canSend}
          aria-disabled={resting ? 'true' : undefined}
          aria-busy={sending ? 'true' : undefined}
          onmousedown={(event) => event.preventDefault()}
          onclick={() => void send()}
          ontouchstart={() => {}}
        >
          <span class="disc">
            {#if sending}
              <Spinner />
            {:else}
              <Icon name="arrow-up" size={20} />
            {/if}
          </span>
        </button>
      {/if}
    </div>
    <div class="ruler" aria-hidden="true">
      <span class:alone={lead === undefined} bind:offsetWidth={textWidth}>{measured(text)}</span>
    </div>
  </div>
</div>

{#if mic !== undefined}
  <LockHint x={mic.left} y={mic.top} risen={voice.risen} />
{/if}

<style>
  .composer {
    position: sticky;
    bottom: 0;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--gap);
    max-height: calc(var(--seen, 100dvh) - env(safe-area-inset-top) - var(--below) - var(--over-composer));
    overflow-y: auto;
    overscroll-behavior: contain;
    margin: 0 calc(-1 * var(--gutter)) calc(-1 * var(--inset-wide) - env(safe-area-inset-bottom));
    padding: var(--gap) var(--gutter) calc(var(--inset-wide) + env(safe-area-inset-bottom));
    background: var(--glass);
    --over-composer: 132px;
  }

  .brimmed {
    margin-top: calc(-1 * var(--inset-wide));
    padding-top: 0;
    --over-composer: calc(132px - var(--inset-wide));
  }

  .brim {
    display: flex;
    flex: none;
    height: calc(var(--inset-wide) + var(--gap));
    margin-bottom: calc(-1 * var(--gap));
  }

  .keyboard {
    margin-bottom: calc(-1 * var(--inset-wide));
    padding-bottom: var(--inset-wide);
    will-change: transform;
  }

  .leaving :global(textarea) {
    caret-color: transparent;
  }

  .capsule {
    position: relative;
    display: grid;
    flex: 0 1 auto;
    min-height: 44px;
    grid-template: 'lead field tail' minmax(0, 1fr) / auto minmax(0, 1fr) auto;
    align-items: end;
    border: 1px solid var(--edge);
    border-radius: var(--radius-sheet);
    background: var(--field);
  }

  .capsule:focus-within {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 32%, transparent);
  }

  .stacked {
    min-height: 88px;
    grid-template:
      'field field field' minmax(0, 1fr)
      'lead . tail' auto / auto minmax(0, 1fr) auto;
  }

  .lead {
    display: flex;
    grid-area: lead;
  }

  .field {
    display: grid;
    grid-area: field;
    grid-template-rows: minmax(0, 1fr);
    align-self: stretch;
    min-width: 0;
    min-height: 0;
  }

  .tail {
    display: flex;
    grid-area: tail;
  }

  .alone {
    padding-left: var(--inset);
  }

  .stacked .field {
    padding: 0 var(--inset);
  }

  .ruler {
    position: absolute;
    inset: 0;
    overflow: hidden;
    visibility: hidden;
    pointer-events: none;
  }

  .ruler span {
    display: inline-block;
    padding: 0 4px;
    font-size: 16px;
    white-space: pre;
  }

  .ruler .alone {
    padding-left: calc(var(--inset) + 4px);
  }

  .talking .send {
    visibility: hidden;
  }

  .locked .send {
    display: none;
  }

  .send {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    background: none;
  }

  .disc {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: var(--hover);
    color: var(--faint);
  }

  .lit .disc {
    background: var(--brand);
    color: var(--on-brand);
  }

  .lit:active .disc {
    background: var(--brand-hover);
  }

  :global(html.pointing) .lit:hover:not(:active) .disc {
    filter: brightness(1.1);
  }
</style>
