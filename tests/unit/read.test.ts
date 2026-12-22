import fc from 'fast-check'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { chances, curve, sitesOf, softmax, worth } from '../../src/core/read.ts'
import { givenAwayBy } from '../../src/core/set.ts'
import { clue, flat, maps, model, round, shipped } from './helpers.ts'

interface Case { id: string; at: number[]; p: number[][]; by: string }
const cases = JSON.parse(readFileSync(join(import.meta.dirname, '../fixtures/parity.json'), 'utf8')) as Case[]

describe('the read', () => {
  it('gives the same chances as the Python pipeline on every shipped round', () => {
    expect(cases.length).toBe(shipped.length)
    for (const c of cases) {
      const r = shipped.find((x) => x.id === c.id)!
      c.at.forEach((at, i) => {
        chances(model, r.map, sitesOf(maps[r.map]!), r.play, at).forEach((p, s) => expect(p).toBeCloseTo(c.p[i]![s]!, 9))
      })
    }
  })

  it('names the same clue as the Python pipeline for every shipped round', () => {
    for (const c of cases) {
      const r = shipped.find((x) => x.id === c.id)!
      expect(givenAwayBy(model, maps[r.map]!, r)).toBe(c.by)
    }
  })

  it('is even between two sites when nothing has been noticed', () => {
    expect(chances(model, 'flat', ['A', 'B'], round().play, 20)).toEqual([0.5, 0.5])
  })

  it('moves towards the site next to a scouting ability', () => {
    const { play } = round({}, { clues: [clue(20, 'scan', [0.05, 0.6])] })
    expect(chances(model, 'flat', ['A', 'B'], play, 21)[1]).toBeGreaterThan(0.7)
  })

  it('never uses a clue before it happened', () => {
    const { play } = round({}, { clues: [clue(20, 'smoke', [0, 1])] })
    expect(chances(model, 'flat', ['A', 'B'], play, 19.9)).toEqual([0.5, 0.5])
  })

  it('counts a long silence against a watched site', () => {
    const { play } = round({}, { watch: [[[0, 999]], []] })
    const [a, b] = chances(model, 'flat', ['A', 'B'], play, 30)
    expect(a).toBeLessThan(b!)
  })

  it('stops counting silence once nobody is left to listen', () => {
    const { play } = round({}, { watch: [[[0, 10]], []] })
    expect(chances(model, 'flat', ['A', 'B'], play, 30)).toEqual([0.5, 0.5])
  })

  it('softmax always gives chances that add up to one', () => {
    fc.assert(fc.property(fc.array(fc.double({ min: -500, max: 500, noNaN: true }), { minLength: 2, maxLength: 3 }), (z) => {
      const p = softmax(z)
      expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9)
      expect(p.every((v) => v >= 0 && v <= 1)).toBe(true)
    }))
  })
})

describe('what a clue was worth', () => {
  const { play } = round({}, { clues: [clue(20, 'scan', [0.02, 0.7]), clue(21, 'steps', [0.05, 0.3]), clue(35, 'smoke', [0, 0.9])] })

  it('is the chance with the clue minus the chance without it, strongest first', () => {
    const w = worth(model, 'flat', ['A', 'B'], play, 22, 'B')
    expect(w[0]!.index).toBe(0)
    const all = chances(model, 'flat', ['A', 'B'], play, 22)[1]!
    expect(w[0]!.gain).toBeCloseTo(all - chances(model, 'flat', ['A', 'B'], play, 22, 0)[1]!, 12)
  })

  it('leaves out clues that had not happened yet', () => {
    expect(worth(model, 'flat', ['A', 'B'], play, 22, 'B').map((w) => w.index)).not.toContain(2)
  })
})

it('the curve runs from the start of the clip to the hit', () => {
  const c = curve(model, 'flat', sitesOf(flat), round().play, 15, 40)
  expect([c[0]!.t, c.at(-1)!.t]).toEqual([15, 40])
})

it('every shipped round is clear at its tell, five seconds or more before the hit', () => {
  for (const r of shipped) {
    const sites = sitesOf(maps[r.map]!)
    expect(r.hit - r.tell!).toBeGreaterThanOrEqual(4.9)
    // the tell is stored to a tenth of a second, so read just after it
    expect(chances(model, r.map, sites, r.play, r.tell! + 0.1)[sites.indexOf(r.site)]).toBeGreaterThan(model.sure - 0.03)
  }
})
