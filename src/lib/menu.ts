import type { AgentRow_Serialize as AgentRow } from './bindings'
import { sectionOf } from './board'
import type { Route } from './router.svelte'
import type { IconName } from './ui/icons/shapes'

export type EntryId = 'agents' | 'recap' | 'todo'

export type Entry = { id: EntryId; label: string; icon: IconName }

export const ENTRIES: Entry[] = [
  { id: 'agents', label: 'Agents', icon: 'layout-grid' },
  { id: 'recap', label: 'Recap', icon: 'recap' },
  { id: 'todo', label: 'TODO', icon: 'list-todo' },
]

export const needing = (agents: AgentRow[] | null) =>
  (agents ?? []).filter((agent) => sectionOf(agent.status) === 'Waiting').length

export const needingText = (count: number) => `${count} ${count === 1 ? 'needs' : 'need'} you`

export const todoText = (count: number) => `${count} to do`

export const pickable = (split: boolean, top: Route['name']) => split || top === 'home'

export const menued = (top: Route['name']) => top === 'home' || top === 'recap' || top === 'todo'

export const menuable = (split: boolean, top: Route['name']) => split || menued(top)

export const entryOf = (over: Route['name'] | null): EntryId =>
  over === 'recap' || over === 'todo' ? over : 'agents'
