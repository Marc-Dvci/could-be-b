import { useEffect, useMemo, useState } from 'react'
import { everyone, ladder, lines, share } from '../core/gap.ts'
import type { Scouting } from '../core/scout.ts'
import type { GapRow, Gaps } from '../core/types.ts'
import { day, percent, plural, seconds, whole } from '../core/words.ts'
import { loadScouting, type Pack } from '../data.ts'
import { link } from '../route.ts'
import { Preview } from './Preview.tsx'

const HOME = 'Cloud9 GC'
const pc = (part: number) => `${Math.round(part * 100)}%`

/** The first page: what the app does, the finding it rests on, and Cloud9's own rounds. */
export function Home({ pack }: { pack: Pack }) {
  const next = pack.teams.find((t) => t.name === 'SEN Otters') ?? pack.teams[0]!
  return (
    <div className="home">
      <section className="hero">
        <div className="hero-head">
          <h1>Scout what repeats. Practise what doesn’t.</h1>
          <p className="lead">
            A VALORANT team goes back to its own set-up spots and its own Operator player. Where it attacks has to be read again every round.
            Could Be B counts the first for the coach, and trains the team on the second with the next opponent’s real rounds.
          </p>
          <p className="cta">
            <a className="primary" href={link('practice', { team: next.file, seed: 'first' })}>Practise {next.name}</a>
            <a href={link('scout', { team: next.file, side: 'defence', map: 'haven' })}>Scout {next.name}</a>
          </p>
        </div>
        <Preview pack={pack} />
      </section>
      <Repeats gaps={pack.gaps} />
      <Arriving gaps={pack.gaps} />
      <Cloud9 pack={pack} />
    </div>
  )
}

function Bars({ rows }: { rows: [string, number, string][] }) {
  return (
    <dl className="knows">
      {rows.map(([name, v, tone]) => (
        <div key={name} className={tone}><dt>{name}</dt><dd><i style={{ width: `${v * 100}%` }} /><b>{pc(v)}</b></dd></div>
      ))}
    </dl>
  )
}

/** Why there are two halves to the app. */
function Repeats({ gaps: { all: { test } } }: { gaps: Gaps }) {
  const [all, setAll] = useState<Scouting | null>(null)
  useEffect(() => { void loadScouting().then(setAll, () => undefined) }, []) // the page stands without them
  return (
    <section className="split">
      <div>
        <h2>Set-ups repeat</h2>
        {all && <>
          <Bars rows={[['A team’s own spot for a trap, turret or wall, used again in its next match', all.repeats.own.again, 'us'], ['The spot other teams use most, in that same match', all.repeats.own.league, '']]} />
          <p>Average share of the match’s rounds, over {all.repeats.own.cases} cases from {all.repeats.own.teams} teams. The Operator comes back too: the usual player had it in {pc(all.repeats.operator.share)} of the next match’s rounds with one.</p>
        </>}
      </div>
      <div>
        <h2>Attacks don’t</h2>
        <Bars rows={[['The opponent’s favourite site was the one they hit', test.own, 'them'], ['The map’s usual site was', test.usual, '']]} />
        <p>Share of {test.hits.toLocaleString('en-GB')} attacks, May to September 2026. Knowing the opponent adds nothing here, so the players practise the read.</p>
      </div>
    </section>
  )
}

const W = 1240
const H = 420
const LEFT = 6
const RIGHT = 1226
const TOP = 16
const BASE = 368

/** The clues against the defenders, second by second. */
function Arriving({ gaps: { all: { test } } }: { gaps: Gaps }) {
  const from = test.curve[0]![0]
  const x = (lead: number) => LEFT + ((from - lead) / from) * (RIGHT - LEFT)
  const y = (v: number) => BASE - v * (BASE - TOP)
  const path = (i: 1 | 2) => test.curve.map((c, k) => `${k ? 'L' : 'M'}${x(c[0]).toFixed(1)} ${y(c[i]).toFixed(1)}`).join('')
  const back = [...test.curve].reverse().map((c) => `L${x(c[0]).toFixed(1)} ${y(c[2]).toFixed(1)}`).join('')
  const at = test.curve.find(([lead]) => lead === test.lead)!
  const end = test.curve.at(-1)!
  const first = test.curve[0]!
  return (
    <section className="arriving">
      <h2 className="big">The clues arrive before the defence does.</h2>
      <p className="lead">
        Smokes, scouting, running steps, fights: I kept only what a living defender could notice in {test.hits.toLocaleString('en-GB')} professional attacks.
        Between {from} and {test.lead} seconds before the attack, those clues went from {pc(first[1])} right to {pc(at[1])}. The share of living defenders at that site, meaning closer to it on foot than to any other, went from {pc(first[2])} to {pc(at[2])}.
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`From ${from} seconds to one second before the attack, the clues go from ${pc(first[1])} to ${pc(end[1])} right, and the share of living defenders at the site from ${pc(first[2])} to ${pc(end[2])}.`}>
        <path d={`${path(1)}${back}Z`} className="between" />
        <line x1={LEFT} x2={RIGHT} y1={BASE} y2={BASE} className="base" />
        <line x1={x(test.lead)} x2={x(test.lead)} y1={y(at[1])} y2={BASE} className="at" />
        <line x1={x(0)} x2={x(0)} y1={TOP} y2={BASE} className="hit" />
        <path d={path(1)} className="clue" />
        <path d={path(2)} className="us" />
        {[at, end].flatMap((c) => ([1, 2] as const).map((i) => (
          <g key={`${c[0]} ${i}`}>
            <circle cx={x(c[0])} cy={y(c[i])} r="8" className={i === 1 ? 'clue' : 'us'} />
            <text x={x(c[0])} y={y(c[i]) + (i === 1 ? -20 : 46)} textAnchor="middle" className={`value ${i === 1 ? 'clue' : 'us'}`}>{pc(c[i])}</text>
          </g>
        )))}
        <text x={LEFT} y={y(test.curve[4]![1]) - 22} className="name clue">The clues point to the right site</text>
        <text x={LEFT} y={y(first[2]) + 34} className="name us">Living defenders at that site</text>
        <text x={LEFT} y={BASE + 34} className="tick">{from} s before the attack</text>
        <text x={x(test.lead)} y={BASE + 34} textAnchor="middle" className="tick">{test.lead} s</text>
        <text x={x(0)} y={BASE + 34} textAnchor="end" className="tick red">they arrive</text>
      </svg>
    </section>
  )
}

const WIDE = 1000
const ROW = 10
const EDGE = 14
const SPAN = 30

/** One line for each attack the clues gave away, for one team. */
function Cloud9({ pack }: { pack: Pack }) {
  const { gaps, teams } = pack
  const [team, setTeam] = useState(HOME in gaps.teams ? HOME : Object.keys(gaps.teams)[0]!)
  const [over, setOver] = useState<string | null>(null)
  const named = Object.keys(gaps.teams).filter((t) => gaps.teams[t]!.hits.length).sort((a, b) => a.localeCompare(b))
  const data = gaps.teams[team]!
  const groups = useMemo(() => {
    const all = lines(data).map((l) => l.row)
    return [all.filter((r) => r[4] === null), all.filter((r) => r[4] !== null)] as const
  }, [data])
  const order = groups.flat()
  const file = (name: string) => teams.find((t) => t.name === name)?.file
  /** The arrow keys walk through the lines the mouse can point at. */
  const step = (e: React.KeyboardEvent) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!by) return
    e.preventDefault()
    const i = order.findIndex((r) => r[0] === over)
    setOver(order[i < 0 ? (by > 0 ? 0 : order.length - 1) : Math.min(order.length - 1, Math.max(0, i + by))]![0])
  }
  const steps = useMemo(() => ladder(gaps), [gaps])
  const all = everyone(gaps)
  const h = gaps.all.held
  const few: [number, number] = [(h['0']?.[0] ?? 0) + (h['1']?.[0] ?? 0), (h['0']?.[1] ?? 0) + (h['1']?.[1] ?? 0)]
  const many = h['3'] ?? [0, 0]
  const best = steps[0]
  const hovered = order.find((r) => r[0] === over)
  const playable = order.filter((r) => r[6] && file(r[2])).length
  const place = (r: GapRow) => pack.maps[r[1]]?.name ?? r[1]

  return (
    <section className="gap">
      <h2 className="big">The clues gave the site away {data.clear} times. {whole(team)} had most of its team there in time for {data.there}.</h2>
      <figure className="gap-chart">
        <figcaption>
          <span><i className="key clue" /> the clues were enough</span>
          <span><i className="key us" /> most of the team was there</span>
          {named.length > 1 && <label>Team <select value={team} onChange={(e) => { setTeam(e.target.value); setOver(null) }}>{named.map((t) => <option key={t}>{t}</option>)}</select></label>}
        </figcaption>
        <div className="waits" role="group" tabIndex={0} aria-describedby="gap-keys" onKeyDown={step} onMouseLeave={() => setOver(null)}
          aria-label={`${data.clear} attacks on ${team}. Most of the team was at the site in ${data.there} of them, three seconds before the hit.`}>
          <Waits rows={groups[0]} label="Not there" tone="never" over={over} setOver={setOver} file={file} place={place} />
          <Waits rows={groups[1]} label="There in time" tone="there" over={over} setOver={setOver} file={file} place={place} ticks />
        </div>
        <p id="gap-keys" className="sr-only">Use the up and down arrows to read each attack.</p>
        <p className="gap-read" aria-live="polite">
          {hovered
            ? `${hovered[2]} on ${place(hovered)}: clear ${seconds(hovered[3])} ahead, ${hovered[4] === null ? 'most of the team not there in time' : `team there ${seconds(hovered[4])} ahead`}. Round ${hovered[5] ? 'held' : 'lost'}.${hovered[6] ? ' Click to play it.' : ''}`
            : `One line for each attack that was clear seven seconds ahead. In time means three seconds before the hit.${playable ? ` The ${playable} dark lines open the round.` : ''}`}
        </p>
      </figure>
      <div className="gap-facts">
        <div>
          <h3>Every team leaves time on the table</h3>
          <Ladder steps={steps} team={team} />
          <p>Most of the team was there in {percent(data.there, data.clear)} of these attacks for {team}, {percent(all.there, all.clear)} for all teams{best && best.team !== team ? ` and ${Math.round(best.share * 100)}% for ${best.team}` : ''}. Teams with 25 clear attacks or more.</p>
        </div>
        <div>
          <h3>Being there goes with holding the round</h3>
          <p className="versus"><b>{percent(few[0], few[1])}</b> held with one player or none at the site, <span>{few[0]} of {few[1]} rounds</span></p>
          <p className="versus"><b className="us">{percent(many[0], many[1])}</b> held with three or more, <span>{many[0]} of {many[1]} rounds</span></p>
          <p>Counted three seconds before the hit, all ten players alive, from {day(gaps.all.since)} to {day(gaps.all.until)}.</p>
        </div>
      </div>
      <p className="sr-only">Share for {team}: {share(data).toFixed(2)}</p>
    </section>
  )
}

function Waits({ rows, label, tone, over, setOver, file, place, ticks = false }: {
  rows: GapRow[]; label: string; tone: string; over: string | null; setOver: (id: string | null) => void; file: (team: string) => string | undefined; place: (r: GapRow) => string; ticks?: boolean
}) {
  const x = (before: number) => EDGE + (1 - Math.min(before, SPAN) / SPAN) * (WIDE - EDGE * 2)
  const height = rows.length * ROW + 8
  return (
    <div className={`waits-row ${tone}`}>
      <p><b>{rows.length}</b> {label.toLowerCase()}<span className="sr-only">: {plural(rows.length, 'attack')}</span></p>
      <svg viewBox={`0 0 ${WIDE} ${height + (ticks ? 26 : 0)}`}>
        {[30, 20, 10, 0].map((s) => (
          <g key={s} className={s ? 'grid' : 'grid hit'}>
            <line x1={x(s)} x2={x(s)} y1={0} y2={height} />
            {ticks && <text x={x(s)} y={height + 22} textAnchor={s === SPAN ? 'start' : s === 0 ? 'end' : 'middle'}>{s === 0 ? 'they arrive' : s === SPAN ? `${s} s or more` : `${s} s before`}</text>}
          </g>
        ))}
        {rows.map((row, i) => {
          const [id, , attack, lead, came] = row
          const y = i * ROW + 8
          const to = row[6] ? file(attack) : undefined
          const line = (
            <g key={id} className={`wait ${tone}${over === id ? ' over' : ''}${to ? ' can' : ''}`} onMouseEnter={() => setOver(id)}>
              <rect x="0" y={y - ROW / 2} width={WIDE} height={ROW} />
              <line x1={x(lead)} x2={x(came ?? 0)} y1={y} y2={y} className={came !== null && came >= lead ? 'ahead' : undefined} />
              <circle cx={x(lead)} cy={y} r="4" className="clue" />
              {came !== null && <circle cx={x(came)} cy={y} r="4" className="us" />}
            </g>
          )
          return to ? (
            <a key={id} href={link('practice', { team: to, round: id })} aria-label={`Play ${attack} on ${place(row)}, clear ${seconds(lead)} ahead`} onFocus={() => setOver(id)} onBlur={() => setOver(null)}>{line}</a>
          ) : line
        })}
      </svg>
    </div>
  )
}

function Ladder({ steps, team }: { steps: { team: string; share: number }[]; team: string }) {
  return (
    <svg className="ladder" viewBox="0 0 600 80" role="img" aria-label={`Share of clear attacks with most of the team there: ${steps.length} teams from ${pc(steps.at(-1)?.share ?? 0)} to ${pc(steps[0]?.share ?? 0)}.`}>
      <line x1="0" x2="600" y1="44" y2="44" className="base" />
      {steps.map((s) => <circle key={s.team} cx={s.share * 600} cy="44" r={s.team === team ? 9 : 5} className={s.team === team ? 'us' : 'rest'}><title>{`${s.team} ${pc(s.share)}`}</title></circle>)}
      {steps.filter((s) => s.team === team).map((s) => <text key={s.team} x={s.share * 600} y="22" textAnchor="middle">{s.team}</text>)}
      <text x="0" y="70" className="tick">0%</text><text x="600" y="70" className="tick" textAnchor="end">100%</text>
    </svg>
  )
}
