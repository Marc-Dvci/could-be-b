import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { apart, beforeHits, held, inside, fewestSetUps, loudest, practisable, roundWith, setUps, sitesHit, type Scouting, type ScoutMap, type ScoutTeam } from '../../src/core/scout.ts'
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
})

const map: ScoutMap = {
  hits: { A: 3, B: 9 },
  casts: [['B', 'Omen', 'Dark Cover', 'smoke', 'B Main', 10, 20, 5], ['A', 'Sova', 'Recon Bolt', 'scan', 'A Main', 1, 2, 2]],
  defences: 20,
  sites: { A: [6, 5, 1], B: [15, 4, 3] },
  placed: [['Cypher', 'Trapwire', 'trap', 'B Site', 5, 6, 7, 12]],
  operator: [4, [['A Site', 1, 1, 3], ['Mid Top', 2, 2, 1]], []],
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
  it('opens on the site they hit most', () => expect(sitesHit(map)).toEqual(['B', 'A']))
})

describe('the site with the fewest set-ups', () => {
  it('is the one with a set-up in the fewest rounds, when that is a third of them or less', () => {
    expect(fewestSetUps(map)).toBe('A')
    expect(fewestSetUps({ ...map, defences: 18 })).toBe('A')
    expect(fewestSetUps({ ...map, defences: 17 })).toBeNull()
  })
  it('is not named on fewer than ten rounds', () => expect(fewestSetUps({ ...map, defences: 9, sites: { A: [0, 1, 0], B: [5, 2, 1] } })).toBeNull())
  it('is A for SEN Otters on Lotus: set up in 4 of 28 rounds, attacked 7 times and never held, as the texts say', () => {
    const lotus = all.teams['SEN Otters']!.maps['lotus']!
    expect([fewestSetUps(lotus), lotus.defences, lotus.sites['A']]).toEqual(['A', 28, [4, 7, 0]])
  })
  it('never counts more rounds held than attacks, nor more set-ups than rounds', () => {
    for (const t of teams) for (const m of Object.values(t.maps)) for (const [wired, faced, kept] of Object.values(m.sites)) {
      expect(kept).toBeLessThanOrEqual(faced)
      expect(wired).toBeLessThanOrEqual(m.defences)
    }
  })
})

describe('what repeats', () => {
  const { own, operator } = all.repeats
  it('is a team’s own trap spot in 40% of the next match’s rounds against 22% for the league’s, as the texts say', () => {
    expect([own.again, own.league].map((v) => Math.round(v * 100))).toEqual([40, 22])
    expect([own.cases, own.teams]).toEqual([475, 53])
    expect(own.gain[1]).toBeGreaterThan(0)
  })
  it('is the player who carries the Operator, in 67% of the rounds with one', () => expect(Math.round(operator.share * 100)).toBe(67))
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
