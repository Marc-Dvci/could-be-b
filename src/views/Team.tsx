import { useMemo, useState } from 'react'
import { MarkIcon } from '../board/marks.tsx'
import { decode, type Result } from '../core/result.ts'
import { teamView } from '../core/team.ts'
import { KIND_NAMES, percent, seconds } from '../core/words.ts'
import { exampleResults } from '../example.ts'
import type { Pack } from '../data.ts'
import { link } from '../route.ts'
import { NOT_A_RESULT, removePlayer, saveResult, useSaved } from '../store.ts'
import { Dots } from './Finish.tsx'

export function Team({ pack }: { pack: Pack }) {
  const { results, notice } = useSaved()
  const [text, setText] = useState('')
  const [said, setSaid] = useState('')
  const [example, setExample] = useState(false)

  const add = () => {
    const found = text.split(/\s+/).filter(Boolean).map(decode)
    const good = found.filter((r): r is Result => r !== null)
    good.forEach(saveResult)
    setSaid(good.length ? `Added ${good.map((r) => r.player).join(', ')}.` : NOT_A_RESULT)
    if (good.length) setText('')
  }

  const shown = useMemo(() => (example ? exampleResults() : results), [example, results])
  const view = useMemo(() => teamView(shown), [shown])
  const first = pack.teams.find((t) => t.name === 'SEN Otters') ?? pack.teams[0]!

  return (
    <section className="team">
      <h1>{view.next ? `Your team misses ${(KIND_NAMES[view.next.kind] ?? 'silence').toLowerCase()} most.` : 'Who misses what'}</h1>
      <p className="lead">
        {view.next
          ? `${view.next.missed} of ${view.next.of} rounds that ${(KIND_NAMES[view.next.kind] ?? 'silence').toLowerCase()} gave away were called wrong, late or not at all.`
          : 'Each player finishes a set and sends you a link. Paste the links here: they hold the results, and nothing goes through a server.'}
      </p>
      {example && <p className="example-note">Example results for five made-up players. <button className="plain" onClick={() => setExample(false)}>Clear the example</button></p>}
      {view.next && <p className="cta"><a className="primary" href={link('practice', { team: first.file, focus: view.next.kind, seed: 'team' })}>Build the next set around it</a></p>}

      {shown.length > 0 && (
        <div className="grid-wrap" tabIndex={0} role="region" aria-label="Misses by player and clue">
          <table className="who">
            <caption className="sr-only">Rounds missed, by player and by the clue that gave the site away</caption>
            <thead>
              <tr><th scope="col">Player</th>{view.kinds.map((k) => <th key={k} scope="col"><MarkIcon kind={k} />{KIND_NAMES[k] ?? 'Silence'}</th>)}<th scope="col">Right</th><th scope="col">“Could be”</th><th scope="col">“It’s”</th><th scope="col">Bought</th>{!example && <th scope="col"><span className="sr-only">Remove</span></th>}</tr>
            </thead>
            <tbody>
              {view.players.map(({ player, summary: s, cells }) => (
                <tr key={player}>
                  <th scope="row">{player}</th>
                  {view.kinds.map((k) => <td key={k}>{cells[k]!.of ? <Dots {...cells[k]!} /> : null}</td>)}
                  <td>{s.right} of {s.reps}</td>
                  <td>{s.couldBe.said ? percent(s.couldBe.right, s.couldBe.said) : ''}</td>
                  <td>{s.its.said ? percent(s.its.right, s.its.said) : ''}</td>
                  <td>{s.bought === null ? '' : seconds(s.bought)}</td>
                  {!example && <td><button className="plain" onClick={() => removePlayer(player)} aria-label={`Remove ${player}`}>Remove</button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {shown.length > 0 && <p className="note"><span className="dots"><i className="miss" /></span> missed <span className="dots"><i /></span> read in time or within three seconds of the clues</p>}

      {!example && (
        <form className="share" onSubmit={(e) => { e.preventDefault(); add() }}>
          <label className="field wide"><span>Result links</span><textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste one or more links" /></label>
          <button className="primary" disabled={!text.trim()}>Add results</button>
          {!results.length && <button type="button" className="plain" onClick={() => setExample(true)}>See it with example results</button>}
        </form>
      )}
      <p role="status" className="note">{said || notice}</p>
    </section>
  )
}
