import { describe, expect, it } from 'vitest'
import { judge } from '../../src/core/call.ts'
import { race, won } from '../../src/core/race.ts'
import { round, shipped } from './helpers.ts'

// the hit comes at 40 s and three defenders need 6 s
describe('a call against the defence that played the round', () => {
  it.each([
    ['earlier than they were there', 38, 12, true],
    ['at the same moment', 34, 12, false],
    ['later than they were there', 30, 12, false],
    ['they were not there in time', null, 7, true],
  ])('is ahead or not: %s', (_, came, bought, ahead) => expect(race(round({ came }), 'in time', bought)?.ahead).toBe(ahead))

  it('counts the run to the site, not only the call', () => {
    expect(race(round({ came: 32 }), 'in time', 13)).toEqual({ call: 7, real: 8, ahead: false })
  })
  it('compares to the tenth of a second, as shown', () => {
    expect(race(round({ came: 34, hit: 41.9 }, { need: 6.4 }), 'in time', 41.9 - 27.6)).toEqual({ call: 7.9, real: 7.9, ahead: false })
  })
  it('a call that came too late is never ahead, even of a defence that was not there', () => {
    expect(race(round(), 'late', 4)).toEqual({ call: -2, real: null, ahead: false })
  })
  it('a wrong call and no call run no race', () => {
    expect([race(round(), 'wrong', 0), race(round(), 'no call', 0)]).toEqual([null, null])
  })
  it('counts the rounds won, and leaves out rounds that are not in the set', () => {
    const set = [round({ id: 'a' }), round({ id: 'b', came: 20 })]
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
})

describe('the rotation a call makes possible', () => {
  it('ends at the site for as many players as the verdict counts, the last one at the time it needs', () => {
    for (const r of shipped) {
      const { ways, crowd, need, last, deaths } = r.play
      expect(ways, r.id).toHaveLength(crowd)
      expect(ways.at(-1)!.slice(0, 2), r.id).toEqual([last, need])
      expect(ways.map((w) => w[1]), r.id).toEqual(ways.map((w) => w[1]).sort((a, b) => a - b))
      expect(new Set(ways.map((w) => w[2].at(-1)!.join())).size, r.id).toBe(1)
      for (const [slot] of ways) expect(deaths.some(([t, p]) => p === slot && t <= r.tell! - 0.1) && !r.play.revived.length, r.id).toBe(false)
    }
  })
})
