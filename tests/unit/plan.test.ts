import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { gamePlan, type Plan } from '../../src/core/plan.ts'
import { setUps, type Carrier, type League, type PlacedRow, type ScoutMap, type Scouting, type Spotted } from '../../src/core/scout.ts'

const options = { seed: 20261222, numRuns: 500 }
const all = JSON.parse(readFileSync(join(import.meta.dirname, '../../public/data/scout.json'), 'utf8')) as Scouting
const league: League = { defences: 100, sites: { A: 50, B: 40 } }
const map: ScoutMap = { hits: { A: 4, B: 8 }, casts: [], defences: 12, sites: { A: 2, B: 8 }, placed: [], operator: [0, [], []] }
const row = (agent: string, n: number, of: number, site: string, from = `${site} Site`): PlacedRow =>
  [agent, 'Trapwire', 'trap', from, 10, 20, n, of, site]

// Select one item at a time rather than sharing the implementation's ordering code.
const dictionary = (a: string, b: string): number => a.localeCompare(b) || (a < b ? -1 : a > b ? 1 : 0)
function bestFirst<T>(items: T[], before: (a: T, b: T) => boolean): T[] {
  const left = [...items], out: T[] = []
  while (left.length) {
    let best = 0
    for (let i = 1; i < left.length; i++) if (before(left[i]!, left[best]!)) best = i
    out.push(left.splice(best, 1)[0]!)
  }
  return out
}

function oracle(m: ScoutMap, l: League, op: [number, Carrier[]]): Plan | null {
  if (m.defences < 10) return null
  const sites = Object.keys(m.sites)
  const ordered = bestFirst(sites, (a, b) => {
    if (m.sites[a] !== m.sites[b]) return m.sites[a]! < m.sites[b]!
    if (l.sites[a] !== l.sites[b]) return l.sites[a]! < l.sites[b]!
    return dictionary(a, b) < 0
  })
  const go = ordered[0]!
  const spotted = (site: string): Spotted[] => {
    const found: Spotted[] = []
    for (const [agent, ability, kind, from, x, y, n, of, near] of m.placed) {
      if (near === site && near !== '' && n >= 3) found.push({ key: `${agent} ${ability} ${from}`, kind, what: `${agent} ${ability}`, from, at: [x, y], n, of })
    }
    return bestFirst(found, (a, b) => {
      if (a.n !== b.n) return a.n > b.n
      if (a.n * b.of !== b.n * a.of) return a.n * b.of > b.n * a.of
      return dictionary(a.key, b.key) < 0
    })
  }
  const others = bestFirst(sites.filter((s) => s !== go), (a, b) =>
    m.sites[a] === m.sites[b] ? dictionary(a, b) < 0 : m.sites[a]! > m.sites[b]!)
  let carrier: Carrier | undefined
  for (const c of op[1]) if (!carrier || c[1] > carrier[1] || (c[1] === carrier[1] && dictionary(c[0], carrier[0]) < 0)) carrier = c
  return {
    go,
    open: 3 * m.sites[go]! <= m.defences && m.sites[go]! / m.defences <= l.sites[go]! / l.defences,
    wired: [m.sites[go]!, m.defences],
    league: [l.sites[go]!, l.defences],
    first: spotted(go).slice(0, 2),
    elsewhere: others.map((site) => ({ site, wired: [m.sites[site]!, m.defences], expect: spotted(site)[0] ?? null })),
    operator: carrier && carrier[1] >= 3 ? { player: carrier[0], n: carrier[1], of: op[0] } : null,
  }
}

describe('a game plan', () => {
  it('needs ten defence rounds, including exactly ten', () => {
    expect(gamePlan({ ...map, defences: 9, sites: { A: 2, B: 8 } }, league, [0, []])).toBeNull()
    expect(gamePlan({ ...map, defences: 10 }, league, [0, []])).not.toBeNull()
  })

  it('chooses the least wired site and reports its team and league shares', () => {
    expect(gamePlan(map, league, [0, []])).toMatchObject({ go: 'A', wired: [2, 12], league: [50, 100] })
  })

  it('breaks a team tie by the league share before the site letter, then by letter', () => {
    const tied = { ...map, sites: { A: 4, B: 4 } }
    expect(gamePlan(tied, league, [0, []])?.go).toBe('B')
    expect(gamePlan(tied, { ...league, sites: { A: 40, B: 40 } }, [0, []])?.go).toBe('A')
  })

  it('calls a site open at exactly one third but not above it', () => {
    expect(gamePlan({ ...map, sites: { A: 4, B: 8 } }, league, [0, []])?.open).toBe(true)
    expect(gamePlan({ ...map, sites: { A: 5, B: 8 } }, league, [0, []])?.open).toBe(false)
  })

  it('calls a site open only when the team sets it up no more often than all teams do', () => {
    const quarter = { ...map, sites: { A: 3, B: 8 } }
    expect(gamePlan(quarter, { defences: 100, sites: { A: 25, B: 40 } }, [0, []])?.open).toBe(true)
    expect(gamePlan(quarter, { defences: 100, sites: { A: 24, B: 40 } }, [0, []])?.open).toBe(false)
  })

  it('uses the last field for the site, lists three rounds but not two, and ignores empty sites for go and both lists', () => {
    const placed = [row('Empty', 10, 12, '', 'A Site'), row('Twice', 2, 12, 'A'), row('Third', 3, 12, 'A', 'B Site'), row('Else', 4, 12, 'B', 'A Site')]
    const plan = gamePlan({ ...map, sites: { A: 3, B: 4 }, placed }, league, [0, []])!
    expect(plan.go).toBe('A')
    expect(plan.wired).toEqual([3, 12])
    expect(plan.first.map((s) => s.what)).toEqual(['Third Trapwire'])
    expect(plan.elsewhere[0]?.expect?.what).toBe('Else Trapwire')
  })

  it('orders first by rounds, then agent share, then dictionary key, and keeps at most two', () => {
    const placed = [row('Zulu', 5, 10, 'A'), row('Bravo', 5, 8, 'A'), row('Alpha', 5, 8, 'A'), row('More', 6, 12, 'A')]
    const plan = gamePlan({ ...map, sites: { A: 6, B: 8 }, placed }, league, [0, []])!
    expect(plan.first.map((s) => s.what)).toEqual(['More Trapwire', 'Alpha Trapwire'])
    expect(gamePlan({ ...map, sites: { A: 5, B: 8 }, placed: placed.slice(0, 3) }, league, [0, []])?.first.map((s) => s.what)).toEqual(['Alpha Trapwire', 'Bravo Trapwire'])
    expect(gamePlan({ ...map, sites: { A: 5, B: 8 }, placed: [row('Alpha', 5, 8, 'A'), row('alpha', 5, 8, 'A')] }, league, [0, []])?.first.map((s) => s.what)).toEqual(['alpha Trapwire', 'Alpha Trapwire'])
  })

  it('sorts the other sites by wired rounds then letter and expects their highest ranked set-up or null', () => {
    const three = { ...map, sites: { C: 7, B: 7, A: 1 }, placed: [row('Zulu', 5, 12, 'B'), row('Alpha', 5, 8, 'B'), row('Rare', 2, 12, 'C')] }
    const l = { ...league, sites: { A: 1, B: 60, C: 60 } }
    const guards = gamePlan(three, l, [0, []])!.elsewhere
    expect(guards.map((g) => [g.site, g.wired, g.expect?.what ?? null])).toEqual([['B', [7, 12], 'Alpha Trapwire'], ['C', [7, 12], null]])
    const uneven = { ...three, sites: { A: 1, B: 6, C: 7 } }
    expect(gamePlan(uneven, l, [0, []])!.elsewhere.map((g) => g.site)).toEqual(['C', 'B'])
  })

  it('chooses the most frequent Operator carrier by name on a tie, over Operator rounds rather than defence rounds', () => {
    const carriers: Carrier[] = [['Zulu', 4, ['Jett']], ['Alpha', 4, ['Jett']], ['Other', 3, ['Chamber']]]
    expect(gamePlan(map, league, [7, carriers])?.operator).toEqual({ player: 'Alpha', n: 4, of: 7 })
    expect(gamePlan(map, league, [7, [['Other', 5, []], ...carriers.slice(0, 2)]])?.operator).toEqual({ player: 'Other', n: 5, of: 7 })
    expect(gamePlan(map, league, [7, [['Alpha', 4, []], ['alpha', 4, []]]])?.operator?.player).toBe('alpha')
    expect(gamePlan(map, league, [2, [['Alpha', 2, []]]])?.operator).toBeNull()
    expect(gamePlan(map, league, [0, []])?.operator).toBeNull()
    expect(gamePlan(map, league, [3, [['Alpha', 3, []]]])?.operator).toEqual({ player: 'Alpha', n: 3, of: 3 })
  })

  it('makes the same marks as setUps but also considers rows beyond its fourteen-row limit', () => {
    const placed = Array.from({ length: 14 }, (_, i) => row(`Agent${i}`, 3, 12, 'A'))
    placed.push(row('Late', 7, 10, 'A', 'A Main'))
    const m = { ...map, sites: { A: 7, B: 8 }, placed }
    const first = gamePlan(m, league, [0, []])!.first
    expect(first[0]).toEqual(setUps({ ...m, placed: [placed[14]!] })[0])
    expect(first[1]).toEqual(setUps(m).find((s) => s.key === first[1]!.key))
  })

  it('keeps equal keys in the same order without changing its inputs', () => {
    const placed: PlacedRow[] = [
      ['Alpha', 'Trapwire A', 'trap', 'Site', 10, 20, 5, 8, 'A'],
      ['Alpha', 'Trapwire', 'trap', 'A Site', 10, 20, 5, 8, 'A'],
    ]
    const m = { ...map, placed }, op: [number, Carrier[]] = [4, [['Zulu', 4, []], ['Alpha', 4, []]]]
    const before = structuredClone({ m, league, op })
    const result = gamePlan(m, league, op)
    expect(gamePlan({ ...m, placed: [...placed].reverse() }, league, op)).toEqual(result)
    expect({ m, league, op }).toEqual(before)
  })
})

const generated = fc.record({
  defences: fc.integer({ min: 0, max: 60 }),
  three: fc.boolean(),
  counts: fc.tuple(fc.nat(60), fc.nat(60), fc.nat(60)),
  leagueExtra: fc.integer({ min: 0, max: 100 }),
  leagueCounts: fc.tuple(fc.nat(160), fc.nat(160), fc.nat(160)),
  rows: fc.array(fc.tuple(fc.integer({ min: -1, max: 2 }), fc.nat(60), fc.nat(60), fc.integer({ min: 0, max: 1000 }), fc.integer({ min: 0, max: 1000 })), { maxLength: 30 }),
  operator: fc.nat(60),
  carriers: fc.array(fc.nat(60), { maxLength: 5 }),
}).map((v): { m: ScoutMap; l: League; op: [number, Carrier[]] } => {
  const sites = v.three ? ['A', 'B', 'C'] : ['A', 'B']
  const counts = sites.map((_, i) => v.counts[i]! % (v.defences + 1))
  const leagueDefences = v.defences + v.leagueExtra
  const siteCounts = Object.fromEntries(sites.map((s, i) => [s, counts[i]!]))
  const leagueCounts = Object.fromEntries(sites.map((s, i) => [s, counts[i]! + v.leagueCounts[i]! % (leagueDefences - counts[i]! + 1)]))
  const placed: PlacedRow[] = []
  for (const [i, [siteIndex, rawN, rawOf, x, y]] of v.rows.entries()) {
    if (v.defences < 2) continue
    const near = siteIndex >= 0 && siteIndex < sites.length && counts[siteIndex]! >= 2 ? sites[siteIndex]! : ''
    const limit = near ? siteCounts[near]! : v.defences
    const n = 2 + rawN % (limit - 1)
    const of = n + rawOf % (v.defences - n + 1)
    placed.push([`Agent${i % 5}`, 'Ability', 'trap', `Place${i}`, x, y, n, of, near])
  }
  for (const p of placed) p[7] = Math.max(...placed.filter((q) => q[0] === p[0]).map((q) => q[7]))
  const operatorRounds = v.operator % (v.defences + 1)
  const carrierCounts = operatorRounds ? (v.carriers.length ? v.carriers : [0]).map((n) => 1 + n % operatorRounds) : []
  if (carrierCounts.length) carrierCounts[0] = carrierCounts[0]! + Math.max(0, operatorRounds - carrierCounts.reduce((a, b) => a + b, 0))
  return {
    m: { hits: Object.fromEntries(sites.map((s) => [s, 0])), casts: [], defences: v.defences, sites: siteCounts, placed, operator: [operatorRounds, [], []] },
    l: { defences: leagueDefences, sites: leagueCounts },
    op: [operatorRounds, carrierCounts.map((n, i) => [`Player${i}`, n, [`Agent${i}`]])],
  }
})

function bounded(plan: Plan): void {
  const share = ([n, of]: [number, number]) => { expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(of) }
  share(plan.wired)
  share(plan.league)
  for (const s of plan.first) share([s.n, s.of])
  for (const guard of plan.elsewhere) {
    share(guard.wired)
    if (guard.expect) share([guard.expect.n, guard.expect.of])
  }
  if (plan.operator) share([plan.operator.n, plan.operator.of])
}

describe('game plan properties', () => {
  it('agrees with an independent slow oracle on valid two- and three-site maps', () => {
    fc.assert(fc.property(generated, ({ m, l, op }) => {
      const actual = gamePlan(m, l, op)
      expect(actual).toEqual(oracle(m, l, op))
      if (actual) {
        expect([actual.go, ...actual.elsewhere.map((g) => g.site)].sort()).toEqual(Object.keys(m.sites).sort())
        bounded(actual)
      }
    }), options)
  })

  it('agrees on every shipped team and map, with each site exactly once and bounded counts', () => {
    let checked = 0
    for (const [name, team] of Object.entries(all.teams)) for (const [key, m] of Object.entries(team.maps)) {
      checked++
      const l = all.maps[key]!, op = team.defence.operator
      const actual = gamePlan(m, l, op)
      expect(actual, `${name} on ${key}`).toEqual(oracle(m, l, op))
      if (!actual) continue
      expect([actual.go, ...actual.elsewhere.map((g) => g.site)].sort(), `${name} on ${key}`).toEqual(Object.keys(m.sites).sort())
      bounded(actual)
    }
    expect(checked).toBeGreaterThan(0)
  })

  it('does not depend on the order of placed rows or sites', () => {
    const shuffled = generated.chain((input) => fc.tuple(
      fc.shuffledSubarray(input.m.placed, { minLength: input.m.placed.length, maxLength: input.m.placed.length }),
      fc.shuffledSubarray(Object.keys(input.m.sites), { minLength: Object.keys(input.m.sites).length, maxLength: Object.keys(input.m.sites).length }),
    ).map(([placed, sites]) => ({ ...input, placed, sites })))
    fc.assert(fc.property(shuffled, ({ m, l, op, placed, sites }) => {
      const reorder = (record: Record<string, number>) => Object.fromEntries(sites.map((s) => [s, record[s]!]))
      expect(gamePlan({ ...m, placed, sites: reorder(m.sites), hits: reorder(m.hits) }, { ...l, sites: reorder(l.sites) }, op)).toEqual(gamePlan(m, l, op))
    }), { ...options, seed: 20261223 })
  })
})