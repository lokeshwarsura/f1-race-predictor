import { lazy, Suspense, useEffect, useState } from 'react'
import { api } from './api.js'
import { Status } from './components/ui.jsx'
import { date } from './format.js'
import { useHashPage, useLoad } from './hooks.js'

const PAGES = {
  forecast: ['Forecast', lazy(() => import('./pages/Forecast.jsx'))],
  strategy: ['Strategy', lazy(() => import('./pages/Strategy.jsx'))],
  telemetry: ['Telemetry', lazy(() => import('./pages/Telemetry.jsx'))],
  season: ['Season', lazy(() => import('./pages/Season.jsx'))],
  model: ['Model', lazy(() => import('./pages/Model.jsx'))],
}
const IDS = Object.keys(PAGES)

function initialTheme() {
  return localStorage.getItem('theme') || (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
}

export default function App() {
  const page = useHashPage(IDS)
  const Page = PAGES[page][1]
  const boot = useLoad('boot', api.bootstrap)
  const [theme, setTheme] = useState(initialTheme)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  const flipTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    localStorage.setItem('theme', next)
    setTheme(next)
  }

  return (
    <>
      <header className="masthead">
        <a className="brand" href="#forecast">
          <img src="/favicon.svg" alt="" width="30" height="30" />
          <span>Pitwall</span>
        </a>
        <nav aria-label="Main">
          {IDS.map((id) => (
            <a key={id} href={`#${id}`} aria-current={page === id ? 'page' : undefined}>
              {PAGES[id][0]}
            </a>
          ))}
        </nav>
        <button type="button" className="button quiet" onClick={flipTheme}>
          {theme === 'dark' ? 'Light' : 'Dark'}
        </button>
      </header>

      <main>
        <Status {...boot} hasData={Boolean(boot.data)} />
        {boot.data && (
          <Suspense fallback={<div className="loading">Loading…</div>}>
            <Page boot={boot.data} />
          </Suspense>
        )}
      </main>

      {boot.data && (
        <footer className="note">
          Results and qualifying from Jolpica, telemetry from OpenF1. Data updated {date(boot.data.data_updated)}. An unofficial project, not affiliated with Formula 1.
        </footer>
      )}
    </>
  )
}
