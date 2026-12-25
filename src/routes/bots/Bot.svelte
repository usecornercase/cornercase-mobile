<script lang="ts">
  import { untrack } from 'svelte'
  import type { Bot_Serialize as Bot, Toast } from '../../lib/bindings'
  import type { BotChat } from '../../lib/botChat.svelte'
  import { thinking } from '../../lib/bots'
  import { whileShown } from '../../lib/chat.svelte'
  import { sendNews } from '../../lib/thread'
  import Button from '../../lib/ui/Button.svelte'
  import Face from '../../lib/ui/Face.svelte'
  import NavBar from '../../lib/ui/NavBar.svelte'
  import StatusDot from '../../lib/ui/StatusDot.svelte'
  import ChatPane from '../agent/ChatPane.svelte'
  import Thread from '../agent/Thread.svelte'
  import BotComposer from './BotComposer.svelte'

  const TICK_MS = 15_000

  let {
    bot,
    listed,
    chat,
    connected,
    backTo,
    below = 0,
    topmost = false,
    rooted = false,
    onback,
    onfailed,
    ontoast,
  }: {
    bot: Bot | null
    listed: boolean
    chat: BotChat
    connected: boolean
    backTo: string | null
    below?: number
    topmost?: boolean
    rooted?: boolean
    onback: () => void
    onfailed: (reason: string) => void
    ontoast: (toast: Toast) => void
  } = $props()

  const gone = $derived(listed && bot === null)
  const name = $derived(bot?.name ?? chat.bot)
  const working = $derived(bot !== null && thinking(bot))

  let now = $state(Date.now())
  let shown = $state(false)
  let foot = $state<HTMLElement | null>(null)

  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), TICK_MS)
    return () => clearInterval(timer)
  })

  $effect(() => {
    const followed = chat
    return untrack(() =>
      whileShown(document, () => {
        shown = true
        const stop = followed.follow()
        return () => {
          shown = false
          stop()
        }
      }),
    )
  })

  $effect(() => {
    if (shown && bot !== null) {
      void chat.markSeen(bot.unread)
    }
  })

  $effect(() => chat.see(connected && bot !== null))

  const stop = async () => {
    const failed = await chat.stop()
    if (failed !== null) {
      onfailed(failed)
    }
  }
</script>

<ChatPane {below} {topmost}>
  {#snippet children(seen, drop, typing)}
    <NavBar {backTo} {onback} {below} {topmost} {rooted} measure="column" />
    <header class="head">
      <Face id={chat.bot} size={32} {working} />
      <h1 class="title">{name}</h1>
    </header>
    {#if gone}
      <p class="gone">This bot is no longer on the machine.</p>
    {:else}
      {#if chat.cut}
        <p class="cut">Earlier messages are on the machine.</p>
      {/if}
      <Thread {chat} {now} boxed={seen !== null} {drop} bar={null} {foot}>
        {#snippet tail()}
          <div class="line" class:spoken={!working}>
            {#if working}
              <StatusDot status="working" />
            {/if}
            <p class="said" aria-live="polite">
              <span class="spoken">{sendNews(chat.outgoing)}</span>
              {#if working}
                <span>Thinking…</span>
              {/if}
            </p>
            {#if working}
              <Button tone="plain" onclick={() => void stop()}>Stop</Button>
            {/if}
          </div>
        {/snippet}
      </Thread>
      <BotComposer bind:foot {chat} {name} {below} {seen} {drop} {typing} {ontoast} />
    {/if}
  {/snippet}
</ChatPane>

<style>
  .head {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .title {
    flex: 1;
    min-width: 0;
    margin: 0;
    overflow: hidden;
    color: var(--text);
    font-size: 20px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .gone,
  .cut {
    margin: 0;
    color: var(--muted);
  }

  .cut {
    font-size: 13px;
    text-align: center;
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    min-width: 0;
    color: var(--soft);
    font-size: 15px;
  }

  .said {
    min-width: 0;
    margin: 0;
  }
</style>
