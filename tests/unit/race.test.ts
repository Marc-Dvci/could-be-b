import { describe, expect, it } from 'vitest'
import { judge } from '../../src/core/call.ts'
import { race, won } from '../../src/core/race.ts'
import { needed, rotation } from '../../src/core/rotation.ts'
import { alive, where } from '../../src/core/round.ts'
import { maps, round, shipped, still } from './helpers.ts'

describe('the players a call sends', () => {
  const slots = (r: ReturnType<typeof round>, at: number) => rotation(r.play, at).map((x) => x.slot)
  it('are the three quickest, the quickest first', () => {
    const r = round({}, { runs: [[[0, 9, []]], [[0, 3, []]], [[0, 5, []]], [[0, 4, []]], [[0, 30, []]]] })
    expect(slots(r, 20)).toEqual([6, 8, 7])
    expect(needed(rotation(r.play, 20))).toBe(5)
  })
  it('are two in a round where a third could not have made it', () => expect(slots(round({}, { crowd: 2 }), 20)).toEqual([5, 6]))
  it('are alive at the moment of the call, and a revive brings a player back', () => {
    const r = round({}, { deaths: [[20, 5]], revived: [[25, 5]] })
    expect([slots(r, 19), slots(r, 21), slots(r, 26)]).toEqual([[5, 6, 7], [6, 7, 8], [5, 6, 7]])
  })
  it('are nobody once every defender is dead, and then no call is in time', () => {
    const r = round({}, { deaths: [5, 6, 7, 8, 9].map((slot) => [18, slot]) })
    expect(rotation(r.play, 20)).toEqual([])
    expect(judge(r, [{ t: 20, site: 'B', sure: true }]).verdict).toBe('late')
  })
  it('start from where they stand when it is made, between two sightings too', () => {
    const r = round({}, { runs: [[[0, 10, [[100, 0]]], [40, 6, [[100, 0]]]], ...still().slice(1)] })
    const you = rotation(r.play, 10).find((x) => x.slot === 5)!
    expect([you.seconds, you.way]).toEqual([9, [[10, 0], [100, 0]]])
  })

  it('agree with a slow count on every shipped round, second by second', () => {
    for (const r of shipped)
      for (let at = r.play.from; at < r.hit; at++) {
        const slow = [5, 6, 7, 8, 9].filter((s) => alive(r.play, s, at)).map((slot) => {
          const steps = r.play.runs[slot - 5]!, after = steps.find(([t]) => t > at), before = steps.filter(([t]) => t <= at).at(-1) ?? steps[0]!
          return { slot, s: after && before[0] <= at ? before[1] + ((after[1] - before[1]) * (at - before[0])) / (after[0] - before[0]) : before[1] }
        }).sort((a, b) => a.s - b.s).slice(0, r.play.crowd)
        const fast = rotation(r.play, at)
        expect(fast.map((x) => x.seconds.toFixed(0)), `${r.id} at ${at}`).toEqual(slow.map((x) => (Math.round(x.s * 10) / 10).toFixed(0)))
        for (const x of fast) expect(x.way[0]).toEqual(where(r.play.paths[x.slot]!, at))
      }
  })
  it('end at the site that was hit, and never run faster than the straight line allows', () => {
    for (const r of shipped)
      for (const { seconds, way } of rotation(r.play, r.tell!)) {
        const map = maps[r.map]!, [x, y] = map.sites[r.site]!
        expect(way.at(-1), r.id).toEqual([x, y])
        const straight = Math.hypot(way[0]![0] - x, way[0]![1] - y) / map.metre / 6.75
        expect(seconds + 0.5, r.id).toBeGreaterThan(straight)
      }
  })
})

// the hit comes at 40 s and three defenders need 6 s
describe('a call against the defence that played the round', () => {
  it.each([
    ['earlier than they were there', 38, 12, true],
    ['at the same moment', 34, 12, false],
    ['later than they were there', 30, 12, false],
    ['they were never there', null, 7, true],
  ])('is ahead or not: %s', (_, arrived, bought, ahead) => expect(race(round({ arrived }), 'in time', bought)?.ahead).toBe(ahead))

  it('counts the run to the site, not only the call', () => {
    expect(race(round({ arrived: 32 }), 'in time', 13)).toMatchObject({ call: 7, real: 8, ahead: false })
  })
  it('gives a defence that came in the last three seconds its real time', () => {
    expect(race(round({ came: null, arrived: 38 }), 'in time', 7)).toMatchObject({ call: 1, real: 2, ahead: false })
  })
  it('compares to the tenth of a second, as shown', () => {
    expect(race(round({ arrived: 34, hit: 41.9 }, { runs: still(6.4) }), 'in time', 41.9 - 27.6)).toMatchObject({ call: 7.9, real: 7.9, ahead: false })
  })
  it('a call that came too late is never ahead, even of a defence that was not there', () => {
    expect(race(round(), 'late', 4)).toMatchObject({ call: -2, real: null, ahead: false })
  })
  it('a wrong call and no call run no race', () => {
    expect([race(round(), 'wrong', 0), race(round(), 'no call', 0)]).toEqual([null, null])
  })
  it('counts the rounds won, and leaves out rounds that are not in the set', () => {
    const set = [round({ id: 'a' }), round({ id: 'b', arrived: 20 })]
    const reps = ['a', 'b', 'c'].map((id) => ({ id, verdict: 'in time' as const, bought: 10 }))
    expect(won(set, reps)).toBe(1)
  })
  it('a call at the moment the clues were enough is in time on every shipped round', () => {
    for (const r of shipped) {
      const o = judge(r, [{ t: r.tell!, site: r.site, sure: false }])
      expect(o.verdict, r.id).toBe('in time')
      expect(race(r, o.verdict, o.bought)!.call, r.id).toBeGreaterThanOrEqual(0)
    }
  })
  it('a call after two of the first three players died sends the ones who are left', () => {
    const r = shipped.find((x) => x.id === '6f7daba1')!
    const early = rotation(r.play, r.tell!).map((x) => x.slot), late = rotation(r.play, 35).map((x) => x.slot)
    expect(early).toContain(5)
    expect(late).not.toContain(5)
    expect(late).not.toContain(6)
  })
})
