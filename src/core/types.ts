/** What the pipeline writes. Times are seconds after the barriers drop; positions are 0 to 1000 on the minimap. */

export type Site = string

export interface Model {
  kinds: string[]
  fades: number[]
  quiet: number
  reach: number
  sure: number
  weights: number[]
  usual: Record<string, Record<Site, number>>
}

export interface MapInfo {
  name: string
  outline: string
  /** left, top, width, height of the drawn ground */
  box: [number, number, number, number]
  /** minimap units in one metre */
  metre: number
  sites: Record<Site, [number, number]>
  /** metres on foot between two sites, keyed "AB" */
  walk: Record<string, number>
  callouts: [string, number, number][]
}

/** time, kind, ability, attacker, defender who noticed, x, y, callout, closeness to each site */
export type ClueRow = [number, number, string, number, number, number, number, string, number[]]
export type Step = [number, number, number]

export interface Play {
  kind: 'clear' | 'bait'
  /** The player's seat: a defender, 5 to 9. */
  you: number
  stay: boolean
  /** how many defenders could be at the site in time from the moment it became clear: three, or two when a third could not make it */
  crowd: number
  from: number
  agents: string[]
  operator: number[]
  paths: Step[][]
  /** for each defender, slots 5 to 9, along their path: the time, the seconds a run to the site that was hit would take from there, and its corners */
  runs: [number, number, [number, number][]][][]
  deaths: [number, number][]
  /** time and slot of every player a revive brought back */
  revived: [number, number][]
  clues: ClueRow[]
  watch: [number, number][][]
}

export interface Round {
  id: string
  map: string
  date: string
  attack: string
  defence: string
  round: number
  /** defence, attack */
  score: [number, number]
  site: Site
  hit: number
  tell: number | null
  bait: number | null
  /** defenders on the site when the attack arrived: within 18 m of its centre, like the attack */
  on: number
  /** defenders alive at that moment */
  living: number
  /** defenders who could still be there when the clues were enough: on the site, or near enough to run to its centre before the hit */
  could?: number
  held: boolean
  play: Play
}

export interface TeamLine {
  name: string
  file: string
  maps: Record<string, number>
  last: string
}

/** id, map, attack, seconds the clues led by, defenders who could still be there then, defenders on the site at the hit, held, can be played */
export type GapRow = [string, string, string, number, number, number, boolean, boolean]

export interface TeamGap {
  clear: number
  /** over those attacks: defenders who could still be there when the clues were enough, and defenders on the site at the hit */
  could: number
  on: number
  hits: GapRow[]
}

/** The read against two guesses made without it, on rounds it was not fitted on. Shares from 0 to 1. */
export interface Test {
  hits: number
  /** seconds before the hit */
  lead: number
  clues: number
  /** the opponent's favourite site on the map, from their earlier matches */
  own: number
  usual: number
  /** the same two guesses inside one kind of round: a buy, a half, the score */
  situations: { name: string; hits: number; own: number; usual: number; gain: [number, number, number] }[]
  /** for every second before the hit: right site from the clues, living defenders who could still be there, living defenders on it */
  curve: [number, number, number, number][]
  /** living defenders on the site when the attack arrived */
  arrived: number
  /** five against five, by defenders on the site when the attack arrived (3 stands for three or more): rounds held, rounds played */
  held: Record<string, [number, number]>
  heldSince: string
}

export interface Gaps {
  all: { hits: number; clear: number; since: string; until: string; test: Test }
  teams: Record<string, TeamGap>
}
