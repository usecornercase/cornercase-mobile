import type {
  AccountUsage_Serialize as AccountUsage,
  QueueAdd_Deserialize as QueueAdd,
  When,
  commands,
} from './bindings'
import type { FlowStart } from './flowStart.svelte'
import type { StartForm } from './startForm.svelte'
import { chips, chosen, hint, whenError, whenOf, type Kind, type Moment, type Picked } from './startLater'

export type LaterCalls = Pick<typeof commands, 'queueAdd'>

export const SCHEDULE_UNANSWERED =
  'cornercase did not answer, so it may have been scheduled: look at Scheduled before trying again.'

type Work = Omit<QueueAdd, 'when' | 'boot'>

const NO_ISSUE = { key: '', source: '', issue_branch: '' }

export class StartLater {
  on = $state(false)
  moment = $state<Moment>('in-2h')
  at = $state('')
  clock = $state('')
  error = $state<string | null>(null)
  #repeat = $state(false)
  #form: StartForm
  #calls: LaterCalls
  #onscheduled: () => void
  #now: () => number

  constructor(form: StartForm, calls: LaterCalls, onscheduled: () => void, now: () => number = Date.now) {
    this.#form = form
    this.#calls = calls
    this.#onscheduled = onscheduled
    this.#now = now
  }

  get repeat() {
    return this.#repeat
  }

  set repeat(on: boolean) {
    this.#repeat = on
    this.error = null
  }

  repeats(kind: Kind) {
    return this.repeat && kind === 'agent'
  }

  chips(kind: Kind, now: number) {
    return chips(kind, this.repeats(kind), now)
  }

  chosen(kind: Kind, now: number) {
    return chosen(this.chips(kind, now), this.moment)
  }

  hint(kind: Kind, usage: AccountUsage[], now: number) {
    const picked = this.#picked(kind, now)
    const refused = picked !== null && this.error !== null && this.error === whenError(picked, now)
    return picked === null || refused ? '' : hint(picked, kind, usage, now)
  }

  choose(moment: Moment) {
    this.moment = moment
    this.error = null
  }

  async schedule() {
    const form = this.#form
    if (form.sending) {
      return
    }
    const repeats = this.repeats('agent')
    const when = this.#when('agent')
    const work = form.agentWork(form.ownWorktree && !repeats)
    if (when === null || work === null) {
      return
    }
    const { workspace, agent, prompt, accounts } = work
    const place = repeats ? { kind: 'worktree' as const, project: workspace.project, branch: '' } : work.place
    await this.#send(when, { ...NO_ISSUE, place, agent, flow: '', prompt, accounts })
  }

  async scheduleIssue(flows: FlowStart) {
    if (this.#form.sending) {
      return
    }
    const inFlow = flows.mode === 'flow'
    const when = this.#when(inFlow ? 'flow' : 'issue')
    const work = inFlow ? flowWork(flows) : issueWork(this.#form)
    if (when !== null && work !== null) {
      await this.#send(when, work)
    }
  }

  #picked(kind: Kind, now: number): Picked | null {
    const moment = this.chosen(kind, now)
    return moment === null ? null : { moment, repeat: this.repeats(kind), at: this.at, clock: this.clock }
  }

  #when(kind: Kind): When | null {
    const now = this.#now()
    const picked = this.#picked(kind, now)
    this.error = picked === null ? null : whenError(picked, now)
    return picked === null ? null : whenOf(picked, now)
  }

  async #send(when: When, work: Work) {
    const add: QueueAdd = { when, ...work, boot: this.#form.boot }
    const reply = await this.#form.send(() => this.#calls.queueAdd(add), SCHEDULE_UNANSWERED)
    if (reply.ok) {
      this.#onscheduled()
    }
  }
}

const flowWork = (flows: FlowStart): Work | null => {
  const run = flows.flowWork()
  if (run === null) {
    return null
  }
  const { project, name, key, source, branch, issue_branch, accounts } = run
  const place = { kind: 'worktree' as const, project, branch }
  return { place, agent: '', flow: name, prompt: '', key, source, issue_branch, accounts }
}

const issueWork = (form: StartForm): Work | null => {
  const start = form.issueWork()
  if (start === null) {
    return null
  }
  const { place, agent, key, source, issue_branch, accounts } = start
  return { place, agent, flow: '', prompt: '', key, source, issue_branch, accounts }
}
