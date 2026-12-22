/** What a coach reads before the set: how these rounds gave the site away, the utility behind it and the Operator. */
import { median } from './result.ts'
import { givenAwayBy } from './set.ts'
import type { ClueRow, MapInfo, Model, Round } from './types.ts'

const NOT_UTILITY = ['steps', 'fight', 'lost', 'won']

export interface GiveAway {
  kind: string
  rounds: Round[]
  /** median seconds between the moment the clues were enough and the hit */
  lead: number
}

/** The clue that carried each round, the most frequent first. */
export function giveAways(model: Model, maps: Record<string, MapInfo>, rounds: Round[]): GiveAway[] {
  const by = new Map<string, Round[]>()
  for (const r of rounds) {
    const kind = givenAwayBy(model, maps[r.map]!, r)
    by.set(kind, [...(by.get(kind) ?? []), r])
  }
  return [...by]
    .map(([kind, all]) => ({ kind, rounds: all, lead: median(all.map((r) => r.hit - (r.tell ?? r.hit)))! }))
    .sort((a, b) => b.rounds.length - a.rounds.length || b.lead - a.lead || a.kind.localeCompare(b.kind))
}

export interface Cast {
  round: Round
  clue: ClueRow
  kind: string
  /** seconds before the hit */
  before: number
}

/** Every ability of the attack that the defence could notice, the earliest first. */
export const casts = (model: Model, rounds: Round[]): Cast[] =>
  rounds
    .flatMap((round) => round.play.clues.map((clue) => ({ round, clue, kind: model.kinds[clue[1]]!, before: round.hit - clue[0] })))
    .filter((c) => !NOT_UTILITY.includes(c.kind))
    .sort((a, b) => b.before - a.before)

/** Rounds in which an attacker carried an Operator, and the agents who did. */
export const operators = (rounds: Round[]): { round: Round; on: string[] }[] =>
  rounds.filter((r) => r.play.operator.length).map((round) => ({ round, on: round.play.operator.map((slot) => round.play.agents[slot]!) }))

/** Moves marks that overlap just far enough apart to be read and chosen. */
export function apart(points: [number, number][], gap: number): [number, number][] {
  const out = points.map(([x, y]): [number, number] => [x, y])
  for (let turn = 0; turn < 3000; turn++) {
    let moved = false
    for (let i = 0; i < out.length; i++)
      for (let j = i + 1; j < out.length; j++) {
        const [a, b] = [out[i]!, out[j]!]
        const far = Math.hypot(b[0] - a[0], b[1] - a[1])
        if (far >= gap - 0.01) continue
        // two marks on one spot part along a direction of their own
        const turnBy = i * 2.4 + j
        const [dx, dy] = far > 0.01 ? [(b[0] - a[0]) / far, (b[1] - a[1]) / far] : [Math.cos(turnBy), Math.sin(turnBy)]
        const push = (gap - far) / 2
        out[i] = [a[0] - dx * push, a[1] - dy * push]
        out[j] = [b[0] + dx * push, b[1] + dy * push]
        moved = true
      }
    if (!moved) break
  }
  return out
}
