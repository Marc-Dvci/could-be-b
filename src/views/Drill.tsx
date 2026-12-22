import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Board } from '../board/Board.tsx'
import { MarkIcon } from '../board/marks.tsx'
import { Strip } from '../board/Strip.tsx'
import { ahead, press, spoken, type Call, type Outcome } from '../core/call.ts'
import { between, sounds } from '../core/hear.ts'
import { race } from '../core/race.ts'
import { rotation } from '../core/rotation.ts'
import { sitesOf, worth } from '../core/read.ts'
import { rep as score, type Rep } from '../core/result.ts'
import { clock, living, shown, stands } from '../core/round.ts'
import type { Round } from '../core/types.ts'
import { clueLine, seconds, standing, thatDay, whole, worthOf } from '../core/words.ts'
import type { Pack } from '../data.ts'
import { ears, hush, isMuted, setMuted } from '../sound.ts'

type Phase = 'ready' | 'live' | 'over'
const FAST = 5
const BACK = 2

interface Props {
  pack: Pack
  round: Round
  place: { at: number; of: number }
  note: string
  onDone: (rep: Rep) => void
}

export function Drill({ pack, round, place, note, onDone }: Props) {
  const { model } = pack
  const map = pack.maps[round.map]!
  const { play } = round
  const sites = sitesOf(map)
  const [phase, setPhase] = useState<Phase>('ready')
  const [t, setT] = useState(play.from)
  const [calls, setCalls] = useState<Call[]>([])
  const [focus, setFocus] = useState<number | null>(null)
  const now = useRef(play.from)
  const committed = calls.at(-1)?.sure ?? false
  const next = useRef<HTMLButtonElement>(null)
  const begin = useRef<HTMLButtonElement>(null)
  const [replay, setReplay] = useState(false)
  const [quiet, setQuiet] = useState(isMuted)
  const heard = useMemo(() => sounds(model, map, play), [model, map, play])

  /** Plays what the clock has just passed. */
  const listen = useCallback((from: number, to: number) => {
    const on = isMuted() ? null : ears()
    if (on) for (const s of between(heard, from, to)) on.play(s)
  }, [heard])
  const start = useCallback(() => {
    if (!isMuted()) ears() // a browser lets a page make sound only from a key or a click
    setPhase('live')
  }, [])
  const mute = useCallback(() => {
    setMuted(!isMuted())
    if (isMuted()) hush()
    setQuiet(isMuted())
  }, [])

  useEffect(() => {
    if (phase !== 'live') return
    let last = performance.now()
    let frame = requestAnimationFrame(function tick(at) {
      const before = now.current
      now.current = Math.min(round.hit, before + ((at - last) / 1000) * (committed ? FAST : 1))
      if (!committed) listen(before, now.current)
      last = at
      setT(now.current)
      if (now.current >= round.hit) setPhase('over')
      else frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [phase, committed, round.hit, listen])

  useEffect(() => {
    if (!replay) return
    let last = performance.now()
    let frame = requestAnimationFrame(function tick(at) {
      const before = now.current
      now.current = Math.min(round.hit, before + ((at - last) / 1000) * BACK)
      listen(before, now.current)
      last = at
      setT(now.current)
      if (now.current >= round.hit) setReplay(false)
      else frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [replay, round.hit, listen])

  /** From three seconds before the clues were enough, or from the start of the clip. */
  const watch = () => {
    setFocus(null)
    if (!replay && now.current >= round.hit) now.current = Math.max(play.from, (round.tell ?? round.hit - 10) - 3)
    setReplay(!replay)
  }
  const seek = (at: number, index: number | null = null) => {
    setReplay(false)
    setFocus(index)
    now.current = at
    setT(at)
    const clue = index === null ? undefined : heard.find((s) => s.index === index)
    if (clue && !isMuted()) ears()?.play(clue)
  }

  const say = useCallback((site: string) => setCalls((c) => (c.at(-1)?.sure ? c : press(c, site, now.current))), [])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const site = e.key.toUpperCase()
      const onControl = e.target instanceof Element && e.target.closest('a, button, input, select') !== null
      if (phase === 'ready' && !onControl && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault()
        start()
      } else if (phase === 'live' && site in map.sites) say(site)
      else if (site === 'M') mute()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [phase, map, say, start, mute])

  // nothing of a round sounds on after "It's", after its end or on another page
  useEffect(() => { if (committed) hush() }, [committed])
  useEffect(() => hush, [])
  useEffect(() => { begin.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => { if (phase === 'over') next.current?.focus({ preventScroll: true }) }, [phase])

  const noticed = shown(model, play, t).reverse()
  const count = living(play, t)
  const last = calls.at(-1) ?? null
  const you = play.agents[play.you]!
  const result = useMemo(() => (phase === 'over' ? score(model, map, round, calls) : null), [phase, model, map, round, calls])
  // a right call sends players from its own moment, any other shows what a call at the clues would have sent
  const sent = useMemo(() => (result ? race(round, result.outcome.verdict, result.outcome.bought)?.sent ?? rotation(play, round.tell ?? round.hit) : []), [result, round, play])

  return (
    <section className={`drill ${phase}`}>
      <header className="drill-head">
        <p>
          <strong>Round {place.at + 1} of {place.of}</strong>
          <span>{round.attack} attack {map.name}</span>
          {note && <span className="focus-note">{note}</span>}
        </p>
        <p className="clock" aria-label="Round clock">{clock(t)}</p>
        <p className="count">{phase !== 'ready' && <Loud quiet={quiet} onToggle={mute} />}<span><b className="us">{count.us}</b> against <b className="them">{count.them}</b></span></p>
      </header>

      <div className="drill-board">
        <Board
          model={model} map={map} round={round} t={t} reveal={phase === 'over'} called={last} focus={focus} sent={sent} heard={heard}
          label={`${map.name} from above. You are ${you}.${phase === 'over' ? ` The attack hit ${round.site}.` : ''}`}
        />
      </div>

      <aside className="drill-side">
        {phase === 'ready' && (
          <div className="brief">
            <h1>You are {you}.</h1>
            <p className="small">{standing(round)}</p>
            <p>The attackers are hidden. What happens within 30 metres of you, you hear from its direction. The rest your teammates call over the radio.</p>
            <p>Say where the attack is going while there is still time to get there.</p>
            <p className="how"><kbd>{sites[1]}</kbd> once: “Could be {sites[1]}”<br /><kbd>{sites[1]}</kbd> twice: “It’s {sites[1]}”</p>
            <p className="cta"><button className="primary" ref={begin} onClick={start}>Play the round</button><Loud quiet={quiet} onToggle={mute} /></p>
            <p className="small">Best with headphones. Abilities are marked where they were cast from, teammates where they last reported from.</p>
          </div>
        )}
        {phase === 'live' && (
          <>
            <ol className="comms" aria-label="What your team noticed" aria-live="polite">
              {noticed.map(({ index, clue, kind, ink }, i) => (
                <li key={index} className={i < 9 ? undefined : 'sr-only'} style={{ opacity: Math.max(0.62, ink) }}>
                  <MarkIcon kind={kind} />
                  <span>{clueLine(model, clue, play.agents)}</span>
                  <time>{clock(clue[0])}</time>
                </li>
              ))}
              {!noticed.length && <li className="quiet">Nothing yet.</li>}
            </ol>
            <p className="sr-only">Your team: {stands(model, map, play, t).join(', ')}.</p>
          </>
        )}
        {phase === 'over' && result && (
          <Reveal pack={pack} round={round} outcome={result.outcome} focus={focus} onFocus={(i, at) => seek(at, i)}>
            <button ref={next} className="primary" onClick={() => onDone(result.rep)}>{place.at + 1 < place.of ? 'Next round' : 'See the set'}</button>
            <button className="plain" onClick={watch}>{replay ? 'Pause' : t >= round.hit ? 'Watch it back' : 'Play on'}</button>
          </Reveal>
        )}
        <div className="drill-foot">
        {phase === 'over' ? (
          <Strip model={model} map={map} round={round} calls={calls} t={t} onSeek={seek} />
        ) : (
          <div className="calls" role="group" aria-label="Your call">
            {sites.map((s) => {
              const on = last?.site === s
              return (
                <button key={s} className={`call${on ? (last.sure ? ' its' : ' could') : ''}`} disabled={phase !== 'live' || committed} onClick={() => say(s)}>
                  <span className="letter" aria-hidden="true">{s}</span>
                  <span className="say">{on ? spoken(last) : `Could be ${s}`}</span>
                  {on && !last.sure && <span className="sr-only">Press again for it’s {s}</span>}
                </button>
              )
            })}
          </div>
        )}
        </div>
      </aside>
    </section>
  )
}

function Loud({ quiet, onToggle }: { quiet: boolean; onToggle: () => void }) {
  return <button type="button" className="loud" aria-pressed={!quiet} aria-keyshortcuts="M" onClick={onToggle}>Sound {quiet ? 'off' : 'on'}</button>
}

function verdict(round: Round, o: Outcome): { title: string; text: string } {
  const run = race(round, o.verdict, o.bought)
  const left = run ? worthOf(round, o.bought, run.sent) : ''
  const missed = round.tell === null ? '' : ` ${worthOf(round, round.hit - round.tell, rotation(round.play, round.tell), false)}`
  switch (o.verdict) {
    case 'in time':
      return { title: run?.ahead ? `In time, and ahead of ${whole(round.defence)}.` : 'In time.', text: left }
    case 'late':
      return { title: 'Right site, too late.', text: left }
    case 'wrong':
      return { title: `They went ${round.site}.`, text: o.pulled ? `“${spoken(o.last!)}” sent the team the wrong way.${missed}` : `You had it as “${spoken(o.last!)}”.${missed}` }
    default:
      return { title: `They went ${round.site}.`, text: `You did not make a call.${missed}` }
  }
}

function Reveal({ pack, round, outcome, focus, onFocus, children }: {
  pack: Pack; round: Round; outcome: Outcome; focus: number | null; onFocus: (index: number, at: number) => void; children: React.ReactNode
}) {
  const { model } = pack
  const map = pack.maps[round.map]!
  const said = verdict(round, outcome)
  const tell = round.tell ?? round.hit
  const top = useMemo(() => worth(model, round.map, sitesOf(map), round.play, tell, round.site).filter((w) => w.gain >= 0.03).slice(0, 3), [model, map, round, tell])
  return (
    <div className="reveal">
      <h1 className={outcome.verdict === 'in time' ? 'good' : ''}>{said.title}</h1>
      <p>{said.text} <span className="that-day">{thatDay(round)}</span>{ahead(round, outcome) && ' You called it before the clues were enough, so it was still a guess.'}</p>
      <h2>What gave {round.site} away, {seconds(round.hit - tell)} before the hit</h2>
      {top.length > 0 && <p className="worth-note">Points added to the chance of {round.site}. Choose a clue to go back to it.</p>}
      {top.length ? (
        <ol className="worth">
          {top.map(({ index, clue, gain }) => (
            <li key={index}>
              <button className={focus === index ? 'on' : ''} onClick={() => onFocus(index, Math.min(round.hit, Math.max(clue[0], round.play.from)))}>
                <MarkIcon kind={model.kinds[clue[1]]!} />
                <span>{clueLine(model, clue, round.play.agents)}</span>
                <b>+{Math.round(gain * 100)}</b>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p>No single clue: the other site stayed silent.</p>
      )}
      <div className="cta">{children}</div>
    </div>
  )
}
