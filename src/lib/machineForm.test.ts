import { describe, expect, it } from 'vitest'
import type { ErrorCode, MergeView, SameWhy } from './bindings'
import * as form from './machineForm'

const FP = 'fp=q2Ht0dXo3vR1Rr5w8XlJ8ZcT6E4kH7mN0pQwErTyUiO'

const URL_TEXT = `wss://studio.lan:47682/?code=4f9a0c1d2e3b&${FP}`

const CODE = 'wss://192.168.1.20:47682/?code=4f9a0c1d2e3b&also=100.101.102.103&also=fd7a:115c:a1e0::1'

const named = (name: string) => `${CODE}&name=${name}&${FP}`

const PAIRING = `wss://192.168.1.20:47682/?code=4f9a0c1d2e3b&also=fd7a:115c:a1e0::1&name=Studio&${FP}`

describe('checkUrl', () => {
  it.each<[string, string, string]>([
    ['nothing', '', form.EMPTY],
    ['only blanks', ' \n\t ', form.EMPTY],
    ['no scheme', `studio.lan:47682/?code=4f9a&${FP}`, form.NO_SCHEME],
    ['plain http', `http://studio.lan:47682/?code=4f9a&${FP}`, form.NO_SCHEME],
    ['a code from cornercase before encryption', 'ws://studio.lan:47682/?code=4f9a', form.OLD_CODE],
    ['such a code in capitals', 'WS://studio.lan:47682/?code=4f9a', form.OLD_CODE],
    ['no host', 'wss://', form.NOT_A_URL],
    ['a space in the host', `wss://studio lan:47682/?code=4f9a&${FP}`, form.NOT_A_URL],
    ['no pairing code', 'wss://studio.lan:47682/', form.NO_CODE],
    ['another parameter', `wss://studio.lan:47682/?codes=4f9a&${FP}`, form.NO_CODE],
    ['an empty pairing code', `wss://studio.lan:47682/?code=&name=Studio&${FP}`, form.NO_CODE],
    ['a token without a pairing code', `wss://studio.lan:9000/?token=c3R1ZGlvLXNlY3JldA&${FP}`, form.NO_CODE],
    ['no fingerprint', 'wss://studio.lan:47682/?code=4f9a', form.NO_CODE],
    ['an empty fingerprint', 'wss://studio.lan:47682/?code=4f9a&fp=', form.NO_CODE],
  ])('refuses %s', (_, raw, error) => {
    expect(form.checkUrl(raw)).toEqual({ ok: false, error })
  })

  it.each<[string, string]>([
    ['as printed', URL_TEXT],
    ['with spaces around', `  ${URL_TEXT}  `],
    ['with a line break after it', `${URL_TEXT}\n`],
    ['with a line break before it', `\r\n${URL_TEXT}`],
  ])('accepts the URL %s, trimmed', (_, raw) => {
    expect(form.checkUrl(raw)).toEqual({ ok: true, url: URL_TEXT })
  })

  it('accepts a machine code with more addresses and the name of the machine, trimmed', () => {
    expect(form.checkUrl(` ${named('Studio')}\n`)).toEqual({ ok: true, url: named('Studio') })
  })

  it("accepts cornercase's pairing code, trimmed", () => {
    expect(form.checkUrl(` ${PAIRING}\n`)).toEqual({ ok: true, url: PAIRING })
  })

  it('accepts a pairing code beside a token, which the app leaves aside', () => {
    expect(form.checkUrl(`wss://studio.lan:47682/?code=4f9a&token=abc&${FP}`).ok).toBe(true)
  })

  it('accepts the scheme in capitals', () => {
    expect(form.checkUrl(`WSS://studio.lan:47682/?code=4f9a&${FP}`).ok).toBe(true)
  })
})

describe('nameFor', () => {
  it('keeps a name, trimmed', () => {
    expect(form.nameFor('  Studio  ', URL_TEXT)).toBe('Studio')
  })

  it.each<[string, string]>([
    ['empty', ''],
    ['blank', ' \n '],
  ])('uses the host when the name is %s', (_, name) => {
    expect(form.nameFor(name, ` ${URL_TEXT}\n`)).toBe('studio.lan')
  })

  it('gives no name when neither the name nor the URL has one', () => {
    expect(form.nameFor('', 'studio.lan')).toBe('')
  })

  it.each<[string, string, string]>([
    ['plain', 'Studio', 'Studio'],
    ['with spaces', 'Mac%20Studio', 'Mac Studio'],
    ['with accents', 'Mac%20de%20Mar%C3%ADa', 'Mac de María'],
    ['with an emoji', 'Studio%20%F0%9F%96%A5', 'Studio 🖥'],
    ['with blanks around', '%20%20Studio%20', 'Studio'],
  ])('takes the name of the code, %s, before the host', (_, name, shown) => {
    expect(form.nameFor('', named(name))).toBe(shown)
  })

  it('keeps a typed name over the name of the code', () => {
    expect(form.nameFor(' Desk ', named('Studio'))).toBe('Desk')
  })

  it('cuts a name of the code longer than the longest name, counting an emoji as one', () => {
    expect(form.nameFor('', named('%F0%9F%96%A5'.repeat(70)))).toBe('🖥'.repeat(form.LONGEST_NAME))
    expect(form.nameFor('', named(`${'x'.repeat(63)}%20y`))).toBe('x'.repeat(63))
  })

  it.each<[string, string]>([
    ['empty', ''],
    ['blank', '%20%20'],
  ])('uses the host when the name of the code is %s', (_, name) => {
    expect(form.nameFor('', named(name))).toBe('192.168.1.20')
  })

  it('uses the host when another machine has the name of the code, whatever the case', () => {
    expect(form.nameFor('', named('Studio'), ['Desk', 'STUDIO'])).toBe('192.168.1.20')
    expect(form.nameFor('', named('Studio'), ['Desk'])).toBe('Studio')
  })

  it("takes the name or the host from cornercase's pairing code", () => {
    expect(form.nameFor('', PAIRING)).toBe('Studio')
    expect(form.nameFor('', PAIRING, ['studio'])).toBe('192.168.1.20')
  })
})

describe('placeholderName', () => {
  it.each<[string, string, string]>([
    ['a valid URL', URL_TEXT, 'studio.lan'],
    ['an IPv6 address', `wss://[fd7a::1]:47682/?code=4f9a&${FP}`, '[fd7a::1]'],
    ['nothing yet', '', 'Name'],
    ['a URL without its pairing code', 'wss://studio.lan:47682/', 'Name'],
    ['a code from cornercase before encryption', 'ws://studio.lan:47682/?code=4f9a', 'Name'],
  ])('shows the host for %s', (_, url, shown) => {
    expect(form.placeholderName(url)).toBe(shown)
  })

  it('shows the name of the code, or the host when it is taken', () => {
    expect([form.placeholderName(named('Studio')), form.placeholderName(named('Studio'), ['studio'])]).toEqual([
      'Studio',
      '192.168.1.20',
    ])
  })
})

describe('fieldOf', () => {
  it.each<[ErrorCode, form.Field]>([
    ['route_no_code', 'url'],
    ['route_scheme', 'url'],
    ['route_empty_code', 'url'],
    ['name_empty', 'name'],
    ['name_too_long', 'name'],
    ['name_taken', 'name'],
    ['connect', 'form'],
    ['store', 'form'],
    ['not_paired', 'form'],
  ])('puts %s under the %s', (code, field) => {
    expect(form.fieldOf({ code, message: 'refused' })).toBe(field)
  })
})

describe('checkName', () => {
  it.each<[string, string, string[], string]>([
    ['empty', '', [], form.NAME_EMPTY],
    ['only blanks', ' \t ', [], form.NAME_EMPTY],
    ['longer than 64 characters', 'x'.repeat(65), [], form.NAME_TOO_LONG],
    ['taken, whatever the case', 'STUDIO', ['studio'], form.NAME_TAKEN],
    ['taken, with spaces around either', ' Studio ', ['Desk', '  studio'], form.NAME_TAKEN],
  ])('refuses a name %s', (_, name, taken, error) => {
    expect(form.checkName(name, taken)).toEqual({ ok: false, error })
  })

  it.each<[string, string, string[], string]>([
    ['trimmed', '  Studio  ', [], 'Studio'],
    ['of 64 characters', 'x'.repeat(64), [], 'x'.repeat(64)],
    ['of 64 characters counted one per emoji', '🖥'.repeat(64), [], '🖥'.repeat(64)],
    ['close to a taken one', 'Studio 2', ['Studio'], 'Studio 2'],
  ])('accepts a name %s', (_, name, taken, kept) => {
    expect(form.checkName(name, taken)).toEqual({ ok: true, name: kept })
  })

  it('tells the same messages as the core', () => {
    expect([form.NAME_EMPTY, form.NAME_TOO_LONG, form.NAME_TAKEN]).toEqual([
      'the name is empty',
      'the name is longer than 64 characters',
      'another machine already has that name',
    ])
  })
})

describe('offerText', () => {
  it.each<[SameWhy, string, string]>([
    ['address', 'Studio is already saved at this address.', 'Update the token of Studio'],
    ['boot', 'This code comes from the same machine as Studio.', 'Add its addresses to Studio'],
    ['name', 'A machine is already called Studio.', 'Add its addresses to Studio'],
  ])('explains a match by %s and names the choice it keeps', (why, reason, keep) => {
    expect(form.offerText({ saved: 'Studio', why })).toEqual({ reason, keep })
  })
})

describe('mergedText', () => {
  const merged = (added: number, token_updated: boolean, skipped = 0): MergeView => ({
    added: Array.from({ length: added }, (_, at) => `ws://10.0.0.${at}:9000/`),
    token_updated,
    skipped: Array.from({ length: skipped }, (_, at) => `ws://10.0.1.${at}:9000/`),
  })

  it.each<[string, MergeView, string]>([
    ['nothing changed', merged(0, false), 'MacBook already saved: nothing to add.'],
    ['a route added and the token updated', merged(1, true), 'MacBook already saved: 1 route added, token updated.'],
    ['two routes added', merged(2, false), 'MacBook already saved: 2 routes added.'],
    ['only the token updated', merged(0, true), 'MacBook already saved: token updated.'],
    [
      'routes of another machine left alone',
      merged(1, false, 2),
      'MacBook already saved: 1 route added, 2 routes left to another machine.',
    ],
    ['only a route of another machine', merged(0, false, 1), 'MacBook already saved: 1 route left to another machine.'],
  ])('tells %s', (_, view, text) => {
    expect(form.mergedText('MacBook', view)).toBe(text)
  })

  it("tells the same of a route added from the machine's own screen, naming it alone", () => {
    expect(form.routesText('Studio', merged(0, false, 1))).toBe('Studio: 1 route left to another machine.')
  })
})

describe('reachText', () => {
  it.each<[string, boolean, boolean, string | null]>([
    ['a LAN and a Tailscale address', true, true, 'On Wi-Fi, and on Tailscale when you are away'],
    ['a LAN address alone', true, false, 'On Wi-Fi. Away from it, both need Tailscale on.'],
    ['a Tailscale address alone', false, true, 'On Tailscale, wherever you are'],
    ['neither', false, false, null],
  ])('tells how a code with %s is reached', (_, lan, tailscale, text) => {
    expect(form.reachText({ lan, tailscale })).toBe(text)
  })
})

describe('codeLine', () => {
  it('shows the first address of the code and where it came from, never its secrets or its name', () => {
    const line = form.codeLine(named('Studio'))
    expect(line).toBe('192.168.1.20:47682 · from the camera')
    expect(line).not.toMatch(/code=|fp=|name=|4f9a/)
  })
})

describe('givenName', () => {
  it.each<[string, string, string[], boolean]>([
    ['the name of the code', named('Studio'), [], true],
    ['a name of the code already taken', named('Studio'), ['studio'], false],
    ['a code without a name', URL_TEXT, [], false],
    ['no code at all', '', [], false],
  ])('says whether the machine is named after %s', (_, url, taken, given) => {
    expect(form.givenName(url, taken)).toBe(given)
  })
})

describe('NO_ANSWER', () => {
  it('is the code of a pairing that reached no address', () => {
    expect(form.NO_ANSWER).toBe('connect')
  })
})

describe('the texts of adding a machine', () => {
  it('speak of the machine and its code, never of routes, URLs or the bridge', () => {
    const texts = [form.EMPTY, form.OLD_CODE, form.NO_SCHEME, form.NOT_A_URL, form.NO_CODE, form.UNCHECKED]
    const offers = (['address', 'boot', 'name'] as const).map((why) => form.offerText({ saved: 'Studio', why }))
    const all = [...texts, form.NEW_MACHINE, ...offers.flatMap(({ reason, keep }) => [reason, keep])]
    expect(all.filter((text) => /route|url/i.test(text))).toEqual([])
    expect(all.filter((text) => /bridge/i.test(text))).toEqual([])
    expect([form.EMPTY, form.OLD_CODE, form.NO_SCHEME, form.NOT_A_URL, form.NO_CODE]).toEqual([
      'Paste the code from cornercase › Settings › Remote › Phone app',
      'This code comes from cornercase before 0.14.7: update cornercase on the machine',
      'The code starts with wss://',
      'This is not a machine code',
      'The code is cut short: paste it whole',
    ])
  })
})
