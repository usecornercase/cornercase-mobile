import type { AgentRow_Serialize as AgentRow } from './bindings'
import { sectionOf } from './board'
import type { Route } from './router.svelte'
import type { IconName } from './ui/icons/shapes'

export type EntryId = 'agents' | 'scheduled'

export type Entry = { id: EntryId; label: string; icon: IconName }

export const ENTRIES: Entry[] = [
  { id: 'agents', label: 'Agents', icon: 'layout-grid' },
  { id: 'scheduled', label: 'Scheduled', icon: 'clock' },
]

const SECTION_OF: Partial<Record<Route['name'], EntryId>> = {
  home: 'agents',
  scheduled: 'scheduled',
  'scheduled-run': 'scheduled',
}

export const needing = (agents: AgentRow[] | null) =>
  (agents ?? []).filter((agent) => sectionOf(agent.status) === 'Waiting').length

export const needingText = (count: number) => `${count} ${count === 1 ? 'needs' : 'need'} you`

export const entryOf = (top: Route['name']): EntryId => SECTION_OF[top] ?? 'agents'

export const menuable = (split: boolean, top: Route['name']) => split || top === 'home' || top === 'scheduled'

export const pickable = (split: boolean, top: Route['name']) => split || top === 'home'
