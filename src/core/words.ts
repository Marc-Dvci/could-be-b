/** Clues and verdicts in the words a team would use. */
import type { Runner } from './rotation.ts'
import type { ClueRow, Model, Round } from './types.ts'

export const KIND_NAMES: Record<string, string> = {
  smoke: 'Smokes',
  star: 'Astra’s stars',
  flash: 'Flashes',
  scan: 'Scouting',
  stun: 'Stuns and debuffs',
  damage: 'Damage abilities',
  wall: 'Walls',
  trap: 'Traps',
  move: 'Dashes and teleports',
  boost: 'Heals, boosts and weapons',
  decoy: 'Decoys',
  steps: 'Running steps',
  fight: 'Fights',
  lost: 'A teammate down',
  silence: 'Silence elsewhere',
  won: 'A kill for us',
}

/** One line of comms for a clue. An ability is placed where it was cast from: the feed does not say where it landed. */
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
      return `${agents[attacker]} ${ability} from ${callout}`
  }
}

export const seconds = (v: number): string => `${v.toFixed(1)} s`

export const percent = (part: number, whole: number): string => (whole ? `${Math.round((100 * part) / whole)}%` : 'none')

/** A name that stays on one line of a headline. */
export const whole = (name: string): string => name.replaceAll(' ', '\u00a0')

export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

/** Dictionary order that never ties, so a list does not depend on what arrived first. */
export const alphabetically = (a: string, b: string): number => a.localeCompare(b) || (a < b ? -1 : a > b ? 1 : 0)

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "2026-05-04" as "4 May 2026". */
export function day(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[(m ?? 1) - 1]} ${y}`
}

/** "4 May to 2 September 2026" */
export function between(from: string, to: string): string {
  const [a, b] = [day(from), day(to)]
  return `${a.slice(-4) === b.slice(-4) ? a.slice(0, -5) : a} to ${b}`
}

/** "played on 6 May 2026", or "played between 6 May 2026 and 17 August 2026" */
export function period(dates: readonly string[]): string {
  const [first, last] = [dates.toSorted()[0]!, dates.toSorted().at(-1)!].map(day)
  return first === last ? `played on ${first}` : `played between ${first} and ${last}`
}

/** What a player knows before the barriers drop. */
export function standing({ round, score: [us, them] }: Pick<Round, 'round' | 'score'>): string {
  const pistol = round === 1 || round === 13 ? ', a pistol round' : ''
  const score = us === them ? `level at ${us}` : `your team ${us > them ? 'leads' : 'trails'} ${us} to ${them}`
  // a few feeds restart their count: then the score alone is right
  return us + them + 1 === round ? `Round ${round} of the map${pistol}, ${score}.` : `${score[0]!.toUpperCase()}${score.slice(1)}.`
}

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five']

/** Who the real defence had on the site when the attack arrived. */
export function thatDay({ defence, site, on, living, held }: Pick<Round, 'defence' | 'site' | 'on' | 'living' | 'held'>): string {
  const [some, all] = [on, living].map((n) => COUNT[n]!.toLowerCase())
  const who = living === 0 ? 'had nobody left' : on === 0 ? `had nobody on ${site}`
    : living === 1 ? `had its last player on ${site}` : on === living ? `had all ${all} of its living players on ${site}` : `had ${some} of its ${all}${living === 5 ? '' : ' living'} players on ${site}`
  return `When the attack arrived, ${defence} ${who}. It ${held ? 'held' : 'lost'} the round.`
}

/** What a call was worth, or would have been, in players and seconds. */
export function worthOf({ site, play }: Pick<Round, 'site' | 'play'>, bought: number, sent: Runner[], made = true): string {
  const last = sent.at(-1)
  if (!last) return `Your call left ${seconds(bought)}, with nobody alive to send.`
  const who = `${COUNT[sent.length]} ${sent.length === 1 ? 'player' : 'players'}`
  const spare = Math.round((bought - last.seconds) * 10) / 10
  if (made && spare < 0) return `Your call left ${seconds(bought)}. ${who} ${sent.length === 1 ? 'needs' : 'need'} ${seconds(last.seconds)} to be at ${site}.`
  if (!made) return `Called when the clues were enough, ${who.toLowerCase()} could have been there ${seconds(Math.max(0, spare))} before the hit.`
  const name = last.slot === play.you ? 'You are' : `${play.agents[last.slot]} is`
  return `With your call, ${who.toLowerCase()} could be at ${site} ${seconds(spare)} before the hit.${sent.length > 1 ? ` ${name} the last to arrive.` : ''}`
}
