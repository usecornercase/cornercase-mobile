import type {
  PullCheck_Serialize as PullCheck,
  PullRead_Serialize as PullRead,
  PullRequest_Serialize as PullRequest,
} from './bindings'

const RUNS = 'https://github.com/acme/web-shop/actions/runs/1001/job'

export const check = (name: string, outcome: PullCheck['outcome'], more: Partial<PullCheck> = {}): PullCheck => ({
  name,
  workflow: 'CI',
  outcome,
  url: `${RUNS}/${name.replace(/\W+/g, '-')}`,
  ...more,
})

export const CHECKS: PullCheck[] = [
  check('tests (ubuntu-24.04)', 'failed'),
  check('tests (macos-15)', 'pending'),
  check('lint', 'passed'),
  check('review-bot', 'passed', { workflow: '', url: '' }),
  check('deploy', 'skipped', { workflow: 'Pages' }),
]

export const pullRequest = (more: Partial<PullRequest> = {}): PullRequest => ({
  number: 482,
  title: 'Returns page crashes on an empty address',
  url: 'https://github.com/acme/web-shop/pull/482',
  state: 'open',
  checks: 'failing',
  failed: ['tests (ubuntu-24.04)'],
  conflicts: false,
  base: 'main',
  provider: 'github',
  all_checks: CHECKS,
  ...more,
})

export const pullRead = (pull: PullRequest | null = pullRequest(), more: Partial<PullRead> = {}): PullRead => ({
  workspace: 4,
  branch: 'feat/x',
  pull_request: pull,
  reason: pull === null ? 'no pull request for feat/x' : null,
  ...more,
})
