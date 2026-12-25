<script lang="ts">
  import type { Toast } from '../../lib/bindings'
  import type { BotChat } from '../../lib/botChat.svelte'
  import { sendOnKey } from '../../lib/keys'
  import TextArea from '../../lib/ui/TextArea.svelte'
  import ComposerShell from '../agent/ComposerShell.svelte'

  let {
    chat,
    name,
    below = 0,
    seen = null,
    drop = 0,
    typing = false,
    foot = $bindable(null),
    ontoast,
  }: {
    chat: BotChat
    name: string
    below?: number
    seen?: number | null
    drop?: number
    typing?: boolean
    foot?: HTMLElement | null
    ontoast: (toast: Toast) => void
  } = $props()
</script>

<ComposerShell
  bind:foot
  {below}
  {seen}
  {drop}
  {typing}
  text={chat.draft}
  canSay={chat.canSay}
  canSend={chat.canSend}
  sending={chat.sending}
  onsend={() => void chat.send()}
  onsay={(text) => void chat.say(text)}
  {ontoast}
>
  <TextArea
    bare
    label="Message"
    placeholder="Message {name}"
    bind:value={chat.draft}
    onkeydown={(event) => sendOnKey(event, chat)}
  />
</ComposerShell>
