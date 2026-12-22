import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { decode, decodeAll, encode, median, missed, rep, summarise, type Rep, type Result } from '../../src/core/result.ts'
import { addResult, isCopy, sentAs, teamView } from '../../src/core/team.ts'
import { exampleResults } from '../../src/example.ts'
import { clue, flat, maps, model, round, shipped } from './helpers.ts'

const one = (changes: Partial<Rep> = {}): Rep => ({ id: 'a', by: 'smoke', verdict: 'in time', sure: true, bought: 8, behind: 1, pulled: false, ...changes })
const result = (player: string, reps: Rep[], day = '2026-12-22'): Result => ({ player, team: 'SEN Otters, Split', day, reps })

it.each([[9, 0], [1, 7], [1, 4], [true, 0]])('a link with a flag of %s and %s is refused', (sure, pulled) => {
  const code = Buffer.from(JSON.stringify([1, 'Marina', 'SEN Otters', '2026-12-22', [['x1', 'steps', 0, sure, 8.5, 1, pulled]]])).toString('base64url')
  expect(decode(code)).toBeNull()
})

describe('one finished round', () => {
  it('marks a right call made before the clues as a guess', () => {
    expect(rep(model, flat, round(), [{ t: 20, site: 'B', sure: true }]).rep.guess).toBe(true)
    expect(rep(model, flat, round(), [{ t: 31, site: 'B', sure: true }]).rep).not.toHaveProperty('guess')
  })
  it('files a call 3.04 s after the clues as missed, not as 3 s', () => {
    const late = rep(model, flat, round(), [{ t: 33.04, site: 'B', sure: false }]).rep
    expect(late.behind).toBe(3.1)
    expect(missed(late)).toBe(true)
  })
  it('records what gave it away and how far behind the clues the call was', () => {
    const r = round({}, { clues: [clue(29, 'smoke', [0.1, 0.8])] })
    expect(rep(model, flat, r, [{ t: 32, site: 'B', sure: false }]).rep).toEqual({ id: 'r1', by: 'smoke', verdict: 'in time', sure: false, bought: 8, behind: 2, pulled: false })
  })
  it.each([[one({ behind: 3 }), false], [one({ behind: 3.1 }), true], [one({ behind: null, verdict: 'wrong' }), true]])('counts as missed after three seconds or a wrong call', (r, m) => expect(missed(r)).toBe(m))
})

describe('the summary', () => {
  const reps = [one(), one({ sure: false, verdict: 'late', bought: 4, behind: 5 }), one({ by: 'steps', verdict: 'wrong', bought: 0, behind: null }), one({ by: 'steps', verdict: 'no call', sure: null, bought: 0, behind: null })]
  it('separates right from in time, and could be from it’s', () => {
    expect(summarise(reps)).toMatchObject({ reps: 4, right: 2, inTime: 1, bought: 6, couldBe: { said: 1, right: 1 }, its: { said: 2, right: 1 } })
  })
  it('lists the most missed clue first', () => expect(summarise(reps).missed).toEqual([{ kind: 'steps', missed: 2, of: 2 }, { kind: 'smoke', missed: 1, of: 2 }]))
  it('copes with an empty set', () => expect(summarise([])).toMatchObject({ reps: 0, bought: null, missed: [] }))
  it.each([[[], null], [[3], 3], [[1, 9, 2], 2], [[1, 2, 3, 10], 2.5]])('median of %j', (v, m) => expect(median(v)).toBe(m))
})

describe('a result link', () => {
  const rep: fc.Arbitrary<Rep> = fc.record({
    id: fc.stringMatching(/^[0-9a-f]{8}$/), by: fc.constantFrom('smoke', 'steps', 'silence'), verdict: fc.constantFrom('in time', 'late', 'wrong', 'no call'),
    sure: fc.constantFrom(true, false, null), bought: fc.integer({ min: 0, max: 400 }).map((v) => v / 10), behind: fc.option(fc.integer({ min: 0, max: 400 }).map((v) => v / 10)), pulled: fc.boolean(),
  })
  it('brings back exactly what was sent, whatever the name', () => {
    fc.assert(fc.property(fc.string({ maxLength: 40, unit: 'grapheme' }).filter((s) => s.length <= 40 && s.isWellFormed()), fc.array(rep, { minLength: 1, maxLength: 10 }), (player, reps) => {
      const r = result(player, reps)
      expect(decode(`https://example.test/#r=${encode(r)}`)).toEqual(r)
    }))
  })
  it('says who sent it and which calls were guesses', () => {
    const r: Result = { ...result('Alex', [one({ guess: true }), one({ pulled: true, verdict: 'wrong', behind: null }), one({ guess: true, pulled: true })]), from: 'k3x9' }
    expect(decode(encode(r))).toEqual(r)
  })
  describe('among other text', () => {
    const url = (name: string) => `https://example.test/#r=${encode(result(name, [one()]))}`
    const names = (text: string) => decodeAll(text).results.map((r) => r.player)
    it.each([
      ['on its own line', () => `${url('Al')}\n${url('Bo')}`],
      ['with commas', () => `${url('Al')},${url('Bo')}`],
      ['glued together', () => `${url('Al')}${url('Bo')}`],
      ['in angle brackets', () => `<${url('Al')}> <${url('Bo')}>`],
      ['at the end of a sentence', () => `Mine is ${url('Al')}. And hers (${url('Bo')}).`],
      ['in bold and in code', () => `Here **${url('Al')}** and \`${url('Bo')}\``],
      ['in Markdown', () => `[one](${url('Al')}) and [two](${url('Bo')})`],
    ])('is found %s', (_, text) => {
      expect(names(text())).toEqual(['Al', 'Bo'])
      expect(decodeAll(text()).bad).toEqual([])
    })
    it('is the only thing reported: chat words are not broken links', () => {
      expect(decodeAll(`gg here is my set ${url('Al')} good luck everyone tomorrow`).bad).toEqual([])
      expect(decodeAll(`${url('Al')} https://example.test/nothing`).bad).toEqual(['https://example.test/nothing'])
    })
  })
  it.each(['', 'hello', 'https://example.test/', '#r=AAAAAAAAAAAAAAAAAAAAAAAAAA', `#r=${btoa('{"a":1,"b":"xxxxxxxxxxxxxxxx"}')}`, `#r=${btoa('[1,"P","T","2026-01-01",[["id","smoke",9,1,1,1,0]]]').replace(/=+$/, '')}`])(
    'that holds something else is refused: %s', (text) => expect(decode(text)).toBeNull())
})

describe('the team page', () => {
  const results = [result('Bo', [one(), one({ behind: null, verdict: 'wrong' })]), result('Al', [one({ behind: 9 }), one({ by: 'steps', behind: null, verdict: 'wrong' })])]
  it('shows players by name with their misses per clue', () => {
    const v = teamView(results)
    expect(v.players.map((p) => p.player)).toEqual(['Al', 'Bo'])
    expect(v.players[1]!.cells).toEqual({ smoke: { missed: 1, of: 2 }, steps: { missed: 0, of: 0 } })
  })
  it('suggests the most missed clue once it was seen three times', () => {
    expect(teamView(results).next).toEqual({ kind: 'smoke', missed: 2, of: 3 })
    expect(teamView(results.slice(0, 1)).next).toBeNull()
  })
  it('replaces the same set sent twice and keeps a new one', () => {
    expect(addResult(results, result('Bo', results[0]!.reps))).toHaveLength(2)
    expect(addResult(results, result('Bo', results[0]!.reps, '2026-12-23'))).toHaveLength(3)
  })
  it('keeps two players with the same name apart, and each one’s next set with their first', () => {
    const [a, b] = ['one', 'two'].map((from) => (day: string, n = 1): Result => ({ ...result('Alex', Array.from({ length: n }, () => one()), day), from }))
    let all = addResult(addResult([], a!('2026-12-22')), b!('2026-12-22'))
    expect(all.map((r) => r.player)).toEqual(['Alex', 'Alex (2)'])
    all = addResult(addResult(all, b!('2026-12-23')), a!('2026-12-23'))
    expect(teamView(all).players.map((p) => [p.player, p.sets.length])).toEqual([['Alex', 2], ['Alex (2)', 2]])
    expect(addResult(all, b!('2026-12-23'))).toHaveLength(4)
    expect([sentAs(all[1]!, b!('2026-12-22')), sentAs(all[0]!, b!('2026-12-22'))]).toEqual([true, false])
  })
  it('keeps a player’s name after a namesake is removed', () => {
    const set = (from: string, id: string): Result => ({ ...result('Alex', [one({ id })]), from })
    const filed = addResult(addResult([], set('one', 'a')), set('two', 'b')).filter((r) => r.player !== 'Alex')
    expect(addResult(filed, set('two', 'c')).map((r) => r.player)).toEqual(['Alex (2)', 'Alex (2)'])
  })
  it('tells two sets of one player apart, so neither can stand in for the other', () => {
    const set = (id: string): Result => ({ ...result('Alex', [one({ id })]), from: 'one' })
    expect([isCopy(set('a'), set('a')), isCopy(set('a'), set('b'))]).toEqual([true, false])
  })
  it('counts the right calls that were guesses', () => {
    expect(summarise([one({ guess: true }), one({ guess: true, verdict: 'wrong' }), one()])).toMatchObject({ right: 2, guesses: 1 })
  })
  it('has an example with five players on one set of shipped rounds', () => {
    const example = exampleResults(shipped.filter((r) => r.attack === 'SEN Otters'), model, maps)
    expect(teamView(example).players).toHaveLength(5)
    expect(new Set(example.map((r) => r.reps.map((x) => x.id).join())).size).toBe(1)
    expect(example[0]!.reps.every((x) => shipped.some((r) => r.id === x.id))).toBe(true)
  })
})
