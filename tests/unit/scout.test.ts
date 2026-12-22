import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { apart, casts, giveAways, operators } from '../../src/core/scout.ts'
import { givenAwayBy } from '../../src/core/set.ts'
import { clue, flat, maps, model, round, shipped } from './helpers.ts'

const test = { flat }

describe('what gave the site away', () => {
  it('counts every round once, under the clue that carried it, the most frequent first', () => {
    const ways = giveAways(model, maps, shipped)
    expect(ways.flatMap((w) => w.rounds.map((r) => r.id)).sort()).toEqual(shipped.map((r) => r.id).sort())
    expect(ways.map((w) => w.rounds.length)).toEqual(ways.map((w) => w.rounds.length).sort((a, b) => b - a))
    for (const w of ways) for (const r of w.rounds) expect(givenAwayBy(model, maps[r.map]!, r)).toBe(w.kind)
  })
  it('gives the median time before the hit', () => {
    const smoke = (id: string, hit: number) => round({ id, hit, tell: 30 }, { clues: [clue(30, 'smoke', [0, 5])] })
    const [way] = giveAways(model, test, [smoke('a', 38), smoke('b', 40), smoke('c', 60)])
    expect(way).toMatchObject({ kind: 'smoke', lead: 10 })
  })
})

it('utility leaves out steps, fights and kills, and comes in order of time before the hit', () => {
  const r = round({}, { clues: [clue(20, 'steps', [0, 1]), clue(25, 'smoke', [0, 1]), clue(26, 'fight', [0, 1]), clue(27, 'lost', [0, 1]), clue(28, 'won', [0, 1]), clue(35, 'flash', [0, 1])] })
  expect(casts(model, [r]).map((c) => [c.kind, c.before])).toEqual([['smoke', 15], ['flash', 5]])
})

it('names who carried the Operator, in the rounds where someone did', () => {
  const rows = operators([round({ id: 'a' }), round({ id: 'b' }, { operator: [2, 4] })])
  expect(rows.map((o) => [o.round.id, o.on])).toEqual([['b', ['Neon', 'Raze']]])
})

describe('marks on the map', () => {
  it('that do not overlap stay where they are', () => expect(apart([[0, 0], [50, 0]], 40)).toEqual([[0, 0], [50, 0]]))
  it('end up a mark apart, even from the same spot', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.integer({ min: 0, max: 60 }), fc.integer({ min: 0, max: 60 })), { maxLength: 9 }), (points) => {
        const out = apart(points, 20)
        for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) expect(Math.hypot(out[i]![0] - out[j]![0], out[i]![1] - out[j]![1])).toBeGreaterThan(19)
      }),
    )
  })
})
