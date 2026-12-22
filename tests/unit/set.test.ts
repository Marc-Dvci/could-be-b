import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { buildSet, givenAwayBy, rng, shuffle } from '../../src/core/set.ts'
import { clue, flat, maps, model, round, shipped } from './helpers.ts'

const all = { ...maps, flat }
const pool = Array.from({ length: 40 }, (_, i) =>
  round({ id: `r${i}`, site: i % 3 ? 'A' : 'B', date: `2026-08-${String((i % 28) + 1).padStart(2, '0')}` }, { stay: i % 4 === 0, kind: i % 5 === 0 ? 'bait' : 'clear', clues: [clue(29, i % 2 ? 'smoke' : 'steps', i % 3 ? [0.8, 0.1] : [0.1, 0.8])] }),
)

describe('a practice set', () => {
  it('is the same for the same seed and differs for another', () => {
    const ids = (seed: string) => buildSet(pool, model, all, { seed }).map((r) => r.id)
    expect(ids('one')).toEqual(ids('one'))
    expect(ids('one')).not.toEqual(ids('two'))
  })
  it('mixes moving, staying and rounds that first pointed elsewhere', () => {
    const set = buildSet(pool, model, all, { seed: 'one' })
    expect(set).toHaveLength(10)
    expect(set.filter((r) => r.play.kind === 'bait')).toHaveLength(2)
    expect(set.filter((r) => r.play.kind !== 'bait' && r.play.stay)).toHaveLength(3)
    expect(new Set(set.map((r) => r.site)).size).toBe(2)
  })
  it('gives no site more than its share, so the same call every round is right four times in ten at most', () => {
    const otters = shipped.filter((r) => r.attack === 'SEN Otters')
    for (let i = 0; i < 200; i++) {
      const set = buildSet(otters, model, all, { seed: `seed ${i}` })
      expect(set).toHaveLength(10)
      for (const site of ['A', 'B', 'C']) expect(set.filter((r) => r.site === site).length).toBeLessThanOrEqual(4)
    }
  })
  it('still fills a set when almost every round goes to one site', () => {
    const lopsided = pool.map((r, i) => ({ ...r, site: i < 2 ? 'B' : 'A' }))
    expect(buildSet(lopsided, model, all, { seed: 'x' })).toHaveLength(10)
  })
  it('puts rounds given away by the chosen clue first', () => {
    const set = buildSet(pool, model, all, { seed: 'one', focus: 'smoke' })
    expect(set.filter((r) => givenAwayBy(model, flat, r) === 'smoke').length).toBeGreaterThanOrEqual(8)
  })
  it('keeps to the chosen map and copes with too few rounds', () => {
    expect(buildSet(shipped, model, all, { seed: 'x', map: 'lotus' }).every((r) => r.map === 'lotus')).toBe(true)
    expect(buildSet(pool.slice(0, 3), model, all, { seed: 'x' })).toHaveLength(3)
    expect(buildSet([], model, all, { seed: 'x' })).toEqual([])
  })
  it('never repeats a round', () => {
    fc.assert(fc.property(fc.string(), fc.integer({ min: 1, max: 40 }), (seed, size) => {
      const ids = buildSet(pool, model, all, { seed, size }).map((r) => r.id)
      expect(new Set(ids).size).toBe(ids.length)
      expect(ids).toHaveLength(size)
    }), { numRuns: 40 })
  })
})

it('a round that only silence gave away says so', () => expect(givenAwayBy(model, flat, round({}, { clues: [] }))).toBe('silence'))

it('shuffling keeps every item', () => expect(shuffle([1, 2, 3, 4, 5], rng('s')).sort()).toEqual([1, 2, 3, 4, 5]))
