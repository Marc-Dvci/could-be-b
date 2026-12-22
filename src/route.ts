import { useSyncExternalStore } from 'react'

export interface Route {
  page: string
  query: URLSearchParams
}

/** "#/practice?team=sen-otters" and, for result links, "#r=...". */
export function parse(hash: string): Route {
  if (/^#r=/.test(hash)) return { page: 'team', query: new URLSearchParams(hash.slice(1)) }
  const [page = '', query = ''] = hash.replace(/^#\/?/, '').split('?')
  return { page: page || 'gap', query: new URLSearchParams(query) }
}

const subscribe = (f: () => void) => {
  window.addEventListener('hashchange', f)
  return () => window.removeEventListener('hashchange', f)
}

export const useRoute = (): Route => parse(useSyncExternalStore(subscribe, () => window.location.hash))

export const link = (page: string, query: Record<string, string | undefined> = {}): string => {
  const q = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => Boolean(e[1])))
  return `#/${page}${q.size ? `?${q}` : ''}`
}

export const go = (to: string): void => {
  window.location.hash = to
}

/** The full address of a page of the app, for a link to send. */
export const address = (hash: string): string => `${window.location.origin}${window.location.pathname}${hash}`

export async function copy(hash: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(address(hash))
    return true
  } catch {
    return false
  }
}
