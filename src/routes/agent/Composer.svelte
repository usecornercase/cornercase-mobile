<script lang="ts">
  import type { Toast } from '../../lib/bindings'
  import type { Chat } from '../../lib/chat.svelte'
  import type { ContextLine as Line } from '../../lib/contextUse'
  import { onImagePaste } from '../../lib/imagePaste'
  import { sendOnKey } from '../../lib/keys'
  import Button from '../../lib/ui/Button.svelte'
  import Icon from '../../lib/ui/Icon.svelte'
  import Spinner from '../../lib/ui/Spinner.svelte'
  import TextArea from '../../lib/ui/TextArea.svelte'
  import { newName } from '../../lib/unseen'
  import ComposerShell from './ComposerShell.svelte'
  import ContextLine from './ContextLine.svelte'
  import KeyRow from './KeyRow.svelte'
  import Question from './Question.svelte'
  import Thumbnails from './Thumbnails.svelte'

  let {
    chat,
    agent,
    below = 0,
    seen = null,
    drop = 0,
    typing = false,
    foot = $bindable(null),
    line,
    oncontext,
    onfailed,
    ontoast,
    onnews,
  }: {
    chat: Chat
    agent: string
    below?: number
    seen?: number | null
    drop?: number
    typing?: boolean
    foot?: HTMLElement | null
    line: Line | null
    oncontext: (from: HTMLElement) => void
    onfailed: (reason: string) => void
    ontoast: (toast: Toast) => void
    onnews: () => void
  } = $props()

  const attaching = $derived(chat.attachments.attaching)

  const attach = async () => {
    const failed = await chat.attach()
    if (failed !== null) {
      onfailed(failed)
    }
  }

  const pasteImage = async () => {
    const failed = await chat.attachPasted()
    if (failed !== null) {
      onfailed(failed)
    }
  }

  $effect(() => onImagePaste(globalThis, () => void pasteImage()))

  $effect(() => {
    const { attachments } = chat
    return () => void attachments.accept(false)
  })

  const remove = async (id: number) => {
    const told = await chat.remove(id)
    if (told !== null) {
      ontoast(told)
    }
  }

  const choose = async (number: number) => {
    const failed = await chat.pressOption(number)
    if (failed !== null) {
      onfailed(failed)
    }
  }

  const openTab = async (index: number) => {
    const failed = await chat.openTab(index)
    if (failed !== null) {
      onfailed(failed)
    }
  }
</script>

{#snippet brim()}
  {#if line !== null}
    <ContextLine {line} onopen={oncontext} />
  {/if}
{/snippet}

<ComposerShell
  bind:foot
  {below}
  {seen}
  {drop}
  {typing}
  brim={line === null ? undefined : brim}
  text={chat.draft}
  images={chat.attachments.chips.length > 0}
  canSay={chat.canSay}
  canSend={chat.canSend}
  sending={chat.sending}
  onsend={() => void chat.send()}
  onsay={(text) => void chat.say(text)}
  {ontoast}
>
  {#snippet above()}
    {#if chat.unseen !== null}
      <div class="news">
        <Button
          tone="plain"
          label={newName(chat.unseen.count)}
          onmousedown={(event) => event.preventDefault()}
          onclick={onnews}
        >
          <Icon name="arrow-down" size={16} />+{chat.unseen.count} new
        </Button>
      </div>
    {/if}
    {#if chat.question !== null}
      <Question
        question={chat.question}
        {agent}
        onoption={(number) => void choose(number)}
        ontab={(index) => void openTab(index)}
      />
    {:else if chat.asking}
      <p class="note">{agent} is asking you something on its screen; answer with the keys.</p>
    {/if}
    {#if chat.keysOpen}
      <KeyRow {chat} {onfailed} />
    {/if}
    {#if chat.attachments.chips.length > 0}
      <Thumbnails
        chips={chat.attachments.chips}
        takingBack={chat.attachments.takingBack}
        onremove={(id) => void remove(id)}
      />
    {/if}
  {/snippet}
  {#snippet lead()}
    <button
      class="icon"
      type="button"
      aria-label="Attach image"
      disabled={attaching || chat.attachments.full}
      aria-busy={attaching ? 'true' : undefined}
      onclick={attach}
      ontouchstart={() => {}}
    >
      {#if attaching}
        <Spinner />
      {:else}
        <Icon name="image-plus" size={22} />
      {/if}
    </button>
    <button
      class="icon"
      type="button"
      aria-label="Keys"
      aria-expanded={chat.keysOpen}
      onmousedown={(event) => event.preventDefault()}
      onclick={() => chat.toggleKeys()}
      ontouchstart={() => {}}
    >
      <Icon name="keyboard" size={22} />
    </button>
  {/snippet}
  <TextArea
    bare
    label="Answer"
    placeholder="Answer {agent}"
    bind:value={chat.draft}
    onkeydown={(event) => sendOnKey(event, chat)}
    onfocus={() => void chat.attachments.accept(true)}
    onblur={() => void chat.attachments.accept(false)}
  />
</ComposerShell>

<style>
  .news {
    display: flex;
    flex: none;
    justify-content: center;
  }

  .note {
    margin: 0;
    color: var(--muted);
  }

  .icon {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-sheet);
    background: none;
    color: var(--muted);
  }

  .icon:not(:disabled):active {
    background: var(--hover);
  }

  :global(html.pointing) .icon:not(:disabled):hover {
    background: var(--hover);
  }

  .icon:disabled {
    color: var(--faint);
    opacity: 0.6;
  }
</style>
