<script lang="ts">
  import type { Toast } from '../../lib/bindings'
  import type { BotsState } from '../../lib/bots.svelte'
  import type { Route } from '../../lib/router.svelte'
  import Bot from './Bot.svelte'
  import Bots from './Bots.svelte'

  let {
    route,
    bots,
    connected,
    backTo,
    below = 0,
    topmost = false,
    onback,
    onopen,
    onfailed,
    ontoast,
  }: {
    route: Extract<Route, { name: 'bots' | 'bot' }>
    bots: BotsState
    connected: boolean
    backTo: string | null
    below?: number
    topmost?: boolean
    onback: () => void
    onopen: (bot: string) => void
    onfailed: (reason: string) => void
    ontoast: (toast: Toast) => void
  } = $props()
</script>

{#if route.name === 'bot'}
  <Bot
    bot={bots.find(route.bot)}
    listed={bots.bots !== null}
    chat={bots.chat(route.bot)}
    {connected}
    {backTo}
    {below}
    {topmost}
    {onback}
    {onfailed}
    {ontoast}
  />
{:else}
  <Bots {bots} {connected} {below} {onopen} />
{/if}
