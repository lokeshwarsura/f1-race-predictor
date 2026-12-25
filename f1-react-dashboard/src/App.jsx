import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import {
  Activity,
  Building2,
  CloudRain,
  Disc3,
  FlaskConical,
  Flag,
  GitCompareArrows,
  LayoutDashboard,
  Map,
  Menu,
  Play,
  Radio,
  RefreshCw,
  Target,
  UserCheck,
  X,
} from 'lucide-react'
import './App.css'
import { ErrorBoundary } from './components/ErrorBoundary'
import { api } from './services/api'

const OverviewView = lazy(() => import('./views/OverviewView').then((m) => ({ default: m.OverviewView })))
const PredictorView = lazy(() => import('./views/PredictorView').then((m) => ({ default: m.PredictorView })))
const DriverAnalyticsView = lazy(() => import('./views/DriverAnalyticsView').then((m) => ({ default: m.DriverAnalyticsView })))
const ConstructorAnalyticsView = lazy(() => import('./views/ConstructorAnalyticsView').then((m) => ({ default: m.ConstructorAnalyticsView })))
const RaceStrategyView = lazy(() => import('./views/RaceStrategyView').then((m) => ({ default: m.RaceStrategyView })))
const TireAnalysisView = lazy(() => import('./views/TireAnalysisView').then((m) => ({ default: m.TireAnalysisView })))
const CircuitIntelligenceView = lazy(() => import('./views/CircuitIntelligenceView').then((m) => ({ default: m.CircuitIntelligenceView })))
const WeatherIntelligenceView = lazy(() => import('./views/WeatherIntelligenceView').then((m) => ({ default: m.WeatherIntelligenceView })))
const LiveTimingView = lazy(() => import('./views/LiveTimingView').then((m) => ({ default: m.LiveTimingView })))
const SimulatorView = lazy(() => import('./views/SimulatorView').then((m) => ({ default: m.SimulatorView })))
const TelemetryView = lazy(() => import('./views/TelemetryView').then((m) => ({ default: m.TelemetryView })))
const ModelLabView = lazy(() => import('./views/ModelLabView').then((m) => ({ default: m.ModelLabView })))

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', subtitle: 'Season snapshot & race probability forecast', icon: LayoutDashboard },
  { id: 'predictor', label: 'Race Predictor', subtitle: 'Pre-race grid studio, factors & 2026 backtests', icon: Target },
  { id: 'drivers', label: 'Driver Analytics', subtitle: 'Season-accurate profiles, poles & consistency', icon: UserCheck },
  { id: 'constructors', label: 'Constructor Analytics', subtitle: 'Team pace, reliability & verified lineups', icon: Building2 },
  { id: 'strategy', label: 'Race Strategy', subtitle: '1-stop vs 2-stop, undercut & SC estimates', icon: GitCompareArrows },
  { id: 'tires', label: 'Tire Analysis', subtitle: 'Degradation curves & actual 2026 stints', icon: Disc3 },
  { id: 'circuits', label: 'Circuit Intelligence', subtitle: 'Real GPS layouts & historical race records', icon: Map },
  { id: 'weather', label: 'Weather Intelligence', subtitle: 'Recorded OpenF1 weather & impact notes', icon: CloudRain },
  { id: 'timing', label: 'Live Timing', subtitle: 'Session timing tower (historical when offline)', icon: Radio },
  { id: 'simulator', label: 'Race Simulation', subtitle: 'Monte Carlo outcomes & interactive pit-wall', icon: Play },
  { id: 'models', label: 'Model Performance', subtitle: 'Precision, recall, F1, ROC, calibration & audit', icon: FlaskConical },
  { id: 'telemetry', label: 'Car Telemetry HUD', subtitle: 'Pit-wall chassis HUD, OpenF1 traces & track dominance', icon: Activity },
]

function getHashView() {
  const raw = window.location.hash.replace('#', '').trim().toLowerCase()
  return NAV_ITEMS.some((n) => n.id === raw) ? raw : 'overview'
}

export function App() {
  const [activeView, setActiveView] = useState(getHashView)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [pendingBacktestRound, setPendingBacktestRound] = useState(null)

  const [overview, setOverview] = useState(null)
  const [drivers, setDrivers] = useState([])
  const [circuits, setCircuits] = useState([])
  const [calendar, setCalendar] = useState([])
  const [loadingInit, setLoadingInit] = useState(true)
  const [apiError, setApiError] = useState(null)

  const bootstrap = useCallback(async () => {
    setLoadingInit(true)
    setApiError(null)
    try {
      const [ov, drvs, circs, cal] = await Promise.all([
        api.overview(),
        api.drivers(),
        api.circuits(),
        api.calendar(2026),
      ])
      setOverview(ov)
      setDrivers(drvs)
      setCircuits(circs)
      setCalendar(cal)
    } catch (err) {
      setApiError(err.message || 'Unable to connect to Pitwall Analytics backend.')
    } finally {
      setLoadingInit(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([api.overview(), api.drivers(), api.circuits(), api.calendar(2026)])
      .then(([ov, drvs, circs, cal]) => {
        if (!active) return
        setOverview(ov)
        setDrivers(drvs)
        setCircuits(circs)
        setCalendar(cal)
        setApiError(null)
      })
      .catch((err) => active && setApiError(err.message || 'Unable to connect to Pitwall Analytics backend.'))
      .finally(() => active && setLoadingInit(false))
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const onHash = () => setActiveView(getHashView())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    if (window.location.hash.replace('#', '') !== activeView) {
      window.history.replaceState(null, '', `#${activeView}`)
    }
  }, [activeView])

  const handleNavigate = (viewId) => {
    const map = { standings: 'drivers', 'model-lab': 'models' }
    const normalized = map[viewId] || viewId
    setActiveView(normalized)
    setMobileMenuOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleInspectRace = (_season, round) => {
    setPendingBacktestRound(round)
    handleNavigate('predictor')
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activeView) || NAV_ITEMS[0]
  const isOnline = Boolean(overview && !apiError)

  return (
    <div className="app-shell">
      <div className={`sidebar-backdrop ${mobileMenuOpen ? 'open' : ''}`} onClick={() => setMobileMenuOpen(false)} />

      <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">
            <Flag size={18} color="#fff" strokeWidth={2.4} />
          </div>
          <div>
            <div className="brand-title">PITWALL</div>
            <div className="brand-sub">Race Intelligence</div>
          </div>
        </div>

        <div className="nav-group-label">Modules</div>
        <nav className="nav-list" style={{ overflowY: 'auto' }}>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                className={`nav-item ${activeView === item.id ? 'active' : ''}`}
                style={{ padding: '8px 11px', fontSize: 13 }}
                onClick={() => handleNavigate(item.id)}
              >
                <Icon size={16} />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="model-pill">
            <div className="model-pill-head">
              <span>Model Engine</span>
              <span className={`status-dot ${isOnline ? 'online' : 'offline'}`} />
            </div>
            <div className="model-pill-name">
              {isOnline ? `${overview.model_summary?.selected_model} · ${overview.model_summary?.model_version || 'v2.2'}` : 'Disconnected'}
            </div>
            <div className="model-pill-meta">
              {isOnline
                ? `${overview.model_summary?.dataset_races} GPs · ${overview.model_summary?.feature_count} features`
                : 'Start uvicorn on :8000'}
            </div>
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <div style={{ minWidth: 0 }}>
              <div className="page-title">{currentNav.label}</div>
              <div className="page-subtitle">{currentNav.subtitle}</div>
            </div>
          </div>

          <div className="topbar-right">
            <span className="badge badge-neutral hide-sm">2022–2026 SQLite</span>
            <span className={`badge ${isOnline ? 'badge-green' : 'badge-red'}`}>
              <span className={`status-dot ${isOnline ? 'online' : 'offline'}`} />
              {isOnline ? 'API Connected' : 'Offline'}
            </span>
            <button className="btn btn-sm btn-ghost" onClick={bootstrap} title="Refresh API Data">
              <RefreshCw size={13} className={loadingInit ? 'spinner' : ''} />
            </button>
          </div>
        </header>

        <main className="content">
          {apiError && (
            <div className="alert-banner">
              <div>
                <strong>API Connection Error:</strong> {apiError}{' '}
                {window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' ? (
                  <>
                    Run <code className="mono">python backend/main.py --serve</code> from the project root.
                  </>
                ) : (
                  <>
                    Set <code className="mono">VITE_API_URL</code> in your Vercel Project Settings to your deployed FastAPI
                    backend URL (e.g. Render) and redeploy.
                  </>
                )}
              </div>
              <button className="btn btn-sm btn-secondary" onClick={bootstrap}>
                Retry
              </button>
            </div>
          )}

          <ErrorBoundary key={activeView}>
            <Suspense fallback={<div className="skeleton" style={{ height: 420 }} />}>
              {activeView === 'overview' && (
                <OverviewView
                  overview={overview}
                  loading={loadingInit}
                  onNavigate={handleNavigate}
                  onInspectRace={handleInspectRace}
                />
              )}
              {activeView === 'predictor' && (
                <PredictorView
                  drivers={drivers}
                  circuits={circuits}
                  calendar={calendar}
                  initialBacktestRound={pendingBacktestRound}
                  onClearBacktestRound={() => setPendingBacktestRound(null)}
                />
              )}
              {activeView === 'drivers' && <DriverAnalyticsView />}
              {activeView === 'constructors' && <ConstructorAnalyticsView />}
              {activeView === 'strategy' && <RaceStrategyView circuits={circuits} />}
              {activeView === 'tires' && <TireAnalysisView circuits={circuits} />}
              {activeView === 'circuits' && <CircuitIntelligenceView circuits={circuits} />}
              {activeView === 'weather' && <WeatherIntelligenceView />}
              {activeView === 'timing' && <LiveTimingView />}
              {activeView === 'simulator' && <SimulatorView circuits={circuits} />}
              {activeView === 'models' && <ModelLabView />}
              {activeView === 'telemetry' && <TelemetryView drivers={drivers} circuits={circuits} />}
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  )
}

export default App
