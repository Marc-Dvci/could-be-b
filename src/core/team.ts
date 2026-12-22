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

/** Whether a filed result comes from the same player on the same browser, whatever name it was filed under. */
export const sentAs = (filed: Result, sent: Result): boolean =>
  filed.from === sent.from && (filed.player === sent.player || filed.player.replace(/ \(\d+\)$/, '') === sent.player)

const rounds = (r: Result): string => `${r.day} ${r.reps.map((x) => x.id).join()}`

/** Whether a filed result is this very set of this very player. */
export const isCopy = (filed: Result, sent: Result): boolean => sentAs(filed, sent) && rounds(filed) === rounds(sent)

/** The name a result is filed under: a second player with the same name, on another browser, becomes "Alex (2)" and keeps that name. */
function nameFor(results: Result[], next: Result): string {
  const known = results.find((r) => sentAs(r, next))
  if (known) return known.player
  const taken = new Set(results.map((r) => r.player))
  let name = next.player
  for (let n = 2; taken.has(name); n++) name = `${next.player} (${n})`
  return name
}

/** Adds a result, replacing the same player's earlier copy of the same set. */
export function addResult(results: Result[], next: Result): Result[] {
  return [...results.filter((r) => !isCopy(r, next)), { ...next, player: nameFor(results, next) }]
}
