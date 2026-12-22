/** The coach's view: who misses what, and what the team's words are worth. */
import { alphabetically } from './words.ts'
import { missed, summarise, type Rep, type Result, type Summary } from './result.ts'

export interface PlayerRow {
  player: string
  summary: Summary
  /** right calls in each set, the oldest first */
  sets: { right: number; of: number }[]
  cells: Record<string, { missed: number; of: number }>
}

export interface TeamView {
  players: PlayerRow[]
  /** clue kinds, the most missed first */
  kinds: string[]
  all: Summary
  /** the clue kind to practise next: missed most often, seen at least three times */
  next: { kind: string; missed: number; of: number } | null
}

export function teamView(results: Result[]): TeamView {
  const byPlayer = new Map<string, Rep[]>()
  const setsOf = new Map<string, PlayerRow['sets']>()
  for (const r of [...results].sort((a, b) => a.day.localeCompare(b.day))) {
    byPlayer.set(r.player, [...(byPlayer.get(r.player) ?? []), ...r.reps])
    setsOf.set(r.player, [...(setsOf.get(r.player) ?? []), { right: summarise(r.reps).right, of: r.reps.length }])
  }
  const all = summarise([...byPlayer.values()].flat())
  const players = [...byPlayer.entries()]
    .map(([player, reps]) => ({
      player,
      summary: summarise(reps),
      sets: setsOf.get(player)!,
      cells: Object.fromEntries(
        all.missed.map(({ kind }) => {
          const q = reps.filter((r) => r.by === kind)
          return [kind, { missed: q.filter(missed).length, of: q.length }]
        }),
      ),
    }))
    .sort((a, b) => alphabetically(a.player, b.player))
  return { players, kinds: all.missed.map((k) => k.kind), all, next: all.missed.find((k) => k.of >= 3 && k.missed > 0) ?? null }
}

/** Adds a result, replacing the same player's earlier copy of the same set. */
export function addResult(results: Result[], next: Result): Result[] {
  const same = (r: Result) => r.player === next.player && r.day === next.day && r.reps.map((x) => x.id).join() === next.reps.map((x) => x.id).join()
  return [...results.filter((r) => !same(r)), next]
}
