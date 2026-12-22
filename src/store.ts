import { useSyncExternalStore } from 'react'
import { addResult } from './core/team.ts'
import { decode, type Result } from './core/result.ts'

const KEY = 'could-be-b/1'

interface Saved {
  player: string
  results: Result[]
  /** what the last result link did, for the team page */
  notice?: string
}

const empty: Saved = { player: '', results: [] }

/** What is stored now, or null when nothing is or storage is refused. */
function read(): Saved | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null
    return raw && { player: raw.player ?? '', results: Array.isArray(raw.results) ? raw.results : [] }
  } catch {
    return null
  }
}

let state = read() ?? empty
const listeners = new Set<() => void>()

/** Another tab may have filed a result since this one last looked. */
const latest = (): Saved => ({ ...state, ...read() })

window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return
  state = latest()
  listeners.forEach((f) => f())
})

function set(next: Saved): void {
  state = next
  try {
    localStorage.setItem(KEY, JSON.stringify({ player: state.player, results: state.results }))
  } catch {
    // private windows may refuse storage; the session still works
  }
  listeners.forEach((f) => f())
}

/** Files a result and says what happened to it. */
export function saveResult(r: Result): string {
  const { results } = latest()
  const next = addResult(results, r)
  set({ ...latest(), results: next })
  return next.length > results.length ? `Added ${r.player}.` : `Replaced ${r.player}’s earlier result for the same rounds.`
}
export const setPlayer = (player: string): void => set({ ...latest(), player })
export const removePlayer = (player: string): void => set({ ...latest(), results: latest().results.filter((r) => r.player !== player) })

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
