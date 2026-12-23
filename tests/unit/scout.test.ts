import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { apart, beforeHits, held, inside, loudest, practisable, roundWith, setUps, sitesHit, whoIn, type Scouting, type ScoutMap, type ScoutTeam } from '../../src/core/scout.ts'
import { givenAwayBy } from '../../src/core/set.ts'
import { clue, flat, gaps, maps, model, round, shipped } from './helpers.ts'

const all = JSON.parse(readFileSync(join(import.meta.dirname, '../../public/data/scout.json'), 'utf8')) as Scouting
const teams = Object.values(all.teams)
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0)

describe('the shipped totals', () => {
  it('cover the attacks the read was tested on, and the same number of clear ones as the first page', () => {
    expect(sum(teams.map((t) => t.attack.hits))).toBe(gaps.all.test.hits)
    expect(sum(teams.map((t) => t.attack.clear))).toBe(gaps.all.clear)
  })
  it('count every clear attack under one clue', () => {
    for (const { attack } of teams) expect(sum(attack.ways.map((w) => w[1]))).toBe(attack.clear)
  })
  it('never count more rounds than were played', () => {
    for (const t of teams) {
      expect(sum(Object.values(t.maps).map((m) => m.defences))).toBe(t.defence.rounds)
      expect(sum(Object.values(t.maps).map((m) => m.operator[0]))).toBe(t.defence.operator[0])
      expect(sum(t.defence.holders.map((h) => h[2]))).toBe(sum(t.defence.operator[1].map((c) => c[1])))
      for (const [, , n, of] of t.defence.holders) { expect(n).toBeLessThanOrEqual(of); expect(of).toBeLessThanOrEqual(t.defence.operator[0]) }
      for (const m of Object.values(t.maps)) {
        for (const c of m.casts) expect(c[7]).toBeLessThanOrEqual(m.hits[c[0]]!)
        for (const p of m.placed) { expect(p[6]).toBeLessThanOrEqual(p[7]); expect(p[7]).toBeLessThanOrEqual(m.defences) }
      }
    }
  })
  it('add up to the all-teams line for the Operator', () => {
    for (const w of [0, 1] as const) for (const i of [0, 1] as const) expect(sum(teams.map((t) => t.defence.ahead[w][i]))).toBe(all.ahead[w][i])
  })
  it('hold totals only: no round, no time of day and no path', () => {
    expect(JSON.stringify(all)).not.toMatch(/"(id|round|t|paths|clues|date)":/)
  })
  it('have a drawn map for every map a team played', () => {
    for (const t of teams) for (const key of Object.keys(t.maps)) expect(maps[key]?.outline).toBeTruthy()
  })
  it('SEN Otters on Haven: a Cypher Trapwire from C Site in 26 of 46 rounds, as the texts say', () => {
    const top = setUps(all.teams['SEN Otters']!.maps['haven']!)[0]!
    expect([top.what, top.from, top.n, top.of]).toEqual(['Cypher Trapwire', 'C Site', 26, 46])
  })
  it('SEN Otters held the Operator in front of the site 20 of 35 times early and 12 of 35 later, as the texts say', () => {
    expect(all.teams['SEN Otters']!.defence.ahead).toEqual([[20, 35], [12, 35]])
  })
  it('oasis held it in front of the site 12 of 18 times early and 8 of 18 later, as the texts say', () => {
    expect(all.teams['SEN Otters']!.defence.each['oasis']).toEqual([[12, 18], [8, 18]])
  })
  it('each player’s share in front of the site adds up to the team’s', () => {
    for (const t of teams) for (const w of [0, 1] as const) for (const i of [0, 1] as const)
      expect(sum(Object.values(t.defence.each).map((e) => e[w][i]))).toBe(t.defence.ahead[w][i])
  })
  it('the players’ places on a map cover the team’s, and nobody who never had an Operator is listed', () => {
    for (const t of teams) {
      const armed = new Set(t.defence.operator[1].map(([player]) => player))
      for (const m of Object.values(t.maps)) {
        for (const player of Object.keys(m.carriers)) expect(armed.has(player)).toBe(true)
        for (const w of [0, 1] as const) for (const [from, , , n] of m.operator[w === 0 ? 1 : 2]) {
          const one = Object.values(m.carriers).flatMap((s) => s[w]).filter((s) => s[0] === from).map((s) => s[3])
          // two players in one place count once for the team and once each
          expect(sum(one)).toBeGreaterThanOrEqual(n)
          expect(Math.max(...one)).toBeLessThanOrEqual(n)
        }
      }
    }
  })
})

const map: ScoutMap = {
  hits: { A: 3, B: 9 },
  casts: [['B', 'Omen', 'Dark Cover', 'smoke', 'B Main', 10, 20, 5], ['A', 'Sova', 'Recon Bolt', 'scan', 'A Main', 1, 2, 2]],
  defences: 20,
  sites: { A: 6, B: 15 },
  placed: [['Cypher', 'Trapwire', 'trap', 'B Site', 5, 6, 7, 12, 'B']],
  operator: [4, [['A Site', 1, 1, 3], ['Mid Top', 2, 2, 1]], []],
  carriers: { ana: [[['A Site', 1, 1, 1], ['Mid Top', 2, 2, 1]], []], bo: [[['A Site', 1, 1, 2]], []] },
}

describe('what the map shows', () => {
  it('counts utility over the attacks on that site only', () => {
    expect(beforeHits(map, 'B').map((m) => [m.what, m.from, m.n, m.of])).toEqual([['Omen Dark Cover', 'B Main', 5, 9]])
    expect(beforeHits(map, 'C')).toEqual([])
  })
  it('counts a set-up over the rounds its agent played', () => expect(setUps(map)[0]).toMatchObject({ n: 7, of: 12 }))
  it('counts Operator spots over the rounds it was held', () => {
    expect(held(map, 0).map((s) => [s.from, s.n, s.of])).toEqual([['A Site', 3, 4], ['Mid Top', 1, 4]])
    expect(held(map, 1)).toEqual([])
  })
  it('shows one agent’s utility, or one player’s Operator, and counts over what is shown', () => {
    expect(setUps(map, 'Cypher')).toHaveLength(1)
    expect(setUps(map, 'Killjoy')).toEqual([])
    expect(beforeHits(map, 'B', 'Sova')).toEqual([])
    expect(held(map, 0, 'ana').map((s) => [s.from, s.n, s.of])).toEqual([['A Site', 1, 2], ['Mid Top', 1, 2]])
    expect(held(map, 0, 'nobody')).toEqual([])
  })
  it('offers only names that have something to show, the most frequent first', () => {
    expect(whoIn(map, 'set-ups')).toEqual(['Cypher'])
    expect(whoIn(map, { site: 'A' })).toEqual(['Sova'])
    expect(whoIn(map, 0)).toEqual(['ana', 'bo'])
    expect(whoIn(map, 1)).toEqual([])
  })
  it('opens on the site they hit most', () => expect(sitesHit(map)).toEqual(['B', 'A']))
})

describe('set-ups near a site', () => {
  it('never count more rounds than were played, for a team or for all of them', () => {
    for (const t of teams) for (const m of Object.values(t.maps)) for (const wired of Object.values(m.sites)) expect(wired).toBeLessThanOrEqual(m.defences)
  })
  it('add up over the teams to the line of all teams', () => {
    for (const [key, league] of Object.entries(all.maps)) {
      const played = teams.flatMap((t) => t.maps[key] ?? [])
      expect(sum(played.map((m) => m.defences)), key).toBe(league.defences)
      for (const [site, n] of Object.entries(league.sites)) expect(sum(played.map((m) => m.sites[site]!)), `${key} ${site}`).toBe(n)
    }
  })
  it('name a site only within 30 m of its centre, only one of the map, and never another one than the callout does', () => {
    for (const t of teams) for (const [key, m] of Object.entries(t.maps)) for (const [, , , from, x, y, , , near] of m.placed) {
      const map = maps[key]!
      const named = from.split(' ')[0]!
      if (near && named in map.sites) expect(near, `${key} ${from}`).toBe(named)
      if (near) expect(Math.hypot(x - map.sites[near]![0], y - map.sites[near]![1]) / map.metre).toBeLessThan(30.5)
      else expect(near).toBe('')
    }
  })
})

describe('what repeats', () => {
  const { own, operator, attacks, spots, guarded, attacked, kept, won } = all.repeats
  it('is a team’s own trap spot in 40% of the next match’s rounds against 22% for the league’s, as the texts say', () => {
    expect([own.again, own.league].map((v) => Math.round(v * 100))).toEqual([40, 22])
    expect([own.cases, own.teams]).toEqual([475, 53])
    expect(own.gain[1]).toBeGreaterThan(0)
  })
  it('is the agent the Operator goes with: right in 89% of the next match’s rounds with one, 66% for the player who had it most, as the texts say', () => {
    expect([operator.agent, operator.player].map((v) => Math.round(v * 100))).toEqual([89, 66])
    expect(operator.gain[1]).toBeGreaterThan(0)
  })
  it('is how often a team sets up a site, and not how often it attacks one, on the same sites and by the same rule', () => {
    expect(guarded.from).toBeGreaterThan(0)
    expect(attacked.from < 0 && attacked.to > 0).toBe(true)
  })
  it('is not the site a team attacks: by the same test 39% against 45% for the league’s, as the texts say', () => {
    expect([attacks.again, attacks.league].map((v) => Math.round(v * 100))).toEqual([39, 45])
    expect([attacks.cases, attacks.teams]).toEqual([122, 35])
    expect(attacks.gain[2]).toBeLessThan(0)
  })
  it('is not the callout the Operator is held from: 15% against 20%', () => {
    expect([spots.again, spots.league].map((v) => Math.round(v * 100))).toEqual([15, 20])
    expect(spots.gain[0]).toBeLessThan(0)
  })
  it('is not how often a site is held once attacked', () => {
    expect(kept.from < 0 && kept.to > 0).toBe(true)
  })
  it('pays: attackers won 65% of attacks on a site with nothing set up near it, 59% otherwise', () => {
    expect([won.open, won['set up']].map(([n, of]) => Math.round((100 * n) / of))).toEqual([65, 59])
    expect(won['same site']).toBeGreaterThan(0)
  })
})

describe('the headline', () => {
  const team = (clear: number, ways: [string, number, number][]) => ({ attack: { clear, ways } }) as unknown as ScoutTeam
  it.each<[string, number, [string, number, number][], string[]]>([
    ['names the clear leader', 20, [['steps', 9, 1], ['smoke', 5, 1]], ['Running steps']],
    ['names both when two tie', 20, [['steps', 9, 1], ['smoke', 9, 1], ['scan', 2, 1]], ['Running steps', 'Smokes']],
    ['names none when three tie', 20, [['steps', 5, 1], ['smoke', 5, 1], ['scan', 5, 1]], []],
    ['says so when silence leads', 20, [['silence', 9, 1], ['smoke', 5, 1]], ['Silence elsewhere']],
    ['says nothing on fewer than ten attacks', 9, [['steps', 9, 1]], []],
  ])('%s', (_, clear, ways, names) => expect(loudest(team(clear, ways))).toEqual(names))
})

describe('from a total to a round', () => {
  it('offers practice only for the clues that carry a round of the pack', () => {
    const kinds = practisable(model, maps, shipped)
    for (const r of shipped) expect(kinds.has(givenAwayBy(model, maps[r.map]!, r))).toBe(true)
    expect(practisable(model, { flat }, [])).toEqual(new Set())
  })
  it('finds a round with the same ability from the same place before a hit on the same site', () => {
    const r = round({}, { clues: [clue(25, 'smoke', [0, 1], { ability: 'Dark Cover' })] })
    expect(roundWith([r], 'flat', 'B', { what: 'Omen Dark Cover', from: 'B Main' })).toBe(r)
    expect(roundWith([r], 'flat', 'A', { what: 'Omen Dark Cover', from: 'B Main' })).toBeUndefined()
    expect(roundWith([r], 'flat', 'B', { what: 'Omen Dark Cover', from: 'A Main' })).toBeUndefined()
  })
})

describe('marks on the map', () => {
  it('that do not overlap stay where they are', () => expect(apart([[0, 0], [50, 0]], 40)).toEqual([[0, 0], [50, 0]]))
  it('stay on the drawn map', () => expect([[-5, 50], [120, 130], [40, 60]].map((p) => inside(p as [number, number], [0, 0, 100, 100]))).toEqual([[0, 50], [100, 100], [40, 60]]))
  it('part without changing the original points', () => {
    const points: [number, number][] = [[0, 0], [10, 0]]
    expect(apart(points, 20)).toEqual([[-5, 0], [15, 0]])
    expect(points).toEqual([[0, 0], [10, 0]])
  })
  it('end up a mark apart, even from the same spot', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.integer({ min: 0, max: 60 }), fc.integer({ min: 0, max: 60 })), { maxLength: 9 }), (points) => {
        const out = apart(points, 20)
        for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) expect(Math.hypot(out[i]![0] - out[j]![0], out[i]![1] - out[j]![1])).toBeGreaterThan(19)
      }),
    )
  })
})
