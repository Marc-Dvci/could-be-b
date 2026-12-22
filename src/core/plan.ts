/** A game plan from the opponent's recurring defensive choices. */
import type { Holder, League, ScoutMap, Share, Spotted } from './scout.ts'
import type { Site } from './types.ts'
import { alphabetically } from './words.ts'

export interface Guard {
  site: Site
  wired: Share
  expect: Spotted | null
}

export interface Plan {
  go: Site
  /** a set-up near it in a third of the rounds or fewer, and no more often than all teams have one there */
  open: boolean
  wired: Share
  league: Share
  first: Spotted[]
  elsewhere: Guard[]
  /** who had the Operator in at least half of the rounds with one, on the agent they played: two at most */
  operator: { player: string; agent: string; n: number; of: number }[]
}

/** Choices made often enough to prepare for, on the least set-up site. */
export function gamePlan(map: ScoutMap, league: League, holders: Holder[]): Plan | null {
  if (map.defences < 10) return null

  const sites = Object.keys(map.sites).sort((a, b) =>
    map.sites[a]! - map.sites[b]! || league.sites[a]! - league.sites[b]! || alphabetically(a, b),
  )
  const go = sites[0]!
  const on = (site: Site): Spotted[] => map.placed
    .filter((row) => row[8] === site && row[6] >= 3)
    .map(([agent, ability, kind, from, x, y, n, of]): Spotted => ({ key: `${agent} ${ability} ${from}`, kind, what: `${agent} ${ability}`, from, at: [x, y], n, of }))
    .sort((a, b) => b.n - a.n || b.n * a.of - a.n * b.of || alphabetically(a.key, b.key)
      || alphabetically(a.what, b.what) || alphabetically(a.from, b.from) || alphabetically(a.kind, b.kind) || a.at[0] - b.at[0] || a.at[1] - b.at[1])

  const armed = holders
    .filter(([, , n, of]) => n >= 3 && n * 2 >= of)
    .sort((a, b) => b[2] - a[2] || a[3] - b[3] || alphabetically(a[0], b[0]) || alphabetically(a[1], b[1]))
  return {
    go,
    open: map.sites[go]! * 3 <= map.defences && map.sites[go]! * league.defences <= league.sites[go]! * map.defences,
    wired: [map.sites[go]!, map.defences],
    league: [league.sites[go]!, league.defences],
    first: on(go).slice(0, 2),
    elsewhere: sites.slice(1).sort((a, b) => map.sites[b]! - map.sites[a]! || alphabetically(a, b))
      .map((site) => ({ site, wired: [map.sites[site]!, map.defences], expect: on(site)[0] ?? null })),
    operator: armed.slice(0, 2).map(([player, agent, n, of]) => ({ player, agent, n, of })),
  }
}