import { useMemo, useState } from 'react'
import { everyone, ladder, lines, share } from '../core/gap.ts'
import { day, percent, seconds, whole } from '../core/words.ts'
import type { Pack } from '../data.ts'
import { link } from '../route.ts'

const HOME = 'Cloud9 GC'
const W = 1000
const ROW = 9
const LEFT = 20
const pc = (share: number) => `${Math.round(share * 100)}%`

export function Gap({ pack }: { pack: Pack }) {
  const { gaps, teams } = pack
  const [team, setTeam] = useState(HOME in gaps.teams ? HOME : Object.keys(gaps.teams)[0]!)
  const [over, setOver] = useState<number | null>(null)
  const named = Object.keys(gaps.teams).filter((t) => gaps.teams[t]!.hits.length).sort((a, b) => a.localeCompare(b))
  const data = gaps.teams[team]!
  const rows = useMemo(() => lines(data), [data])
  const steps = useMemo(() => ladder(gaps), [gaps])
  const all = everyone(gaps)
  const span = 30
  const x = (before: number) => LEFT + (1 - Math.min(before, span) / span) * (W - LEFT * 2)
  const file = (name: string) => teams.find((t) => t.name === name)?.file
  /** The arrow keys walk through the lines the mouse can point at. */
  const step = (e: React.KeyboardEvent) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!by) return
    e.preventDefault()
    setOver((i) => (i === null ? (by > 0 ? 0 : rows.length - 1) : Math.min(rows.length - 1, Math.max(0, i + by))))
  }
  const h = gaps.all.held
  const few: [number, number] = [(h['0']?.[0] ?? 0) + (h['1']?.[0] ?? 0), (h['0']?.[1] ?? 0) + (h['1']?.[1] ?? 0)]
  const many = h['3'] ?? [0, 0]
  const hovered = over === null ? null : rows[over]!
  const next = teams.find((t) => t.name === 'SEN Otters') ?? teams[0]!
  const best = steps[0]
  const { test } = gaps.all
  const playable = rows.find((r) => r.row[6] && file(r.row[2]))?.row

  return (
    <section className="gap">
      <div className="gap-head">
        <h1>The clues gave the site away {data.clear} times. {whole(team)} had most of its team there in time for {data.there}.</h1>
        <p className="lead">
          Smokes, scouting, running steps, fights: what a defender could notice pointed to the right site at least seven seconds early.
          Practise reading them on your next opponent’s real rounds.
        </p>
        <p className="cta">
          <a className="primary" href={link('practice', { team: next.file, seed: 'first' })}>Practise {next.name}</a>
          <a href={link('practice')}>Choose another opponent</a>
        </p>
      </div>

      <figure className="gap-chart">
        <figcaption>
          <span><i className="key clue" /> the clues were enough</span>
          <span><i className="key us" /> most of the team was there</span>
          <span><i className="key never" /> not there three seconds before the hit</span>
          {named.length > 1 && (
            <label>Team <select value={team} onChange={(e) => { setTeam(e.target.value); setOver(null) }}>{named.map((t) => <option key={t}>{t}</option>)}</select></label>
          )}
        </figcaption>
        <svg viewBox={`0 0 ${W} ${rows.length * ROW + 40}`} role="group" aria-label={`${data.clear} attacks on ${team}. Most of the team was at the site in ${data.there} of them, three seconds before the hit.`} onMouseLeave={() => setOver(null)}
          tabIndex={0} aria-describedby="gap-keys" onKeyDown={step}>
          {[30, 20, 10, 0].map((s) => (
            <g key={s} className="grid">
              <line x1={x(s)} x2={x(s)} y1={0} y2={rows.length * ROW + 8} />
              <text x={x(s)} y={rows.length * ROW + 30} textAnchor={s === 30 ? 'start' : s === 0 ? 'end' : 'middle'}>{s === 0 ? 'they arrive' : s === span ? `${s} s or more` : `${s} s before`}</text>
            </g>
          ))}
          {rows.map(({ row }, i) => {
            const [id, , , lead, came] = row
            const y = i * ROW + 6
            const early = came !== null && came >= lead
            const to = row[6] ? file(row[2]) : undefined
            const line = (
              <g key={id} className={`wait${came === null ? ' never' : ''}${over === i ? ' over' : ''}${row[6] ? ' can' : ''}`} onMouseEnter={() => setOver(i)}>
                <rect x="0" y={y - ROW / 2} width={W} height={ROW} />
                <line x1={x(lead)} x2={x(came ?? 0)} y1={y} y2={y} className={early ? 'ahead' : undefined} />
                <circle cx={x(lead)} cy={y} r="3.6" className="clue" />
                {came === null ? <path d={`M${x(0) - 4} ${y - 4}l8 8m0-8l-8 8`} className="cross" /> : <circle cx={x(came)} cy={y} r="3.6" className="us" />}
              </g>
            )
            return to ? (
              <a key={id} href={link('practice', { team: to, round: id })} aria-label={`Play ${row[2]} on ${pack.maps[row[1]]?.name ?? row[1]}, clear ${seconds(lead)} ahead`} onFocus={() => setOver(i)} onBlur={() => setOver(null)}>{line}</a>
            ) : line
          })}
        </svg>
        <p id="gap-keys" className="sr-only">Use the up and down arrows to read each attack.</p>
        <p className="gap-read" aria-live="polite">
          {hovered
            ? `${hovered.row[2]} on ${pack.maps[hovered.row[1]]?.name ?? hovered.row[1]}: clear ${seconds(hovered.row[3])} ahead, ${hovered.row[4] === null ? 'most of the team not there in time' : `team there ${seconds(hovered.row[4])} ahead`}. Round ${hovered.row[5] ? 'held' : 'lost'}.${hovered.row[6] ? ' Click to play it.' : ''}`
            : 'One line per attack, the longest wait first.'}
          {!hovered && playable && <> <a href={link('practice', { team: file(playable[2]), round: playable[0] })}>Play the longest one in this pack</a></>}
        </p>
      </figure>

      <div className="gap-facts">
        <div>
          <h2>Who knows the site {test.lead} seconds before the hit?</h2>
          <dl className="knows">
            {([['The clues', test.clues, 'clue'], ['Their favourite site on the map', test.own, ''], ['Defenders already there', test.there, 'us']] as const).map(([name, v, tone]) => (
              <div key={name} className={tone}><dt>{name}</dt><dd><i style={{ width: `${v * 100}%` }} /><b>{pc(v)}</b></dd></div>
            ))}
          </dl>
          <p>{test.early.lead} seconds before, it was {pc(test.early.clues)} and {pc(test.early.there)}: the clues kept coming and the defence barely moved. {test.hits.toLocaleString('en-GB')} attacks the read was not built on. Their favourite site does no better than the map’s usual one ({pc(test.usual)}).</p>
        </div>
        <div>
          <h2>Every team leaves time on the table</h2>
          <Ladder steps={steps} team={team} />
          <p>{team} {percent(data.there, data.clear)}, all teams {percent(all.there, all.clear)}{best && best.team !== team ? `, ${best.team} ${Math.round(best.share * 100)}%` : ''}. Teams with 25 clear attacks or more.</p>
        </div>
        <div>
          <h2>Being there goes with holding the round</h2>
          <p className="versus"><b>{percent(few[0], few[1])}</b> held with one player or none at the site, <span>{few[0]} of {few[1]} rounds</span></p>
          <p className="versus"><b className="us">{percent(many[0], many[1])}</b> held with three or more, <span>{many[0]} of {many[1]} rounds</span></p>
          <p>Counted three seconds before the hit, all ten players alive, in every clear attack from {day(gaps.all.since)} to {day(gaps.all.until)}.</p>
        </div>
      </div>
      <p className="sr-only">Share for {team}: {share(data).toFixed(2)}</p>
    </section>
  )
}

function Ladder({ steps, team }: { steps: { team: string; share: number }[]; team: string }) {
  return (
    <svg className="ladder" viewBox="0 0 600 80" role="img" aria-label={`Share of clear attacks with most of the team there: ${steps.length} teams from ${Math.round((steps.at(-1)?.share ?? 0) * 100)}% to ${Math.round((steps[0]?.share ?? 0) * 100)}%.`}>
      <line x1="0" x2="600" y1="44" y2="44" className="base" />
      {steps.map((s) => <circle key={s.team} cx={s.share * 600} cy="44" r={s.team === team ? 9 : 5} className={s.team === team ? 'us' : 'rest'}><title>{`${s.team} ${Math.round(s.share * 100)}%`}</title></circle>)}
      {steps.filter((s) => s.team === team).map((s) => <text key={s.team} x={s.share * 600} y="22" textAnchor="middle">{s.team}</text>)}
      <text x="0" y="70" className="tick">0%</text><text x="600" y="70" className="tick" textAnchor="end">100%</text>
    </svg>
  )
}
