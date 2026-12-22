import { useEffect, useMemo, useState } from 'react'
import { average, columns, everyone, ladder, type Average } from '../core/gap.ts'
import type { Scouting } from '../core/scout.ts'
import type { GapRow, Gaps } from '../core/types.ts'
import { day, percent, seconds, whole } from '../core/words.ts'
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
            A VALORANT team goes back to its own set-up spots. Where it attacks has to be read again every round. Could Be B turns the first
            into a game plan for the coach, and trains the team on the second with the next opponent’s real rounds.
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

/** Why there are two halves to the app: one test, two answers. */
function Repeats({ gaps: { all: { test } } }: { gaps: Gaps }) {
  const [all, setAll] = useState<Scouting | null>(null)
  useEffect(() => { void loadScouting().then(setAll, () => undefined) }, []) // the page stands without them
  if (!all) return <section className="split" aria-hidden="true" />
  const { own, attacks, operator } = all.repeats
  return (
    <section className="split">
      <div>
        <h2>Set-ups repeat</h2>
        <Bars rows={[['A team’s own spot for a trap, turret or wall, used again in its next match', own.again, 'us'], ['The spot other teams use most, in that same match', own.league, '']]} />
        <p>Average share of the match’s rounds, over the {own.cases} cases from {own.teams} teams in which the two spots differ. The Operator goes with the agent: the one other teams give it to most had it in {pc(operator.agent)} of the next match’s rounds with one, the player who had it most before in {pc(operator.player)}.</p>
      </div>
      <div>
        <h2>Attacks don’t</h2>
        <Bars rows={[['A team’s own favourite site, attacked again in its next match', attacks.again, 'them'], ['The site other teams attack most, in that same match', attacks.league, '']]} />
        <p>The same test, over {attacks.cases} cases from {attacks.teams} teams. Over all {test.hits.toLocaleString('en-GB')} attacks, the favourite site was right as often as the map’s usual one, {pc(test.own)}. No kind of round gave it a clear edge: pistols, ecos or full buys, either half, ahead or behind.</p>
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

/** The last whole second at which at least as many defenders could still get there as clues were right, in words. */
const CROSS = 'eleven'
const NAMES = ['The clues point to the right site', 'Defenders who can still get there', 'Defenders on the site: one in five, from start to end']

/** The clues get surer while fewer defenders can still get there, second by second. */
function Arriving({ gaps: { all: { test } } }: { gaps: Gaps }) {
  const first = test.curve[0]!
  const from = first[0]
  const x = (lead: number) => LEFT + ((from - lead) / from) * (RIGHT - LEFT)
  const y = (v: number) => BASE - v * (BASE - TOP)
  const path = (i: 1 | 2 | 3) => test.curve.map((c, k) => `${k ? 'L' : 'M'}${x(c[0]).toFixed(1)} ${y(c[i]).toFixed(1)}`).join('')
  const at = test.curve.find(([lead]) => lead === test.lead)!
  const end = test.curve.at(-1)!
  return (
    <section className="arriving">
      <h2 className="big">The surer the clues, the fewer can still get there.</h2>
      <p className="lead">
        In {test.hits.toLocaleString('en-GB')} professional attacks, I kept only what a living defender could notice. Fifteen seconds before the attack, those clues were {pc(first[1])} right,
        and {pc(first[2])} of the living defenders could still be on that site in time. Seven seconds before, it was {pc(at[1])} and {pc(at[2])}. The lines cross {CROSS} seconds out,
        so the call worth training is the early one: “could be B”.
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`From ${from} seconds to one second before the attack, the clues go from ${pc(first[1])} to ${pc(end[1])} right. The share of living defenders who could still be on the site goes from ${pc(first[2])} to ${pc(end[2])}, and the share on it from ${pc(first[3])} to ${pc(end[3])}.`}>
        <line x1={LEFT} x2={RIGHT} y1={BASE} y2={BASE} className="base" />
        <line x1={x(test.lead)} x2={x(test.lead)} y1={y(at[1])} y2={BASE} className="at" />
        <line x1={x(0)} x2={x(0)} y1={TOP} y2={BASE} className="hit" />
        <path d={path(3)} className="on-it" />
        <path d={path(2)} className="us" />
        <path d={path(1)} className="clue" />
        {([[first, 1, 46], [first, 2, -20], [at, 1, -20], [at, 2, -20], [end, 1, -20], [end, 2, -20]] as const).map(([c, i, down]) => (
          <g key={`${c[0]} ${i}`}>
            <circle cx={x(c[0])} cy={y(c[i])} r="8" className={i === 1 ? 'clue' : 'us'} />
            <text x={c === first ? LEFT : x(c[0])} y={y(c[i]) + down} textAnchor={c === first ? 'start' : 'middle'} className={`value ${i === 1 ? 'clue' : 'us'}`}>{pc(c[i])}</text>
          </g>
        ))}
        <text x={x(5.6)} y={y(0.985)} textAnchor="end" className="name clue">{NAMES[0]}</text>
        <text x={x(13.6)} y={y(0.9)} className="name us">{NAMES[1]}</text>
        <text x={x(13.6)} y={y(first[3]) + 32} className="name on-it">{NAMES[2]}</text>
        <text x={LEFT} y={BASE + 34} className="tick">{from} s before</text>
        <text x={x(test.lead)} y={BASE + 34} textAnchor="middle" className="tick">{test.lead} s</text>
        <text x={x(0)} y={BASE + 34} textAnchor="end" className="tick red">they arrive</text>
      </svg>
      <p className="arriving-key" aria-hidden="true">{NAMES.map((name, i) => <span key={name} className={['clue', 'us', 'on-it'][i]}>{name}</span>)}</p>
    </section>
  )
}

const one = (v: number) => v.toFixed(1)

/** One column for each attack the clues gave away, for one team. */
function Cloud9({ pack }: { pack: Pack }) {
  const { gaps, teams } = pack
  const [team, setTeam] = useState(HOME in gaps.teams ? HOME : Object.keys(gaps.teams)[0]!)
  const [over, setOver] = useState<string | null>(null)
  const named = Object.keys(gaps.teams).filter((t) => gaps.teams[t]!.hits.length).sort((a, b) => a.localeCompare(b))
  const data = gaps.teams[team]!
  const order = useMemo(() => columns(data), [data])
  const file = (name: string) => teams.find((t) => t.name === name)?.file
  /** The arrow keys walk through the columns the mouse can point at. */
  const step = (e: React.KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!by) return
    e.preventDefault()
    const i = order.findIndex((r) => r[0] === over)
    setOver(order[i < 0 ? (by > 0 ? 0 : order.length - 1) : Math.min(order.length - 1, Math.max(0, i + by))]![0])
  }
  const steps = useMemo(() => ladder(gaps), [gaps])
  const all = everyone(gaps)
  const mine = average(data)
  const { held, heldSince } = gaps.all.test
  const [few, many] = [held['0'] ?? [0, 0], held['3'] ?? [0, 0]]
  const best = steps[0]
  const hovered = order.find((r) => r[0] === over)
  const playable = order.filter((r) => r[7] && file(r[2])).length
  const place = (r: GapRow) => pack.maps[r[1]]?.name ?? r[1]

  return (
    <section className="gap">
      <h2 className="big">The clues gave the site away {data.clear} times. On average, {one(mine.could)} {whole(team)} players could still get there. {one(mine.on)} did.</h2>
      <figure className="gap-chart">
        <figcaption>
          <span><i className="key us" /> on the site when the attack arrived</span>
          <span><i className="key ring" /> could still have been there when the clues were enough</span>
          {named.length > 1 && <label>Team <select value={team} onChange={(e) => { setTeam(e.target.value); setOver(null) }}>{named.map((t) => <option key={t}>{t}</option>)}</select></label>}
        </figcaption>
        <div className="attacks" role="group" tabIndex={0} aria-describedby="gap-keys" onKeyDown={step} onMouseLeave={() => setOver(null)}
          aria-label={`${data.clear} attacks on ${team}. When the clues were enough, ${one(mine.could)} players on average could still be on the site in time. ${one(mine.on)} were on it when the attack arrived.`}>
          <Attacks rows={order} over={over} setOver={setOver} file={file} place={place} />
        </div>
        <p id="gap-keys" className="sr-only">Use the left and right arrows to read each attack.</p>
        <p className="gap-read" aria-live="polite">
          {hovered
            ? `${hovered[2]} on ${place(hovered)}: clear ${seconds(hovered[3])} ahead. ${hovered[4]} could still get there, ${hovered[5]} on the site when they arrived. Round ${hovered[6] ? 'held' : 'lost'}.${hovered[7] ? ' Click to play it.' : ''}`
            : `One column for each attack that was clear seven seconds ahead.${playable ? ` The ${playable} underlined columns open the round.` : ''}`}
        </p>
      </figure>
      <div className="gap-facts">
        <div>
          <h3>Every team leaves time on the table</h3>
          <Ladder steps={steps} team={team} could={all.could} />
          <p>Players on the site when these attacks arrived: {one(mine.on)} for {team}, {one(all.on)} for all teams{best && best.team !== team ? ` and ${one(best.on)} for ${best.team}, the most` : ''}. {one(all.could)} could still have been there. Teams with 25 of these attacks or more.</p>
        </div>
        <div>
          <h3>Being there goes with holding the round</h3>
          <p className="versus"><b>{percent(...few)}</b> held with nobody on the site, <span>{few[0].toLocaleString('en-GB')} of {few[1].toLocaleString('en-GB')} rounds</span></p>
          <p className="versus"><b className="us">{percent(...many)}</b> held with three or more, <span>{many[0].toLocaleString('en-GB')} of {many[1].toLocaleString('en-GB')} rounds</span></p>
          <p>Counted when the attack arrived, five against five, from {day(heldSince)} to {day(gaps.all.until)}.</p>
        </div>
      </div>
    </section>
  )
}

const STEP = 18
const DOT = 6.4
const FIVE = 5

function Attacks({ rows, over, setOver, file, place }: {
  rows: GapRow[]; over: string | null; setOver: (id: string | null) => void; file: (team: string) => string | undefined; place: (r: GapRow) => string
}) {
  const height = FIVE * STEP + 14
  return (
    <svg viewBox={`0 0 ${Math.max(rows.length, 40) * STEP} ${height}`}>
      {rows.map((row, i) => {
        const [id, , attack, lead, could, on, , can] = row
        const to = can ? file(attack) : undefined
        const x = i * STEP + STEP / 2
        const column = (
          <g key={id} className={`attack${over === id ? ' over' : ''}${to ? ' can' : ''}`} onMouseEnter={() => setOver(id)}>
            <rect x={x - STEP / 2} y="0" width={STEP} height={height} />
            {Array.from({ length: Math.max(could, on) }, (_, k) => <circle key={k} cx={x} cy={(FIVE - k) * STEP - STEP / 2} r={DOT} className={k < on ? 'us' : 'ring'} />)}
            {to && <line x1={x - 6} x2={x + 6} y1={FIVE * STEP + 6} y2={FIVE * STEP + 6} />}
          </g>
        )
        return to ? (
          <a key={id} href={link('practice', { team: to, round: id })} aria-label={`Play ${attack} on ${place(row)}, clear ${seconds(lead)} ahead`} onFocus={() => setOver(id)} onBlur={() => setOver(null)}>{column}</a>
        ) : column
      })}
    </svg>
  )
}

const MOST = 4

function Ladder({ steps, team, could }: { steps: ({ team: string } & Average)[]; team: string; could: number }) {
  const x = (players: number) => (players / MOST) * 600
  return (
    <svg className="ladder" viewBox="0 0 600 80" role="img" aria-label={`Players on the site when the attack arrived: ${steps.length} teams from ${one(steps.at(-1)?.on ?? 0)} to ${one(steps[0]?.on ?? 0)}. ${one(could)} could still have been there.`}>
      <line x1="0" x2="600" y1="44" y2="44" className="base" />
      {steps.map((s) => <circle key={s.team} cx={x(s.on)} cy="44" r={s.team === team ? 9 : 5} className={s.team === team ? 'us' : 'rest'}><title>{`${s.team} ${one(s.on)}`}</title></circle>)}
      {steps.filter((s) => s.team === team).map((s) => <text key={s.team} x={x(s.on)} y="22" textAnchor="middle">{s.team}</text>)}
      <circle cx={x(could)} cy="44" r="8" className="ring" />
      <text x={x(could)} y="22" textAnchor="middle" className="tick">could have been</text>
      <text x="0" y="70" className="tick">0 players</text><text x="600" y="70" className="tick" textAnchor="end">{MOST}</text>
    </svg>
  )
}
