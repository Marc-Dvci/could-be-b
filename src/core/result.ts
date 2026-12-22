/** One player's finished set, and the link that carries it to the coach. Nothing is sent to a server. */
import { ahead, behindClues, judge, type Call, type Outcome, type Verdict } from './call.ts'
import { givenAwayBy } from './set.ts'
import type { MapInfo, Model, Round } from './types.ts'

export interface Rep {
  id: string
  /** what gave the round away */
  by: string
  verdict: Verdict
  /** was the standing call "it's"? null without a call */
  sure: boolean | null
  /** seconds bought */
  bought: number
  /** seconds behind the clues, null when the call was wrong or missing */
  behind: number | null
  pulled: boolean
  /** right, but said before the clues were enough */
  guess?: true
}

export interface Result {
  player: string
  /** the browser it was played in: two players may share a name */
  from?: string
  team: string
  day: string
  reps: Rep[]
}

const SLOW = 3

export function rep(model: Model, map: MapInfo, round: Round, calls: Call[]): { rep: Rep; outcome: Outcome } {
  const outcome = judge(round, calls)
  const tenth = (v: number) => Math.round(v * 10) / 10
  const behind = behindClues(round, outcome)
  return {
    outcome,
    rep: {
      id: round.id,
      by: givenAwayBy(model, map, round),
      verdict: outcome.verdict,
      sure: outcome.last?.sure ?? null,
      bought: tenth(outcome.bought),
      // rounded up, so 3.04 s after the clues is not filed as 3 s
      behind: behind === null ? null : Math.ceil(behind * 10 - 1e-6) / 10,
      pulled: outcome.pulled,
      ...(ahead(round, outcome) ? { guess: true as const } : {}),
    },
  }
}

/** The clue went by: wrong site, no call, or more than three seconds after the clues were enough. */
export const missed = (r: Rep): boolean => r.behind === null || r.behind > SLOW

const right = (r: Rep) => r.verdict === 'in time' || r.verdict === 'late'

export interface Words {
  said: number
  right: number
}

export interface Summary {
  reps: number
  right: number
  inTime: number
  /** right calls made before the clues were enough */
  guesses: number
  /** median seconds bought over the right calls */
  bought: number | null
  couldBe: Words
  its: Words
  missed: { kind: string; missed: number; of: number }[]
}

export function median(v: number[]): number | null {
  if (!v.length) return null
  const s = [...v].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}

export function summarise(reps: Rep[]): Summary {
  const words = (sure: boolean): Words => {
    const q = reps.filter((r) => r.sure === sure)
    return { said: q.length, right: q.filter(right).length }
  }
  const kinds = [...new Set(reps.map((r) => r.by))]
  return {
    reps: reps.length,
    right: reps.filter(right).length,
    inTime: reps.filter((r) => r.verdict === 'in time').length,
    guesses: reps.filter((r) => right(r) && r.guess).length,
    bought: median(reps.filter(right).map((r) => r.bought)),
    couldBe: words(false),
    its: words(true),
    missed: kinds
      .map((kind) => {
        const q = reps.filter((r) => r.by === kind)
        return { kind, missed: q.filter(missed).length, of: q.length }
      })
      .sort((a, b) => b.missed - a.missed || b.of - a.of || a.kind.localeCompare(b.kind)),
  }
}

const VERDICTS: Verdict[] = ['in time', 'late', 'wrong', 'no call']
const VERSION = 1

export function encode(result: Result): string {
  const body = [VERSION, result.player, result.team, result.day,
    result.reps.map((r) => [r.id, r.by, VERDICTS.indexOf(r.verdict), r.sure === null ? 2 : Number(r.sure), r.bought, r.behind, Number(r.pulled) + (r.guess ? 2 : 0)]),
    ...(result.from ? [result.from] : [])]
  const bytes = new TextEncoder().encode(JSON.stringify(body))
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

/** The first characters of a text, never half an emoji. */
const cut = (text: string, length: number): string => [...text].slice(0, length).join('')

/** Reads a result link, or the bare code. Returns null for anything that is not a result. */
export function decode(text: string): Result | null {
  const code = /(?:[#&?]r=)?([A-Za-z0-9_-]{20,})\s*$/.exec(text.trim())?.[1]
  if (!code) return null
  try {
    const bytes = Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
    const body: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    if (!Array.isArray(body) || body[0] !== VERSION || !Array.isArray(body[4]) || body[4].length > 100) return null
    const [, player, team, day, rows, from] = body as [number, unknown, unknown, unknown, unknown[], unknown]
    if (typeof player !== 'string' || typeof team !== 'string' || typeof day !== 'string') return null
    if (from !== undefined && typeof from !== 'string') return null
    const reps = rows.map(readRep)
    if (!reps.every((r) => r !== null)) return null
    return { player: cut(player, 40), team: cut(team, 60), day: day.slice(0, 10), reps, ...(from ? { from: cut(from, 12) } : {}) }
  } catch {
    return null
  }
}

/** Every result in a pasted text, whatever stands around the links, and the links that hold none. */
export function decodeAll(text: string): { results: Result[]; bad: string[] } {
  const results: Result[] = []
  const bad: string[] = []
  for (const part of text.split(/[\s,;<>()"'[\]{}*`|~]+|(?=https?:\/\/)/)) {
    const word = part.replace(/[.!?:]+$/, '')
    const result = decode(word)
    if (result) results.push(result)
    else if (/^https?:\/\/|#r=/.test(word)) bad.push(word)
  }
  return { results, bad }
}

function readRep(row: unknown): Rep | null {
  if (!Array.isArray(row) || row.length !== 7) return null
  // the last number holds two flags: 1 for a pull the wrong way, 2 for a guess
  const [id, by, verdict, sure, bought, behind, flags] = row as unknown[]
  const known = typeof verdict === 'number' ? VERDICTS[verdict] : undefined
  if (typeof id !== 'string' || typeof by !== 'string' || !known) return null
  if (![0, 1, 2].includes(sure as number) || ![0, 1, 2, 3].includes(flags as number)) return null
  if (typeof bought !== 'number' || !(behind === null || typeof behind === 'number')) return null
  return { id, by, verdict: known, sure: sure === 2 ? null : sure === 1, bought, behind, pulled: ((flags as number) & 1) === 1, ...((flags as number) >= 2 ? { guess: true as const } : {}) }
}
