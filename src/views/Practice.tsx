import { useCallback, useEffect, useMemo, useState } from 'react'
import { buildSet, SET_SIZE } from '../core/set.ts'
import type { Rep } from '../core/result.ts'
import { KIND_NAMES, plural } from '../core/words.ts'
import type { Round, TeamLine } from '../core/types.ts'
import { loadRounds, type Pack } from '../data.ts'
import { address, copy, go, link } from '../route.ts'
import { Drill } from './Drill.tsx'
import { Finish } from './Finish.tsx'
import { byRounds, Opponent, total } from './Opponent.tsx'

/** Picks the rounds, plays them, then shows what was missed. */
export function Practice({ pack, query }: { pack: Pack; query: URLSearchParams }) {
  const team = pack.teams.find((t) => t.file === query.get('team'))
  if (!team) return <Choose pack={pack} />
  return <SetOf key={query.toString()} pack={pack} team={team} query={query} />
}

const WORDS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']

function Choose({ pack }: { pack: Pack }) {
  const teams = useMemo(() => byRounds(pack.teams), [pack])
  const [file, setFile] = useState(teams[0]?.file ?? '')
  const [map, setMap] = useState('')
  const [copied, setCopied] = useState('')
  const team = teams.find((t) => t.file === file)
  if (!team) return <p className="note">No practice rounds in this pack.</p>
  const set = link('practice', { team: file, map, seed: new Date().toISOString().slice(0, 10) })
  const count = Math.min(SET_SIZE, map ? team.maps[map]! : total(team))
  const maps = Object.entries(team.maps).sort((a, b) => b[1] - a[1])
  return (
    <section className="choose">
      <h1>Who do you play next?</h1>
      <p className="lead">{count === 1 ? 'One of their real attacks.' : `${WORDS[count] ?? count} of their real attacks.`} You sit in a defender’s chair and get what that defence could notice: abilities, running steps, fights.</p>
      <Opponent teams={pack.teams} value={file} onChange={(next) => { setFile(next); setMap('') }} />
      <fieldset className="maps">
        <legend>Map</legend>
        {[['', total(team)] as const, ...maps].map(([key, n]) => (
          <label key={key || 'all'} className={map === key ? 'map on' : 'map'}>
            <input type="radio" name="map" checked={map === key} onChange={() => setMap(key)} />
            {key ? (
              <svg viewBox={pack.maps[key]!.box.join(' ')} aria-hidden="true"><image href={`${import.meta.env.BASE_URL}ink/${key}.webp`} width="1000" height="1000" /></svg>
            ) : (
              <span className="any" aria-hidden="true">all</span>
            )}
            <span className="map-name">{key ? pack.maps[key]!.name : 'Every map'}</span>
            <span className="map-count">{plural(n, 'round')}</span>
          </label>
        ))}
      </fieldset>
      <div className="cta">
        <button className="primary" onClick={() => go(set)}>Start the set</button>
        <button className="plain" onClick={() => void copy(set).then((ok) => setCopied(ok ? 'Link copied. Everyone who opens it gets the same rounds.' : address(set)))}>Copy the link for your team</button>
      </div>
      <p role="status" className="note">{copied}</p>
    </section>
  )
}

function SetOf({ pack, team, query }: { pack: Pack; team: TeamLine; query: URLSearchParams }) {
  const [rounds, setRounds] = useState<Round[] | null>(null)
  const [error, setError] = useState('')
  // a reload in the middle of a set goes on from the same round
  const place = `could-be-b/set/${query}`
  const [reps, setReps] = useState<Rep[]>(() => resume(place))
  const at = reps.length
  const map = query.get('map') ?? ''
  const focus = query.get('focus') ?? ''
  const seed = query.get('seed') ?? 'first'
  const only = query.get('round')
  const size = Number(query.get('size')) || undefined

  useEffect(() => {
    let stale = false
    loadRounds(team).then(
      (all) => {
        if (stale) return
        const one = all.filter((r) => r.id === only)
        setRounds(one.length ? one : buildSet(all, pack.model, pack.maps, { map: map || undefined, focus: focus || undefined, seed, size }))
      },
      (e: unknown) => !stale && setError(String(e)),
    )
    return () => { stale = true }
  }, [team, pack, map, focus, seed, only, size])

  const done = useCallback((rep: Rep) => {
    setReps((before) => {
      const all = [...before, rep]
      keep(place, all)
      return all
    })
  }, [place])
  useEffect(() => () => { if (rounds && reps.length >= rounds.length) keep(place, []) }, [place, rounds, reps])

  if (error) return <p className="note" role="alert">The rounds did not load: {error}</p>
  if (!rounds) return <p className="note">Loading {team.name}’s rounds…</p>
  if (!rounds.length) return <p className="note">No rounds for this choice. <a href={link('practice')}>Choose again</a></p>
  const round = rounds[at]
  if (!round) return <Finish pack={pack} team={team} rounds={rounds} reps={reps} map={map} seed={seed} />
  return (
    <Drill
      key={round.id}
      pack={pack}
      round={round}
      place={{ at, of: rounds.length }}
      note={focus ? `Working on: ${(KIND_NAMES[focus] ?? focus).toLowerCase()}` : ''}
      onDone={done}
    />
  )
}

function resume(place: string): Rep[] {
  try {
    return JSON.parse(sessionStorage.getItem(place) ?? '[]') as Rep[]
  } catch {
    return []
  }
}

function keep(place: string, reps: Rep[]): void {
  try {
    if (reps.length) sessionStorage.setItem(place, JSON.stringify(reps))
    else sessionStorage.removeItem(place)
  } catch {
    // private windows may refuse storage; the set still works
  }
}
