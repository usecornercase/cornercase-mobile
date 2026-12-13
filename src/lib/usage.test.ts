import { describe, expect, it } from 'vitest'
import {
  ago,
  asked,
  cardName,
  closest,
  footerLines,
  footerName,
  highest,
  machineNote,
  near,
  resets,
  severityTone,
  shortLabel,
  startNote,
} from './usage'
import { CODEX, MOCKUP, NOW, PERSONAL, WORK, account, limit, machine } from './usageFakes'

const MINUTE = 60_000

const later = (minutes: number) => new Date(NOW + minutes * MINUTE).toISOString()

const earlier = (minutes: number) => later(-minutes)

describe('the limits', () => {
  it.each([
    [79, false],
    [80, true],
    [100, true],
  ])('call %i%% near the cap: %s', (percent, expected) => {
    expect(near(percent)).toBe(expected)
  })

  it.each([
    ['normal', 'done'],
    ['warning', 'waiting'],
    ['critical', 'failed'],
  ] as const)('colour a %s window %s', (severity, expected) => {
    expect(severityTone(severity)).toBe(expected)
  })

  it('take the limit closest to its cap, the first on a tie, none without limits', () => {
    expect(closest(WORK)).toEqual(WORK.limits[1])
    expect(closest(account({ limits: [limit('session (5h)', 9), limit('week', 9)] }))?.label).toBe('session (5h)')
    expect(closest(account())).toBeNull()
  })

  it.each([
    ['session (5h)', '5 h'],
    ['week', 'week'],
    ['week · Opus', 'week · Opus'],
  ])('shorten %s to %s', (label, expected) => {
    expect(shortLabel(label)).toBe(expected)
  })
})

describe('the names', () => {
  it('give the agent with a capital in the menu and its title on a card, with the label after', () => {
    expect([footerName(WORK), footerName(CODEX)]).toEqual(['Claude · work', 'Codex'])
    expect([cardName(PERSONAL), cardName(CODEX)]).toEqual(['Claude Code · personal', 'Codex'])
  })
})

describe('the lines of the menu', () => {
  it('are the mockup: the closest limit of each account, the active one marked, with its severity', () => {
    expect(footerLines(MOCKUP)).toEqual([
      { key: 'claude/', name: 'Claude · work', active: true, percent: 81, label: 'week', severity: 'warning' },
      { key: 'claude/personal', name: 'Claude · personal', active: false, percent: 19, label: 'week', severity: 'normal' },
      { key: 'codex/', name: 'Codex', active: false, percent: 22, label: '5 h', severity: 'normal' },
    ])
  })

  it('take the severity of the window, never of its percentage', () => {
    const severities = footerLines([
      account({ limits: [limit('week', 50, null, 'critical')] }),
      account({ account: 'personal', limits: [limit('week', 95)] }),
    ]).map((line) => line.severity)
    expect(severities).toEqual(['critical', 'normal'])
  })

  it('leave out the accounts without limits', () => {
    expect(footerLines([account({ error: 'could not run claude' }), CODEX]).map((line) => line.name)).toEqual(['Codex'])
  })
})

describe('the highest line', () => {
  it('is the line closest to its cap', () => {
    expect(highest(footerLines(MOCKUP))?.key).toBe('claude/')
  })

  it('is the first on a tie', () => {
    const lines = footerLines([CODEX, account({ agent: 'claude', limits: [limit('week', 22)] })])
    expect(lines.map((line) => line.percent)).toEqual([22, 22])
    expect(highest(lines)?.name).toBe('Codex')
  })

  it('is none without lines', () => {
    expect(highest([])).toBeNull()
  })
})

describe('the times', () => {
  it.each([
    [later(3 * 1_440 + 4 * 60), 'resets in 3d 4h'],
    [later(2 * 60 + 14), 'resets in 2h 14m'],
    [later(14), 'resets in 14m'],
    [new Date(NOW + 13 * MINUTE + 1).toISOString(), 'resets in 14m'],
    [earlier(5), 'resets in 0m'],
    [null, ''],
    ['soon', ''],
  ])('count down to %s as %s', (stamp, expected) => {
    expect(resets(stamp, NOW)).toBe(expected)
  })

  it.each([
    [later(0), 'just now'],
    [earlier(5), '5 min ago'],
    [earlier(130), '2 h ago'],
    [null, ''],
  ])('say %s was read %s', (stamp, expected) => {
    expect(ago(stamp, NOW)).toBe(expected)
  })
})

describe('the notes of a linked machine', () => {
  it('say nothing of a healthy one', () => {
    expect(machineNote(machine('vps'), NOW)).toEqual({ beside: '', under: null, hidden: false })
  })

  it('hide the cards of one never read, saying why or that it was not seen', () => {
    expect(machineNote(machine('vps', { read_at: null, error: 'refused' }), NOW)).toEqual({
      beside: '',
      under: 'refused',
      hidden: true,
    })
    expect(machineNote(machine('vps', { read_at: null }), NOW).under).toBe('not seen yet')
  })

  it('say when one not linked was last seen', () => {
    expect(machineNote(machine('mini', { state: 'unreachable', seen: earlier(5) }), NOW).beside).toBe('seen 5 min ago')
    expect(machineNote(machine('mini', { state: 'connecting', seen: null }), NOW).beside).toBe('not seen yet')
  })

  it('say how old the numbers of a linked one that failed are', () => {
    const failed = machine('vps', { error: 'timed out', read_at: earlier(5) })
    expect(machineNote(failed, NOW).under).toBe('timed out · numbers read 5 min ago')
  })

  it('keep the error of one not linked to the read alone', () => {
    expect(machineNote(machine('mini', { state: 'older', error: 'too old' }), NOW).under).toBeNull()
  })
})

describe('the agents asked', () => {
  it.each([
    [[CODEX], 'codex'],
    [MOCKUP, 'claude and codex'],
    [[...MOCKUP, account({ agent: 'gemini' })], 'claude, codex and gemini'],
    [[], ''],
  ])('are named once each', (accounts, expected) => {
    expect(asked(accounts)).toBe(expected)
  })
})

describe('the line of Start', () => {
  const PERSONAL_CHOSEN = startNote(MOCKUP, 'claude', 'personal')

  it('is the mockup: the chosen account, then the other near its cap', () => {
    expect(PERSONAL_CHOSEN).toEqual({
      name: 'personal',
      shares: [
        { percent: 8, of: '5 h', severity: 'normal' },
        { percent: 19, of: 'the week', severity: 'normal' },
      ],
      others: [{ name: 'work', share: { percent: 81, of: 'week', severity: 'warning' } }],
    })
  })

  it('names an agent without accounts by its title', () => {
    expect(startNote(MOCKUP, 'codex', '')).toEqual({
      name: 'Codex',
      shares: [
        { percent: 22, of: '5 h', severity: 'normal' },
        { percent: 9, of: 'the week', severity: 'normal' },
      ],
      others: [],
    })
  })

  it('tells only the others near their cap when the chosen one is unknown', () => {
    expect(startNote(MOCKUP, 'claude', 'side-projects')).toEqual({
      name: '',
      shares: [],
      others: [{ name: 'work', share: { percent: 81, of: 'week', severity: 'warning' } }],
    })
  })

  it('marks the chosen one near its cap and no other', () => {
    const note = startNote(MOCKUP, 'claude', '')
    expect(note?.shares.map((share) => share.severity)).toEqual(['normal', 'warning', 'normal'])
    expect(note?.others).toEqual([])
  })

  it('names the others from a warning, by their severity and not their percentage', () => {
    const others = startNote(
      [
        account({ account: 'a', label: 'a', limits: [limit('week', 50, null, 'warning')] }),
        account({ account: 'b', label: 'b', limits: [limit('week', 95)] }),
        account({ account: 'c', label: 'c', limits: [limit('week', 60, null, 'critical')] }),
      ],
      'claude',
      'personal',
    )?.others
    expect(others).toEqual([
      { name: 'a', share: { percent: 50, of: 'week', severity: 'warning' } },
      { name: 'c', share: { percent: 60, of: 'week', severity: 'critical' } },
    ])
  })

  it('ignores the accounts of another agent', () => {
    const critical = account({ agent: 'codex', title: 'Codex', limits: [limit('week', 95, null, 'critical')] })
    expect(startNote([PERSONAL, critical], 'claude', 'personal')?.others).toEqual([])
  })

  it('is nothing while nothing is known', () => {
    expect(startNote([], 'claude', '')).toBeNull()
    expect(startNote([account({ account: 'personal' })], 'claude', 'personal')).toBeNull()
  })
})
