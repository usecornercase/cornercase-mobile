<script lang="ts">
  import Icon from '../../lib/ui/Icon.svelte'
  import type { Voice } from '../../lib/voice.svelte'

  let { voice, free }: { voice: Voice; free: boolean } = $props()

  let finger: number | null = null

  const hold = (event: PointerEvent & { currentTarget: HTMLButtonElement }) => {
    if (event.isPrimary && event.button === 0) {
      finger = event.pointerId
      event.currentTarget.setPointerCapture(event.pointerId)
      void voice.press(event.clientX)
    }
  }

  const its = (event: PointerEvent, act: () => void) => {
    if (event.pointerId === finger) {
      act()
    }
  }

  const click = (event: MouseEvent) => {
    if (event.detail === 0) {
      voice.hint()
    }
  }

  $effect(() => {
    const held = voice
    const away = () => held.drop()
    document.addEventListener('visibilitychange', away)
    return () => {
      document.removeEventListener('visibilitychange', away)
      away()
    }
  })
</script>

<button
  class="mic"
  class:listening={voice.phase === 'listening'}
  type="button"
  aria-label="Hold to talk"
  disabled={!free && voice.phase === 'idle'}
  aria-busy={voice.phase === 'transcribing' ? 'true' : undefined}
  onpointerdown={hold}
  onpointermove={(event) => its(event, () => voice.move(event.clientX))}
  onpointerup={(event) => its(event, () => void voice.release())}
  onpointercancel={(event) => its(event, () => voice.drop())}
  onmousedown={(event) => event.preventDefault()}
  oncontextmenu={(event) => event.preventDefault()}
  onclick={click}
  ontouchstart={() => {}}
  ontouchend={(event) => event.preventDefault()}
>
  <span class="disc"><Icon name="mic" size={22} /></span>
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
