import { useEffect, useMemo, useState } from 'react'
import { MarkIcon } from '../board/marks.tsx'
import { agenda, opponentIn } from '../core/agenda.ts'
import { decodeAll, type Result } from '../core/result.ts'
import { teamView } from '../core/team.ts'
import { KIND_NAMES, percent, plural, seconds } from '../core/words.ts'
import type { Round } from '../core/types.ts'
import { exampleResults } from '../example.ts'
import { loadRounds, type Pack } from '../data.ts'
import { link } from '../route.ts'
import { NOT_A_RESULT, removePlayer, saveResult, useSaved } from '../store.ts'
import { Dots, DotsKey } from './Finish.tsx'

const NONE: Result[] = []

export function Team({ pack }: { pack: Pack }) {
  const { results, notice } = useSaved()
  const [text, setText] = useState('')
  const [said, setSaid] = useState('')
  const [example, setExample] = useState<Result[] | null>(null)
  const [known, setKnown] = useState<Record<string, Round>>({})
  const first = pack.teams.find((t) => t.name === 'SEN Otters') ?? pack.teams[0]!

  const add = () => {
    const { results: good, bad } = decodeAll(text)
    const added = good.map(saveResult).join(' ')
    const left = !bad.length && good.length ? '' : good.length ? `${plural(bad.length, 'link')} left in the box: no result inside.` : NOT_A_RESULT
    setSaid([added, left].filter(Boolean).join(' '))
    setText(bad.length && good.length ? bad.join('\n') : good.length ? '' : text)
  }

  // until a result is filed, the page shows what it does with five example players
  useEffect(() => {
    if (results.length) return
    let stale = false
    void loadRounds(first).then((all) => !stale && setExample(exampleResults(all, pack.model, pack.maps)), () => undefined)
    return () => { stale = true }
  }, [results.length, first, pack])
  const isExample = !results.length
  const shown = isExample ? example ?? NONE : results
  const view = useMemo(() => teamView(shown), [shown])
  const lineOf = (team: string) => pack.teams.find((t) => t.name === opponentIn(pack.teams.map((x) => x.name), team))
  const latest = [...shown].sort((a, b) => a.day.localeCompare(b.day)).at(-1)
  const opponent = (latest && lineOf(latest.team)) ?? first
  const rounds = useMemo(() => agenda(shown), [shown])
  const wanted = [...new Set(rounds.map((r) => lineOf(r.opponent)?.file).filter(Boolean))].join()
  const several = view.players.some((p) => p.sets.length > 1)

  useEffect(() => {
    let stale = false
    void Promise.all(pack.teams.filter((t) => wanted.split(',').includes(t.file)).map(loadRounds)).then(
      (all) => !stale && setKnown(Object.fromEntries(all.flat().map((r) => [r.id, r]))),
      () => undefined, // the list still names the clue and the players
    )
    return () => { stale = true }
  }, [pack, wanted])

  return (
    <section className="team">
      <h1>{view.next ? `Your team misses ${(KIND_NAMES[view.next.kind] ?? 'silence').toLowerCase()} most.` : 'Who misses what'}</h1>
      <p className="lead">
        {view.next
          ? `${view.next.missed} of ${view.next.of} rounds that ${(KIND_NAMES[view.next.kind] ?? 'silence').toLowerCase()} gave away were called wrong, not at all, or more than three seconds after the clues.`
          : 'Each player finishes a set and sends you a link. Paste the links here: they hold the results, and nothing goes through a server.'}
      </p>
      {isExample && view.next && <p className="example-note">Example results for five players. Your team’s take their place with the first link you add.</p>}
      {view.next && <p className="cta"><a className="primary" href={link('practice', { team: opponent.file, focus: view.next.kind, seed: `after-${latest?.day}` })}>Build the next set around it</a><button className="plain" onClick={() => window.print()}>Print this page</button></p>}

      {shown.length > 0 && (
        <div className="grid-wrap" tabIndex={0} role="region" aria-label="Misses by player and clue">
          <table className="who">
            <caption className="sr-only">Rounds missed, by player and by the clue that gave the site away</caption>
            <thead>
              <tr><th scope="col">Player</th>{view.kinds.map((k) => <th key={k} scope="col"><MarkIcon kind={k} />{KIND_NAMES[k] ?? k}</th>)}<th scope="col">Right</th>{several && <th scope="col">Set by set</th>}<th scope="col">“Could be”</th><th scope="col">“It’s”</th><th scope="col">Before the hit</th>{!isExample && <th scope="col"><span className="sr-only">Remove</span></th>}</tr>
            </thead>
            <tbody>
              {view.players.map(({ player, summary: s, sets, cells }) => (
                <tr key={player}>
                  <th scope="row">{player}</th>
                  {view.kinds.map((k) => <td key={k}>{cells[k]!.of ? <Dots {...cells[k]!} /> : null}</td>)}
                  <td>{s.right} of {s.reps}{s.guesses > 0 && <span className="guess">{plural(s.guesses, 'guess', 'guesses')}</span>}</td>
                  {several && <td>{sets.slice(-4).map((x) => x.right).join(', ')}</td>}
                  <td>{s.couldBe.said ? percent(s.couldBe.right, s.couldBe.said) : ''}</td>
                  <td>{s.its.said ? percent(s.its.right, s.its.said) : ''}</td>
                  <td>{s.bought === null ? '' : seconds(s.bought)}</td>
                  {!isExample && <td><button className="plain" onClick={() => removePlayer(player)} aria-label={`Remove ${player}`}>Remove</button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {shown.length > 0 && <DotsKey />}

      {rounds.length > 0 && (
        <section className="agenda" aria-labelledby="agenda">
          <h2 id="agenda">Go over these together</h2>
          <ol>
            {rounds.map((r) => {
              const round = known[r.id]
              const line = lineOf(r.opponent)
              return (
                <li key={r.id}>
                  <MarkIcon kind={r.by} />
                  <span>
                    <strong>{round ? `${pack.maps[round.map]!.name}, ${round.site} hit` : r.opponent}</strong>
                    {`given away by ${(KIND_NAMES[r.by] ?? 'silence elsewhere').toLowerCase()}`}
                  </span>
                  <span className="names">{r.of === 1 ? `${r.who[0]} missed it` : r.missed === r.of ? `All ${r.of} missed it` : `${r.missed} of ${r.of} missed it: ${r.who.join(', ')}`}</span>
                  {line && round && <a href={link('practice', { team: line.file, round: r.id })}>Play it<span className="sr-only"> ({pack.maps[round.map]!.name}, {round.site})</span></a>}
                </li>
              )
            })}
          </ol>
        </section>
      )}

      <form className="share" onSubmit={(e) => { e.preventDefault(); add() }}>
        <label className="field wide"><span>Your players’ result links</span><textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste one or more links" /></label>
        <button className="primary" disabled={!text.trim()}>Add results</button>
      </form>
      <p role="status" className="note">{said || notice}</p>
    </section>
  )
}
