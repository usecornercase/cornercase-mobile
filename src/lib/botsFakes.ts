import type {
  BotHeard_Serialize as BotHeard,
  BotLine_Serialize as BotLine,
  Bot_Serialize as Bot,
} from './bindings'
import { BotChat, type BotChatCalls } from './botChat.svelte'
import type { BotsCalls } from './bots.svelte'
import { answer } from './usageFakes'

export { answer, never, refusal } from './usageFakes'

export const later = <T>() => {
  let settle: (value: T) => void = () => {}
  const promise = new Promise<T>((resolve) => (settle = resolve))
  return { promise, settle }
}

export const NOW = new Date(2026, 11, 13, 12, 0).getTime()

export const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime() / 1000

export const bot = (id: string, more: Partial<Bot> = {}): Bot => ({
  id,
  name: id[0].toUpperCase() + id.slice(1),
  state: 'idle',
  unread: 0,
  last: { kind: 'bot', text: `${id} answered`, at: at(13, 9) },
  ...more,
})

export const line = (id: number, kind: string, text = `line ${id}`, when = at(13, 9, id)): BotLine => ({
  id,
  at: when,
  kind,
  text,
})

export const heard = (more: Partial<BotHeard> = {}): BotHeard => ({
  machine: 1,
  bot: 'reviewer',
  line: null,
  state: null,
  ...more,
})

export const LIST: Bot[] = [
  bot('reviewer', { state: 'thinking', unread: 1, last: { kind: 'bot', text: 'Left three comments on #41', at: at(13, 11, 55) } }),
  bot('standup', { last: { kind: 'bot', text: 'Yesterday: 4 PRs merged', at: at(13, 9) } }),
  bot('librarian', { last: { kind: 'you', text: 'Cache the forecast?', at: at(10, 16) } }),
]

export const history = (lines: BotLine[]) => answer({ lines })

export const CHAT_CALLS: BotChatCalls = {
  botHistory: () => history([line(1, 'you'), line(2, 'bot')]),
  botSay: (_, text) => answer(line(3, 'you', text)),
  botStop: () => answer(null),
  botSeen: () => answer(null),
}

export const CALLS: BotsCalls = { bots: () => Promise.resolve(LIST), ...CHAT_CALLS }

export const chatOf = (calls: Partial<BotChatCalls> = {}, reachable = true) => {
  const chat = new BotChat(1, 'reviewer', { ...CHAT_CALLS, ...calls })
  chat.see(reachable)
  return chat
}
