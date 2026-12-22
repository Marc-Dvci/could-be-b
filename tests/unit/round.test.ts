import { describe, expect, it } from 'vitest'
import { alive, clock, diedAt, hiddenByKill, living, reported, shown, stands, walked, where } from '../../src/core/round.ts'
import { clue, flat, model, round, shipped } from './helpers.ts'

const path: [number, number, number][] = [[0, 0, 0], [10, 100, 0], [20, 100, 50]]

describe('where a player is', () => {
  it.each([[0, [0, 0]], [5, [50, 0]], [10, [100, 0]], [15, [100, 25]], [99, [100, 50]]])('at %d s', (t, at) => expect(where(path, t)).toEqual(at))
  it('is unknown without a sighting', () => expect(where([], 5)).toBeNull())
  it('is the first sighting before it was made', () => expect(where([[4, 7, 8]], 1)).toEqual([7, 8]))
})

it('a walked route keeps its corners and ends where the player is', () => {
  expect(walked(path, 5, 15)).toEqual([[50, 0], [100, 0], [100, 25]])
})

describe('who is alive', () => {
  const { play } = round({}, { deaths: [[12, 6], [20, 1]] })
  it('a player is gone from the moment of death', () => expect([alive(play, 6, 11.9), alive(play, 6, 12)]).toEqual([true, false]))
  it('counts both sides', () => expect(living(play, 25)).toEqual({ us: 4, them: 4 }))
  it('a revived player is back until the next death', () => {
    const { play } = round({}, { deaths: [[12, 6], [30, 6]], revived: [[20, 6]] })
    expect([11, 12, 19.9, 20, 29, 30, 99].map((t) => alive(play, 6, t))).toEqual([true, false, false, true, true, false, false])
    expect([15, 25, 40].map((t) => diedAt(play, 6, t))).toEqual([12, null, 30])
    expect(living(play, 25).us).toBe(5)
  })
})

describe('clues on the board', () => {
  const { play } = round({}, { clues: [clue(10, 'smoke', [0, 1]), clue(12, 'fight', [0, 1], { defender: 7 }), clue(12.4, 'lost', [0, 1], { defender: 7 }), clue(13, 'fight', [0, 1], { defender: 8 })] })
  it('appear when they happen and fade without disappearing', () => {
    expect(shown(model, play, 9.9)).toHaveLength(0)
    expect(shown(model, play, 10)[0]!.ink).toBe(1)
    expect(shown(model, play, 90)[0]!.ink).toBeGreaterThan(0.1)
  })
  it('show a fight that ended in a kill once, as the kill', () => {
    expect(shown(model, play, 14).map((s) => s.kind)).toEqual(['smoke', 'lost', 'fight'])
    expect(hiddenByKill(model, play.clues, 3)).toBe(false)
  })
  it('show a new fight that starts after a kill', () => {
    const { play } = round({}, { clues: [clue(10, 'won', [0, 1], { defender: 7 }), clue(11, 'fight', [0, 1], { defender: 7 }), clue(12, 'lost', [0, 1], { defender: 7 })] })
    expect(shown(model, play, 11.5).map((s) => s.kind)).toEqual(['won', 'fight'])
    expect(shown(model, play, 12).map((s) => s.kind)).toEqual(['won', 'lost'])
  })
  it('show the fight itself until the kill comes', () => {
    expect(shown(model, play, 12.2).map((s) => s.kind)).toEqual(['smoke', 'fight'])
  })
})

it('names the nearest place for each living defender, and says which one is you', () => {
  const map = { ...flat, callouts: [['A Main', 0, 0], ['B Main', 90, 0]] as [string, number, number][] }
  const { play } = round({}, { deaths: [[12, 6]] })
  expect(stands(model, map, play, 16)[0]).toBe('you, Viper, near A Main')
  expect(stands(model, map, play, 39)).toEqual(['you, Viper, near A Main', 'Sage near A Main', 'Jett near A Main', 'Yoru near A Main'])
})

describe('teammates on the live board', () => {
  const { play } = round({}, { clues: [clue(10, 'fight', [0, 1], { defender: 7 }), clue(20, 'fight', [0, 1], { defender: 7 }), clue(22, 'smoke', [0, 1], { defender: 8 })] })
  it('stand at their post although they are already on the move', () => {
    expect(where(play.paths[8]!, 30)).toEqual([30, 0])
    expect([16, 30].map((t) => reported(model, play, 8, t))).toEqual([[15, 0], [15, 0]])
  })
  it('move to where a fight of theirs placed them, and hearing an ability does not place them', () => {
    expect([19, 20, 39].map((t) => reported(model, play, 7, t))).toEqual([[15, 0], [10, 10], [10, 10]])
    expect(reported(model, play, 8, 39)).toEqual([15, 0])
  })
  it('in every shipped round, stand only at their post or on a clue already on the board', () => {
    for (const r of shipped) for (let t = r.play.from; t <= r.hit; t += 0.5) for (const slot of [5, 6, 7, 8, 9]) {
      const at = reported(model, r.play, slot, t)
      const known = [where(r.play.paths[slot]!, r.play.from), ...r.play.clues.filter((c) => c[0] <= t && c[4] === slot).map((c) => [c[5], c[6]])]
      expect(known).toContainEqual(at)
    }
  })
})

it.each([[0, '1:40'], [0.5, '1:40'], [40, '1:00'], [40.2, '1:00'], [95, '0:05'], [130, '0:00']])('the clock at %d s reads %s', (t, text) => expect(clock(t)).toBe(text))

it('no shipped clue happens after the hit, and every one names a defender who noticed', () => {
  for (const r of shipped) for (const c of r.play.clues) {
    expect(c[0]).toBeLessThanOrEqual(r.hit)
    expect(c[4]).toBeGreaterThanOrEqual(5)
  }
})
