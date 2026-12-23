import { Fragment, useEffect, useMemo, useState } from 'react'
import { Ground, view } from '../board/Board.tsx'
import { Mark, MarkIcon } from '../board/marks.tsx'
import { gamePlan, type Plan } from '../core/plan.ts'
import { apart, beforeHits, held, inside, loudest, practisable, roundWith, setUps, sitesHit, whoIn, type Carrier, type Scouting, type ScoutTeam, type Share, type Spotted } from '../core/scout.ts'
import { between, KIND_NAMES, percent, plural, seconds, whole } from '../core/words.ts'
import type { Round } from '../core/types.ts'
import { loadRounds, loadScouting, type Pack } from '../data.ts'
import { go, link } from '../route.ts'

const HOME = 'Cloud9 GC'
const FIRST = 'sen-otters'
type Side = 'attack' | 'defence'
const nameOf = (kind: string) => KIND_NAMES[kind] ?? kind

/** The coach's page before a set: what an opponent repeats, on attack and on defence, over all its rounds. */
export function Scout({ pack, query }: { pack: Pack; query: URLSearchParams }) {
  const [all, setAll] = useState<Scouting | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { loadScouting().then(setAll, (e: unknown) => setError(String(e))) }, [])
  if (error) return <p className="note" role="alert">The totals did not load: {error}</p>
  if (!all) return <p className="note">Loading the totals…</p>
  const wanted = query.get('team') ?? FIRST
  const [name, team] = Object.entries(all.teams).find(([, t]) => t.file === wanted) ?? Object.entries(all.teams)[0]!
  const side: Side = query.get('side') === 'attack' ? 'attack' : 'defence'
  return <Of key={`${team.file}/${side}`} pack={pack} all={all} name={name} team={team} side={side} wantedMap={query.get('map') ?? ''} />
}

function Of({ pack, all, name, team, side, wantedMap }: { pack: Pack; all: Scouting; name: string; team: ScoutTeam; side: Side; wantedMap: string }) {
  const maps = Object.keys(team.maps).filter((k) => (side === 'attack' ? sitesHit(team.maps[k]!).length : team.maps[k]!.defences))
  const key = maps.includes(wantedMap) ? wantedMap : maps[0]!
  const [site, setSite] = useState('')
  const [wantedLayer, setLayer] = useState(0)
  const [wantedWho, setWho] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const [rounds, setRounds] = useState<Round[]>([])
  const line = pack.teams.find((t) => t.file === team.file)
  useEffect(() => {
    if (!line) return
    let stale = false
    void loadRounds(line).then((r) => !stale && setRounds(r), () => undefined) // the totals stand without them
    return () => { stale = true }
  }, [line])

  const here = team.maps[key]!
  const map = pack.maps[key]!
  const on = here.hits[site] ? site : sitesHit(here)[0]!
  // a map where nobody held an Operator shows its set-ups
  const layer = wantedLayer && here.operator[wantedLayer as 1 | 2].length ? wantedLayer : 0
  const stretch = layer === 2 ? 1 : 0
  const people = useMemo(() => whoIn(here, side === 'attack' ? { site: on } : layer === 0 ? 'set-ups' : stretch), [side, here, on, layer, stretch])
  const who = people.includes(wantedWho) ? wantedWho : ''
  const player = side === 'defence' && layer ? who : ''
  const marks = useMemo(() => (side === 'attack' ? beforeHits(here, on, who) : layer === 0 ? setUps(here, who) : held(here, stretch, who)), [side, here, on, layer, stretch, who])
  const spots = useMemo(() => apart(marks.map((m) => m.at), 60).map((at) => inside(at, map.box)), [marks, map])
  const chosen = marks.find((m) => m.key === picked)
  const show = (next: { site?: string; layer?: number; who?: string }) => {
    if (next.site) setSite(next.site)
    if (next.layer !== undefined) setLayer(next.layer)
    if (next.who !== undefined) setWho(next.who)
    setPicked(null)
  }
  const inPlay = side === 'attack' && chosen ? roundWith(rounds, key, on, chosen) : undefined
  const plan = gamePlan(here, all.maps[key]!, team.defence.holders)
  const names = Object.entries(all.teams).filter(([n]) => n !== HOME)
  const period = between(all.since, all.until)

  return (
    <section className="scout">
     <div className="scout-col">
      <div className="scout-head">
        <h1>{side === 'attack' ? attackLine(whole(name), team) : layer ? operatorLine(player || whole(name), player ? team.defence.each[player]! : team.defence.ahead) : plan ? planLine(whole(name), map.name, plan) : defenceLine(whole(name), map.name, setUps(here))}</h1>
        <p className="lead">
          {side === 'attack'
            ? `${plural(team.attack.hits, 'attack')} on a site, ${period}. The clues gave ${team.attack.clear} of them away at least seven seconds early.`
            : `${plural(team.defence.rounds, 'round')} on defence, ${period}. ${here.defences} of them on ${map.name}.`}
          {name === HOME && ' This is what your next opponent can count about you.'}
        </p>
        <label className="field">
          <span>Team</span>
          <select value={team.file} onChange={(e) => go(link('scout', { team: e.target.value, side }))}>
            {all.teams[HOME] && <optgroup label="Your own team"><option value={all.teams[HOME].file}>{HOME}</option></optgroup>}
            <optgroup label="Opponents">{names.map(([n, t]) => <option key={t.file} value={t.file}>{n}</option>)}</optgroup>
          </select>
        </label>
        <div className="sides" role="group" aria-label="Side">
          {(['defence', 'attack'] as const).map((s) => <button key={s} aria-pressed={side === s} onClick={() => go(link('scout', { team: team.file, side: s, map: key }))}>{s === 'attack' ? 'When they attack' : 'When they defend'}</button>)}
        </div>
      </div>

      <div className="ways">
        {side === 'attack' ? <Ways pack={pack} team={team} rounds={rounds} /> : <>
          {plan && <GamePlan plan={plan} map={map.name} home={name === HOME} won={all.repeats.won} play={line && name !== HOME ? link('practice', { team: team.file, seed: 'plan' }) : ''} onPick={(k) => { setLayer(0); setWho(''); setPicked(k) }} onPlayer={(p) => show({ layer: here.carriers[p]?.[0].length ? 1 : 2, who: p })} holds={(p) => !!here.carriers[p]} />}
          <Placed marks={setUps(here, layer === 0 ? who : '')} picked={layer === 0 ? picked : null} onPick={(k) => { setLayer(0); setPicked(k) }} />
        </>}
      </div>
     </div>

     <div className="scout-col">
      <figure className="placed">
        <figcaption>
          <h2>{side === 'attack' ? 'Utility before they hit' : layer === 0 ? 'Set up by 20 seconds' : 'Where the Operator was held'}</h2>
          {side === 'attack' && <span role="group" aria-label="Site they hit" className="sites hand">{sitesHit(here).sort().map((s) => <button key={s} aria-pressed={on === s} onClick={() => show({ site: s })}>{s}</button>)}</span>}
          <label>Map <select value={key} onChange={(e) => { setPicked(null); go(link('scout', { team: team.file, side, map: e.target.value })) }}>{maps.map((k) => <option key={k} value={k}>{pack.maps[k]!.name} ({side === 'attack' ? plural(total(team.maps[k]!.hits), 'attack') : plural(team.maps[k]!.defences, 'round')})</option>)}</select></label>
          {side === 'defence' && <span role="group" aria-label="What to show" className="sites">{['Set-ups', 'Operator 0 to 20 s', '20 to 40 s'].map((s, i) => <button key={s} aria-pressed={layer === i} disabled={i > 0 && !here.operator[i as 1 | 2].length} onClick={() => show({ layer: i })}>{s}</button>)}</span>}
          {people.length > 1 && <label>{side === 'defence' && layer ? 'Player' : 'Agent'} <select value={who} onChange={(e) => show({ who: e.target.value })}><option value="">All</option>{people.map((p) => <option key={p} value={p}>{p}</option>)}</select></label>}
        </figcaption>
        <svg className="placed-board" viewBox={view(map)} role="group" aria-label={`${map.name} from above, with ${plural(marks.length, 'mark')}`}>
          <Ground map={map} name={key} go={side === 'defence' && layer === 0 && plan?.open ? plan.go : undefined} />
          {marks.map((m, i) => (
            <g key={m.key} transform={`translate(${spots[i]![0].toFixed(1)} ${spots[i]![1].toFixed(1)})`} className={picked === m.key ? 'cast on' : 'cast'} role="button" tabIndex={0} aria-pressed={picked === m.key}
              aria-label={sentence(m, side, on)} onClick={() => setPicked(m.key)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPicked(m.key) } }}>
              <circle r={weight(m)} className="weight" />
              <circle r="19" className="disc" />
              <Mark kind={m.kind} size={0.72} />
            </g>
          ))}
          {marks.map((m, i) => <text key={m.key} className="count-of" x={spots[i]![0]} y={spots[i]![1] + 38} aria-hidden="true">{percent(m.n, m.of)}</text>)}
        </svg>
        <p className="gap-read" aria-live="polite">
          {chosen
            ? <>{sentence(chosen, side, on)}. {inPlay && <a href={link('practice', { team: team.file, round: inPlay.id })}>Play a round with it</a>}</>
            : marks.length ? hint(side, layer, on, here.hits[on] ?? 0, player) : 'Nothing happened twice here.'}
        </p>
      </figure>
      <div className="held-by">
        <h2>{player ? `${player} with the Operator, on every map` : 'The Operator, on every map'}</h2>
        {side === 'attack'
          ? <p>{carried(team.attack.operator, team.attack.rounds, 'round on attack', 'rounds on attack')}</p>
          : <><p>{carried(team.defence.operator, team.defence.rounds, 'round on defence', 'rounds on defence')}</p>{(player ? team.defence.each[player]! : team.defence.ahead)[0][1] > 0 && <Stretches ahead={player ? team.defence.each[player]! : team.defence.ahead} league={all.ahead} />}</>}
      </div>
      <p className="note">{side === 'attack'
        ? 'These counts show the answers, so let your players practise first.'
        : `Will it happen again? Where a team had a set-up spot of its own, it came back in ${share(all.repeats.own.again)} of the next match’s rounds on average, against ${share(all.repeats.own.league)} for the league’s usual spot. The Operator goes with the agent: the one other teams give it to most had it in ${share(all.repeats.operator.agent)} of the next match’s rounds with one, the player who had it most before in ${share(all.repeats.operator.player)}.`}</p>
     </div>
    </section>
  )
}

const share = (v: number) => `${Math.round(v * 100)}%`
/** The more rounds a mark stands for, the wider its ring. */
const weight = (m: Spotted) => 20 + 26 * Math.sqrt(m.n / Math.max(1, m.of))

const total = (hits: Record<string, number>) => Object.values(hits).reduce((a, b) => a + b, 0)

function hint(side: Side, layer: number, site: string, hits: number, player: string): string {
  if (side === 'attack') return `Share of their ${plural(hits, 'attack')} on ${site} that had it, marked where it was cast from. Choose a mark to read it.`
  return layer === 0 ? 'Share of the rounds that agent played, marked where the player stood. Choose a mark to read it.' : `Where ${player || 'the player with the Operator'} spent most of that time, as a share of those rounds.`
}

const sentence = (m: Spotted, side: Side, site: string): string =>
  m.kind === 'operator' ? `Held from ${m.from} in ${m.n} of ${m.of}` : `${m.what} from ${m.from}: ${m.n} of ${side === 'attack' ? `${plural(m.of, 'attack')} on ${site}` : plural(m.of, 'round')}`

function attackLine(name: string, team: ScoutTeam): string {
  const [first, second] = loudest(team)
  return first ? `${first}${second ? ` and ${second.toLowerCase()}` : ''} gave ${name} away most.` : `What gave ${name} away`
}

/** The decision first, when a site is left open more than other teams leave it. */
function planLine(name: string, map: string, { go, open, wired: [n, of] }: Plan): string {
  return open ? `On ${map}, go ${go}. ${name} had a set-up near it in ${n} of ${plural(of, 'round')}.`
    : `On ${map}, ${name} leaves no site open. Even ${go} had a set-up near it in ${n} of ${plural(of, 'round')}.`
}

function defenceLine(name: string, map: string, marks: Spotted[]): string {
  const top = marks.find((m) => m.kind === 'trap') ?? marks[0]
  if (!top) return `${name} on ${map}`
  const did = top.kind === 'trap' ? `set a ${top.what}` : `cast ${top.what}`
  return `On ${map}, ${name} ${did} from ${top.from} in ${top.n} of ${plural(top.of, 'round')}.`
}

function operatorLine(name: string, [[early, of], [later, ofLater]]: [Share, Share]): string {
  return `${name} held the Operator in front of the site ${early === 1 ? 'once' : `${early} times`} out of ${of} in the first 20 seconds, then ${later} of ${ofLater}.`
}

function carried([rounds, who]: [number, Carrier[]], of: number, one: string, many: string): string {
  if (!rounds) return `Nobody carried one in ${plural(of, one, many)}.`
  const named = who.length > 4 ? who.slice(0, 3) : who
  const others = who.slice(named.length)
  const rest = others.length ? `, ${others.length} others ${others.reduce((s, [, n]) => s + n, 0)}` : ''
  const twice = who.reduce((s, [, n]) => s + n, 0) > rounds ? ' A round with two counts for both players.' : ''
  return `Carried in ${rounds} of ${plural(of, one, many)}: ${named.map(([player, n, agents]) => `${player} ${n} (${agents.join(', ')})`).join(', ')}${rest}.${twice}`
}

function Ways({ pack, team, rounds }: { pack: Pack; team: ScoutTeam; rounds: Round[] }) {
  const can = useMemo(() => practisable(pack.model, pack.maps, rounds), [pack, rounds])
  return (
    <>
      <h2>What gave the site away</h2>
      <ul>
        {team.attack.ways.map(([kind, n, lead]) => (
          <li key={kind}>
            <MarkIcon kind={kind} />
            <span><strong>{nameOf(kind)}</strong>{seconds(lead)} before the hit{n > 1 ? ', at the median' : ''}</span>
            <b>{n} of {team.attack.clear}</b>
            {can.has(kind) && <a href={link('practice', { team: team.file, focus: kind, seed: 'scout' })}>Practise<span className="sr-only"> {nameOf(kind).toLowerCase()}</span></a>}
          </li>
        ))}
      </ul>
    </>
  )
}

const often = (site: string, [n, of]: Share): string => (n * 2 >= of ? `Expect a set-up at ${site}` : n * 3 > of ? `${site} is set up often` : `${site} is left open too`)

/** What to do about it, from nothing but what came back in the next match. */
function GamePlan({ plan, map, home, won, play, onPick, onPlayer, holds }: { plan: Plan; map: string; home: boolean; won: Scouting['repeats']['won']; play: string; onPick: (key: string) => void; onPlayer: (player: string) => void; holds: (player: string) => boolean }) {
  const { go, open, wired, league, first, elsewhere, operator } = plan
  const seen = (m: Spotted) => <button className="plain" onClick={() => onPick(m.key)}>{m.what} from {m.from}</button>
  const times = (m: Spotted) => <span className="times">{m.n} of {plural(m.of, 'round')}</span>
  return (
    <section className="plan" aria-labelledby="plan">
      <h2 id="plan">{home ? `The plan your opponent can make for ${map}` : `Game plan for ${map}`}</h2>
      <ol>
        <li className={open ? 'go open' : 'go'}>
          <b className="hand" aria-hidden="true">{go}</b>
          <div>
            <h3>{open ? `Attack ${go}` : `No site is left open: ${go} is set up least`}</h3>
            <p>A set-up near it in <b>{wired[0]} of {wired[1]}</b> rounds, {percent(...wired)}. All teams: {percent(...league)}.</p>
            {first.length
              ? <ul>{first.map((m, i) => <li key={m.key}>{i ? 'Then: ' : m.kind === 'trap' ? 'Clear first: ' : 'On the way in: '}{seen(m)} {times(m)}</li>)}</ul>
              : <p>No set-up there came back three times.</p>}
          </div>
        </li>
        {elsewhere.map(({ site, wired: w, expect }) => (
          <li key={site}>
            <b className="hand" aria-hidden="true">{site}</b>
            <div>
              <h3>{often(site, w)}</h3>
              <p>In <b>{w[0]} of {w[1]}</b> rounds, {percent(...w)}.</p>
              {expect && <ul><li>Most often: {seen(expect)} {times(expect)}</li></ul>}
            </div>
          </li>
        ))}
        {operator.length > 0 && (
          <li>
            <MarkIcon kind="operator" />
            <div>
              <h3>Watch their {operator.map((o) => o.agent).join(' and ')}</h3>
              <p>In the rounds with an Operator, on every map: {operator.map((o, i) => <Fragment key={`${o.player} ${o.agent}`}>{i ? ', ' : ''}{holds(o.player) ? <button className="plain" onClick={() => onPlayer(o.player)}>{o.player}</button> : o.player} on {o.agent} had it in <b>{`${o.n} of ${o.of}`.replaceAll(' ', '\u00a0')}</b></Fragment>)}.</p>
            </div>
          </li>
        )}
        <li>
          <MarkIcon kind="steps" />
          <div>
            <h3>Read the rest live</h3>
            <p>A team’s past says no more than the league’s about which site it attacks and where its Operator stands.{play && <> <a href={play}>Practise their attacks</a></>}</p>
          </div>
        </li>
      </ol>
      <p className="note">Attackers won {percent(...won.open)} of rounds after a hit on a site with nothing set up near it, {percent(...won['set up'])} otherwise: {(won.open[1] + won['set up'][1]).toLocaleString('en-GB')} attacks since January 2026.</p>
    </section>
  )
}

function Placed({ marks, picked, onPick }: { marks: Spotted[]; picked: string | null; onPick: (key: string) => void }) {
  return (
    <>
      <h2>Set up by 20 seconds</h2>
      <ul>
        {marks.slice(0, 7).map((m) => (
          <li key={m.key} className="pick">
            <button aria-pressed={picked === m.key} onClick={() => onPick(m.key)}>
              <MarkIcon kind={m.kind} />
              <span><strong>{m.what}</strong>from {m.from}</span>
              <span className="often"><b>{percent(m.n, m.of)}</b> {m.n} of {m.of}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

function Stretches({ ahead, league }: { ahead: [Share, Share]; league: [Share, Share] }) {
  return (
    <>
      <dl className="stretch">
        {['In front of the site, first 20 seconds', 'In front of the site, 20 to 40 seconds'].map((label, i) => {
          const [front, of] = ahead[i]!
          const [allFront, allOf] = league[i]!
          return (
            <div key={label}>
              <dt>{label}</dt>
              <dd><span className="bar"><i style={{ width: `${of ? (100 * front) / of : 0}%` }} /><s style={{ left: `${(100 * allFront) / allOf}%` }} /></span><span><b>{percent(front, of)}</b> {front} of {of}</span></dd>
            </div>
          )
        })}
      </dl>
      <p className="note">In front: closer on foot to the attackers’ spawn than the site is. Each Operator counts, so a round with two counts twice. Fracture is left out, because attackers come from both sides. The black line is all teams: {percent(...league[0])}, then {percent(...league[1])}.</p>
    </>
  )
}
