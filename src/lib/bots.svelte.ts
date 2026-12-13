import type {
  BotHeard_Serialize as BotHeard,
  BotsChanged_Serialize as BotsChanged,
  Bot_Serialize as Bot,
  commands,
} from './bindings'
import { BotChat, type BotChatCalls } from './botChat.svelte'
import { unreadBots } from './bots'

export type BotsCalls = Pick<typeof commands, 'bots'> & BotChatCalls

export class BotsState {
  readonly machine: number
  bots = $state.raw<Bot[] | null>(null)
  #calls: BotsCalls
  #seen = false
  #chat: BotChat | null = null

  constructor(machine: number, calls: BotsCalls) {
    this.machine = machine
    this.#calls = calls
  }

  get unread() {
    return unreadBots(this.bots)
  }

  find(id: string) {
    return this.bots?.find((bot) => bot.id === id) ?? null
  }

  async load() {
    let listed: Bot[] | null
    try {
      listed = await this.#calls.bots(this.machine)
    } catch {
      return
    }
    if (!this.#seen) {
      this.bots = listed
    }
  }

  see(event: BotsChanged) {
    if (event.machine !== this.machine) {
      return
    }
    this.#seen = true
    this.bots = event.bots
  }

  hear(event: BotHeard) {
    if (event.machine !== this.machine) {
      return
    }
    const state = event.state
    if (state !== null && this.bots !== null) {
      this.bots = this.bots.map((bot) => (bot.id === event.bot ? { ...bot, state } : bot))
    }
    this.#chat?.hear(event)
  }

  chat(id: string) {
    if (this.#chat?.bot !== id) {
      this.#chat = new BotChat(this.machine, id, this.#calls)
    }
    return this.#chat
  }

  reopened(machine: number) {
    if (machine === this.machine) {
      this.#chat?.reopened()
    }
  }
}
