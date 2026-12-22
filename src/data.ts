import type { Scouting } from './core/scout.ts'
import type { Gaps, MapInfo, Model, Round, TeamLine } from './core/types.ts'

export interface Pack {
  model: Model
  maps: Record<string, MapInfo>
  teams: TeamLine[]
  gaps: Gaps
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/${path}`)
  if (!res.ok) throw new Error(`${path} answered ${res.status}`)
  return (await res.json()) as T
}

let pack: Promise<Pack> | null = null

export function loadPack(): Promise<Pack> {
  pack ??= Promise.all([get<Model>('read.json'), get<Record<string, MapInfo>>('maps.json'), get<TeamLine[]>('teams.json'), get<Gaps>('gaps.json')]).then(
    ([model, maps, teams, gaps]) => ({ model, maps, teams, gaps }),
  )
  return pack
}

const files = new Map<string, Promise<Round[]>>()

export function loadRounds(team: TeamLine): Promise<Round[]> {
  let file = files.get(team.file)
  if (!file) files.set(team.file, (file = get<Round[]>(`rounds/${team.file}.json`)))
  return file
}

let scouting: Promise<Scouting> | null = null

/** Totals for every team, read only when the Scout page opens. */
export function loadScouting(): Promise<Scouting> {
  scouting ??= get<Scouting>('scout.json')
  return scouting
}
