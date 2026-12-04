import type {
  Lists_Serialize as Lists,
  PlaceInfo_Serialize as PlaceInfo,
  ProjectChoice,
  ReadIssue_Serialize as ReadIssue,
  SourceInfo_Serialize as SourceInfo,
  Sources_Serialize as Sources,
  commands,
} from './bindings'
import {
  failed,
  gathered,
  limited,
  nextOf,
  placesIn,
  refusedPage,
  searchedHere,
  standing,
  type Failed,
  type Found,
  type Next,
} from './issueSweep'
import type { Where } from './router.svelte'
import { CHOICES_UNANSWERED, ask, type Reply } from './startForm.svelte'

export type IssueCalls = Pick<typeof commands, 'startProjects' | 'issueSources' | 'issueList' | 'issuePage'>

export type ReadCalls = Pick<typeof commands, 'issueRead'>

export type Trackers = { kind: 'loading' } | { kind: 'failed'; reason: string } | { kind: 'ready'; sources: SourceInfo[] }

export type Filters = { closed: boolean; mine: boolean; source: string | null }

export type Failure = { source: string; name: string; error: string }

export type WantedIssue = { project: number; source: string; key: string; boot: string }

export type IssueReading = { kind: 'reading' } | { kind: 'read'; read: ReadIssue } | { kind: 'failed'; reason: string }

type Read = { boot: string | null; projects: ProjectChoice[]; answers: Sources[] }

type Asked = Filters & { query: string; cached: boolean }

type Round = { asked: number; boot: string; filter: Asked }

type Refused = { ok: false; error: string }

export const ANY_FILTERS: Filters = { closed: false, mine: false, source: null }

export const SEARCH_DELAY = 400

const sameFilters = (one: Filters, other: Filters) =>
  one.closed === other.closed && one.mine === other.mine && one.source === other.source

const sameAsked = (one: Asked, other: Asked) => sameFilters(one, other) && one.query === other.query

const refusedIn = <T>(replies: Reply<T>[]) => replies.find((reply): reply is Refused => !reply.ok)

class Sight {
  #connected: boolean | null = null

  changed(connected: boolean) {
    const back = connected && this.#connected === false
    this.#connected = connected
    return back
  }
}

export class IssuesState {
  readonly machine: number
  trackers = $state.raw<Trackers>({ kind: 'loading' })
  filters = $state.raw<Filters>(ANY_FILTERS)
  query = $state('')
  pages = $state.raw<Lists[] | null>(null)
  places = $state.raw<PlaceInfo[]>([])
  loading = $state(false)
  error = $state<string | null>(null)
  loadingMore = $state(false)
  boot = $state<string | null>(null)
  #projects = $state.raw<ProjectChoice[]>([])
  #nexts = $state.raw<Next[]>([])
  #live = $state(false)
  #pageFailures = $state.raw<Failed[]>([])
  #round = $state.raw<Round | null>(null)
  #timer: ReturnType<typeof setTimeout> | undefined
  #calls: IssueCalls
  #left = false
  #sourcesAsked = 0
  #listsAsked = 0
  #sourcesFailed = false
  #sight = new Sight()

  constructor(machine: number, calls: IssueCalls) {
    this.machine = machine
    this.#calls = calls
  }

  get connected(): SourceInfo[] {
    return this.trackers.kind === 'ready' ? this.trackers.sources.filter((source) => source.state === 'connected') : []
  }

  get connect() {
    return this.trackers.kind === 'ready' && this.connected.length === 0
  }

  get choosable() {
    return this.connected.length > 1
  }

  get issues(): Found[] {
    return gathered(this.pages ?? [])
  }

  get failures(): Failure[] {
    return failed(this.pages ?? []).map(({ source, error }) => ({ source, name: this.nameOf(source), error }))
  }

  get more() {
    return this.#nexts.length > 0
  }

  get moreFailures(): Failure[] {
    return this.#pageFailures.map(({ source, error }) => ({ source, name: this.nameOf(source), error }))
  }

  get listedQuery() {
    return this.#round?.filter.query ?? ''
  }

  get searchedHere(): string[] {
    const first = this.pages?.[0]
    if (first === undefined || !this.#live || this.loading || this.listedQuery === '') {
      return []
    }
    return searchedHere(first).map((source) => this.nameOf(source))
  }

  nameOf(source: string) {
    const known = this.trackers.kind === 'ready' ? this.trackers.sources : []
    return known.find((tracker) => tracker.source === source)?.name ?? source
  }

  projectName(project: number) {
    return this.#projects.find((known) => known.id === project)?.name ?? `${project}`
  }

  whereOf(issue: { project: number; repository: boolean }, workspace?: number): Where {
    const project = issue.repository ? issue.project : null
    const places = project === null ? this.places : this.places.filter((place) => place.project === project)
    return { project, places, workspace }
  }

  load() {
    if (this.#left) {
      return Promise.resolve()
    }
    this.trackers = { kind: 'loading' }
    return this.refresh()
  }

  async refresh() {
    if (this.#left) {
      return
    }
    const asked = ++this.#sourcesAsked
    const reply = await this.#readSources()
    if (asked !== this.#sourcesAsked || this.#left) {
      return
    }
    this.#sourcesFailed = !reply.ok
    if (!reply.ok) {
      this.#unread(reply.error)
      return
    }
    this.#rebooted(reply.data.boot)
    this.#projects = reply.data.projects
    this.places = placesIn(reply.data.answers)
    this.trackers = { kind: 'ready', sources: standing(reply.data.answers) }
    this.#keepSource()
    await this.list()
  }

  retry() {
    if (this.trackers.kind !== 'ready') {
      return this.load()
    }
    return this.#sourcesFailed ? this.refresh() : this.list()
  }

  filter(change: Partial<Filters>) {
    const next = { ...this.filters, ...change }
    if (this.#left || sameFilters(next, this.filters)) {
      return Promise.resolve()
    }
    this.filters = next
    this.pages = null
    return this.list()
  }

  search(query: string) {
    this.query = query
    clearTimeout(this.#timer)
    if (!this.#left) {
      this.#timer = setTimeout(() => void this.#searchNow(), SEARCH_DELAY)
    }
  }

  async see(connected: boolean) {
    if (this.#sight.changed(connected)) {
      await this.refresh()
    }
  }

  stop() {
    this.#left = true
    clearTimeout(this.#timer)
    this.#sourcesAsked += 1
    this.#listsAsked += 1
  }

  async list() {
    const boot = this.boot
    if (this.#left || this.connected.length === 0 || boot === null) {
      return
    }
    const filter = this.#asking()
    const asked = ++this.#listsAsked
    this.#round = { asked, boot, filter }
    this.#nexts = []
    this.loading = true
    this.loadingMore = false
    this.error = null
    this.#pageFailures = []
    await this.#listed(asked, boot, { ...filter, cached: true })
    await this.#listed(asked, boot, filter)
    if (asked === this.#listsAsked) {
      this.loading = false
    }
  }

  async loadMore() {
    const round = this.#round
    if (this.#left || this.loading || this.loadingMore || this.#nexts.length === 0 || round === null) {
      return
    }
    const wanted = this.#nexts
    this.loadingMore = true
    this.#pageFailures = []
    await limited(wanted.map((next) => () => this.#page(round, next)))
    if (round.asked === this.#listsAsked) {
      this.loadingMore = false
    }
  }

  async #readSources(): Promise<Reply<Read>> {
    const chosen = await ask(() => this.#calls.startProjects(), CHOICES_UNANSWERED)
    if (!chosen.ok) {
      return chosen
    }
    const { boot, projects } = chosen.data
    const replies = boot === null ? [] : await this.#sourcesOf(projects, boot)
    const answers = replies.flatMap((reply) => (reply.ok ? [reply.data] : []))
    return refusedIn(replies) ?? { ok: true, data: { boot, projects, answers } }
  }

  #sourcesOf(projects: ProjectChoice[], boot: string) {
    return limited(projects.map(({ id }) => () => ask(() => this.#calls.issueSources(id, boot), CHOICES_UNANSWERED)))
  }

  #rebooted(boot: string | null) {
    if (this.boot !== null && boot !== this.boot) {
      this.pages = null
      this.#nexts = []
    }
    this.boot = boot
  }

  #asking(): Asked {
    return { ...this.filters, query: this.query.trim(), cached: false }
  }

  async #searchNow() {
    if (this.#left || (this.#round !== null && sameAsked(this.#round.filter, this.#asking()))) {
      return
    }
    this.pages = null
    this.#nexts = []
    await this.list()
  }

  async #listed(asked: number, boot: string, filter: Asked) {
    if (asked !== this.#listsAsked) {
      return
    }
    const reply = await ask(() => this.#calls.issueList(boot, filter), CHOICES_UNANSWERED)
    if (asked === this.#listsAsked && !this.#left) {
      this.#adopt(reply, filter.cached)
    }
  }

  #adopt(reply: Reply<Lists>, cached: boolean) {
    if (!reply.ok) {
      this.error = cached || this.error !== null ? this.error : reply.error
      return
    }
    if (cached && reply.data.issues.length === 0) {
      return
    }
    this.pages = [reply.data]
    this.#live = !cached
    if (!cached) {
      this.#nexts = nextOf(reply.data)
    }
  }

  async #page(round: Round, next: Next) {
    const filter = { ...round.filter, source: next.source, cached: false }
    const reply = await ask(
      () => this.#calls.issuePage(next.project, round.boot, filter, next.after),
      CHOICES_UNANSWERED,
    )
    if (round.asked !== this.#listsAsked || this.#left) {
      return
    }
    if (!reply.ok) {
      this.#pageFailed(next.source, reply.error)
      return
    }
    const error = refusedPage(reply.data, next.source)
    if (error !== null) {
      this.#pageFailed(next.source, error)
      return
    }
    this.pages = [...(this.pages ?? []), reply.data]
    this.#nexts = [...this.#nexts.filter((known) => known !== next), ...nextOf(reply.data)]
  }

  #pageFailed(source: string, error: string) {
    if (!this.#pageFailures.some((failure) => failure.source === source)) {
      this.#pageFailures = [...this.#pageFailures, { source, error }]
    }
  }

  #unread(reason: string) {
    if (this.trackers.kind === 'ready') {
      this.error = reason
    } else {
      this.trackers = { kind: 'failed', reason }
    }
  }

  #keepSource() {
    const source = this.filters.source
    if (source !== null && !this.connected.some((tracker) => tracker.source === source)) {
      this.filters = { ...this.filters, source: null }
      this.pages = null
    }
  }
}

export class IssueState {
  readonly machine: number
  readonly project: number
  readonly source: string
  readonly key: string
  readonly boot: string
  reading = $state.raw<IssueReading>({ kind: 'reading' })
  #calls: ReadCalls
  #left = false
  #asked = 0
  #sight = new Sight()

  constructor(machine: number, wanted: WantedIssue, calls: ReadCalls) {
    this.machine = machine
    this.project = wanted.project
    this.source = wanted.source
    this.key = wanted.key
    this.boot = wanted.boot
    this.#calls = calls
  }

  load() {
    if (this.#left) {
      return Promise.resolve()
    }
    this.reading = { kind: 'reading' }
    return this.#read()
  }

  retry() {
    return this.load()
  }

  async see(connected: boolean) {
    if (this.#sight.changed(connected)) {
      await this.#read()
    }
  }

  stop() {
    this.#left = true
  }

  async #read() {
    if (this.#left) {
      return
    }
    const asked = ++this.#asked
    const read = () => this.#calls.issueRead(this.project, this.boot, this.source, this.key)
    const reply = await ask(read, CHOICES_UNANSWERED)
    if (asked !== this.#asked || this.#left) {
      return
    }
    if (reply.ok) {
      this.reading = { kind: 'read', read: reply.data }
    } else if (this.reading.kind !== 'read') {
      this.reading = { kind: 'failed', reason: reply.error }
    }
  }
}
