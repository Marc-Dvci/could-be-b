import '@fontsource-variable/archivo/wdth.css'
import '@fontsource-variable/shantell-sans/wght.css'
import './styles.css'
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { loadPack, type Pack } from './data.ts'
import { link, useRoute } from './route.ts'
import { takeResultLink } from './store.ts'
import { Gap } from './views/Gap.tsx'
import { Practice } from './views/Practice.tsx'
import { Team } from './views/Team.tsx'

const PAGES = [['gap', 'The gap'], ['practice', 'Practice'], ['team', 'Team']] as const

function App() {
  const [pack, setPack] = useState<Pack | null>(null)
  const [error, setError] = useState('')
  const { page, query } = useRoute()
  useEffect(() => { loadPack().then(setPack, (e: unknown) => setError(String(e))) }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [page])
  return (
    <>
      <header className="top">
        <a className="wordmark" href={link('gap')}>Could be <b>B<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M6 33C4 15 18 5 33 6c15 1 23 12 21 26-2 15-14 23-27 22C14 53 6 45 6 31c0-5 2-9 4-12" /></svg></b></a>
        <nav aria-label="Pages">{PAGES.map(([key, name]) => <a key={key} href={link(key)} aria-current={page === key ? 'page' : undefined}>{name}</a>)}</nav>
      </header>
      <main>
        {error && <p className="note" role="alert">The match data did not load: {error}</p>}
        {!pack && !error && <p className="note">Loading…</p>}
        {pack && (page === 'practice' ? <Practice pack={pack} query={query} /> : page === 'team' ? <Team pack={pack} /> : <Gap pack={pack} />)}
      </main>
    </>
  )
}

takeResultLink()
window.addEventListener('hashchange', takeResultLink)

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
