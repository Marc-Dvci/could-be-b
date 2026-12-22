/** Where everybody is and which clues are on the board at any time of a round. */
import type { ClueRow, MapInfo, Model, Play, Step } from './types.ts'

export const isAttacker = (slot: number): boolean => slot < 5

/** Position along a path, or null before the first sighting. */
export function where(path: Step[], at: number): [number, number] | null {
  if (!path.length || at < path[0]![0]) return path.length ? [path[0]![1], path[0]![2]] : null
  let i = path.length - 1
  while (path[i]![0] > at) i--
  const a = path[i]!
  const b = path[i + 1]
  if (!b || b[0] <= a[0]) return [a[1], a[2]]
  const k = (at - a[0]) / (b[0] - a[0])
  return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
}

const PLACES = ['fight', 'lost', 'won']

/**
 * Where the team last heard a defender was: their post when the clip starts, then wherever a clue placed them. The live board draws
 * this and not their real way, because a team-mate already on the move would give the site away.
 */
export function reported(model: Model, play: Play, slot: number, at: number): [number, number] | null {
  const last = play.clues.findLast((c) => c[0] <= at && c[0] > play.from && c[4] === slot && PLACES.includes(model.kinds[c[1]]!))
  return last ? [last[5], last[6]] : where(play.paths[slot]!, play.from)
}

/** The part of a path walked between two times, for the marker lines of the reveal. */
export function walked(path: Step[], from: number, to: number): [number, number][] {
  const start = where(path, from)
  const end = where(path, to)
  if (!start || !end) return []
  return [start, ...path.filter((p) => p[0] > from && p[0] < to).map((p): [number, number] => [p[1], p[2]]), end]
}

/** When a player who is dead at this time died, or null for a living one. A revive ends a death. */
export function diedAt(play: Play, slot: number, at: number): number | null {
  const died = play.deaths.findLast(([t, p]) => p === slot && t <= at)?.[0]
  if (died === undefined) return null
  return play.revived.some(([t, p]) => p === slot && t > died && t <= at) ? null : died
}

export const alive = (play: Play, slot: number, at: number): boolean => diedAt(play, slot, at) === null

export const living = (play: Play, at: number): { us: number; them: number } => ({
  them: [0, 1, 2, 3, 4].filter((p) => alive(play, p, at)).length,
  us: [5, 6, 7, 8, 9].filter((p) => alive(play, p, at)).length,
})

export interface Shown {
  index: number
  clue: ClueRow
  kind: string
  /** 1 when fresh, fading like ink half wiped off, never quite gone */
  ink: number
}

const FADE = 9
const TRACE = 0.16

/** Clues the defence has at this time. A fight that ended in a kill shows as the kill. */
export function shown(model: Model, play: Play, at: number): Shown[] {
  return play.clues.flatMap((clue, index) => {
    if (clue[0] > at || hiddenByKill(model, play.clues, index, at)) return []
    return [{ index, clue, kind: model.kinds[clue[1]]!, ink: Math.max(TRACE, Math.exp(-(at - clue[0]) / FADE)) }]
  })
}

export function hiddenByKill(model: Model, clues: ClueRow[], index: number, at = Infinity): boolean {
  const c = clues[index]!
  if (model.kinds[c[1]] !== 'fight') return false
  return clues.some((k) => k[0] <= at && k[0] >= c[0] && k[0] - c[0] < 1.5 && ['lost', 'won'].includes(model.kinds[k[1]]!) && k[4] === c[4])
}

/** Where the team last heard each living defender was, in words: the nearest named place on the map. */
export function stands(model: Model, map: MapInfo, play: Play, at: number): string[] {
  return [5, 6, 7, 8, 9].flatMap((slot) => {
    const here = reported(model, play, slot, at)
    if (!here || !alive(play, slot, at)) return []
    const far = (c: [string, number, number]) => Math.hypot(c[1] - here[0], c[2] - here[1])
    const near = map.callouts.reduce((a, b) => (far(b) < far(a) ? b : a))
    return [`${slot === play.you ? `you, ${play.agents[slot]},` : play.agents[slot]} near ${near[0]}`]
  })
}

/** The game clock: a round lasts 1:40. */
export function clock(at: number): string {
  const left = Math.max(0, Math.ceil(100 - at))
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
}
