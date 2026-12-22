import { useEffect, useMemo, useState } from 'react'
import { Ground, view } from '../board/Board.tsx'
import { Mark, MarkIcon } from '../board/marks.tsx'
import { apart, casts, giveAways, operators } from '../core/scout.ts'
import { sitesOf } from '../core/read.ts'
import { clueLine, KIND_NAMES, period, plural, seconds } from '../core/words.ts'
import type { Round, TeamLine } from '../core/types.ts'
import { loadRounds, type Pack } from '../data.ts'
import { go, link } from '../route.ts'
import { byRounds, Opponent } from './Opponent.tsx'

/** The coach's page before a set. It shows the answers, so players practise first. */
export function Scout({ pack, query }: { pack: Pack; query: URLSearchParams }) {
  const team = pack.teams.find((t) => t.file === query.get('team')) ?? byRounds(pack.teams)[0]
  const [loaded, setLoaded] = useState<{ file: string; rounds: Round[] } | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!team) return
    let stale = false
    loadRounds(team).then((rounds) => !stale && setLoaded({ file: team.file, rounds }), (e: unknown) => !stale && setError(String(e)))
    return () => { stale = true }
  }, [team])
  if (!team) return <p className="note">No rounds in this pack.</p>
  if (error) return <p className="note" role="alert">The rounds did not load: {error}</p>
  if (loaded?.file !== team.file) return <p className="note">Loading {team.name}’s rounds…</p>
  return <Of key={team.file} pack={pack} team={team} rounds={loaded.rounds} />
}

function Of({ pack, team, rounds }: { pack: Pack; team: TeamLine; rounds: Round[] }) {
  const { model } = pack
  const maps = Object.keys(team.maps).sort((a, b) => team.maps[b]! - team.maps[a]!)
  const [key, setKey] = useState(maps[0]!)
  const [site, setSite] = useState('')
  const [picked, setPicked] = useState<number | null>(null)
  const map = pack.maps[key]!
  const ways = useMemo(() => giveAways(model, pack.maps, rounds), [model, pack.maps, rounds])
  const op = useMemo(() => operators(rounds), [rounds])
  const here = useMemo(() => casts(model, rounds.filter((r) => r.map === key && (!site || r.site === site))), [model, rounds, key, site])
  const spots = useMemo(() => apart(here.map((c) => [c.clue[5], c.clue[6]]), 40), [here])
  const chosen = picked === null ? null : here[picked]
  const played = (r: Round) => link('practice', { team: team.file, round: r.id })
  const show = (next: { key?: string; site?: string }) => { setKey(next.key ?? key); setSite(next.site ?? ''); setPicked(null) }
  const top = ways[0]!

  return (
    <section className="scout">
      <div className="scout-head">
        <h1>{KIND_NAMES[top.kind] ?? 'Silence elsewhere'} gave {team.name} away most.</h1>
        <p className="lead">{plural(rounds.length, 'attack')} in this pack, {period(rounds.map((r) => r.date))}. This page shows the answers: let your players practise first.</p>
        <Opponent teams={pack.teams} value={team.file} onChange={(file) => go(link('scout', { team: file }))} />
      </div>

      <div className="ways">
        <h2>What gave the site away</h2>
        <ul>
          {ways.map(({ kind, rounds: these, lead }) => (
            <li key={kind}>
              <MarkIcon kind={kind} />
              <span><strong>{KIND_NAMES[kind] ?? 'Silence elsewhere'}</strong>{these.length === 1 ? `${seconds(lead)} before the hit` : `${seconds(lead)} before the hit, at the median`}</span>
              <b>{these.length} of {rounds.length}</b>
              <a href={link('practice', { team: team.file, focus: kind, seed: 'scout' })}>Practise<span className="sr-only"> {(KIND_NAMES[kind] ?? 'silence elsewhere').toLowerCase()}</span></a>
            </li>
          ))}
        </ul>
        <h2>The Operator</h2>
        <p>
          {op.length ? `An attacker carried one in ${op.length} of ${plural(rounds.length, 'attack')}: ` : `No attacker carried one in ${plural(rounds.length, 'attack')}.`}
          {op.map(({ round: r, on }, i) => <span key={r.id}>{i ? ', ' : ''}<a href={played(r)}>{on.join(' and ')} on {pack.maps[r.map]!.name}, {r.site} hit</a></span>)}
        </p>
        <p className="note">Use this to choose what to practise. It is no forecast: across 24 teams, how easy a team was to read from January to April told little about May to September.</p>
      </div>

      <figure className="placed">
        <figcaption>
          <h2>Utility the defence could notice</h2>
          <label>Map <select value={key} onChange={(e) => show({ key: e.target.value })}>{maps.map((k) => <option key={k} value={k}>{pack.maps[k]!.name} ({team.maps[k]})</option>)}</select></label>
          <span role="group" aria-label="Site they hit" className="sites">
            {['', ...sitesOf(map)].map((s) => <button key={s} aria-pressed={site === s} disabled={s !== '' && !rounds.some((r) => r.map === key && r.site === s)} onClick={() => show({ site: s })}>{s || 'all'}</button>)}
          </span>
        </figcaption>
        <svg className="placed-board" viewBox={view(map)} role="group" aria-label={`${map.name} from above, with ${plural(here.length, 'ability', 'abilities')} marked where they were cast from`}>
          <Ground map={map} />
          {here.map((c, i) => (
            <g key={`${c.round.id}-${i}`} transform={`translate(${spots[i]![0].toFixed(1)} ${spots[i]![1].toFixed(1)})`} className={picked === i ? 'cast on' : 'cast'} role="button" tabIndex={0}
              aria-label={`${clueLine(model, c.clue, c.round.play.agents)}, ${seconds(c.before)} before the hit on ${c.round.site}`} aria-pressed={picked === i}
              onClick={() => setPicked(i)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPicked(i) } }}>
              <circle r="20" />
              <Mark kind={c.kind} size={0.8} />
            </g>
          ))}
        </svg>
        <p className="gap-read" aria-live="polite">
          {chosen
            ? <>{clueLine(model, chosen.clue, chosen.round.play.agents)}, {seconds(chosen.before)} before the hit on {chosen.round.site}. <a href={played(chosen.round)}>Play this round</a></>
            : here.length ? 'Marks stand where each ability was cast from, moved apart where they overlap. Choose one to see its round.' : 'No ability within earshot in these rounds.'}
        </p>
      </figure>
    </section>
  )
}
