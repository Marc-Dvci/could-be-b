/** Clues and verdicts in the words a team would use. */
import type { ClueRow, Model } from './types.ts'

export const KIND_NAMES: Record<string, string> = {
  smoke: 'Smokes',
  flash: 'Flashes',
  scan: 'Scouting',
  stun: 'Stuns and slows',
  damage: 'Damage abilities',
  wall: 'Walls',
  trap: 'Traps',
  move: 'Dashes and teleports',
  boost: 'Heals and boosts',
  decoy: 'Decoys',
  steps: 'Running steps',
  fight: 'Fights',
  lost: 'A teammate killed',
  won: 'A kill for us',
}

/** One line of comms for a clue. The agent is named only when the ability gives it away. */
export function clueLine(model: Model, clue: ClueRow, agents: string[]): string {
  const [, kind, ability, attacker, defender, , , callout] = clue
  switch (model.kinds[kind]) {
    case 'steps':
      return `Running steps, ${callout}`
    case 'fight':
      return `${agents[defender]} is in a fight, ${callout}`
    case 'lost':
      return `${agents[defender]} is down, ${callout}`
    case 'won':
      return `${agents[defender]} gets a kill, ${callout}`
    default:
      return `${agents[attacker]} ${ability}, ${callout}`
  }
}

export const seconds = (v: number): string => `${v.toFixed(1)} s`

export const percent = (part: number, whole: number): string => (whole ? `${Math.round((100 * part) / whole)}%` : 'none')

export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "2026-05-04" as "4 May 2026". */
export function day(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[(m ?? 1) - 1]} ${y}`
}

/** "played on 6 May 2026", or "played between 6 May 2026 and 17 August 2026" */
export function period(dates: readonly string[]): string {
  const [first, last] = [dates.toSorted()[0]!, dates.toSorted().at(-1)!].map(day)
  return first === last ? `played on ${first}` : `played between ${first} and ${last}`
}
