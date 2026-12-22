/** Five made-up players, so a coach can see the team page before anyone has played. Labelled as an example on screen. */
import type { Rep, Result } from './core/result.ts'
import { rng } from './core/set.ts'

const SKILL: Record<string, Partial<Record<string, number>>> = {
  'Player 1': { smoke: 0.8, steps: 0.75, scan: 0.9 },
  'Player 2': { smoke: 0.35, steps: 0.8, scan: 0.7 },
  'Player 3': { smoke: 0.45, steps: 0.5, scan: 0.85 },
  'Player 4': { smoke: 0.3, steps: 0.85, scan: 0.6 },
  'Player 5': { smoke: 0.55, steps: 0.65, scan: 0.75 },
}
const KINDS = ['smoke', 'steps', 'smoke', 'scan', 'steps', 'lost', 'smoke', 'move', 'scan', 'steps']

export function exampleResults(): Result[] {
  const next = rng('example')
  return Object.entries(SKILL).map(([player, skill]) => ({
    player,
    team: 'Example',
    day: '2026-01-01',
    reps: KINDS.map((by, i): Rep => {
      const good = next() < (skill[by] ?? 0.65)
      const sure = next() < 0.5
      const behind = good ? Math.round(next() * 25) / 10 : null
      return { id: `example-${i}`, by, verdict: good ? (next() < 0.8 ? 'in time' : 'late') : 'wrong', sure, bought: good ? Math.round(60 + next() * 60) / 10 : 0, behind, pulled: !good && sure }
    }),
  }))
}
