<script lang="ts">
  import type { Snippet } from 'svelte'
  import Button from './Button.svelte'
  import Emblem from './Emblem.svelte'
  import Icon from './Icon.svelte'
  import type { IconName } from './icons/shapes'

  let {
    name,
    busy,
    onretry,
    onrescan,
    onpaste,
    children,
  }: {
    name: string
    busy: boolean
    onretry: () => void
    onrescan: () => void
    onpaste: () => void
    children?: Snippet
  } = $props()

  const CHECKS: { icon: IconName; title: string; detail: string }[] = [
    { icon: 'wifi', title: 'Same Wi-Fi as the computer?', detail: 'Away from it, both need Tailscale on.' },
    { icon: 'monitor', title: 'Is cornercase open on it?', detail: 'With Phone app still on in Settings › Remote.' },
    {
      icon: 'shield',
      title: 'A firewall in the way?',
      detail: "The computer must accept connections on cornercase's port.",
    },
  ]

  const LINE = 'The code is fine, but the phone could not reach the computer at any of its addresses.'

  const focused = (node: HTMLElement) => node.focus()
</script>

<div class="unreachable" role="alert" tabindex="-1" {@attach focused}>
  <Emblem icon="wifi-off" tone="waiting" title="{name} did not answer" lines={[LINE]} snug />
  <div class="body">
    <ul class="checks">
      {#each CHECKS as check (check.title)}
        <li class="check">
          <span class="icon"><Icon name={check.icon} size={20} /></span>
          <div class="words">
            <p class="title">{check.title}</p>
            <p class="detail">{check.detail}</p>
          </div>
        </li>
      {/each}
    </ul>
    <div class="actions">
      <Button {busy} onclick={onretry}>Try again</Button>
      <Button tone="link" resting={busy} onclick={onrescan}>Scan another code</Button>
      {@render children?.()}
      <Button tone="link" resting={busy} onclick={onpaste}>Paste the code instead</Button>
    </div>
  </div>
</div>

<style>
  .unreachable:focus {
    outline: none;
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--inset-wide);
    padding: 0 var(--inset-card) var(--inset-card);
  }

  .checks {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .check {
    display: flex;
    align-items: flex-start;
    gap: var(--inset);
    padding: 14px 0;
    border-top: 1px solid var(--border);
  }

  .icon {
    display: flex;
    flex: none;
    color: var(--accent);
  }

  .words {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .title {
    margin: 0;
    color: var(--text);
    font-size: 16px;
    font-weight: 600;
  }

  .detail {
    margin: 0;
    color: var(--muted);
    font-size: 14px;
  }

  .actions {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--gap);
  }
</style>
