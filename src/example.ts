/** Example results of five players on real rounds, so a coach can see the team page before anyone has played. Labelled as an example on screen. */
import type { Rep, Result } from './core/result.ts'
import { buildSet, givenAwayBy, rng } from './core/set.ts'
import { needed, rotation } from './core/rotation.ts'
import type { MapInfo, Model, Round } from './core/types.ts'

/** how often each of them reads a clue in time */
const SKILL: Record<string, Partial<Record<string, number>>> = {
  'Player 1': { smoke: 0.8, steps: 0.45, scan: 0.9 },
  'Player 2': { smoke: 0.6, steps: 0.3, scan: 0.7 },
  'Player 3': { smoke: 0.75, steps: 0.6, scan: 0.85 },
  'Player 4': { smoke: 0.5, steps: 0.35, scan: 0.6 },
  'Player 5': { smoke: 0.7, steps: 0.5, scan: 0.75 },
}

export function exampleResults(rounds: Round[], model: Model, maps: Record<string, MapInfo>): Result[] {
  const next = rng('example')
  const set = buildSet(rounds, model, maps, { seed: 'example' })
  const tenth = (v: number) => Math.round(v * 10) / 10
  return Object.entries(SKILL).map(([player, skill]) => ({
    player,
    team: set[0]?.attack ?? '',
    day: '2026-01-01',
    reps: set.map((round): Rep => {
      const by = givenAwayBy(model, maps[round.map]!, round)
      const good = next() < (skill[by] ?? 0.65)
      const sure = next() < 0.5
      const lead = round.hit - (round.tell ?? round.hit)
      const behind = good ? tenth(next() * Math.min(2.5, lead)) : null
      const bought = behind === null ? 0 : tenth(lead - behind)
      return { id: round.id, by, verdict: good ? (bought >= needed(rotation(round.play, round.hit - bought)) ? 'in time' : 'late') : 'wrong', sure, bought, behind, pulled: !good && sure }
    }),
  }))
}
