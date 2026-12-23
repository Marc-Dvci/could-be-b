/** What a coach reads about an opponent: totals over all its rounds, counted by pipeline/scout.py. */
import { givenAwayBy } from './set.ts'
import type { ClueRow, MapInfo, Model, Round, Site } from './types.ts'
import { KIND_NAMES } from './words.ts'

/** player, rounds, the agents they carried it on */
export type Carrier = [string, number, string[]]
/** player, agent, rounds with the Operator, rounds in which the team had one and they played that agent */
export type Holder = [string, string, number, number]
/** site hit, agent, ability, kind, cast from, x, y, attacks it was noticed in */
export type CastRow = [Site, string, string, string, string, number, number, number]
/** agent, ability, kind, cast from, x, y, rounds, rounds on defence with that agent, the site it belongs to (within 30 m) or "" */
export type PlacedRow = [string, string, string, string, number, number, number, number, Site]
/** callout, x, y, rounds */
export type Spot = [string, number, number, number]
/** in front of the site, of all */
export type Share = [number, number]

/** One group of cases of pipeline/repeats.py: how often a team's own choice came back in the next match, and how often the league's usual one was made there. */
export interface Repeat {
  cases: number
  teams: number
  before: number
  again: number
  league: number
  /** again minus league, with its 95% interval */
  gain: [number, number, number]
}

/** Whether a team's share stays above or below the league's from January to April and from May on: a correlation with its 95% interval. */
export interface Lasting {
  pairs: number
  teams: number
  r: number
  from: number
  to: number
}

/** All teams on one map: rounds on defence, and those with a set-up near each site. */
export interface League {
  defences: number
  sites: Record<Site, number>
}

export interface ScoutMap {
  hits: Record<Site, number>
  casts: CastRow[]
  defences: number
  /** defence rounds with a set-up near each site */
  sites: Record<Site, number>
  placed: PlacedRow[]
  /** rounds with an Operator, then where it was held in the first twenty seconds and in the next twenty */
  operator: [number, Spot[], Spot[]]
  /** the same places, by the player who held it */
  carriers: Record<string, [Spot[], Spot[]]>
}

export interface ScoutTeam {
  file: string
  attack: { rounds: number; hits: number; clear: number; ways: [string, number, number][]; operator: [number, Carrier[]] }
  /** `each`: in front of the site, of all, by player */
  defence: { rounds: number; operator: [number, Carrier[]]; holders: Holder[]; ahead: [Share, Share]; each: Record<string, [Share, Share]> }
  maps: Record<string, ScoutMap>
}

export interface Scouting {
  since: string
  until: string
  /** all teams together */
  ahead: [Share, Share]
  maps: Record<string, League>
  /** `own`, `attacks` and `spots` (of the Operator) hold the cases in which a team's choice is not the league's */
  repeats: {
    all: Repeat
    own: Repeat
    attacks: Repeat
    spots: Repeat
    /** who had the Operator in the next match: the player on the agent other teams give it to most, or the one who had it most before */
    operator: { matches: number; teams: number; agent: number; player: number; gain: [number, number, number] }
    /** how often a team sets up each site, attacks each site, and holds it once attacked */
    guarded: Lasting
    attacked: Lasting
    kept: Lasting
    /** rounds the attackers won, of all, by whether the site they hit had a set-up near it */
    won: { open: Share; 'set up': Share; 'same site': number }
  }
  teams: Record<string, ScoutTeam>
}

/** One mark on the scouting map, with the rounds behind it. */
export interface Spotted {
  key: string
  kind: string
  what: string
  from: string
  at: [number, number]
  n: number
  of: number
}

const MOST = 14

/** Utility a defence noticed before the attacks on one site, the most frequent first. */
export const beforeHits = (map: ScoutMap, site: Site, by = ''): Spotted[] =>
  map.casts
    .filter((c) => c[0] === site && (!by || c[1] === by))
    .slice(0, MOST)
    .map(([, agent, ability, kind, from, x, y, n]) => ({ key: `${agent} ${ability} ${from}`, kind, what: `${agent} ${ability}`, from, at: [x, y], n, of: map.hits[site] ?? 0 }))

/** Utility in place by the twentieth second, counted over the rounds in which its agent played. */
export const setUps = (map: ScoutMap, by = ''): Spotted[] =>
  map.placed
    .filter((p) => !by || p[0] === by)
    .slice(0, MOST)
    .map(([agent, ability, kind, from, x, y, n, of]) => ({ key: `${agent} ${ability} ${from}`, kind, what: `${agent} ${ability}`, from, at: [x, y], n, of }))

/** Where the Operator was held on defence in one stretch of the round, by the whole team or by one player. */
export function held(map: ScoutMap, stretch: 0 | 1, by = ''): Spotted[] {
  const spots = by ? (map.carriers[by]?.[stretch] ?? []) : map.operator[stretch === 0 ? 1 : 2]
  const of = spots.reduce((sum, s) => sum + s[3], 0)
  return spots.map(([from, x, y, n]) => ({ key: from, kind: 'operator', what: 'Operator', from, at: [x, y], n, of }))
}

/** Who can be looked at alone in a view of the map: the agents behind the utility, or the players who held the Operator, the most frequent first. */
export function whoIn(map: ScoutMap, view: { site: Site } | 'set-ups' | 0 | 1): string[] {
  const n = new Map<string, number>()
  const add = (who: string, rounds: number) => n.set(who, (n.get(who) ?? 0) + rounds)
  if (view === 'set-ups') for (const [agent, , , , , , rounds] of map.placed) add(agent, rounds)
  else if (typeof view === 'object') for (const [site, agent, , , , , , rounds] of map.casts) { if (site === view.site) add(agent, rounds) }
  else for (const [who, spots] of Object.entries(map.carriers)) for (const [, , , rounds] of spots[view]) add(who, rounds)
  return [...n.keys()].sort((a, b) => n.get(b)! - n.get(a)! || a.localeCompare(b))
}

const FEW = 10

/** What gave a team away most: the first, or the first two when they tie. Empty with too few attacks to say. */
export function loudest({ attack: { clear, ways } }: ScoutTeam): string[] {
  if (clear < FEW) return []
  const top = ways.filter(([, n]) => n === ways[0]![1])
  return top.length > 2 ? [] : top.map(([kind]) => KIND_NAMES[kind] ?? kind)
}

/** The sites of a map that were hit, the most often hit first. */
export const sitesHit = (map: ScoutMap): Site[] => Object.keys(map.hits).sort((a, b) => map.hits[b]! - map.hits[a]! || a.localeCompare(b))

/** The kinds of clue that rounds in the pack can practise. */
export const practisable = (model: Model, maps: Record<string, MapInfo>, rounds: Round[]): Set<string> => new Set(rounds.map((r) => givenAwayBy(model, maps[r.map]!, r)))

/** A round of the pack in which the marked ability was noticed before a hit on that site. */
export const roundWith = (rounds: Round[], map: string, site: Site, { what, from }: Pick<Spotted, 'what' | 'from'>): Round | undefined =>
  rounds.find((r) => r.map === map && r.site === site && r.play.clues.some((c: ClueRow) => c[7] === from && `${r.play.agents[c[3]]} ${c[2]}` === what))

/** Keeps a mark on the drawn part of the map. */
export const inside = ([x, y]: [number, number], [left, top, width, height]: MapInfo['box']): [number, number] =>
  [Math.min(left + width, Math.max(left, x)), Math.min(top + height, Math.max(top, y))]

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
