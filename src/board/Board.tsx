import { memo, useMemo } from 'react'
import { alive, diedAt, isAttacker, reported, shown, walked, where } from '../core/round.ts'
import type { MapInfo, Model, Round, Site } from '../core/types.ts'
import { Mark } from './marks.tsx'

const PAD = 26

const line = (points: [number, number][]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')

/** The static drawing: ground, outline and site letters. */
export const Ground = memo(function Ground({ map }: { map: MapInfo }) {
  return (
    <g>
      <defs>
        <filter id="wobble" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="2" seed="4" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="5" />
        </filter>
      </defs>
      <path d={map.outline} className="ground" fillRule="evenodd" filter="url(#wobble)" />
      {Object.entries(map.sites).map(([site, [x, y]]) => (
        <text key={site} x={x} y={y} className="site-letter" dominantBaseline="central" textAnchor="middle">
          {site}
        </text>
      ))}
    </g>
  )
})

/** The part of the map to show, with room for marks at the edge. */
export const view = ({ box: [left, top, width, height] }: MapInfo): string => `${left - PAD} ${top - PAD} ${width + PAD * 2} ${height + PAD * 2}`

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
  label: string
}

export function Board({ model, map, round, t, reveal = false, called = null, focus = null, label }: Props) {
  const { play } = round
  const top = map.box[1]
  const marks = shown(model, play, t)
  const routes = useMemo(
    () => [0, 1, 2, 3, 4].map((p) => walked(play.paths[p]!, Math.max(play.from, 0), Math.min(t, diedAt(play, p) ?? t))),
    [play, t],
  )
  const player = (slot: number) => {
    const until = Math.min(t, diedAt(play, slot) ?? t)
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
          {play.agents[slot]!.replace('/', '').slice(0, 2)}
        </text>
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
    <svg className="board" viewBox={view(map)} role="img" aria-label={label}>
      <Ground map={map} />
      {called && circle(called.site, called.sure ? 'called sure' : 'called', 66)}
      {marks.map(({ index, clue, kind, ink }) => (
        <g key={index} transform={`translate(${clue[5]} ${clue[6]})`} className={t - clue[0] < 0.5 && !reveal ? 'clue fresh' : 'clue'}>
          <Mark kind={kind} ink={focus === index ? 1 : ink} />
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
