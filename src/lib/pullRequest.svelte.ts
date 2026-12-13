import type { CommandError, commands, PullRead_Serialize as PullRead, Toast } from './bindings'
import { CLOSED } from './changes.svelte'
import { closedBy } from './files.svelte'
import { messageOf } from './toasts'

export type Calls = { read: typeof commands.pullRequest }

type Answer = { status: 'ok'; data: PullRead } | { status: 'error'; error: CommandError }

export class PullRequestState {
  readonly machine: number
  readonly workspace: number
  readonly boot: string
  read = $state.raw<PullRead | null>(null)
  loading = $state(false)
  failed = $state<string | null>(null)
  askedAt = $state<number | null>(null)
  gone = $state(false)
  #calls: Calls
  #tell: (toast: Toast) => void
  #now: () => number
  #left = false

  constructor(
    machine: number,
    workspace: number,
    boot: string,
    calls: Calls,
    tell: (toast: Toast) => void,
    now: () => number = Date.now,
  ) {
    this.machine = machine
    this.workspace = workspace
    this.boot = boot
    this.#calls = calls
    this.#tell = tell
    this.#now = now
  }

  async refresh() {
    if (this.#left || this.gone || this.loading) return
    this.loading = true
    const answer = await this.#ask()
    if (this.#left) return
    this.loading = false
    if (answer.status === 'ok') {
      this.read = answer.data
      this.failed = null
      this.askedAt = this.#now()
    } else {
      this.#refused(answer.error)
    }
  }

  stop() {
    this.#left = true
  }

  async #ask(): Promise<Answer> {
    try {
      return await this.#calls.read(this.workspace, this.boot)
    } catch (error) {
      return { status: 'error', error: { code: 'failed', message: messageOf(error) } }
    }
  }

  #refused(error: CommandError) {
    if (closedBy(this.workspace, error)) {
      this.gone = true
      this.#tell({ level: 'info', message: CLOSED })
      return
    }
    this.failed = error.message
    this.#tell({ level: 'error', message: error.message })
  }
}
