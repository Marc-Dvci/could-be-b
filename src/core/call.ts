/** What the player said, and what it was worth. */
import { needed, rotation } from './rotation.ts'
import type { Round, Site } from './types.ts'

/** One word on comms: "Could be B" (sure: false) or "It's B" (sure: true). */
export interface Call {
  t: number
  site: Site
  sure: boolean
}

/** "In time" means the call left enough seconds for the players it sends to be at the site: see rotation.ts. */
export type Verdict = 'in time' | 'late' | 'wrong' | 'no call'

export interface Outcome {
  verdict: Verdict
  /** the call standing when the attack arrived */
  last: Call | null
  /** seconds before the hit from which the standing call was right, never taken back */
  bought: number
  /** "It's" said about a site that was not hit */
  pulled: boolean
}

/** Pressing a site once says "could be", pressing it again says "it's". Another site starts over. */
export function press(calls: Call[], site: Site, t: number): Call[] {
  const last = calls.at(-1)
  if (last?.site === site) return last.sure ? calls : [...calls, { t, site, sure: true }]
  return [...calls, { t, site, sure: false }]
}

export const spoken = (call: Pick<Call, 'site' | 'sure'>): string => `${call.sure ? 'It’s' : 'Could be'} ${call.site}`

/** Times are compared as they are shown, to the tenth of a second. */
const tenths = (v: number): number => Math.round(v * 10)

/** Whether a right call at this time leaves enough seconds for the players it sends. */
const inTime = (round: Round, at: number): boolean => tenths(round.hit - at) >= tenths(needed(rotation(round, at)))

/** The last moment, to the tenth of a second, at which a right call would still have been in time. Null when it never was. */
export function lastCall(round: Round): number | null {
  for (let at = tenths(round.hit); at >= tenths(round.play.from); at--) if (inTime(round, at / 10)) return at / 10
  return null
}

export function judge(round: Round, calls: Call[]): Outcome {
  const heard = calls.filter((c) => c.t <= round.hit)
  const last = heard.at(-1) ?? null
  const pulled = heard.some((c) => c.sure && c.site !== round.site)
  if (!last) return { verdict: 'no call', last, bought: 0, pulled }
  if (last.site !== round.site) return { verdict: 'wrong', last, bought: 0, pulled }
  let i = heard.length - 1
  while (i > 0 && heard[i - 1]!.site === round.site) i--
  const bought = round.hit - heard[i]!.t
  return { verdict: inTime(round, heard[i]!.t) ? 'in time' : 'late', last, bought, pulled }
}

/** A right call made more than a second before the clues were enough. */
export const ahead = (round: Round, outcome: Outcome): boolean =>
  round.tell !== null && (outcome.verdict === 'in time' || outcome.verdict === 'late') && round.hit - outcome.bought < round.tell - 1

/** Seconds between the clues being enough and the player saying it. Zero when the player was ahead of them, or they never were enough. */
export function behindClues(round: Round, outcome: Outcome): number | null {
  if (outcome.verdict === 'wrong' || outcome.verdict === 'no call') return null
  return round.tell === null ? 0 : Math.max(0, round.hit - outcome.bought - round.tell)
}
