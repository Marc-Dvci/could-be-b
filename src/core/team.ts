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

/** The name a result is filed under: a second player with the same name, on another browser, becomes "Alex (2)". */
function nameFor(results: Result[], { player, from }: Result): string {
  const names = (n: number) => (n === 1 ? player : `${player} (${n})`)
  for (let n = 1; ; n++) {
    const taken = results.filter((r) => r.player === names(n))
    if (taken.every((r) => r.from === from)) return names(n)
  }
}

/** Whether a filed result is the one that was sent, whatever name it was filed under. */
export const sentAs = (filed: Result, sent: Result): boolean =>
  filed.from === sent.from && (filed.player === sent.player || filed.player.replace(/ \(\d+\)$/, '') === sent.player)

/** Adds a result, replacing the same player's earlier copy of the same set. */
export function addResult(results: Result[], next: Result): Result[] {
  const named = { ...next, player: nameFor(results, next) }
  const same = (r: Result) => r.player === named.player && r.day === next.day && r.reps.map((x) => x.id).join() === next.reps.map((x) => x.id).join()
  return [...results.filter((r) => !same(r)), named]
}
