/** A call against the defence that really played the round, counted in players on the site when the attack arrived. */
import type { Verdict } from './call.ts'
import { needed, rotation, type Runner } from './rotation.ts'
import type { Round } from './types.ts'

export interface Race {
  /** the players the call would send */
  sent: Runner[]
  /** seconds before the hit at which they could be at the site; negative when that is after the hit */
  call: number
  /** the call was in time, for more players than the real defence had on the site */
  ahead: boolean
}

const tenth = (v: number): number => Math.round(v * 10) / 10

/** `bought` is what the call left before the hit. A wrong call, or none, runs no race. */
export function race(round: Round, verdict: Verdict, bought: number): Race | null {
  if (verdict !== 'in time' && verdict !== 'late') return null
  const sent = rotation(round, round.hit - bought)
  return { sent, call: tenth(bought - needed(sent)), ahead: verdict === 'in time' && sent.length > round.on }
}

/** The rounds of a set in which the player's call beat the real defence. */
export const won = (rounds: Round[], reps: { id: string; verdict: Verdict; bought: number }[]): number =>
  reps.filter((r) => {
    const round = rounds.find((x) => x.id === r.id)
    return round && race(round, r.verdict, r.bought)?.ahead
  }).length
