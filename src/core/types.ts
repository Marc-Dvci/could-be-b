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
  /** since when most of the living defenders were at the site, seen three seconds before the hit; null when they were not there then */
  came: number | null
  /** the same, seen at the hit itself */
  arrived: number | null
  held: boolean
  play: Play
}

export interface TeamLine {
  name: string
  file: string
  maps: Record<string, number>
  last: string
}

/** id, map, attack, seconds the clues led by, seconds the team led by (null: not there three seconds before the hit), held, can be played */
export type GapRow = [string, string, string, number, number | null, boolean, boolean]

export interface TeamGap {
  clear: number
  there: number
  /** rounds held with most of the team there, and without */
  held: [number, number]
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
  /** living defenders already at the right site */
  there: number
  /** the same two shares further ahead of the hit */
  early: { lead: number; clues: number; there: number }
  /** for every second before the hit: right site from the clues, living defenders at it */
  curve: [number, number, number][]
}

export interface Gaps {
  all: { hits: number; clear: number; since: string; until: string; held: Record<string, [number, number]>; test: Test }
  teams: Record<string, TeamGap>
}
