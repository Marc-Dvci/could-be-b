import '@fontsource-variable/archivo/wdth.css'
import '@fontsource-variable/shantell-sans/wght.css'
import './styles.css'
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { loadPack, type Pack } from './data.ts'
import { link, useRoute } from './route.ts'
import { takeResultLink } from './store.ts'
import { Home } from './views/Home.tsx'
import { Scout } from './views/Scout.tsx'
import { Practice } from './views/Practice.tsx'
import { Team } from './views/Team.tsx'

const METHOD = 'https://github.com/Marc-Dvci/could-be-b/blob/main/docs/METHOD.md'
const PAGES = [['scout', 'Scout'], ['practice', 'Practice'], ['team', 'Team']] as const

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
        {pack && (page === 'practice' ? <Practice pack={pack} query={query} /> : page === 'scout' ? <Scout pack={pack} query={query} /> : page === 'team' ? <Team pack={pack} /> : <Home pack={pack} />)}
      </main>
      {pack && (
        <footer className="foot">
          <p>The maps are drawn from the ways players took, 3.1 million short runs. Match data: official GRID data, provided by GRID and Cloud9 for this hackathon. <a href={METHOD}>How the read works and was tested</a></p>
          <p>Could Be B isn’t endorsed by Riot Games. VALORANT is a trademark of Riot Games, Inc.</p>
        </footer>
      )}
    </>
  )
}

takeResultLink()
window.addEventListener('hashchange', takeResultLink)

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
