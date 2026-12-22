import { useMemo } from 'react'
import type { Call } from '../core/call.ts'
import { lastCall, spoken } from '../core/call.ts'
import { chances, curve, sitesOf } from '../core/read.ts'
import type { MapInfo, Model, Round } from '../core/types.ts'

const W = 560
const PLOT = 110
const ROW = 21

interface Flag {
  at: number
  text: string
  className: string
}

/** Gives every label a row where it touches no other label, and turns it round near the right edge. */
export function stack(flags: Flag[], width: number): (Flag & { row: number; end: boolean })[] {
  const taken: [number, number][][] = []
  return flags.map((f) => {
    const long = f.text.length * 8.4 + 14
    const end = f.at + long > width
    const span: [number, number] = end ? [f.at - long, f.at + 4] : [f.at - 4, f.at + long]
    let row = 0
    while (taken[row]?.some(([a, b]) => span[0] < b && span[1] > a)) row++
    ;(taken[row] ??= []).push(span)
    return { ...f, row, end }
  })
}

/** Moves labels down the axis until none is closer than `gap` to the one above it. */
export function spreadOut(at: number[], gap: number): number[] {
  const out = [...at]
  const order = at.map((_, i) => i).sort((a, b) => at[b]! - at[a]!)
  for (let i = 1; i < order.length; i++) out[order[i]!] = Math.min(out[order[i]!]!, out[order[i - 1]!]! - gap)
  return out
}

interface Props {
  model: Model
  map: MapInfo
  round: Round
  calls: Call[]
  t: number
  onSeek: (t: number) => void
}

/** The chance of each site through the round, with everything that was said and done on the same clock. */
export function Strip({ model, map, round, calls, t, onSeek }: Props) {
  const { from } = round.play
  const to = round.hit
  const sites = sitesOf(map)
  const points = useMemo(() => curve(model, round.map, sitesOf(map), round.play, from, to), [model, map, round, from, to])
  const x = (at: number) => ((at - from) / (to - from)) * W
  const said = calls.filter((c) => c.t <= to)
  const last = useMemo(() => lastCall(round), [round])
  const flags = stack(
    [
      ...said.slice(-3).map((c) => ({ at: x(c.t), text: spoken(c), className: 'you' })),
      ...(round.tell === null ? [] : [{ at: x(Math.max(round.tell, from)), text: 'the clues were enough', className: 'clue' }]),
      ...(last === null ? [] : [{ at: x(last), text: 'last call in time', className: 'real' }]),
    ],
    W,
  )
  // the labels stand above the chart, however many rows they need
  const TOP = 12 + ROW * Math.max(3, ...flags.map((f) => f.row + 1))
  const BASE = TOP + PLOT
  const H = BASE + 30
  const y = (p: number) => BASE - p * (BASE - TOP)
  const path = (s: number) => points.map((q, i) => `${i ? 'L' : 'M'}${x(q.t).toFixed(1)} ${y(q.p[s]!).toFixed(1)}`).join('')
  const ends = spreadOut(points.at(-1)!.p.map(y), 19)
  const now = chances(model, round.map, sites, round.play, Math.min(t, to))
  return (
    <div className="strip">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Chance of each site over the last ${Math.round(to - from)} seconds. ${sites.map((s, i) => `Site ${s} ends at ${Math.round(100 * points.at(-1)!.p[i]!)}%`).join('. ')}.`}>
        <line x1="0" x2={W} y1={BASE} y2={BASE} className="base" />
        <line x1="0" x2={W} y1={y(model.sure)} y2={y(model.sure)} className="sure-line" />
        {sites.map((s, i) => s !== round.site && <path key={s} d={path(i)} className="other" />)}
        <path d={path(sites.indexOf(round.site))} className="right" />
        {sites.map((s, i) => (
          <text key={s} x={W + 8} y={ends[i]} dominantBaseline="central" className={s === round.site ? 'site-end on' : 'site-end'}>
            {s}
          </text>
        ))}
        {said.slice(0, -3).map((c, i) => <line key={i} x1={x(c.t)} x2={x(c.t)} y1={TOP} y2={BASE} className="earlier" />)}
        {flags.map((f, i) => {
          const labelY = 10 + f.row * ROW
          return (
            <g key={i} className={`flag ${f.className}`}>
              <line x1={f.at} x2={f.at} y1={labelY - 6} y2={BASE} />
              <text x={f.at + (f.end ? -7 : 7)} y={labelY + 5} textAnchor={f.end ? 'end' : 'start'}>
                {f.text}
              </text>
            </g>
          )
        })}
        <line x1={x(Math.min(t, to))} x2={x(Math.min(t, to))} y1={TOP - 6} y2={BASE + 6} className="now" />
        {[0, 0.5, 1].map((k) => (
          <text key={k} x={k * W} y={H - 8} className="tick" textAnchor={k === 0 ? 'start' : k === 1 ? 'end' : 'middle'}>
            {k === 1 ? 'they arrive' : `${((to - from) * (1 - k)).toFixed(0)} s before`}
          </text>
        ))}
      </svg>
      <input type="range" min={from} max={to} step={0.1} value={Math.min(t, to)} aria-label="Move through the round" aria-valuetext={`${(to - Math.min(t, to)).toFixed(1)} seconds before they arrive. ${sites.map((s, i) => `${s} ${Math.round(100 * now[i]!)}%`).join(', ')}`} onChange={(e) => onSeek(Number(e.target.value))} />
    </div>
  )
}
