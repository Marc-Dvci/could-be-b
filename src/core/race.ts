/** A call against the defence that really played the round. */
import type { Verdict } from './call.ts'
import type { Round } from './types.ts'

export interface Race {
  /** seconds before the hit at which the call could have had its players at the site; negative when that is after the hit */
  call: number
  /** seconds before the hit at which most of the real defence was there; null when it was not there in time */
  real: number | null
  /** the call was in time and beat them */
  ahead: boolean
}

const tenth = (v: number): number => Math.round(v * 10) / 10

/** `bought` is what the call left before the hit. A wrong call, or none, runs no race. */
export function race(round: Round, verdict: Verdict, bought: number): Race | null {
  if (verdict !== 'in time' && verdict !== 'late') return null
  const call = tenth(bought - round.play.need)
  const real = round.came === null ? null : tenth(round.hit - round.came)
  return { call, real, ahead: verdict === 'in time' && (real === null || call > real) }
}

/** The rounds of a set in which the player's call beat the real defence. */
export const won = (rounds: Round[], reps: { id: string; verdict: Verdict; bought: number }[]): number =>
  reps.filter((r) => {
    const round = rounds.find((x) => x.id === r.id)
    return round && race(round, r.verdict, r.bought)?.ahead
  }).length
