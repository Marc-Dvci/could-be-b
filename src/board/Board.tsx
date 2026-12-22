import { memo, useMemo } from 'react'
import type { Sound } from '../core/hear.ts'
import type { Runner } from '../core/rotation.ts'
import { alive, diedAt, isAttacker, reported, shown, walked, where } from '../core/round.ts'
import type { MapInfo, Model, Round, Site } from '../core/types.ts'
import { Mark } from './marks.tsx'

const PAD = 26
/** Seconds the direction of a sound stays drawn around the player. */
const HEARD = 1.6

const line = (points: [number, number][]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')

/** The map as players' own ways draw it, with the site letters. The site a game plan attacks stands out. */
export const Ground = memo(function Ground({ map, name, go }: { map: MapInfo; name: string; go?: Site }) {
  return (
    <g>
      <path d={map.outline} className="ground" fillRule="evenodd" />
      <image href={`${import.meta.env.BASE_URL}ink/${name}.webp`} width="1000" height="1000" className="ink" />
      {Object.entries(map.sites).map(([site, [x, y]]) => (
        <text key={site} x={x} y={y} className={site === go ? 'site-letter go' : 'site-letter'} dominantBaseline="central" textAnchor="middle">
          {site}
        </text>
      ))}
    </g>
  )
})

/** The part of the map to show, with room for marks at the edge. */
export const view = ({ box: [left, top, width, height] }: MapInfo): string => `${left - PAD} ${top - PAD} ${width + PAD * 2} ${height + PAD * 2}`

const short = (agent: string) => agent.replace('/', '').slice(0, 2)

interface Props {
  model: Model
  map: MapInfo
  round: Round
  t: number
  /** the attack is drawn in red once the round is over */
  reveal?: boolean
  /** the site the player has called, and how sure they were */
  called?: { site: Site; sure: boolean } | null
  /** a clue to point at in the reveal */
  focus?: number | null
  /** the players a call would send, drawn on the reveal */
  sent?: Runner[]
  /** what the player hears from their seat, to draw where it comes from */
  heard?: Sound[]
  label: string
}

export function Board({ model, map, round, t, reveal = false, called = null, focus = null, sent = [], heard = [], label }: Props) {
  const { play } = round
  const top = map.box[1]
  const marks = shown(model, play, t)
  const routes = useMemo(
    () => [0, 1, 2, 3, 4].map((p) => walked(play.paths[p]!, Math.max(play.from, 0), diedAt(play, p, t) ?? t)),
    [play, t],
  )
  const player = (slot: number) => {
    const until = diedAt(play, slot, t) ?? t
    const at = reveal ? where(play.paths[slot]!, until) : reported(model, play, slot, until)
    if (!at) return null
    const [x, y] = at
    const side = isAttacker(slot) ? 'them' : 'us'
    if (!alive(play, slot, t))
      return (
        <g key={slot} transform={`translate(${x} ${y})`} className={`gone ${side}`}>
          <path d="M-8-8 8 8M8-8-8 8" />
        </g>
      )
    const you = slot === play.you
    return (
      <g key={slot} transform={`translate(${x} ${y})`} className={`player ${side}${you ? ' you' : ''}`}>
        {you && <circle r="25" className="ring" />}
        <circle r={you ? 18 : 15} className="dot" />
        <text className="initials" dominantBaseline="central" textAnchor="middle">
          {short(play.agents[slot]!)}
        </text>
        {you && !reveal && heard.filter((s) => s.own && s.at <= t && t - s.at < HEARD && s.metres > 1).map((s) => (
          <path key={s.index} d="M34-15A37 37 0 0 1 34 15" className="from-there" transform={`rotate(${((Math.atan2(-s.up, s.right) * 180) / Math.PI).toFixed(1)})`} opacity={1 - (t - s.at) / HEARD} />
        ))}
        {you && (
          <text className="you-label" y={y - top < 60 ? 46 : -36} textAnchor="middle">
            You
          </text>
        )}
        {reveal && play.operator.includes(slot) && (
          <text className="op-label" y="-24" textAnchor="middle">
            Operator
          </text>
        )}
      </g>
    )
  }
  const circle = (site: Site, className: string, r: number) => {
    const at = map.sites[site]
    if (!at) return null
    // two loose turns of a marker, ends not meeting
    const d = `M${-r} ${r * 0.12}C${-r * 1.02} ${-r * 0.78} ${-r * 0.3} ${-r * 1.08} ${r * 0.2} ${-r}C${r * 1.05} ${-r * 0.82} ${r * 1.12} ${r * 0.34} ${r * 0.62} ${r * 0.82}C${r * 0.1} ${r * 1.2} ${-r * 0.92} ${r * 0.95} ${-r * 1.04} ${r * 0.02}`
    return <path key={className} d={d} transform={`translate(${at[0]} ${at[1]})`} className={className} pathLength={1} />
  }
  return (
    <svg className={reveal ? 'board over' : 'board'} viewBox={view(map)} role="img" aria-label={label}>
      <Ground map={map} name={round.map} />
      {called && circle(called.site, called.sure ? 'called sure' : 'called', 66)}
      {reveal && sent.map(({ slot, way }) => (
        <g key={slot} className="way">
          <path d={line(way)} className="under" />
          <path d={line(way)} />
          <circle cx={way[0]![0]} cy={way[0]![1]} r="13" />
          <text x={way[0]![0]} y={way[0]![1]} dominantBaseline="central" textAnchor="middle">{short(play.agents[slot]!)}</text>
        </g>
      ))}
      {marks.map(({ index, clue, kind, ink }) => (
        <g key={index} transform={`translate(${clue[5]} ${clue[6]})`} className={t - clue[0] < 0.5 && !reveal ? 'clue fresh' : 'clue'}>
          <Mark kind={kind} ink={focus === index ? 1 : ink} halo />
        </g>
      ))}
      {reveal && routes.map((r, p) => r.length > 1 && <path key={p} d={line(r)} className="route" pathLength={1} />)}
      {reveal && circle(round.site, 'hit-circle', 84)}
      {[5, 6, 7, 8, 9].map(player)}
      {reveal && [0, 1, 2, 3, 4].map(player)}
      {focus !== null && round.play.clues[focus] && (
        <g transform={`translate(${round.play.clues[focus][5]} ${round.play.clues[focus][6]})`} className="focus">
          <circle r="32" />
        </g>
      )}
    </svg>
  )
}
