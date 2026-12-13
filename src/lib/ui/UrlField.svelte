<script lang="ts">
  import * as barcode from '@tauri-apps/plugin-barcode-scanner'
  import { pageClasses, Scanner } from '../scanner.svelte'
  import Button from './Button.svelte'
  import Field from './Field.svelte'
  import Icon from './Icon.svelte'
  import ScanOverlay from './ScanOverlay.svelte'

  let {
    value = $bindable(''),
    error = null,
    disabled = false,
    onscanned,
    scanner = new Scanner(barcode, pageClasses),
  }: {
    value?: string
    error?: string | null
    disabled?: boolean
    onscanned: (url: string) => void
    scanner?: Scanner
  } = $props()

  $effect(() => () => void scanner.stop())
</script>

<div class="url">
  <Button tone="plain" resting={disabled} onclick={() => void scanner.scanTo(onscanned)}>
    <Icon name="scan-qr-code" size={18} />
    Scan QR code
  </Button>
  <ScanOverlay {scanner} />
  <Field label="Machine code" url bind:value {error} {disabled} />
</div>

<style>
  .url {
    display: flex;
    flex-direction: column;
    gap: var(--gap);
  }
</style>
