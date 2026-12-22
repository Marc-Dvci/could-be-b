/** Who could still be at the site after a call: the quickest living defenders, from where they stand at that moment. */
import { alive, where } from './round.ts'
import type { Play } from './types.ts'

export interface Runner {
  slot: number
  /** seconds to the site at running speed, to the tenth */
  seconds: number
  /** from where the player stands, round the corners, to the site */
  way: [number, number][]
}

/** Seconds and corners of one defender's run at one time, or null before they were seen. */
function run(play: Play, slot: number, at: number): Runner | null {
  const steps = play.runs[slot - 5]!
  const here = where(play.paths[slot]!, at)
  const i = steps.findLastIndex(([t]) => t <= at)
  const a = steps[Math.max(i, 0)]
  if (!a || !here) return null
  const b = steps[i + 1]
  const k = i >= 0 && b && b[0] > a[0] ? (at - a[0]) / (b[0] - a[0]) : 0
  const seconds = b ? a[1] + (b[1] - a[1]) * k : a[1]
  return { slot, seconds: Math.round(seconds * 10) / 10, way: [here, ...(b && k > 0.5 ? b[2] : a[2])] }
}

/**
 * The players a call at this time would send, the quickest first: three, or two when a third could not have made it from the moment the
 * site was clear. When fewer are alive, all of them go.
 */
export function rotation(play: Play, at: number): Runner[] {
  return [5, 6, 7, 8, 9]
    .filter((slot) => alive(play, slot, at))
    .flatMap((slot) => run(play, slot, at) ?? [])
    .sort((a, b) => a.seconds - b.seconds || a.slot - b.slot)
    .slice(0, play.crowd)
}

/** Seconds until the last of them is there. Infinite when nobody is left to send. */
export const needed = (runners: Runner[]): number => runners.at(-1)?.seconds ?? Infinity
