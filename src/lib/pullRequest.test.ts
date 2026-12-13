import { describe, expect, it } from 'vitest'
import type { PullRequest_Serialize as PullRequest } from './bindings'
import { check, CHECKS, pullRead, pullRequest } from './pullFakes'
import {
  ago,
  branches,
  checkName,
  checksLine,
  chip,
  colourOf,
  conflictLine,
  faceOf,
  footnote,
  mark,
  outcomeTone,
  outcomeWord,
  reference,
  standing,
  stateTag,
  tally,
  words,
  workspaceEntry,
  type Tone,
} from './pullRequest'

const SECOND = 1000

const MINUTE = 60 * SECOND

const GITLAB = pullRequest({ provider: 'gitlab', number: 486 })

describe('a pull request', () => {
  it('is written with a hash on GitHub and a bang on GitLab', () => {
    expect(reference(pullRequest())).toBe('#482')
    expect(reference(GITLAB)).toBe('!486')
  })

  it('names its noun, its checks, its tool and its site after the provider', () => {
    expect(words('github')).toEqual({ noun: 'pull request', checks: 'checks', tool: 'gh', site: 'GitHub' })
    expect(words('gitlab')).toEqual({ noun: 'merge request', checks: 'pipeline', tool: 'glab', site: 'GitLab' })
  })

  it.each([
    ['open', 'Open', 'done'],
    ['draft', 'Draft', 'quiet'],
    ['merged', 'Merged', 'merged'],
    ['closed', 'Closed', 'failed'],
    ['other', '?', 'quiet'],
  ] as const)('tags the state %s as %s', (state, text, tone) => {
    expect(stateTag(state)).toEqual({ text, tone })
  })

  it.each([
    ['done', 'var(--done)'],
    ['working', 'var(--working)'],
    ['failed', 'var(--failed)'],
    ['waiting', 'var(--waiting)'],
    ['merged', 'var(--merged-text)'],
    ['quiet', 'var(--muted)'],
  ] as const)('colours the tone %s with %s', (tone, colour) => {
    expect(colourOf(tone)).toBe(colour)
  })
})

describe('the standing of a pull request', () => {
  it.each([
    [{ state: 'merged', conflicts: true }, 'merged', 'merged'],
    [{ state: 'closed', conflicts: true }, 'closed', 'quiet'],
    [{ conflicts: true, checks: 'passing' }, 'conflicts', 'waiting'],
    [{ checks: 'failing' }, 'failing', 'failed'],
    [{ checks: 'pending' }, 'pending', 'working'],
    [{ checks: 'passing' }, 'passing', 'done'],
    [{ checks: 'other' }, 'none', 'quiet'],
    [{ checks: null }, 'none', 'quiet'],
  ] as const)('of %o is %s', (more, kind, tone) => {
    expect(standing(pullRequest(more))).toEqual({ kind, tone })
  })
})

describe('the mark of a done row', () => {
  it.each([
    [{ checks: 'passing' }, '#482 ✓', 'done', false, 'pull request 482, checks passing'],
    [{ checks: 'pending' }, '#482 •', 'working', false, 'pull request 482, checks running'],
    [{ checks: 'failing' }, '#482 ✗', 'failed', false, 'pull request 482, checks failing'],
    [{ conflicts: true, checks: 'passing' }, '#482 !', 'waiting', false, 'pull request 482, conflicts'],
    [{ state: 'merged' }, '#482', 'merged', false, 'pull request 482, merged'],
    [{ state: 'closed' }, '#482', 'quiet', true, 'pull request 482, closed'],
    [{ checks: null }, '#482', 'quiet', false, 'pull request 482'],
  ] as const)('of %o is %s', (more, text, tone, struck, spoken) => {
    expect(mark(pullRequest(more))).toEqual({ text, tone, struck, spoken })
  })

  it('says merge request and pipeline on GitLab', () => {
    expect(mark({ ...GITLAB, checks: 'passing' })).toMatchObject({
      text: '!486 ✓',
      spoken: 'merge request 486, pipeline passing',
    })
  })
})

describe('the chip of the chat', () => {
  it.each<[Partial<PullRequest>, string, Tone]>([
    [{ state: 'merged' }, 'merged', 'merged'],
    [{ state: 'closed' }, 'closed', 'quiet'],
    [{ conflicts: true }, 'conflicts', 'waiting'],
    [{ checks: 'failing', failed: ['a', 'b'] }, '2 failed', 'failed'],
    [{ checks: 'failing', failed: [] }, 'checks failing', 'failed'],
    [{ checks: 'pending' }, 'checks running', 'working'],
    [{ checks: 'passing' }, 'checks passed', 'done'],
  ])('of %o says %s', (more, text, tone) => {
    expect(chip(pullRequest(more)).detail).toEqual({ text, tone })
  })

  it('names the pull request and its detail, coloured by its state', () => {
    expect(chip(pullRequest({ checks: 'pending', number: 41 }))).toEqual({
      reference: '#41',
      state: 'done',
      detail: { text: 'checks running', tone: 'working' },
      spoken: 'Pull request 41, checks running',
    })
  })

  it('has no detail without a rollup', () => {
    const shown = chip(pullRequest({ checks: null, state: 'draft' }))
    expect(shown).toMatchObject({ state: 'quiet', detail: null, spoken: 'Pull request 482' })
  })

  it('says the pipeline of a merge request on GitLab', () => {
    expect(chip({ ...GITLAB, checks: 'pending' })).toMatchObject({
      reference: '!486',
      detail: { text: 'pipeline running' },
      spoken: 'Merge request 486, pipeline running',
    })
  })
})

describe('workspaceEntry', () => {
  it('is the plain Workspace button on Changes without a pull request', () => {
    expect(workspaceEntry(null)).toEqual({ label: 'Workspace', dot: null, tab: 'changes' })
  })

  it.each([
    [{ checks: 'failing' }, 'var(--failed)', 'Workspace, pull request 482, checks failing'],
    [{ checks: 'pending' }, 'var(--working)', 'Workspace, pull request 482, checks running'],
    [{ checks: 'passing' }, 'var(--done)', 'Workspace, pull request 482, checks passing'],
    [{ conflicts: true, checks: 'passing' }, 'var(--waiting)', 'Workspace, pull request 482, conflicts'],
    [{ state: 'merged' }, 'var(--merged-text)', 'Workspace, pull request 482, merged'],
    [{ state: 'closed' }, 'var(--muted)', 'Workspace, pull request 482, closed'],
    [{ checks: 'other' }, 'var(--muted)', 'Workspace, pull request 482'],
  ] as const)('of %o has a dot in %s and opens the pull request', (more, dot, label) => {
    expect(workspaceEntry(pullRequest(more))).toEqual({ label, dot, tab: 'pr' })
  })

  it('says merge request and pipeline on GitLab', () => {
    expect(workspaceEntry({ ...GITLAB, checks: 'pending' }).label).toBe(
      'Workspace, merge request 486, pipeline running',
    )
  })
})

describe('the checks', () => {
  it('count the passed ones out of those not skipped', () => {
    expect(tally(CHECKS)).toEqual({ passed: 2, counted: 4, skipped: 1 })
  })

  it.each([
    [pullRequest(), 'Checks · 2 of 4 passed · 1 skipped'],
    [pullRequest({ all_checks: [check('a', 'passed'), check('b', 'pending')] }), 'Checks · 1 of 2 passed'],
    [pullRequest({ all_checks: [] }), 'No checks'],
    [pullRequest({ all_checks: null }), 'No checks'],
    [{ ...GITLAB, all_checks: [check('a', 'passed')] }, 'Pipeline · 1 of 1 passed'],
    [{ ...GITLAB, all_checks: null }, 'No pipeline'],
  ])('are headed %#', (pull, line) => {
    expect(checksLine(pull)).toBe(line)
  })

  it.each([
    ['failed', 'failed', 'failed', 'failed'],
    ['pending', 'running', 'quiet', 'working'],
    ['passed', null, 'quiet', 'done'],
    ['skipped', 'skipped', 'quiet', 'idle'],
    ['other', null, 'quiet', 'idle'],
  ] as const)('show the outcome %s as %s', (outcome, word, tone, face) => {
    expect([outcomeWord(outcome), outcomeTone(outcome), faceOf(outcome)]).toEqual([word, tone, face])
  })

  it.each([
    [check('e2e', 'pending'), 'e2e, CI, running'],
    [check('lint', 'passed'), 'lint, CI, passed'],
    [check('review-bot', 'passed', { workflow: '' }), 'review-bot, passed'],
    [check('odd', 'other'), 'odd, CI'],
  ])('are each spoken with their workflow and outcome %#', (shown, spoken) => {
    expect(checkName(shown)).toBe(spoken)
  })
})

describe('the branches', () => {
  it('go from the branch to the base', () => {
    expect(branches(pullRead())).toBe('feat/x → main')
  })

  it('are the branch alone without a base or a pull request', () => {
    expect(branches(pullRead(pullRequest({ base: null })))).toBe('feat/x')
    expect(branches(pullRead(null))).toBe('feat/x')
  })

  it('are nothing without a branch', () => {
    expect(branches(pullRead(null, { branch: null }))).toBeNull()
  })

  it('name the conflicts with the base only when there are some', () => {
    expect(conflictLine(pullRequest())).toBeNull()
    expect(conflictLine(pullRequest({ conflicts: true }))).toBe('Conflicts with main')
    expect(conflictLine(pullRequest({ conflicts: true, base: null }))).toBe('Conflicts')
  })
})

describe('the footnote', () => {
  it.each([
    [0, 'just now'],
    [4 * SECOND, 'just now'],
    [5 * SECOND, '5 s ago'],
    [59 * SECOND, '59 s ago'],
    [MINUTE, '1 min ago'],
    [2 * 60 * MINUTE, '2 h ago'],
  ])('says an answer %i ms old came %s', (past, said) => {
    expect(ago(1000, 1000 + past)).toBe(said)
  })

  it('names the tool asked', () => {
    expect(footnote(pullRead(), 0, 20 * SECOND)).toBe('Asked to gh on the machine 20 s ago')
    expect(footnote(pullRead(GITLAB), 0, 20 * SECOND)).toBe('Asked to glab on the machine 20 s ago')
  })

  it('names no tool without a pull request', () => {
    expect(footnote(pullRead(null), 0, 0)).toBe('Asked on the machine just now')
  })
})
