import type { AgentClosing_Serialize as AgentClosing, AgentRow_Serialize as AgentRow } from './bindings'
import { fakeClock, ok } from './chatFakes'
import { CloseAgent, type Asker, type CloseCalls, type Closing } from './closeAgent.svelte'

const never = () => new Promise<never>(() => {})

const flushed = async () => {
  for (let step = 0; step < 10; step += 1) await Promise.resolve()
}

export const closerAt = async (
  kind: Closing['kind'] | 'idle',
  rows: AgentRow[],
  plan: AgentClosing,
  by: Asker = 'board',
) => {
  const calls: CloseCalls = {
    closeAgentCheck: () => (kind === 'checking' ? never() : Promise.resolve(ok(plan))),
    closeAgent: never,
    agentsReopen: never,
  }
  const closer = new CloseAgent(calls, () => {}, () => {}, fakeClock().clock)
  closer.seen(rows)
  if (kind !== 'idle') void closer.ask(rows[0], by)
  await flushed()
  if (kind === 'closing') void closer.confirm(rows[0].pane, rows[0].agent)
  await flushed()
  return closer
}
