import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { behindClues, judge, press, type Call, type Outcome } from '../../src/core/call.ts'
import { decode, encode, summarise, type Rep, type Result } from '../../src/core/result.ts'
import { buildSet } from '../../src/core/set.ts'
import { addResult, teamView } from '../../src/core/team.ts'
import type { Round } from '../../src/core/types.ts'
import { maps, model, round, shipped, still } from './helpers.ts'

const options = { seed: 20261222, numRuns: 200 }
const verdicts = ['in time', 'late', 'wrong', 'no call'] as const
const kinds = ['smoke', 'steps', 'scan', 'silence']
const rep: fc.Arbitrary<Rep> = fc.record({
  id: fc.string({ maxLength: 12 }),
  by: fc.constantFrom(...kinds),
  verdict: fc.constantFrom(...verdicts),
  sure: fc.constantFrom(true, false, null),
  bought: fc.integer({ min: 0, max: 400 }).map((n) => n / 10),
  behind: fc.option(fc.integer({ min: 0, max: 400 }).map((n) => n / 10)),
  pulled: fc.boolean(),
})
const reps = fc.array(rep, { maxLength: 20 })
const unicode = (maxLength: number) => fc.array(fc.integer({ min: 0, max: 0x10ffff }), { maxLength })
  .map((points) => String.fromCodePoint(...points))
const player = fc.oneof(unicode(40), fc.array(fc.constantFrom('a', '😀'), { minLength: 21, maxLength: 40 }).map((s) => s.join('')))
const team = fc.oneof(unicode(60), fc.array(fc.constantFrom('a', '😀'), { minLength: 31, maxLength: 60 }).map((s) => s.join('')))
const result: fc.Arbitrary<Result> = fc.record({ player, team, day: fc.constant('2026-12-22'), reps })

type Key = { t: number; site: string }

// Reconstruct the words from the keys, independently of press and judge.
/** Seconds until the last player a call sends is there, looked up sighting by sighting. */
function slowNeed(r: Round, at: number): number {
  const seconds: number[] = []
  for (let slot = 5; slot < 10; slot++) {
    const died = Math.max(-1, ...r.play.deaths.filter((d) => d[1] === slot && d[0] <= at).map((d) => d[0]))
    if (died >= 0 && !r.play.revived.some(([t, p]) => p === slot && t > died && t <= at)) continue
    const steps = r.play.runs[slot - 5]!
    let i = 0
    while (i + 1 < steps.length && steps[i + 1]![0] <= at) i++
    const [a, b] = [steps[i]!, steps[i + 1]]
    seconds.push(b && at >= a[0] ? a[1] + ((b[1] - a[1]) * (at - a[0])) / (b[0] - a[0]) : a[1])
  }
  const sorted = seconds.map((s) => Math.round(s * 10) / 10).sort((a, b) => a - b)
  if (!sorted.length) return Infinity
  const left = r.hit - at, last = [0, 0, 1, 1, 2, 2][sorted.length]!
  return last === 2 && sorted[2]! > left && sorted[2]!.toFixed(1) !== left.toFixed(1) ? sorted[1]! : sorted[last]!
}

function oracle(r: Round, keys: Key[]): { calls: Call[]; outcome: Outcome } {
  const calls: Call[] = []
  let site: string | null = null
  let times = 0
  for (const key of keys) {
    if (key.site !== site) {
      site = key.site
      times = 0
    }
    times++
    if (times <= 2) calls.push({ ...key, sure: times === 2 })
  }
  const heard = calls.filter((c) => c.t <= r.hit)
  const last = heard.at(-1) ?? null
  const pulled = heard.some((c) => c.sure && c.site !== r.site)
  const lastOther = heard.findLastIndex((c) => c.site !== r.site)
  const bought = last?.site === r.site ? r.hit - heard[lastOther + 1]!.t : 0
  const need = last?.site === r.site ? slowNeed(r, heard[lastOther + 1]!.t) : 0
  const verdict = !last ? 'no call' : last.site !== r.site ? 'wrong' : bought.toFixed(1) === need.toFixed(1) || bought > need ? 'in time' : 'late'
  return { calls, outcome: { verdict, last, bought, pulled } }
}

const roundAndKeys = fc.constantFrom(...shipped).chain((r) =>
  fc.uniqueArray(fc.integer({ min: -800, max: 200 }), { maxLength: 25 }).chain((offsets) =>
    fc.array(fc.constantFrom(...Object.keys(maps[r.map]!.sites)), { minLength: offsets.length, maxLength: offsets.length })
      .map((sites) => ({ r, keys: offsets.sort((a, b) => a - b).map((offset, i) => ({ t: r.hit + offset / 10, site: sites[i]! })) }))),
)

describe('the decision core properties', () => {
  it('press and judge agree with the words actually said before the hit', () => {
    fc.assert(fc.property(roundAndKeys, ({ r, keys }) => {
      const expected = oracle(r, keys)
      const calls = keys.reduce((said, key) => press(said, key.site, key.t), [] as Call[])
      expect(calls).toEqual(expected.calls)
      expect(judge(r, calls)).toEqual(expected.outcome)
      expect(judge(r, calls.filter((c) => c.t <= r.hit))).toEqual(expected.outcome)
    }), options)
  })

  it('counts the first press of a standing run, including at the exact deadline', () => {
    fc.assert(fc.property(fc.integer({ min: 300, max: 900 }), fc.integer({ min: 41, max: 150 }), (hit, tenths) => {
      const need = tenths / 10
      const r = round({ hit: hit / 10 }, { runs: still(need + 2) }) // the second player needs `need`, the third cannot make it
      const keys = [{ t: r.hit - need, site: r.site }, { t: r.hit, site: r.site }]
      const calls = keys.reduce((said, key) => press(said, key.site, key.t), [] as Call[])
      expect(judge(r, calls)).toEqual(oracle(r, keys).outcome)
      expect(judge(r, calls).verdict).toBe('in time')
    }), options)
  })

  it('measures a non-negative delay exactly when the call is right', () => {
    const withNoTell = round({ tell: null })
    fc.assert(fc.property(fc.oneof(roundAndKeys, fc.constant({ r: withNoTell, keys: [{ t: 20, site: withNoTell.site }] })), ({ r, keys }) => {
      const calls = keys.reduce((said, key) => press(said, key.site, key.t), [] as Call[])
      const outcome = judge(r, calls)
      const behind = behindClues(r, outcome)
      expect(behind === null).toBe(outcome.verdict === 'wrong' || outcome.verdict === 'no call')
      if (behind !== null) expect(behind).toBeGreaterThanOrEqual(0)
      if (r.tell !== null && outcome.last?.site === r.site && r.hit - outcome.bought < r.tell) expect(behind).toBe(0)
    }), options)
  })

  it('measures shipped rounds against the tell, including an early right call', () => {
    fc.assert(fc.property(roundAndKeys, ({ r, keys }) => {
      expect(r.tell).not.toBeNull()
      const calls = keys.reduce((said, key) => press(said, key.site, key.t), [] as Call[])
      const outcome = judge(r, calls)
      const behind = behindClues(r, outcome)
      expect(behind === null).toBe(outcome.verdict === 'wrong' || outcome.verdict === 'no call')
      if (behind !== null) expect(behind).toBeGreaterThanOrEqual(0)
      expect(behindClues(r, judge(r, press([], r.site, r.tell! - 1)))).toBe(0)
    }), options)
  })

  it('round-trips any Unicode player name of at most 40 characters and 0 to 20 reps', () => {
    fc.assert(fc.property(player, reps, (name, rows) => {
      const value = { player: name, team: 'Team', day: '2026-12-22', reps: rows }
      expect(decode(encode(value))).toEqual(value)
    }), options)
  })

  it('round-trips any team and 0 to 20 reps', () => {
    fc.assert(fc.property(team, reps, (name, rows) => {
      const value = { player: 'Player', team: name, day: '2026-12-22', reps: rows }
      expect(decode(encode(value))).toEqual(value)
    }), options)
  })

  it('round-trips every field including pulled', () => {
    fc.assert(fc.property(result, (value) => {
      // Keep within the reader's documented name limits to exercise the other fields too.
      const bounded = { ...value, player: value.player.slice(0, 40), team: value.team.slice(0, 60) }
      expect(decode(encode(bounded))).toEqual(bounded)
    }), options)
  })

  it('never throws on arbitrary text and only returns known verdicts', () => {
    const text = fc.oneof(unicode(200), fc.base64String({ maxLength: 200 }), result.map(encode))
    fc.assert(fc.property(text, (input) => {
      const decoded = decode(input)
      if (decoded) expect(decoded.reps.every((r) => verdicts.includes(r.verdict))).toBe(true)
    }), options)
  })

  it('never throws when any one character of a valid code is changed', () => {
    fc.assert(fc.property(result, fc.nat(), fc.constantFrom('A', 'B', '-', '_', '!', '😀'), (value, n, replacement) => {
      const code = encode(value)
      const index = n % code.length
      const changed = replacement === code[index] ? '!' : replacement
      expect(() => decode(code.slice(0, index) + changed + code.slice(index + 1))).not.toThrow()
    }), options)
  })

  it('summarises every rep and clue once, independently of order', () => {
    fc.assert(fc.property(reps, (rows) => {
      const summary = summarise(rows)
      expect(summary.reps).toBe(rows.length)
      expect(summary.right).toBe(rows.filter((r) => r.verdict === 'in time' || r.verdict === 'late').length)
      expect(summary.inTime).toBe(rows.filter((r) => r.verdict === 'in time').length)
      expect(summary.couldBe.said + summary.its.said + rows.filter((r) => r.sure === null).length).toBe(rows.length)
      expect(summary.couldBe.right + summary.its.right + rows.filter((r) => r.sure === null && (r.verdict === 'in time' || r.verdict === 'late')).length).toBe(summary.right)
      expect(new Set(summary.missed.map((m) => m.kind))).toEqual(new Set(rows.map((r) => r.by)))
      expect(summary.missed.reduce((n, m) => n + m.of, 0)).toBe(rows.length)
      for (const m of summary.missed) {
        expect(m.of).toBe(rows.filter((r) => r.by === m.kind).length)
        expect(m.missed).toBe(rows.filter((r) => r.by === m.kind && (r.behind === null || r.behind > 3)).length)
      }
      expect(summarise([...rows].reverse())).toEqual(summary)
    }), options)
  })

  it('gives the same team table in either arrival order and counts every cell', () => {
    const entry = fc.record({ player: fc.constantFrom('Al', 'Bo', 'é', 'e\u0301'), reps })
    fc.assert(fc.property(fc.array(entry, { maxLength: 8 }), (entries) => {
      const results = entries.map((entry, i) => ({ ...entry, team: 'Team', day: `2026-01-${String(i + 1).padStart(2, '0')}` }))
      const collect = (items: Result[]) => items.reduce(addResult, [] as Result[])
      const view = teamView(collect(results))
      expect(teamView(collect([...results].reverse()))).toEqual(view)
      for (const row of view.players) {
        const count = results.filter((r) => r.player === row.player).reduce((n, r) => n + r.reps.length, 0)
        expect(row.summary.reps).toBe(count)
        expect(Object.values(row.cells).reduce((n, cell) => n + cell.of, 0)).toBe(count)
      }
    }), options)
  })

  it('adding the same result twice leaves the table unchanged', () => {
    fc.assert(fc.property(result, (value) => {
      const once = addResult([], value)
      const twice = addResult(once, value)
      expect(twice).toEqual(once)
      expect(teamView(twice)).toEqual(teamView(once))
    }), options)
  })

  it('counts each player’s reps in their cells regardless of arrival order', () => {
    const entry = fc.record({ player: fc.constantFrom('Al', 'Bo', 'Cy'), reps })
    fc.assert(fc.property(fc.array(entry, { maxLength: 8 }), (entries) => {
      const results = entries.map((entry, i) => ({ ...entry, team: 'Team', day: `2026-01-${String(i + 1).padStart(2, '0')}` }))
      const collect = (items: Result[]) => items.reduce(addResult, [] as Result[])
      const view = teamView(collect(results))
      expect(teamView(collect([...results].reverse()))).toEqual(view)
      for (const row of view.players) {
        const count = results.filter((r) => r.player === row.player).reduce((n, r) => n + r.reps.length, 0)
        expect(row.summary.reps).toBe(count)
        expect(Object.values(row.cells).reduce((n, cell) => n + cell.of, 0)).toBe(count)
      }
    }), options)
  })

  it('builds a reproducible, unique, map-restricted set no larger than requested', () => {
    const map = fc.constantFrom(undefined, ...new Set(shipped.map((r) => r.map)), 'not-a-map')
    const focus = fc.constantFrom(undefined, ...model.kinds, 'silence', 'not-a-clue')
    fc.assert(fc.property(fc.string({ maxLength: 40 }), fc.integer({ min: 1, max: 20 }), map, focus, (seed, size, selectedMap, selectedFocus) => {
      const wish = { seed, size, map: selectedMap, focus: selectedFocus }
      const chosen = buildSet(shipped, model, maps, wish)
      expect(buildSet(shipped, model, maps, wish)).toEqual(chosen)
      expect(chosen.length).toBeLessThanOrEqual(size)
      expect(new Set(chosen.map((r) => r.id)).size).toBe(chosen.length)
      if (selectedMap) expect(chosen.every((r) => r.map === selectedMap)).toBe(true)
    }), options)
  })
})