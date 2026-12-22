import { expect, it } from 'vitest'
import { apart, casts, giveAways, operators } from '../../src/core/scout.ts'
import { clue, flat, model, round } from './helpers.ts'

it('breaks equal counts by median lead, then alphabetically, including rounds without a tell', () => {
  const evenModel = { ...model, fades: [10], weights: Array(model.kinds.length + 1).fill(1) as number[] }
  const withClue = (kind: string, hit: number) => round({ hit }, { clues: [clue(30, kind, [0, 5])] })
  const rows = [
    round({ tell: null }), round({ tell: null }),
    withClue('steps', 35), withClue('steps', 37),
    withClue('smoke', 38), withClue('smoke', 42),
    withClue('flash', 38), withClue('flash', 42),
  ]
  expect(giveAways(evenModel, { flat }, rows).map(({ kind, lead }) => [kind, lead])).toEqual([
    ['flash', 10], ['smoke', 10], ['steps', 6], ['silence', 0],
  ])
  expect(giveAways(evenModel, { flat }, [])).toEqual([])
})

it('orders casts across rounds by time before each hit and retains their source', () => {
  const first = round({ id: 'first', hit: 40 }, { clues: [clue(30, 'flash', [0, 1])] })
  const second = round({ id: 'second', hit: 60 }, { clues: [clue(45, 'smoke', [0, 1]), clue(10, 'steps', [0, 1])] })
  expect(casts(model, [first, second])).toEqual([
    { round: second, clue: second.play.clues[0], kind: 'smoke', before: 15 },
    { round: first, clue: first.play.clues[0], kind: 'flash', before: 10 },
  ])
  expect(casts(model, [])).toEqual([])
})

it('keeps Operator rounds and their carriers in input order', () => {
  const first = round({ id: 'first' }, { operator: [4, 0] })
  const second = round({ id: 'second' }, { operator: [1] })
  expect(operators([first, round(), second])).toEqual([
    { round: first, on: ['Raze', 'Omen'] },
    { round: second, on: ['Sova'] },
  ])
  expect(operators([])).toEqual([])
})

it('separates overlapping marks without changing the original points', () => {
  const points: [number, number][] = [[0, 0], [10, 0]]
  expect(apart(points, 20)).toEqual([[-5, 0], [15, 0]])
  expect(points).toEqual([[0, 0], [10, 0]])
  expect(apart([], 20)).toEqual([])
})

it('separates every mark in a dense row', () => {
  const points: [number, number][] = Array.from({ length: 50 }, (_, i) => [i, 0])
  const out = apart(points, 40)
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
    expect(Math.hypot(out[i]![0] - out[j]![0], out[i]![1] - out[j]![1])).toBeGreaterThanOrEqual(39.99)
  }
})