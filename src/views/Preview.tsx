import { useEffect, useState } from 'react'
import { Board } from '../board/Board.tsx'
import { MarkIcon } from '../board/marks.tsx'
import { rotation } from '../core/rotation.ts'
import { clock, shown } from '../core/round.ts'
import type { Round } from '../core/types.ts'
import { clueLine, seconds } from '../core/words.ts'
import { loadRounds, type Pack } from '../data.ts'

/** ROSO GC against Cloud9 GC on Pearl: seven clues in nine seconds. */
const SHOWN = '6f7daba1'
const PACE = 1.5
const BEFORE = 9
const COULD = 0.6
const ITS = 2.4
const REST = 6 // seconds the reveal stays

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** One real attack on a loop: the clues, the call, then the attack and the rotation the call makes possible. */
export function Preview({ pack }: { pack: Pack }) {
  const [round, setRound] = useState<Round | null>(null)
  const [t, setT] = useState(0)
  const [on, setOn] = useState(() => !calm())
  useEffect(() => {
    let stale = false
    void Promise.all(pack.teams.map(loadRounds)).then((all) => {
      const found = all.flat().find((r) => r.id === SHOWN) ?? all.flat().find((r) => r.tell !== null)
      if (stale || !found) return
      setRound(found)
      setT(calm() ? found.hit : found.tell! - BEFORE)
    }, () => undefined) // the page stands without it
    return () => { stale = true }
  }, [pack])

  useEffect(() => {
    if (!round || !on) return
    let last = performance.now()
    let frame = requestAnimationFrame(function tick(at) {
      const by = ((at - last) / 1000) * PACE
      if (by >= 0.045) { // thirty pictures a second are enough for a map
        last = at
        setT((now) => (now + by > round.hit + REST * PACE ? round.tell! - BEFORE : now + by))
      }
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [round, on])

  if (!round) return <figure className="preview" aria-hidden="true" />
  const map = pack.maps[round.map]!
  const tell = round.tell!
  const over = t >= round.hit
  const at = Math.min(t, round.hit)
  const called = at < tell + COULD ? null : { site: round.site, sure: at >= tell + ITS }
  const latest = shown(pack.model, round.play, at).at(-1)
  return (
    <figure className="preview">
      <Board model={pack.model} map={map} round={round} t={at} reveal={over} called={called} sent={rotation(round.play, tell + COULD)} label={`One real attack: ${round.attack} against ${round.defence} on ${map.name}.`} />
      <figcaption>
        <span className="now-heard">
          {over
            ? <><b className="them">They hit {round.site}.</b> The clues said so {seconds(round.hit - tell)} before.</>
            : called
              ? <b className="hand">{called.sure ? `It’s ${round.site}` : `Could be ${round.site}`}</b>
              : latest && <><MarkIcon kind={latest.kind} />{clueLine(pack.model, latest.clue, round.play.agents)}</>}
        </span>
        <span className="note">{round.attack} attack {round.defence}, {map.name}, {clock(at)}</span>
        <button type="button" className="plain" onClick={() => setOn(!on)}>{on ? 'Pause' : 'Play'}</button>
      </figcaption>
    </figure>
  )
}
