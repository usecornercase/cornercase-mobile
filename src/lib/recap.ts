import type {
  AgentRow_Serialize as AgentRow,
  Range,
  RecapPlace_Serialize as Place,
  Recap_Serialize as Recap,
} from './bindings'
import { where } from './board'
import { opensOut } from './links'
import { type Node, parse } from './markdown'
import { ago } from './usage'

export const RANGES: [Range, string][] = [
  ['now', 'Now'],
  ['yesterday', 'Yesterday'],
  ['week', 'Week'],
]

export type Tone = 'needs' | 'progress' | 'done'

export type Piece =
  | { kind: 'text'; value: string; strong: boolean }
  | { kind: 'code'; value: string }
  | { kind: 'place'; id: string; place: Place; strong: boolean }

export type Block = { kind: 'heading'; tone: Tone | null; pieces: Piece[] } | { kind: 'line'; pieces: Piece[] }

export type Target =
  | { kind: 'agent'; pane: number }
  | { kind: 'pull'; workspace: number; title: string; boot: string }
  | { kind: 'link'; url: string }

type Places = Record<string, Place>

type Raw = Exclude<Piece, { kind: 'place' }>

const ID = /\[([cp]\d+)\]/g

const TONES: Record<string, Tone> = {
  'needs you': 'needs',
  'on you': 'needs',
  'in progress': 'progress',
  'done today': 'done',
  done: 'done',
}

const SPACE: Raw = { kind: 'text', value: ' ', strong: false }

const rawOf = (node: Node, strong: boolean): Raw[] => {
  if ('value' in node) {
    return [node.type === 'text' ? { kind: 'text', value: node.value, strong } : { kind: 'code', value: node.value }]
  }
  if (!('children' in node)) return []
  if (node.type === 'list') return spaced(node.children.map((item) => rawsOf(item.children, strong)))
  if (node.type === 'table') return spaced(node.children.flatMap((row) => row.children.map((cell) => rawsOf(cell.children, strong))))
  return rawsOf(node.children, strong || node.type === 'strong')
}

const rawsOf = (nodes: Node[], strong = false): Raw[] => nodes.flatMap((node) => rawOf(node, strong))

const spaced = (parts: Raw[][]): Raw[] => parts.filter((part) => part.length > 0).flatMap((part, at) => (at === 0 ? part : [SPACE, ...part]))

const merged = (raws: Raw[], raw: Raw): Raw[] => {
  const last = raws.at(-1)
  if (last?.kind === 'text' && raw.kind === 'text' && last.strong === raw.strong) {
    return [...raws.slice(0, -1), { ...last, value: last.value + raw.value }]
  }
  return [...raws, raw]
}

const split = (raw: Raw, places: Places): Piece[] => {
  if (raw.kind === 'code') return [raw]
  return raw.value.split(ID).flatMap((part, at): Piece[] => {
    const place = at % 2 === 1 ? places[part] : undefined
    if (place !== undefined) return [{ kind: 'place', id: part, place, strong: raw.strong }]
    const value = at % 2 === 1 ? `[${part}]` : part
    return value === '' ? [] : [{ kind: 'text', value, strong: raw.strong }]
  })
}

const piecesOf = (raws: Raw[], places: Places): Piece[] => raws.reduce(merged, []).flatMap((raw) => split(raw, places))

const plain = (raws: Raw[]) => raws.map((raw) => raw.value).join('')

const toneOf = (heading: string): Tone | null => TONES[heading.trim().toLowerCase()] ?? null

const blocksOf = (node: Node, places: Places): Block[] => {
  if (node.type === 'heading') {
    const raws = rawsOf(node.children)
    return [{ kind: 'heading', tone: toneOf(plain(raws)), pieces: piecesOf(raws, places) }]
  }
  const lines = node.type === 'list' ? node.children.map((item) => spaced(item.children.map((child) => rawOf(child, false)))) : [rawOf(node, false)]
  return lines.filter((raws) => raws.length > 0).map((raws) => ({ kind: 'line', pieces: piecesOf(raws, places) }))
}

export const blocks = (text: string, places: Places): Block[] => parse(text).flatMap((node) => blocksOf(node, places))

const agentTarget = (place: Place, agents: AgentRow[]): Target | null => {
  const talking =
    place.conversation === null
      ? undefined
      : agents.find((row) => row.agent === place.agent && row.conversation === place.conversation)
  const row = talking ?? agents.find((row) => row.pane === place.pane && row.boot === place.boot)
  return row === undefined ? null : { kind: 'agent', pane: row.pane }
}

const pullTarget = (place: Place, agents: AgentRow[]): Target | null => {
  const url = place.url
  if (url === null) return null
  const row = agents.find((row) => row.pull_request?.url === url)
  if (row !== undefined) return { kind: 'pull', workspace: row.workspace, title: where(row), boot: row.boot }
  return opensOut(url) ? { kind: 'link', url } : null
}

export const target = (place: Place, agents: AgentRow[]): Target | null =>
  place.pull ? pullTarget(place, agents) : agentTarget(place, agents)

export const written = (recap: Recap, now: number, tappable: boolean): string => {
  const by = recap.agent === null ? 'Written' : `Written by ${recap.agent}`
  const when = ago(recap.written_at, now)
  const sentences = [`${when === '' ? by : `${by} ${when}`} from your agents' conversations.`]
  if (tappable) sentences.push('Tap a name to open its agent.')
  if (recap.outdated) sentences.push('Some of it has changed since.')
  return sentences.join(' ')
}
