<script lang="ts">
  import * as barcode from '@tauri-apps/plugin-barcode-scanner'
  import * as opener from '@tauri-apps/plugin-opener'
  import { follow } from '../lib/links'
  import { pageClasses, Scanner } from '../lib/scanner.svelte'
  import Button from '../lib/ui/Button.svelte'
  import DemoOffer from '../lib/ui/DemoOffer.svelte'
  import Glass from '../lib/ui/Glass.svelte'
  import Icon from '../lib/ui/Icon.svelte'
  import Mark from '../lib/ui/Mark.svelte'
  import ScanOverlay from '../lib/ui/ScanOverlay.svelte'
  import Steps from '../lib/ui/Steps.svelte'
  import Wordmark from '../lib/ui/Wordmark.svelte'
  import { fadeOut, riseIn } from '../lib/ui/motion'
  import MachineForm from './MachineForm.svelte'

  let { onadded, ondemo }: { onadded: (machine: number) => void; ondemo: () => void } = $props()

  const scanner = new Scanner(barcode, pageClasses)

  let open = $state<{ scanned?: string } | null>(null)

  const OLDEST = '0.14.13'
  const SITE = 'https://usecornercase.dev'

  const STEPS = [
    { title: 'Open cornercase on your computer', detail: `Linux or macOS, version ${OLDEST} or later` },
    { title: 'Settings › Remote › Phone app', detail: 'Turn it on and it shows a code' },
    { title: 'Scan that code', detail: 'With the phone on the same Wi-Fi, or on Tailscale' },
  ]
</script>

<section class="screen">
  <header class="brand">
    {#if open === null}
      <Mark unit={5} />
      <h1 class="name"><Wordmark size={22} /></h1>
      <p class="tagline">Follow, answer and start your agents from your phone.</p>
    {:else}
      <Mark unit={3} />
      <h1 class="spoken"><Wordmark size={22} /></h1>
    {/if}
  </header>
  <div class="card" in:riseIn out:fadeOut>
    <Glass>
      {#if open === null}
        <div class="pair">
          <h2 class="heading">Pair your computer</h2>
          <Steps steps={STEPS} />
          <div class="actions">
            <Button onclick={() => void scanner.scanTo((url) => (open = { scanned: url }))}>
              <Icon name="scan-qr-code" size={18} />
              Scan the code
            </Button>
            <ScanOverlay {scanner} />
            <p class="paste"><Button tone="link" onclick={() => (open = {})}>Paste the code instead</Button></p>
          </div>
        </div>
      {:else}
        <MachineForm
          heading="Add machine"
          scanned={open.scanned}
          {scanner}
          {onadded}
          onrouted={onadded}
          oncancel={() => (open = null)}
        />
      {/if}
    </Glass>
    {#if open === null}
      <DemoOffer {ondemo} />
    {/if}
  </div>
  {#if open === null}
    <p class="foot">
      New to cornercase?
      <Button tone="link" onclick={() => void follow(opener, SITE)}>usecornercase.dev</Button>
    </p>
  {/if}
</section>

<style>
  .screen {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 32px;
    min-height: calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom));
    padding: 40px var(--inset-wide);
  }

  .brand {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--inset);
  }

  .name {
    margin: 0;
    font-size: inherit;
  }

  .tagline {
    max-width: 330px;
    margin: 0;
    color: var(--soft);
    font-size: 16px;
    text-align: center;
    text-wrap: pretty;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: var(--inset);
    width: 100%;
    max-width: 520px;
  }

  .pair {
    display: flex;
    flex-direction: column;
    gap: var(--inset-wide);
    padding: var(--inset-card);
  }

  .heading {
    margin: 0;
    color: var(--text);
    font-size: 17px;
    font-weight: 600;
  }

  .actions {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--gap);
    padding-top: var(--gap);
  }

  .paste {
    display: flex;
    justify-content: center;
    margin: 0;
    font-size: 16px;
  }

  .foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    margin: auto 0 0;
    color: var(--muted);
    font-size: 14px;
  }
</style>
