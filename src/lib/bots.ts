import type {
  BotLast_Serialize as BotLast,
  BotLine_Serialize as BotLine,
  Bot_Serialize as Bot,
} from './bindings'
import { span } from './board'
import { daysFrom, stamp } from './scheduled'
import type { Entry } from './thread'

export const THINKING = 'Thinking…'
export const NOTHING = 'No messages yet'

const PREVIEW_MAX = 120
const LEADS = ['> ', '- ', '* ', '+ ', '[ ] ', '[x] ']
const MARKS = ['**', '__', '~~', '`']
const SECOND = 1000
const HOUR = 3_600_000
const WEEK = 7
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const unled = (line: string): string | null => {
  const heading = line.replace(/^#+/, '')
  if (heading.length < line.length && heading.startsWith(' ')) {
    return heading.slice(1)
  }
  const lead = LEADS.find((one) => line.startsWith(one))
  return lead === undefined ? null : line.slice(lead.length)
}

const withoutLead = (line: string) => {
  let rest = line.trim()
  for (let next = unled(rest); next !== null; next = unled(rest)) {
    rest = next.trimStart()
  }
  return rest
}

const unmarked = (line: string) => {
  const plain = MARKS.reduce((text, mark) => text.replaceAll(mark, ''), withoutLead(line))
  return plain.split(/\s+/).filter((word) => word !== '').join(' ')
}

const cut = (line: string) => {
  const letters = Array.from(line)
  return letters.length > PREVIEW_MAX ? `${letters.slice(0, PREVIEW_MAX).join('').trimEnd()}…` : line
}

const lineOf = (last: BotLast) => {
  const line = last.text.split(/\r?\n/).map(unmarked).find((one) => one !== '')
  if (line === undefined) {
    return null
  }
  return last.kind === 'you' ? `You: ${cut(line)}` : cut(line)
}

export const thinking = (bot: Bot) => bot.state === 'thinking'

export const preview = (bot: Bot) => {
  if (thinking(bot) && bot.unread === 0) {
    return THINKING
  }
  return (bot.last === null ? null : lineOf(bot.last)) ?? NOTHING
}

const working = (bot: Bot) => (thinking(bot) && bot.unread > 0 ? ', working' : '')

export const rowName = (bot: Bot) => `${bot.name}${working(bot)}, ${preview(bot)}${bot.unread > 0 ? ', new messages' : ''}`

export const unreadBots = (bots: Bot[] | null) => (bots ?? []).filter((bot) => bot.unread > 0).length

export const listTime = (at: number, now: number) => {
  const millis = at * SECOND
  if (now - millis < HOUR) {
    return span(now - millis)
  }
  const { day, time } = stamp(millis, now)
  const days = -daysFrom(millis, now)
  if (days === 0) {
    return time
  }
  if (days > 1 && days < WEEK) {
    return WEEKDAYS[new Date(millis).getDay()]
  }
  return day
}

const ROLES: Record<string, Entry['role']> = { you: 'user', bot: 'assistant' }

const TONES: Record<string, Entry['tone']> = { error: 'failed' }

const entryOf = (line: BotLine): Entry => {
  const role = ROLES[line.kind] ?? 'other'
  const written = new Date(line.at * SECOND).toISOString()
  const said = { id: line.id, role, text: line.text, written }
  return role === 'other' ? { ...said, tone: TONES[line.kind] ?? 'notice' } : said
}

export const entriesOf = (lines: BotLine[]): Entry[] => lines.filter((line) => line.kind !== 'step').map(entryOf)

export const merged = (held: BotLine[], fresh: BotLine[]): BotLine[] => {
  const byId = new Map(held.map((line) => [line.id, line]))
  fresh.forEach((line) => byId.set(line.id, line))
  return [...byId.values()].sort((one, other) => one.id - other.id)
}
