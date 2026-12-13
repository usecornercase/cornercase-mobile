import type { commands, Message_Serialize as Message, Messages_Serialize as Messages, Page } from './bindings'

export type History = typeof commands.messages

export type Conversation = { conversation: string | null; messages: Message[]; moreBefore: boolean }

export const EMPTY: Conversation = { conversation: null, messages: [], moreBefore: false }

export const LAST: Page = { kind: 'last' }

export const followFrom = (shown: Conversation): Page => {
  const last = shown.messages.at(-1)
  return last === undefined ? LAST : { kind: 'after', id: last.id - 1 }
}

const another = (shown: Conversation, page: Pick<Messages, 'conversation'>) =>
  shown.conversation !== null && page.conversation !== null && shown.conversation !== page.conversation

const fresh = (page: Messages, conversation: string | null): Conversation => ({
  conversation,
  messages: page.messages,
  moreBefore: page.more_before,
})

export const applied = (shown: Conversation, page: Messages, asked: Page): Conversation | null => {
  if (asked.kind !== 'after') {
    return fresh(page, page.conversation)
  }
  if (another(shown, page) || page.messages.length === 0) {
    return null
  }
  const conversation = page.conversation ?? shown.conversation
  if (page.messages[0].id !== asked.id + 1) {
    return fresh(page, conversation)
  }
  const before = shown.messages.filter((message) => message.id <= asked.id)
  return { conversation, messages: [...before, ...page.messages], moreBefore: shown.moreBefore }
}

export const withEarlier = (shown: Conversation, page: Messages, before: number): Conversation => {
  if (another(shown, page) || shown.messages[0]?.id !== before) {
    return shown
  }
  const earlier = page.messages.filter((message) => message.id < before)
  return { ...shown, messages: [...earlier, ...shown.messages], moreBefore: page.more_before }
}

export const arrived = (before: Conversation, after: Conversation): Message[] => {
  if (another(before, after)) {
    return after.messages
  }
  const last = before.messages.at(-1)?.id ?? 0
  return after.messages.filter((message) => message.id > last)
}

export const said = (message: Message) => message.role === 'user'

export const continued = (before: Conversation, after: Conversation) => {
  const last = before.messages.at(-1)
  return last !== undefined && !another(before, after) && after.messages.some((message) => message.id === last.id)
}
