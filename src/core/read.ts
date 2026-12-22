/** The read: how likely each site is from the clues so far. Browser twin of pipeline/read.py. */
import type { ClueRow, MapInfo, Model, Play, Site } from './types.ts'

export const sitesOf = (map: MapInfo): Site[] => Object.keys(map.sites).sort()

type Heard = Pick<Play, 'clues' | 'watch'>

/** Points per site at one time, before the softmax. */
export function points(model: Model, mapKey: string, sites: Site[], heard: Heard, at: number, without = -1): number[] {
  const nearest = Math.exp(-35 / model.reach)
  return sites.map((site, s) => {
    let sum = model.usual[mapKey]?.[site] ?? 0
    let last = 0
    heard.clues.forEach((clue, i) => {
      if (clue[0] > at || i === without) return
      model.fades.forEach((fade, f) => {
        sum += model.weights[clue[1] * model.fades.length + f]! * clue[8][s]! * Math.exp((clue[0] - at) / fade)
      })
      if (clue[8][s]! > nearest) last = Math.max(last, clue[0])
    })
    if (heard.watch[s]?.some(([a, b]) => at >= a && at < b))
      sum += (model.weights.at(-1)! * Math.min(at - last, model.quiet)) / model.quiet
    return sum
  })
}

export function softmax(z: number[]): number[] {
  const top = Math.max(...z)
  const e = z.map((v) => Math.exp(v - top))
  const total = e.reduce((a, b) => a + b, 0)
  return e.map((v) => v / total)
}

export const chances = (model: Model, mapKey: string, sites: Site[], heard: Heard, at: number, without = -1): number[] =>
  softmax(points(model, mapKey, sites, heard, at, without))

export interface Worth {
  index: number
  clue: ClueRow
  /** how much of the chance on the right site this clue carries */
  gain: number
}

/** The clues that carried the read at one time, strongest first: the chance with each clue minus the chance without it. */
export function worth(model: Model, mapKey: string, sites: Site[], heard: Heard, at: number, site: Site): Worth[] {
  const s = sites.indexOf(site)
  const all = chances(model, mapKey, sites, heard, at)[s]!
  return heard.clues
    .map((clue, index) => ({ index, clue, gain: clue[0] > at ? 0 : all - chances(model, mapKey, sites, heard, at, index)[s]! }))
    .filter((w) => w.gain > 0.005)
    .sort((a, b) => b.gain - a.gain)
}

/** The chance of every site through a stretch of time, for the strip under the board. */
export function curve(model: Model, mapKey: string, sites: Site[], heard: Heard, from: number, to: number, step = 0.25): { t: number; p: number[] }[] {
  const n = Math.max(1, Math.round((to - from) / step))
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = from + ((to - from) * i) / n
    return { t, p: chances(model, mapKey, sites, heard, t) }
  })
}
