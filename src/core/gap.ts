/** Attacks the clues had already given away: who could still have been there, and who was on the site when they arrived. */
import type { GapRow, Gaps, TeamGap } from './types.ts'

export interface Average {
  clear: number
  /** players for each attack */
  could: number
  on: number
}

export const average = ({ clear, could, on }: Pick<TeamGap, 'clear' | 'could' | 'on'>): Average => ({ clear, could: clear ? could / clear : 0, on: clear ? on / clear : 0 })

/** Teams with enough clear attacks to compare, the most players on the site first. */
export function ladder(gaps: Gaps, least = 25): ({ team: string } & Average)[] {
  return Object.entries(gaps.teams)
    .filter(([, t]) => t.clear >= least)
    .map(([team, t]) => ({ team, ...average(t) }))
    .sort((a, b) => b.on - a.on || a.team.localeCompare(b.team))
}

export const everyone = (gaps: Gaps): Average =>
  average(Object.values(gaps.teams).reduce((a, t) => ({ clear: a.clear + t.clear, could: a.could + t.could, on: a.on + t.on }), { clear: 0, could: 0, on: 0 }))

/** The attacks from the best guarded to the least: by players on the site, then by those who could still have been there. */
export const columns = (team: Pick<TeamGap, 'hits'>): GapRow[] =>
  [...team.hits].sort((a, b) => b[5] - a[5] || b[4] - a[4] || b[3] - a[3] || a[0].localeCompare(b[0]))
