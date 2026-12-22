import { useSyncExternalStore } from 'react'
import { addResult, isCopy } from './core/team.ts'
import { decode, type Result } from './core/result.ts'

const KEY = 'could-be-b/1'

interface Saved {
  player: string
  /** tells this browser's results from another player's with the same name */
  id: string
  results: Result[]
  /** what the last result link did, for the team page */
  notice?: string
}

const newId = () => crypto.getRandomValues(new Uint32Array(1))[0]!.toString(36)
const empty = (): Saved => ({ player: '', id: newId(), results: [] })

function parse(text: string | null): Saved | null {
  try {
    const raw = JSON.parse(text ?? 'null') as Partial<Saved> | null
    return raw && { player: raw.player ?? '', id: raw.id ?? newId(), results: Array.isArray(raw.results) ? raw.results : [] }
  } catch {
    return null
  }
}

/** What is stored now, or null when nothing is or storage is refused. */
function read(): Saved | null {
  try {
    return parse(localStorage.getItem(KEY))
  } catch {
    return null
  }
}

let state = read() ?? empty()
const listeners = new Set<() => void>()

/** Another tab may have filed a result since this one last looked. */
const latest = (): Saved => ({ ...state, ...read() })

/** What this tab filed in the last seconds. A coach who opens five result links at once has five tabs writing over each other. */
let filed: { result: Result; at: number }[] = []
const RECENT = 3000

window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return
  const theirs = parse(e.newValue)
  filed = filed.filter((f) => Date.now() - f.at < RECENT)
  const lost = filed.filter((f) => !theirs?.results.some((r) => isCopy(r, f.result)))
  if (theirs && lost.length) return set({ ...state, ...theirs, results: lost.reduce((all, f) => addResult(all, f.result), theirs.results) })
  state = latest()
  listeners.forEach((f) => f())
})

function set(next: Saved): void {
  state = next
  try {
    localStorage.setItem(KEY, JSON.stringify({ player: state.player, id: state.id, results: state.results }))
  } catch {
    // private windows may refuse storage; the session still works
  }
  listeners.forEach((f) => f())
}

/** Files a result and says what happened to it. */
export function saveResult(r: Result): string {
  const { results } = latest()
  const next = addResult(results, r)
  filed.push({ result: r, at: Date.now() })
  set({ ...latest(), results: next })
  const { player } = next.at(-1)!
  return next.length > results.length ? `Added ${player}.` : `Replaced ${player}’s earlier result for the same rounds.`
}
export const setPlayer = (player: string): void => set({ ...latest(), player })
export function removePlayer(player: string): void {
  filed = filed.filter((f) => f.result.player !== player)
  set({ ...latest(), results: latest().results.filter((r) => r.player !== player) })
}

/** Opening a result link files the result and turns the address into the team page. */
export function takeResultLink(): void {
  const { hash } = window.location
  if (!hash.startsWith('#r=')) return
  const result = decode(hash)
  const notice = result ? saveResult(result) : NOT_A_RESULT
  set({ ...state, notice })
  window.location.replace('#/team')
}

export const NOT_A_RESULT = 'That link does not hold a result.'

export const useSaved = (): Saved =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f)
      return () => listeners.delete(f)
    },
    () => state,
  )
