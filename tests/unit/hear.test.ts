import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { between, cutoff, EARSHOT, level, sounds, type Sound } from '../../src/core/hear.ts'
import type { MapInfo, Model, Play } from '../../src/core/types.ts'
import { clue, flat, maps, model, round, shipped } from './helpers.ts'

const options = { seed: 20261222, numRuns: 100 }

function placed(at: number, kind: string, x: number, y: number, defender = 6): Play['clues'][number] {
  const c = clue(at, kind, [0, 1], { defender })
  c[5] = x
  c[6] = y
  return c
}

// Rebuild the seat and life history without the board's helpers.
function slowSounds(model: Model, map: MapInfo, play: Play): Sound[] {
  const result: Sound[] = []
  for (const [index, c] of play.clues.entries()) {
    const [at, kind, , , , x, y] = c
    if (at <= play.from) continue
    const path = play.paths[play.you]!
    let seat: [number, number] | null = null
    if (path.length) {
      let a = path[0]!
      let b = path[0]!
      for (const step of path) {
        if (step[0] <= play.from) a = step
        else { b = step; break }
        b = step
      }
      const fraction = b[0] > a[0] ? (play.from - a[0]) / (b[0] - a[0]) : 0
      seat = [a[1] + (b[1] - a[1]) * fraction, a[2] + (b[2] - a[2]) * fraction]
    }
    for (const seen of play.clues) {
      if (seen[0] > play.from && seen[0] <= at && seen[4] === play.you && ['fight', 'lost', 'won'].includes(model.kinds[seen[1]]!)) {
        seat = [seen[5], seen[6]]
      }
    }
    const deaths = play.deaths.filter(([time, slot]) => slot === play.you && time <= at)
    const lastDeath = deaths.at(-1)?.[0]
    const living = lastDeath === undefined || at - lastDeath < 0.06 || play.revived.some(([time, slot]) => slot === play.you && time > lastDeath && time <= at)
    const right = seat ? (x - seat[0]) / map.metre : 0
    const up = seat ? (seat[1] - y) / map.metre : 0
    const metres = Math.hypot(right, up)
    const own = seat !== null && living && metres <= EARSHOT
    result.push({ index, at, kind: model.kinds[kind]!, own, metres: own ? metres : 0, right: own ? right : 0, up: own ? up : 0 })
  }
  return result
}

describe('what a player hears', () => {
  it('keeps every clue after the start in clue order, including simultaneous clues', () => {
    const { play } = round({}, { clues: [placed(14, 'smoke', 0, 0), placed(15, 'steps', 0, 0), placed(16, 'fight', 0, 0), placed(16, 'smoke', 0, 0)] })
    expect(sounds(model, flat, play).map(({ index, at, kind }) => ({ index, at, kind }))).toEqual([
      { index: 2, at: 16, kind: 'fight' }, { index: 3, at: 16, kind: 'smoke' },
    ])
  })

  it('uses the reported seat, not the real path, and moves it when a clue places the player', () => {
    const { play } = round({}, { clues: [placed(20, 'smoke', 35, 0), placed(25, 'fight', 50, 0, 5), placed(30, 'smoke', 60, 0)] })
    expect(sounds(model, flat, play).map(({ metres, right }) => [metres, right])).toEqual([[20, 20], [0, 0], [10, 10]])
  })

  it('measures metres to the right and upwards on the drawn map', () => {
    const { play } = round({}, { clues: [placed(20, 'smoke', 21, -8), placed(21, 'smoke', 9, 8)] })
    expect(sounds(model, { ...flat, metre: 2 }, play)[0]).toEqual({ index: 0, at: 20, kind: 'smoke', own: true, metres: 5, right: 3, up: 4 })
    expect(sounds(model, { ...flat, metre: 2 }, play)[1]).toEqual({ index: 1, at: 21, kind: 'smoke', own: true, metres: 5, right: -3, up: -4 })
  })

  it('hears exactly 30 metres away, but receives a further clue over the radio', () => {
    const { play } = round({}, { clues: [placed(20, 'smoke', 45, 0), placed(21, 'smoke', 45.01, 0)] })
    expect(sounds(model, flat, play).map(({ own, metres, right, up }) => ({ own, metres, right, up }))).toEqual([
      { own: true, metres: 30, right: 30, up: 0 }, { own: false, metres: 0, right: 0, up: 0 },
    ])
  })

  it('uses the radio when the seat has no known position', () => {
    const paths = round().play.paths.map(() => [])
    const { play } = round({}, { paths, clues: [placed(20, 'smoke', 0, 0)] })
    expect(sounds(model, flat, play)[0]).toEqual({ index: 0, at: 20, kind: 'smoke', own: false, metres: 0, right: 0, up: 0 })
  })

  it('hears the clue at death, uses the radio while dead, and hears again after revival', () => {
    const { play } = round({}, { deaths: [[20, 5], [30, 5]], revived: [[25, 5]], clues: [20, 21, 25, 29, 30, 31].map((at) => placed(at, 'smoke', 15, 0)) })
    expect(sounds(model, flat, play).map((s) => s.own)).toEqual([true, false, true, true, true, false])
  })
})

it('lets every shipped defender hear the fight they die in, although the pack rounds the two times differently', () => {
  let deaths = 0
  for (const r of shipped)
    for (const [index, c] of r.play.clues.entries()) {
      if (model.kinds[c[1]] !== 'lost' || c[0] <= r.play.from) continue
      const heard = sounds(model, maps[r.map]!, { ...r.play, you: c[4] }).find((s) => s.index === index)!
      expect(heard, `${r.id} at ${c[0]}`).toMatchObject({ own: true, metres: 0 })
      deaths++
    }
  expect(deaths).toBeGreaterThan(10)
})

describe('playing sounds as the clock advances', () => {
  it('includes the end of a step but not its start', () => {
    const { play } = round({}, { clues: [placed(16, 'smoke', 15, 0), placed(20, 'steps', 15, 0), placed(20, 'smoke', 15, 0), placed(21, 'smoke', 15, 0)] })
    const all = sounds(model, flat, play)
    expect(between(all, 16, 20)).toEqual(all.slice(1, 3))
    expect(between(all, 20, 20)).toEqual([])
    expect(between(all, 20, 21)).toEqual(all.slice(3))
  })

  it('plays every sound exactly once for random steps in every shipped round', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 10000 }), { maxLength: 30 }), (cuts) => {
      for (const r of shipped) {
        const all = sounds(model, maps[r.map]!, r.play)
        const random = cuts.map((n) => r.play.from + (r.hit - r.play.from) * n / 10000)
        for (const steps of [random, [...random, ...all.map((s) => s.at)]]) {
          const times = [r.play.from, ...steps, r.hit].sort((a, b) => a - b)
          const heard = times.slice(1).flatMap((to, i) => between(all, times[i]!, to))
          expect(heard).toEqual(all)
        }
      }
    }), options)
  })
})

it('agrees with an independent reconstruction for every shipped round and every defender', () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: 4 }), (offset) => {
    for (const r of shipped) for (let i = 0; i < 5; i++) {
      const play = { ...r.play, you: 5 + (i + offset) % 5 }
      expect(sounds(model, maps[r.map]!, play)).toEqual(slowSounds(model, maps[r.map]!, play))
    }
  }), options)
})

describe('distance effects', () => {
  it('fades from full level to one tenth at earshot and no further', () => {
    expect(level(0)).toBe(1)
    expect(level(EARSHOT / 2)).toBeGreaterThan(0.1)
    expect(level(EARSHOT / 2)).toBeLessThan(1)
    expect(level(EARSHOT)).toBe(0.1)
    expect(level(EARSHOT + 100)).toBe(0.1)
    expect(level(-1)).toBe(1)
  })

  it('lowers the cutoff by the same factor for equal steps, stopping at earshot', () => {
    expect(cutoff(0)).toBe(14000)
    expect(cutoff(EARSHOT)).toBeCloseTo(1200, 10)
    expect(cutoff(EARSHOT + 100)).toBeCloseTo(1200, 10)
    expect(cutoff(0) / cutoff(10)).toBeCloseTo(cutoff(10) / cutoff(20), 12)
    expect(cutoff(10) / cutoff(20)).toBeCloseTo(cutoff(20) / cutoff(30), 12)
    expect(cutoff(-1)).toBe(14000)
  })

  it('never increases either effect as distance grows', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 10000 }), fc.integer({ min: 0, max: 10000 }), (a, b) => {
      const near = Math.min(a, b) / 100
      const far = Math.max(a, b) / 100
      expect(level(near)).toBeGreaterThanOrEqual(level(far))
      expect(level(far)).toBeGreaterThanOrEqual(0)
      expect(cutoff(near)).toBeGreaterThanOrEqual(cutoff(far))
      if (near < far && far <= EARSHOT) {
        expect(level(near)).toBeGreaterThan(level(far))
        expect(cutoff(near)).toBeGreaterThan(cutoff(far))
      }
    }), options)
  })
})
