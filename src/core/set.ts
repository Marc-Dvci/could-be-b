/** Choosing the rounds of one practice set. */
import { sitesOf, worth } from './read.ts'
import { living } from './round.ts'
import type { MapInfo, Model, Round } from './types.ts'

export const SET_SIZE = 10

/** Seeded generator (mulberry32), so a set link always gives the same rounds in the same order. */
export function rng(seed: string): () => number {
  let h = 1779033703 ^ seed.length
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 3432918353) | 0
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffle<T>(items: readonly T[], next: () => number): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/** The kind of clue that carried the read when the site became clear, or "silence" when no single clue did. */
export function givenAwayBy(model: Model, map: MapInfo, round: Round): string {
  if (round.tell === null) return 'silence'
  const top = worth(model, round.map, sitesOf(map), round.play, round.tell, round.site)[0]
  return top ? model.kinds[top.clue[1]]! : 'silence'
}

export interface Wish {
  map?: string
  /** a clue kind to work on */
  focus?: string
  size?: number
  seed: string
}

/**
 * A set mixes rounds where moving was right, rounds where staying was right and rounds that first pointed elsewhere.
 * No site gets more than its share of the set, so the same call every round does not pay. Within each group the sites
 * alternate and recent rounds come first. With a clue to work on, rounds that clue gave away come before the mix.
 */
export function buildSet(rounds: Round[], model: Model, maps: Record<string, MapInfo>, wish: Wish): Round[] {
  const size = wish.size ?? SET_SIZE
  const next = rng(wish.seed)
  const usable = rounds.filter((r) => !wish.map || r.map === wish.map)
  // a full defence makes the better exercise: rounds with fewer than four alive, or with help for only two, come last
  const thin = (r: Round) => (living(r.play, r.tell ?? r.hit).us < 4 || r.play.crowd < 3 ? 1 : 0)
  const focused = (r: Round) => (wish.focus && givenAwayBy(model, maps[r.map]!, r) === wish.focus ? 0 : 1)
  const ranked = shuffle(usable, next).sort((a, b) => focused(a) - focused(b) || thin(a) - thin(b) || b.date.localeCompare(a.date))
  const mixed = wish.focus ? ranked.filter((r) => focused(r) === 0) : ranked
  const groups = {
    bait: spread(mixed.filter((r) => r.play.kind === 'bait')),
    go: spread(mixed.filter((r) => r.play.kind !== 'bait' && !r.play.stay)),
    stay: spread(mixed.filter((r) => r.play.kind !== 'bait' && r.play.stay)),
  }
  const share = Math.ceil(size / Math.max(1, new Set(usable.map((r) => r.site)).size))
  const picked: Round[] = []
  const take = (from: Round[], most: number, each = share) => {
    let left = Math.min(most, size - picked.length)
    for (const r of from) {
      if (left <= 0) return
      if (picked.includes(r) || picked.filter((p) => p.site === r.site).length >= each) continue
      picked.push(r)
      left--
    }
  }
  take(groups.bait, Math.round(size * 0.2))
  take(groups.stay, Math.round(size * 0.3))
  take(groups.go, Math.round(size * 0.5))
  take(mixed, size)
  take(ranked, size)
  // a pack with too few rounds of one site still fills the set
  take(ranked, size, size)
  return shuffle(picked, next)
}

/** Alternates sites while keeping the order inside each site. */
function spread(rounds: Round[]): Round[] {
  const left = [...rounds]
  const out: Round[] = []
  while (left.length) {
    const i = left.findIndex((r) => r.site !== out.at(-1)?.site)
    out.push(...left.splice(Math.max(i, 0), 1))
  }
  return out
}
