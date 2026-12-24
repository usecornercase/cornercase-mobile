import { render } from 'svelte/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pullRead, pullRequest } from '../../lib/pullFakes'
import type { PullRequestState } from '../../lib/pullRequest.svelte'
import { ASKED_AT, pulling } from '../workspace/workspaceFakes'
import checkSource from './CheckRow.svelte?raw'
import PullRequest from './PullRequest.svelte'
import pullSource from './PullRequest.svelte?raw'

const draw = (pull: PullRequestState) => render(PullRequest, { props: { pull, area: null, onpull: () => {} } }).body

const flat = (text: string) => text.replace(/\s+/g, ' ')

const texts = (body: string, name: string) =>
  [...body.matchAll(new RegExp(`class="${name} svelte-[\\w-]+"[^>]*>([^<]*)<`, 'g'))].map((match) => match[1])

const rows = (body: string) =>
  [...body.matchAll(/<(button|div) class="check svelte-[\w-]+"[^>]*aria-label="([^"]*)"/g)].map(([, tag, name]) => [
    tag,
    name,
  ])

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(ASKED_AT + 20_000)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('the PR tab', () => {
  it('draws the card: the number, the title, the state and the branches', () => {
    const body = draw(pulling(pullRead()))
    expect(texts(body, 'number')).toEqual(['#482'])
    expect(texts(body, 'title')).toEqual(['Returns page crashes on an empty address'])
    expect(body).toMatch(/<span class="tag svelte-[\w-]+" style="color: var\(--done\);"><svg[^]*?<\/svg>(<!--[^>]*-->)*Open<\/span>/)
    expect(texts(body, 'branches')).toEqual(['feat/x → main'])
  })

  it('names the conflicts only when there are some', () => {
    expect(draw(pulling(pullRead()))).not.toContain('class="conflicts')
    expect(texts(draw(pulling(pullRead(pullRequest({ conflicts: true })))), 'conflicts')).toEqual(['Conflicts with main'])
  })

  it('heads the checks and draws one row each in their order, a button only for those with a link', () => {
    const body = draw(pulling(pullRead()))
    expect(texts(body, 'heading')).toEqual(['Checks · 2 of 4 passed · 1 skipped'])
    expect(rows(body)).toEqual([
      ['button', 'tests (ubuntu-24.04), CI, failed'],
      ['button', 'tests (macos-15), CI, running'],
      ['button', 'lint, CI, passed'],
      ['div', 'review-bot, passed'],
      ['button', 'deploy, Pages, skipped'],
    ])
    expect(texts(body, 'outcome')).toEqual(['failed', 'running', 'skipped'])
  })

  it('opens the pull request on GitHub, and says when it asked gh', () => {
    const body = draw(pulling(pullRead()))
    expect(flat(body)).toMatch(/<button class="button plain[^"]*"[^>]*>(<!--[^>]*-->|\s)*Open on GitHub <svg/)
    expect(texts(body, 'foot')).toEqual(['Asked to gh on the machine 20 s ago'])
  })

  it('offers no link to a pull request whose address does not open out', () => {
    expect(draw(pulling(pullRead(pullRequest({ url: '' }))))).not.toContain('Open on')
  })

  it('says only that it is asking while the first read is on its way', () => {
    const body = draw(pulling(null, { loading: true }))
    expect(body).not.toContain('class="card')
    expect(flat(body)).toMatch(/<p class="foot svelte-[\w-]+"><span class="spinner[^]*?<\/span>(<!--[^>]*-->)* Asking the machine…<\/p>/)
  })

  it('keeps what it showed while asking again', () => {
    const body = draw(pulling(pullRead(), { loading: true }))
    expect(body).toContain('class="card')
    expect(body).toContain('Asking the machine…')
    expect(body).not.toContain('Asked to gh')
  })

  it("says cornercase's reason when the workspace has no pull request", () => {
    const body = draw(pulling(pullRead(null)))
    expect(texts(body, 'reason')).toEqual(['no pull request for feat/x'])
    expect(texts(body, 'foot')).toEqual(['Asked on the machine 20 s ago'])
    expect(flat(pullSource)).toContain('.reason::first-letter { text-transform: uppercase; }')
  })

  it('says no pull request when cornercase gave no reason', () => {
    expect(texts(draw(pulling(pullRead(null, { reason: null }))), 'reason')).toEqual(['No pull request'])
  })

  it('says why a read failed under what the last one showed', () => {
    const body = draw(pulling(pullRead(), { failed: 'gh is not logged in: run gh auth login' }))
    expect(body).toContain('class="card')
    expect(texts(body, 'foot')).toEqual(['gh is not logged in: run gh auth login'])
  })

  it('says only why when no read ever answered', () => {
    const body = draw(pulling(null, { failed: 'offline' }))
    expect(body).not.toContain('class="card')
    expect(texts(body, 'foot')).toEqual(['offline'])
  })

  it("uses GitLab's words for a merge request", () => {
    const body = draw(pulling(pullRead(pullRequest({ provider: 'gitlab', number: 486 }))))
    expect(texts(body, 'number')).toEqual(['!486'])
    expect(texts(body, 'heading')).toEqual(['Pipeline · 2 of 4 passed · 1 skipped'])
    expect(body).toContain('Open on GitLab')
    expect(texts(body, 'foot')).toEqual(['Asked to glab on the machine 20 s ago'])
  })

  it('opens the links in the browser, moves the age every 10 s and asks again on a pull from the top of its own screen', () => {
    const source = flat(pullSource)
    expect(source).toContain('const TICK_MS = 10_000')
    expect(source).toContain('setInterval(() => (now = Date.now()), TICK_MS)')
    expect(source).toContain('onclick={() => void follow(opener, shown.url)}')
    expect(source).toContain('if (area === null) return return watchPullRefresh(area, { top: () => window.scrollY <= 0, onpull, onrefresh:')
    expect(source).not.toContain('watchPullRefresh(document')
    expect(source).toContain('void tap(haptics) void pull.refresh()')
    expect(flat(checkSource)).toContain('onclick={() => void follow(opener, check.url)}')
  })
})
