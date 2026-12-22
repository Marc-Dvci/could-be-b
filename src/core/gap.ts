/** How often a team was at the site when the clues had already given it away. */
import type { GapRow, Gaps, TeamGap } from './types.ts'

export const share = (t: Pick<TeamGap, 'clear' | 'there'>): number => (t.clear ? t.there / t.clear : 0)

/** Teams with enough clear hits to compare, best first. */
export function ladder(gaps: Gaps, least = 25): { team: string; share: number; clear: number }[] {
  return Object.entries(gaps.teams)
    .filter(([, t]) => t.clear >= least)
    .map(([team, t]) => ({ team, share: share(t), clear: t.clear }))
    .sort((a, b) => b.share - a.share)
}

export function everyone(gaps: Gaps): { clear: number; there: number } {
  return Object.values(gaps.teams).reduce((a, t) => ({ clear: a.clear + t.clear, there: a.there + t.there }), { clear: 0, there: 0 })
}

export interface GapLine {
  row: GapRow
  /** seconds between the clues being enough and most of the team being there; the whole lead when it never was */
  late: number
}

/** The longest waits first: these are the rounds worth practising. */
export function lines(team: TeamGap): GapLine[] {
  return team.hits
    .map((row) => ({ row, late: row[4] === null ? row[3] : Math.max(0, row[3] - row[4]) }))
    .sort((a, b) => b.late - a.late || b.row[3] - a.row[3])
}
