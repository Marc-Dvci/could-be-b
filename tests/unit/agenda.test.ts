import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { agenda, opponentIn, type AgendaItem } from '../../src/core/agenda.ts'
import type { Rep, Result } from '../../src/core/result.ts'

const one = (id: string, changes: Partial<Rep> = {}): Rep => ({
  id, by: 'smoke', verdict: 'in time', sure: true, bought: 8, behind: 1, pulled: false, ...changes,
})
const miss = (id: string, changes: Partial<Rep> = {}): Rep => one(id, { behind: null, verdict: 'wrong', ...changes })
const result = (player: string, reps: Rep[], day = '2026-12-22', team = 'SEN Otters, Split'): Result => ({ player, team, day, reps })

// Deliberately searches the original results separately for every round and player.
function slowAgenda(results: Result[], size = 5): AgendaItem[] {
  const players = [...new Set(results.map((r) => r.player))].sort((a, b) => a.localeCompare(b))
  const ids = [...new Set(results.flatMap((r) => r.reps.map((rep) => rep.id)))]
  const items: AgendaItem[] = []
  for (const id of ids) {
    const attempts = players.flatMap((player) => {
      const candidates = results.filter((r) => r.player === player && r.reps.some((rep) => rep.id === id))
      if (!candidates.length) return []
      const first = candidates.reduce((a, b) => b.day < a.day ? b : a)
      return [{ player, team: first.team, rep: first.reps.find((rep) => rep.id === id)! }]
    })
    const who = attempts.filter(({ rep }) => rep.behind === null || rep.behind > 3).map(({ player }) => player)
    if (!who.length || (players.length > 1 && attempts.length < 2)) continue
    items.push({ id, opponent: attempts[0]!.team, by: attempts[0]!.rep.by, missed: who.length, of: attempts.length, who })
  }
  return items.sort((a, b) => b.missed / b.of - a.missed / a.of || b.of - a.of || a.id.localeCompare(b.id)).slice(0, size)
}

const seed = 20261222
const repArb: fc.Arbitrary<Rep> = fc.record({
  id: fc.constantFrom('a', 'b', 'c', 'd', 'e', 'f', 'g'),
  by: fc.constantFrom('smoke', 'steps', 'silence'),
  verdict: fc.constantFrom('in time', 'late', 'wrong', 'no call'),
  sure: fc.constantFrom(true, false, null),
  bought: fc.integer({ min: 0, max: 10 }),
  behind: fc.constantFrom(null, -1, 0, 3, 3.1, 8),
  pulled: fc.boolean(),
})
const resultArb: fc.Arbitrary<Result> = fc.record({
  player: fc.constantFrom('Al', 'Bo', 'Cy', 'Dee', 'Eve'),
  team: fc.constantFrom('SEN Otters, Split', 'SEN Otters, Haven', 'Other'),
  day: fc.constantFrom('2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23'),
  reps: fc.array(repArb, { maxLength: 8 }),
})

describe('the team agenda', () => {
  it('uses the earliest day for each player, even when it comes later in the results', () => {
    const results = [
      result('Al', [one('a', { by: 'steps' })], '2026-12-23', 'Later'),
      result('Al', [miss('a', { by: 'scan' })], '2026-12-20', 'Earlier'),
    ]
    expect(agenda(results)).toEqual([{ id: 'a', opponent: 'Earlier', by: 'scan', missed: 1, of: 1, who: ['Al'] }])
  })

  it('uses the first result on the same day', () => {
    const first = result('Al', [miss('a', { by: 'steps' })], '2026-12-22', 'First')
    const second = result('Al', [one('a')], '2026-12-22', 'Second')
    expect(agenda([first, second])).toEqual([{ id: 'a', opponent: 'First', by: 'steps', missed: 1, of: 1, who: ['Al'] }])
    expect(agenda([second, first])).toEqual([])
  })

  it('uses the first rep for a repeated round within one result', () => {
    expect(agenda([result('Al', [miss('a', { by: 'steps' }), one('a', { by: 'scan' })])]))
      .toEqual([{ id: 'a', opponent: 'SEN Otters, Split', by: 'steps', missed: 1, of: 1, who: ['Al'] }])
    expect(agenda([result('Al', [one('a'), miss('a')])])).toEqual([])
  })

  it('counts each player once and lists the players who missed alphabetically', () => {
    const results = [
      result('Cy', [one('a')]),
      result('Bo', [miss('a'), miss('a')]),
      result('Al', [miss('a')]),
      result('Bo', [miss('a')], '2026-12-23'),
    ]
    expect(agenda(results)).toEqual([{ id: 'a', opponent: 'SEN Otters, Split', by: 'smoke', missed: 2, of: 3, who: ['Al', 'Bo'] }])
  })

  it('takes the opponent and clue from the alphabetical first player’s first attempt, not the earliest overall', () => {
    const results = [
      result('Bo', [miss('a', { by: 'steps' })], '2026-12-20', 'Bo team'),
      result('Al', [miss('a', { by: 'scan' })], '2026-12-23', 'Al later'),
      result('Al', [one('a', { by: 'silence' })], '2026-12-22', 'Al first'),
    ]
    expect(agenda(results)).toEqual([{ id: 'a', opponent: 'Al first', by: 'silence', missed: 1, of: 2, who: ['Bo'] }])
  })

  it('uses the missed threshold rather than the verdict, including null and exactly three seconds', () => {
    const reps = [
      one('null', { behind: null, verdict: 'no call', sure: null }),
      one('over', { behind: 3.1, verdict: 'late' }),
      one('three', { behind: 3, verdict: 'late' }),
      one('negative', { behind: -1 }),
      one('verdict', { behind: 0, verdict: 'wrong' }),
    ]
    expect(agenda([result('Al', reps)]).map((item) => item.id)).toEqual(['null', 'over'])
  })

  it('leaves out rounds nobody missed', () => {
    expect(agenda([result('Al', [one('a'), miss('b')]), result('Bo', [one('a'), one('b')])]))
      .toEqual([{ id: 'b', opponent: 'SEN Otters, Split', by: 'smoke', missed: 1, of: 2, who: ['Al'] }])
  })

  it('keeps a single player’s missed rounds across multiple results', () => {
    expect(agenda([result('Al', [miss('a')]), result('Al', [miss('b')], '2026-12-23')]).map((item) => item.id)).toEqual(['a', 'b'])
  })

  it('omits rounds played by only one player when another player has a result, even an empty one', () => {
    expect(agenda([result('Al', [miss('a')]), result('Bo', [])])).toEqual([])
    expect(agenda([result('Al', [miss('a'), miss('b')]), result('Bo', [one('b')])]).map((item) => item.id)).toEqual(['b'])
  })

  it('ranks by missed share, then more players, then round id', () => {
    const results = [
      result('Al', [miss('half'), miss('two-fifths'), miss('z-four'), miss('a-four'), miss('zz-perfect')]),
      result('Bo', [one('half'), miss('two-fifths'), miss('z-four'), miss('a-four'), miss('zz-perfect')]),
      result('Cy', [one('two-fifths'), one('z-four'), one('a-four')]),
      result('Dee', [one('two-fifths'), one('z-four'), one('a-four')]),
      result('Eve', [one('two-fifths')]),
    ]
    expect(agenda(results).map((item) => [item.id, item.missed, item.of])).toEqual([
      ['zz-perfect', 2, 2], ['a-four', 2, 4], ['z-four', 2, 4], ['half', 1, 2], ['two-fifths', 2, 5],
    ])
  })

  it('handles empty results and applies the default or requested size after ranking', () => {
    const results = [result('Al', ['g', 'f', 'e', 'd', 'c', 'b', 'a'].map((id) => miss(id)))]
    expect(agenda([])).toEqual([])
    expect(agenda([result('Al', [])])).toEqual([])
    expect(agenda(results).map((item) => item.id)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(agenda(results, 0)).toEqual([])
    expect(agenda(results, -1)).toEqual([])
    expect(agenda(results, 1).map((item) => item.id)).toEqual(['a'])
    expect(agenda(results, 20).map((item) => item.id)).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g'])
  })

  it('agrees with an independent search over players and rounds', () => {
    fc.assert(fc.property(fc.array(resultArb, { maxLength: 18 }), fc.integer({ min: 0, max: 10 }), (results, size) => {
      expect(agenda(results)).toEqual(slowAgenda(results))
      expect(agenda(results, size)).toEqual(slowAgenda(results, size))
    }), { seed, numRuns: 2000 })
  })

  it('is unchanged by shuffling results with at most one result per player and day', () => {
    const distinctDays = fc.uniqueArray(resultArb, { maxLength: 18, selector: (r) => `${r.player}/${r.day}` })
    const orders = distinctDays.chain((results) => fc.shuffledSubarray(results, { minLength: results.length, maxLength: results.length })
      .map((shuffled) => ({ results, shuffled })))
    fc.assert(fc.property(orders, fc.integer({ min: 0, max: 10 }), ({ results, shuffled }, size) => {
      expect(agenda(shuffled, size)).toEqual(agenda(results, size))
    }), { seed, numRuns: 2000 })
  })
})

describe('finding the opponent in a result', () => {
  it('matches an exact name', () => {
    expect(opponentIn(['SEN Otters', 'Other'], 'SEN Otters')).toBe('SEN Otters')
  })

  it('matches a name followed by a comma, a space and a map', () => {
    expect(opponentIn(['SEN Otters', 'Other'], 'SEN Otters, Haven')).toBe('SEN Otters')
  })

  it('chooses the longest matching name even when a shorter name also fits', () => {
    expect(opponentIn(['SEN', 'SEN, Haven'], 'SEN, Haven')).toBe('SEN, Haven')
    expect(opponentIn(['SEN', 'SEN, Haven'], 'SEN, Haven, Split')).toBe('SEN, Haven')
    expect(opponentIn(['SEN, Haven', 'SEN'], 'SEN, Haven, Split')).toBe('SEN, Haven')
  })

  it('rejects missing names, partial prefixes and names without the map separator', () => {
    expect(opponentIn([], 'SEN Otters')).toBeNull()
    expect(opponentIn(['SEN'], 'SEN Otters, Haven')).toBeNull()
    expect(opponentIn(['SEN'], 'SEN,Haven')).toBeNull()
    expect(opponentIn(['SEN'], 'SEN, ')).toBeNull()
    expect(opponentIn(['SEN'], 'Other, Haven')).toBeNull()
    expect(opponentIn(['SEN'], 'sen, Haven')).toBeNull()
  })
})