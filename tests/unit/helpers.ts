import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Gaps, MapInfo, Model, Round, TeamLine } from '../../src/core/types.ts'

const DATA = join(import.meta.dirname, '../../public/data')
const json = <T>(path: string): T => JSON.parse(readFileSync(join(DATA, path), 'utf8')) as T

export const model = json<Model>('read.json')
export const maps = json<Record<string, MapInfo>>('maps.json')
export const gaps = json<Gaps>('gaps.json')
export const teams = json<TeamLine[]>('teams.json')
export const shipped = readdirSync(join(DATA, 'rounds')).flatMap((f) => json<Round[]>(`rounds/${f}`))

const KIND = (k: string) => model.kinds.indexOf(k)

/** Two sites a hundred units apart, no usual site: every number in a test comes from the clues it adds. */
export const flat: MapInfo = { name: 'Flat', outline: '', box: [0, 0, 100, 100], metre: 1, sites: { A: [0, 0], B: [100, 0] }, walk: { AB: 100 }, callouts: [] }

export const clue = (t: number, kind: string, near: [number, number], extra: Partial<{ ability: string; attacker: number; defender: number }> = {}): Round['play']['clues'][number] =>
  [t, KIND(kind), extra.ability ?? '', extra.attacker ?? 0, extra.defender ?? 5, 10, 10, 'B Main', near]

/** Defenders who stand still, the third of them `need` seconds from the site. */
export const still = (need = 6): Round['play']['runs'] => [need - 4, need - 2, need, 20, 30].map((s) => [[0, s, [[100, 0]]]])

export function round(changes: Partial<Omit<Round, 'play'>> = {}, play: Partial<Round['play']> = {}): Round {
  return {
    id: 'r1', map: 'flat', date: '2026-08-01', attack: 'Them', defence: 'Us', round: 3, score: [1, 1], site: 'B', hit: 40, tell: 30, bait: null, on: 1, living: 5, could: 3, held: true,
    ...changes,
    play: {
      kind: 'clear', you: 5, stay: false, crowd: 3, from: 15, agents: ['Omen', 'Sova', 'Neon', 'Fade', 'Raze', 'Viper', 'Skye', 'Sage', 'Jett', 'Yoru'],
      operator: [], paths: Array.from({ length: 10 }, () => [[0, 0, 0], [40, 40, 0]]), runs: still(), deaths: [], revived: [], clues: [], watch: [[], []],
      ...play,
    },
  }
}
