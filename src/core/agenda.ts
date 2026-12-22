/** The rounds the team should review together. */
import { missed, type Rep, type Result } from './result.ts'
import { alphabetically } from './words.ts'

export interface AgendaItem {
  /** the round */
  id: string
  /** Result.team of the result it came from */
  opponent: string
  /** the clue kind that gave the round away */
  by: string
  /** players who missed it, and players who played it */
  missed: number
  of: number
  who: string[]
}

interface Attempt {
  day: string
  team: string
  rep: Rep
}

/**
 * The rounds most players missed, first attempts only: after that the reveal has given the answer away. With several players, a round only one of
 * them has played is left out.
 */
export function agenda(results: Result[], size = 5): AgendaItem[] {
  const rounds = new Map<string, Map<string, Attempt>>()
  const players = new Set(results.map((result) => result.player))

  for (const result of results) {
    for (const rep of result.reps) {
      let attempts = rounds.get(rep.id)
      if (!attempts) {
        attempts = new Map()
        rounds.set(rep.id, attempts)
      }
      const first = attempts.get(result.player)
      if (!first || result.day < first.day) attempts.set(result.player, { day: result.day, team: result.team, rep })
    }
  }

  const items: AgendaItem[] = []
  for (const [id, attempts] of rounds) {
    if (players.size > 1 && attempts.size < 2) continue
    const ordered = [...attempts.entries()].sort(([a], [b]) => alphabetically(a, b))
    const who = ordered.filter(([, attempt]) => missed(attempt.rep)).map(([player]) => player)
    if (!who.length) continue
    const first = ordered[0]![1]
    items.push({ id, opponent: first.team, by: first.rep.by, missed: who.length, of: ordered.length, who })
  }

  return items.sort((a, b) => b.missed * a.of - a.missed * b.of || b.of - a.of || alphabetically(a.id, b.id)).slice(0, Math.max(0, size))
}

/** The opponent a Result.team stands for: "SEN Otters" or "SEN Otters, Haven". The longest name wins, since a name may hold a comma. */
export function opponentIn(names: readonly string[], team: string): string | null {
  let match: string | null = null
  for (const name of names) {
    if ((team === name || (team.startsWith(`${name}, `) && team.length > name.length + 2)) && (match === null || name.length > match.length)) match = name
  }
  return match
}
