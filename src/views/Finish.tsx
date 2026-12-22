import { useState } from 'react'
import { MarkIcon } from '../board/marks.tsx'
import { won } from '../core/race.ts'
import { encode, summarise, type Rep, type Result } from '../core/result.ts'
import { KIND_NAMES, period, plural, seconds } from '../core/words.ts'
import type { Round, TeamLine } from '../core/types.ts'
import type { Pack } from '../data.ts'
import { address, copy, link } from '../route.ts'
import { saveResult, setPlayer, useSaved } from '../store.ts'

const today = () => new Date().toISOString().slice(0, 10)

export function Finish({ pack, team, rounds, reps, map, seed }: { pack: Pack; team: TeamLine; rounds: Round[]; reps: Rep[]; map: string; seed: string }) {
  const { player, id } = useSaved()
  const [copied, setCopied] = useState('')
  const s = summarise(reps)
  const worst = s.missed.find((m) => m.missed > 0)
  const beat = won(rounds, reps)
  const where = map ? `${team.name}, ${pack.maps[map]!.name}` : team.name

  const share = async () => {
    const name = player.trim().normalize('NFC')
    if (!name) return setCopied('Write your name first, so your coach knows whose result it is.')
    const result: Result = { player: name, from: id, team: where, day: today(), reps }
    saveResult(result)
    const hash = `#r=${encode(result)}`
    setCopied((await copy(hash)) ? 'Link copied. Send it to your coach.' : address(hash))
  }

  return (
    <section className="finish">
      <h1>{s.right} of {s.reps} right, {s.inTime} in time{beat > 0 && <>, {beat} ahead of the team that played it</>}.</h1>
      <p className="lead">{where}. {s.bought === null ? 'No right call to time yet.' : s.right === 1 ? `Your right call came ${seconds(s.bought)} before the hit.` : `Your right calls came ${seconds(s.bought)} before the hit, at the median.`}{s.guesses > 0 && ` ${s.guesses === 1 ? 'One came' : `${s.guesses} came`} before the clues, so count ${s.guesses === 1 ? 'it' : 'them'} as ${s.guesses === 1 ? 'a guess' : 'guesses'}.`}</p>

      <div className="finish-cols">
        <div>
          <h2>What your words were worth</h2>
          <dl className="words">
            <dt>“Could be”</dt><dd>{s.couldBe.said ? `right ${s.couldBe.right} of ${s.couldBe.said}` : 'not said'}</dd>
            <dt>“It’s”</dt><dd>{s.its.said ? `right ${s.its.right} of ${s.its.said}` : 'not said'}</dd>
          </dl>
        </div>
        <div>
          <h2>What gave the site away</h2>
          <ul className="missed">
            {s.missed.map((m) => (
              <li key={m.kind}>
                <MarkIcon kind={m.kind} />
                <span>{KIND_NAMES[m.kind] ?? 'Silence elsewhere'}</span>
                <Dots missed={m.missed} of={m.of} />
              </li>
            ))}
          </ul>
          <DotsKey />
        </div>
      </div>

      <form className="share" onSubmit={(e) => { e.preventDefault(); void share() }}>
        <label className="field"><span>Your name</span><input value={player} maxLength={40} autoComplete="nickname" onChange={(e) => setPlayer(e.target.value)} /></label>
        <button className="primary">Copy the link for your coach</button>
        <p role="status" className="note">{copied}</p>
      </form>

      <nav className="after">
        {worst && <a href={link('practice', { team: team.file, map, focus: worst.kind, seed: `${seed}+` })}>Practise {(KIND_NAMES[worst.kind] ?? 'silence').toLowerCase()} next</a>}
        <a href={link('practice', { team: team.file, map, seed: `${seed}+` })}>Another set</a>
        <a href={link('team')}>Team results</a>
      </nav>
      <p className="note">{plural(rounds.length, 'round')} {period(rounds.map((r) => r.date))}.</p>
    </section>
  )
}

export function DotsKey() {
  return (
    <p className="note dots-key">
      <span><i className="dots"><i className="miss" /></i>missed</span>
      <span><i className="dots"><i /></i>called no later than three seconds after the clues</span>
    </p>
  )
}

export function Dots({ missed, of }: { missed: number; of: number }) {
  return (
    <span className="dots" role="img" aria-label={`${missed} missed of ${of}`}>
      {Array.from({ length: of }, (_, i) => <i key={i} className={i < missed ? 'miss' : ''} />)}
    </span>
  )
}
