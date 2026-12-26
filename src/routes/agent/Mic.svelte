<script lang="ts">
  import Icon from '../../lib/ui/Icon.svelte'
  import type { Voice } from '../../lib/voice.svelte'

  let { voice, free }: { voice: Voice; free: boolean } = $props()

  let finger: number | null = null
  let sends = false

  const at = (event: PointerEvent) => ({ x: event.clientX, y: event.clientY })

  const hold = (event: PointerEvent & { currentTarget: HTMLButtonElement }) => {
    if (event.isPrimary && event.button === 0) {
      sends = voice.handsFree
    }
    if (event.isPrimary && event.button === 0 && !sends) {
      finger = event.pointerId
      event.currentTarget.setPointerCapture(event.pointerId)
      void voice.press(at(event))
    }
  }

  const its = (event: PointerEvent, act: () => void) => {
    if (event.pointerId === finger) {
      act()
    }
  }

  const click = (event: MouseEvent) => {
    if (voice.handsFree && (sends || event.detail === 0)) {
      void voice.finish()
    } else if (event.detail === 0) {
      voice.hint()
    }
  }

  const lift = (event: TouchEvent) => {
    if (!sends) {
      event.preventDefault()
    }
  }

  $effect(() => {
    const held = voice
    const away = () => held.hide()
    document.addEventListener('visibilitychange', away)
    return () => {
      document.removeEventListener('visibilitychange', away)
      held.close()
    }
  })
</script>

<button
  class="mic"
  class:listening={voice.phase === 'listening'}
  class:locked={voice.handsFree}
  type="button"
  aria-label={voice.handsFree ? 'Send' : 'Hold to talk'}
  disabled={!free && voice.phase === 'idle'}
  aria-busy={voice.phase === 'transcribing' ? 'true' : undefined}
  onpointerdown={hold}
  onpointermove={(event) => its(event, () => voice.move(at(event)))}
  onpointerup={(event) => its(event, () => void voice.release())}
  onpointercancel={(event) => its(event, () => voice.drop())}
  onmousedown={(event) => event.preventDefault()}
  oncontextmenu={(event) => event.preventDefault()}
  onclick={click}
  ontouchstart={() => {}}
  ontouchend={lift}
>
  <span class="disc">
    <Icon name={voice.handsFree ? 'arrow-up' : 'mic'} size={voice.handsFree ? 20 : 22} />
  </span>
</button>

<style>
  .mic {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--muted);
    touch-action: none;
  }

  .disc {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    transition:
      transform 120ms ease-out,
      background-color 120ms ease-out;
  }

  .mic:not(:disabled, .listening):active .disc {
    background: var(--hover);
  }

  :global(html.pointing) .mic:not(:disabled, .listening):hover .disc {
    background: var(--hover);
  }

  .mic.listening .disc {
    background: var(--brand);
    color: var(--on-brand);
    transform: scale(1.5);
  }

  .mic.locked .disc {
    transform: none;
  }

  .mic.locked:active .disc {
    background: var(--brand-hover);
  }

  .mic:disabled {
    color: var(--faint);
    opacity: 0.6;
  }

  @media (prefers-reduced-motion: reduce) {
    .disc {
      transition: none;
    }
  }
</style>
