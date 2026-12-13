import type { CommandError, ErrorCode, MatchView, ReachView, Toast, commands } from './bindings'
import { NO_ANSWER, checkName, checkUrl, fieldOf, mergedText, nameFor, type Field, type Offer } from './machineForm'
import { messageOf } from './toasts'

export type MachineCalls = Pick<typeof commands, 'machineAdd' | 'machineMatch' | 'machineMerge' | 'machineFormClosed'>

export type Answer<T> = { status: 'ok'; data: T } | { status: 'error'; error: CommandError }

export type Refusal = { kind: Field; error: string; code?: ErrorCode }

export type Answered = { name: string; reach: ReachView }

export type Outcome<T> = { kind: 'done'; data: T } | Refusal

export const ERRORS = { url: 'urlError', name: 'nameError', form: 'formError' } as const

export const send = async <T>(call: () => Promise<Answer<T>>): Promise<Outcome<T>> => {
  try {
    const answer = await call()
    return answer.status === 'ok'
      ? { kind: 'done', data: answer.data }
      : { kind: fieldOf(answer.error), error: answer.error.message, code: answer.error.code }
  } catch (error) {
    return { kind: 'form', error: messageOf(error) }
  }
}

export class AddMachine {
  url = $state('')
  name = $state('')
  urlError = $state<string | null>(null)
  nameError = $state<string | null>(null)
  formError = $state<string | null>(null)
  offer = $state<Offer | null>(null)
  busy = $state(false)
  answered = $state<Answered | null>(null)
  unreachable = $state(false)
  checking = $state(false)
  #pausing = false
  #calls: MachineCalls
  #onadded: (machine: number) => void
  #onrouted: (machine: number) => void
  #tell: (toast: Toast) => void

  constructor(
    calls: MachineCalls,
    onadded: (machine: number) => void,
    onrouted: (machine: number) => void,
    tell: (toast: Toast) => void,
  ) {
    this.#calls = calls
    this.#onadded = onadded
    this.#onrouted = onrouted
    this.#tell = tell
  }

  get held() {
    return this.busy || this.offer !== null
  }

  get called() {
    return nameFor('', this.url)
  }

  async submit(taken: readonly string[] = []) {
    if (this.held) {
      return
    }
    await this.#send(taken, false)
  }

  async fill(url: string, taken: readonly string[] = []) {
    if (this.held) {
      return
    }
    this.url = url
    this.name = ''
    this.answered = null
    this.unreachable = false
    await this.#send(taken, true)
  }

  async retry(taken: readonly string[] = []) {
    if (!this.unreachable || this.held) {
      return
    }
    await this.#send(taken, this.#pausing)
  }

  restart() {
    if (this.busy) {
      return
    }
    this.url = ''
    this.name = ''
    this.urlError = null
    this.nameError = null
    this.formError = null
    this.answered = null
    this.unreachable = false
  }

  async #send(taken: readonly string[], pausing: boolean) {
    const url = checkUrl(this.url)
    const name = checkName(nameFor(this.name, this.url, taken))
    this.urlError = url.ok ? null : url.error
    this.nameError = url.ok && !name.ok ? name.error : null
    this.formError = null
    if (url.ok && name.ok) {
      this.busy = true
      this.#pausing = pausing
      this.checking = pausing
      const compared = nameFor(this.name, this.url)
      await this.#matched(url.url, name.name, await send(() => this.#calls.machineMatch(url.url, compared)))
    }
  }

  async addRoute() {
    const offer = this.offer
    if (this.busy || offer === null) {
      return
    }
    this.busy = true
    await this.#merge(offer.url, offer.machine, offer.saved)
  }

  async addNew() {
    const offer = this.offer
    if (this.busy || offer === null) {
      return
    }
    const name = checkName(offer.name, offer.why === 'name' ? [offer.saved] : [])
    if (!name.ok) {
      this.#refuse({ kind: 'name', error: name.error })
      return
    }
    this.busy = true
    await this.#add(offer.url, name.name)
  }

  back() {
    if (!this.busy) {
      this.offer = null
    }
  }

  close() {
    return this.#calls.machineFormClosed()
  }

  async #matched(url: string, name: string, outcome: Outcome<MatchView>) {
    this.checking = false
    if (outcome.kind !== 'done') {
      this.#refuse(outcome)
      return
    }
    this.unreachable = false
    const { found, checked, reach } = outcome.data
    if (found.kind === 'none') {
      await this.#none(url, name, reach)
      return
    }
    this.answered = null
    if (found.kind === 'merge') {
      await this.#merge(url, found.machine, found.name)
      return
    }
    this.busy = false
    this.offer = { url, name, machine: found.machine, saved: found.name, why: found.why, checked }
  }

  async #none(url: string, name: string, reach: ReachView) {
    if (!this.#pausing) {
      await this.#add(url, name)
      return
    }
    this.busy = false
    this.name = name
    this.answered = { name: this.called, reach }
  }

  async #add(url: string, name: string) {
    this.#settle(await send(() => this.#calls.machineAdd(url, name)), (machine) => this.#onadded(machine))
  }

  async #merge(url: string, machine: number, saved: string) {
    this.#settle(await send(() => this.#calls.machineMerge(machine, url)), (merged) => {
      this.#tell({ level: 'info', message: mergedText(saved, merged) })
      this.#onrouted(machine)
    })
  }

  #settle<T>(outcome: Outcome<T>, done: (data: T) => void) {
    if (outcome.kind === 'done') {
      done(outcome.data)
      return
    }
    this.#refuse(outcome)
  }

  #refuse(refusal: Refusal) {
    this.busy = false
    this.offer = null
    this.unreachable = refusal.code === NO_ANSWER
    if (!this.unreachable) {
      this[ERRORS[refusal.kind]] = refusal.error
    }
  }
}
