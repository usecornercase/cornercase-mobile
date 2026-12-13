<script lang="ts">
  import * as barcode from '@tauri-apps/plugin-barcode-scanner'
  import { onMount } from 'svelte'
  import { AddMachine } from '../lib/addMachine.svelte'
  import { commands, events } from '../lib/bindings'
  import { codeLine, givenName, placeholderName, reachText } from '../lib/machineForm'
  import { pageClasses, Scanner } from '../lib/scanner.svelte'
  import Answered from '../lib/ui/Answered.svelte'
  import Button from '../lib/ui/Button.svelte'
  import Field from '../lib/ui/Field.svelte'
  import SameOffer from '../lib/ui/SameOffer.svelte'
  import ScanOverlay from '../lib/ui/ScanOverlay.svelte'
  import Unreachable from '../lib/ui/Unreachable.svelte'
  import UrlField from '../lib/ui/UrlField.svelte'

  let {
    taken = [],
    heading,
    scanned,
    scanner = new Scanner(barcode, pageClasses),
    onadded,
    onrouted,
    oncancel,
  }: {
    taken?: readonly string[]
    heading?: string
    scanned?: string
    scanner?: Scanner
    onadded: (machine: number) => void
    onrouted: (machine: number) => void
    oncancel: () => void
  } = $props()

  const form = new AddMachine(
    commands,
    (machine) => onadded(machine),
    (machine) => onrouted(machine),
    (toast) => void events.toast.emit(toast),
  )

  const fill = (url: string) => void form.fill(url, taken)

  onMount(() => {
    if (scanned !== undefined) {
      fill(scanned)
    }
    return () => {
      void scanner.stop()
      void form.close()
    }
  })

  const submit = (event: SubmitEvent) => {
    event.preventDefault()
    void form.submit(taken)
  }

  const label = $derived(form.checking ? 'Checking…' : form.busy ? 'Adding…' : 'Add')
  const note = $derived(givenName(form.url, taken) ? 'The name cornercase gave it. Change it if you like.' : 'Change it if you like.')

  const id = $props.id()

  let panelled = false

  $effect(() => {
    if (form.unreachable) {
      panelled = true
    }
  })

  const focusBack = (node: HTMLElement) => {
    if (panelled) {
      node.focus()
    }
  }
</script>

{#if form.unreachable}
  <Unreachable
    name={form.called}
    busy={form.busy}
    onretry={() => void form.retry(taken)}
    onrescan={() => void scanner.scanTo(fill)}
    onpaste={() => form.restart()}
  >
    <ScanOverlay {scanner} />
  </Unreachable>
{:else}
  {#if heading !== undefined}
    <h2 class="heading">{heading}</h2>
  {/if}
  <form class="form" tabindex="-1" onsubmit={submit} {@attach focusBack}>
    {#if form.answered !== null}
      <Answered name={form.answered.name} line={reachText(form.answered.reach)} />
      <Field label="Machine code" value={codeLine(form.url)} readonly />
    {:else}
      <UrlField bind:value={form.url} error={form.urlError} disabled={form.held} {scanner} onscanned={fill} />
    {/if}
    <Field
      label="Name"
      bind:value={form.name}
      error={form.nameError}
      placeholder={placeholderName(form.url, taken)}
      disabled={form.held}
      noteId={form.answered === null ? null : `${id}-note`}
    />
    {#if form.answered !== null}
      <p class="note" id="{id}-note">{note}</p>
    {/if}
    {#if form.formError !== null}
      <p class="problem" role="alert">{form.formError}</p>
    {/if}
    {#if form.offer === null}
      <div class="buttons">
        <Button tone="plain" resting={form.busy} onclick={oncancel}>Cancel</Button>
        <Button type="submit" busy={form.busy}>{label}</Button>
      </div>
    {:else}
      <SameOffer
        offer={form.offer}
        busy={form.busy}
        onroute={() => void form.addRoute()}
        onnew={() => void form.addNew()}
        onback={() => form.back()}
      />
    {/if}
  </form>
{/if}

<style>
  .heading {
    margin: 0;
    padding: var(--inset-card) var(--inset-card) var(--gap);
    color: var(--text);
    font-size: 17px;
    font-weight: 600;
  }

  .form {
    display: flex;
    flex-direction: column;
    gap: var(--gap);
    padding: 0 var(--inset-card) var(--inset-card);
  }

  .form:focus {
    outline: none;
  }

  .note {
    margin: -2px 0 0;
    color: var(--muted);
    font-size: 13px;
  }

  .problem {
    margin: 0;
    color: var(--failed);
    font-size: 13px;
  }

  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: var(--gap);
    padding-top: var(--gap);
  }
</style>
