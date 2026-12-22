/** Clues heard from the player's reported seat, or over the radio. */
import { diedAt, reported } from './round.ts'
import type { MapInfo, Model, Play } from './types.ts'

/** Metres, the same distance as in pipeline/clues.py. */
export const EARSHOT = 30
/** The pack keeps a death to the tenth of a second and a clue to the hundredth. */
const SAME = 0.06

export interface Sound {
  /** the clue in play.clues */
  index: number
  at: number
  kind: string
  /** the player hears it; false when a teammate says it over the radio */
  own: boolean
  /** from the seat to the place of the clue, all three 0 over the radio */
  metres: number
  right: number
  up: number
}

/** One sound for each clue of the clip, placed around the player's seat as the board draws it. */
export function sounds(model: Model, map: MapInfo, play: Play): Sound[] {
  return play.clues.flatMap((clue, index) => {
    const [at, kind, , , , x, y] = clue
    if (at <= play.from) return []
    const seat = reported(model, play, play.you, at)
    const death = diedAt(play, play.you, at)
    const right = seat ? (x - seat[0]) / map.metre : 0
    const up = seat ? (seat[1] - y) / map.metre : 0
    const metres = Math.hypot(right, up)
    const own = seat !== null && (death === null || at - death < SAME) && metres <= EARSHOT
    return [{ index, at, kind: model.kinds[kind]!, own, metres: own ? metres : 0, right: own ? right : 0, up: own ? up : 0 }]
  })
}

/** The sounds of one step of the clock. The end of a step belongs to it, the start to the step before. */
export function between(all: Sound[], from: number, to: number): Sound[] {
  return all.filter((sound) => from < sound.at && sound.at <= to)
}

/** How loud a sound arrives: 1 beside the player, a tenth at the end of earshot. */
export function level(metres: number): number {
  return 0.1 + 0.9 * (1 - Math.min(EARSHOT, Math.max(0, metres)) / EARSHOT)
}

/** The low-pass frequency, in hertz, that makes a far sound duller. */
export function cutoff(metres: number): number {
  return 14000 * (1200 / 14000) ** (Math.min(EARSHOT, Math.max(0, metres)) / EARSHOT)
}
