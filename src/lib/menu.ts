import type { AgentRow_Serialize as AgentRow } from './bindings'
import { sectionOf } from './board'
import type { Route } from './router.svelte'
import type { IconName } from './ui/icons/shapes'

export type EntryId = 'agents' | 'bots' | 'recap' | 'scheduled' | 'todo'

export type Entry = { id: EntryId; label: string; icon: IconName }

export const ENTRIES: Entry[] = [
  { id: 'agents', label: 'Agents', icon: 'layout-grid' },
  { id: 'bots', label: 'Bots', icon: 'bot' },
  { id: 'recap', label: 'Recap', icon: 'recap' },
  { id: 'scheduled', label: 'Scheduled', icon: 'clock' },
  { id: 'todo', label: 'TODO', icon: 'list-todo' },
]

const SCREENS: Partial<Record<Route['name'], EntryId>> = {
  bots: 'bots',
  recap: 'recap',
  scheduled: 'scheduled',
  todo: 'todo',
}

export const needing = (agents: AgentRow[] | null) =>
  (agents ?? []).filter((agent) => sectionOf(agent.status) === 'Waiting').length

export const needingText = (count: number) => `${count} ${count === 1 ? 'needs' : 'need'} you`

export const todoText = (count: number) => `${count} to do`

export const newsText = (count: number) => `${count} ${count === 1 ? 'bot' : 'bots'} with new messages`

export const pickable = (split: boolean, top: Route['name']) => split || top === 'home'

export const menued = (top: Route['name']) => top === 'home' || SCREENS[top] !== undefined

export const menuable = (split: boolean, top: Route['name']) => split || menued(top)

export const entryOf = (over: Route['name'] | null): EntryId => (over === null ? 'agents' : (SCREENS[over] ?? 'agents'))
