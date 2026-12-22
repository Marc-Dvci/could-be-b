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

function read(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null
    return { player: raw?.player ?? '', results: Array.isArray(raw?.results) ? raw.results : [] }
  } catch {
    return empty
  }
}

let state = read()
const listeners = new Set<() => void>()

function set(next: Saved): void {
  state = next
  try {
    localStorage.setItem(KEY, JSON.stringify({ player: state.player, results: state.results }))
  } catch {
    // private windows may refuse storage; the session still works
  }
  listeners.forEach((f) => f())
}

export const saveResult = (r: Result): void => set({ ...state, results: addResult(state.results, r) })
export const setPlayer = (player: string): void => set({ ...state, player })
export const removePlayer = (player: string): void => set({ ...state, results: state.results.filter((r) => r.player !== player) })

/** Opening a result link files the result and turns the address into the team page. */
export function takeResultLink(): void {
  const { hash } = window.location
  if (!hash.startsWith('#r=')) return
  const result = decode(hash)
  set({ ...state, results: result ? addResult(state.results, result) : state.results, notice: result ? `Added ${result.player}, ${result.team}.` : NOT_A_RESULT })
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
