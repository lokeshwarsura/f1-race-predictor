import { useEffect, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  CloudRain,
  Download,
  History,
  Loader2,
  RotateCcw,
  Shuffle,
  Sliders,
  Sun,
  Target,
  UserCheck,
  XCircle,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { CustomTooltip } from '../components/CustomTooltip'
import { DriverAvatar } from '../components/DriverAvatar'
import { StatCard } from '../components/StatCard'
import { TrackMapSvg } from '../components/TrackMapSvg'
import { api } from '../services/api'
import { exportToCsv } from '../utils/exportCsv'

export function PredictorView({ drivers, circuits, calendar, initialBacktestRound, onClearBacktestRound }) {
  const [subTab, setSubTab] = useState(initialBacktestRound ? 'backtest' : 'grid')
  const [circuitId, setCircuitId] = useState('yas_marina')
  const [weather, setWeather] = useState('DRY')
  const [scRisk, setScRisk] = useState(0.35)

  // Full grid ordering state (custom override or derived from drivers)
  const [customGridOrder, setCustomGridOrder] = useState(null)
  const [racePred, setRacePred] = useState(null)
  const [loadingRace, setLoadingRace] = useState(false)

  // Single driver deep dive
  const [selectedDriverId, setSelectedDriverId] = useState('antonelli')
  const [selectedGrid, setSelectedGrid] = useState(1)
  const [driverPred, setDriverPred] = useState(null)
  const [loadingDriver, setLoadingDriver] = useState(false)

  // Historical backtest
  const [btRound, setBtRound] = useState(initialBacktestRound || 23)
  const [btData, setBtData] = useState(null)
  const [loadingBt, setLoadingBt] = useState(false)

  const gridOrder = customGridOrder && customGridOrder.length
    ? customGridOrder
    : drivers.slice(0, 22).map((d) => d.driver_id)

  const effectiveDriverId = drivers.some((d) => d.driver_id === selectedDriverId)
    ? selectedDriverId
    : (drivers[0]?.driver_id || 'antonelli')

  const effectiveSubTab = initialBacktestRound ? 'backtest' : subTab
  const effectiveBtRound = initialBacktestRound || btRound

  const driverMap = Object.fromEntries(drivers.map((d) => [d.driver_id, d]))

  const runRacePrediction = async (customOrder = gridOrder) => {
    if (!customOrder.length) return
    setLoadingRace(true)
    try {
      const data = await api.predictRace({
        circuit_id: circuitId,
        weather,
        safety_car_risk: scRisk,
        custom_grid: customOrder,
      })
      setRacePred(data)
    } catch (err) {
      console.error(err)
    } finally {
      setLoadingRace(false)
    }
  }

  useEffect(() => {
    if (effectiveSubTab !== 'grid' || !gridOrder.length) return
    let active = true
    api
      .predictRace({
        circuit_id: circuitId,
        weather,
        safety_car_risk: scRisk,
        custom_grid: gridOrder,
      })
      .then((res) => active && setRacePred(res))
      .catch(console.error)
      .finally(() => active && setLoadingRace(false))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveSubTab, circuitId, weather, scRisk, gridOrder.join(',')])

  useEffect(() => {
    if (effectiveSubTab !== 'driver' || !effectiveDriverId) return
    let active = true
    api
      .predictDriver({
        driver_id: effectiveDriverId,
        circuit_id: circuitId,
        grid: selectedGrid,
        weather,
      })
      .then((res) => active && setDriverPred(res))
      .catch(console.error)
      .finally(() => active && setLoadingDriver(false))
    return () => {
      active = false
    }
  }, [effectiveSubTab, effectiveDriverId, circuitId, selectedGrid, weather])

  useEffect(() => {
    if (effectiveSubTab !== 'backtest') return
    let active = true
    api
      .raceDetail(2026, effectiveBtRound)
      .then((res) => active && setBtData(res))
      .catch(console.error)
      .finally(() => active && setLoadingBt(false))
    return () => {
      active = false
    }
  }, [effectiveSubTab, effectiveBtRound])

  const switchSubTab = (next) => {
    onClearBacktestRound?.()
    setSubTab(next)
    if (next === 'driver') setLoadingDriver(true)
    if (next === 'backtest') setLoadingBt(true)
    if (next === 'grid') setLoadingRace(true)
  }

  const moveGrid = (index, delta) => {
    const nextIdx = index + delta
    if (nextIdx < 0 || nextIdx >= gridOrder.length) return
    const next = [...gridOrder]
    const [moved] = next.splice(index, 1)
    next.splice(nextIdx, 0, moved)
    setCustomGridOrder(next)
    runRacePrediction(next)
  }

  const shuffleGrid = () => {
    const next = [...gridOrder]
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[next[i], next[j]] = [next[j], next[i]]
    }
    setCustomGridOrder(next)
    runRacePrediction(next)
  }

  const resetGrid = () => {
    setCustomGridOrder(null)
    runRacePrediction(drivers.slice(0, 22).map((d) => d.driver_id))
  }

  const activeCircuit = circuits.find((c) => c.circuit_id === circuitId) || racePred?.circuit

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Top Toolbar */}
      <div className="panel" style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
          <div className="tab-bar">
            <button className={`tab-btn ${effectiveSubTab === 'grid' ? 'active' : ''}`} onClick={() => switchSubTab('grid')}>
              <Sliders size={14} /> Full-Grid Predictor
            </button>
            <button className={`tab-btn ${effectiveSubTab === 'driver' ? 'active' : ''}`} onClick={() => switchSubTab('driver')}>
              <UserCheck size={14} /> Driver Deep Dive
            </button>
            <button className={`tab-btn ${effectiveSubTab === 'backtest' ? 'active' : ''}`} onClick={() => switchSubTab('backtest')}>
              <History size={14} /> 2026 Backtest vs Actual
            </button>
          </div>

          {effectiveSubTab !== 'backtest' && (
            <div className="control-row">
              <div className="field" style={{ minWidth: 205 }}>
                <span className="field-label">Circuit</span>
                <select className="select-input" value={circuitId} onChange={(e) => setCircuitId(e.target.value)}>
                  {circuits.map((c) => (
                    <option key={c.circuit_id} value={c.circuit_id}>
                      {c.name} ({c.country})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field" style={{ minWidth: 130 }}>
                <span className="field-label">Weather</span>
                <select className="select-input" value={weather} onChange={(e) => setWeather(e.target.value)}>
                  <option value="DRY">Dry</option>
                  <option value="MIXED">Mixed</option>
                  <option value="WET">Full Wet</option>
                </select>
              </div>
              {effectiveSubTab === 'grid' && (
                <div className="field" style={{ minWidth: 150 }}>
                  <span className="field-label">Safety Car Risk ({Math.round(scRisk * 100)}%)</span>
                  <input
                    className="range-input"
                    type="range"
                    min="0"
                    max="0.9"
                    step="0.05"
                    value={scRisk}
                    onChange={(e) => setScRisk(Number(e.target.value))}
                    style={{ marginTop: 8 }}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Sub-tab: Full Grid Predictor */}
      {effectiveSubTab === 'grid' && (
        <div className="grid-asym-rev">
          {/* Left: Interactive Grid Editor */}
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Starting Grid Order</h2>
                <p className="panel-desc">Reorder qualifying slots to test &ldquo;what-if&rdquo; ML scenarios live.</p>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="btn btn-sm btn-ghost" onClick={shuffleGrid} title="Shuffle Grid">
                  <Shuffle size={13} />
                </button>
                <button className="btn btn-sm btn-ghost" onClick={resetGrid} title="Reset to Championship Order">
                  <RotateCcw size={13} />
                </button>
              </div>
            </div>

            {activeCircuit && (
              <div style={{ marginBottom: 14 }}>
                <TrackMapSvg
                  svgPath={activeCircuit.svg_path}
                  viewbox={activeCircuit.viewbox}
                  sectorPaths={activeCircuit.sector_paths}
                  startPoint={activeCircuit.start_point}
                  showSectors={true}
                  circuitName={activeCircuit.name}
                  height={145}
                />
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: 8,
                    marginTop: 8,
                    fontSize: 11,
                    color: 'var(--text-secondary)',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ background: 'var(--bg-input)', borderRadius: 8, padding: '6px 4px' }}>
                    <div className="mono" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{activeCircuit.pole_win_rate ?? '—'}%</div>
                    <div>Pole Win</div>
                  </div>
                  <div style={{ background: 'var(--bg-input)', borderRadius: 8, padding: '6px 4px' }}>
                    <div className="mono" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{activeCircuit.length_km} km</div>
                    <div>{activeCircuit.laps} Laps</div>
                  </div>
                  <div style={{ background: 'var(--bg-input)', borderRadius: 8, padding: '6px 4px' }}>
                    <div className="mono" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{activeCircuit.dnf_rate ?? '—'}%</div>
                    <div>DNF Rate</div>
                  </div>
                </div>
                {activeCircuit.recent_winners?.length > 0 && (
                  <div style={{ marginTop: 9, padding: '7px 9px', borderRadius: 8, background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
                    <div className="field-label" style={{ marginBottom: 5 }}>Recent Winners (2022–2026)</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                      {activeCircuit.recent_winners.map((w) => (
                        <span key={`${w.season}-${w.driver_code}`} className="mono" style={{ fontSize: 10.5, padding: '2px 6px', borderRadius: 5, background: 'rgba(255,255,255,0.05)', color: 'var(--text-primary)' }}>
                          <span style={{ color: 'var(--text-muted)' }}>{w.season}</span> {w.driver_code}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="grid-editor-list">
              {gridOrder.map((dId, idx) => {
                const drv = driverMap[dId]
                if (!drv) return null
                return (
                  <div key={dId} className="grid-editor-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span className="grid-pos-tag">P{idx + 1}</span>
                      <span className="team-stripe" style={{ background: drv.team_color, height: 15, marginRight: 2 }} />
                      <span className="mono" style={{ fontSize: 12, fontWeight: 700 }}>{drv.driver_code}</span>
                      <span
                        style={{
                          fontSize: 12,
                          color: 'var(--text-secondary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {drv.driver_name}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
                      <button
                        className="btn btn-ghost btn-icon"
                        disabled={idx === 0}
                        onClick={() => moveGrid(idx, -1)}
                        style={{ width: 24, height: 24, padding: 0 }}
                        aria-label={`Move ${drv.driver_code} up`}
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        className="btn btn-ghost btn-icon"
                        disabled={idx === gridOrder.length - 1}
                        onClick={() => moveGrid(idx, 1)}
                        style={{ width: 24, height: 24, padding: 0 }}
                        aria-label={`Move ${drv.driver_code} down`}
                      >
                        <ArrowDown size={12} />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Right: Prediction Results Table */}
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  {loadingRace && <Loader2 size={15} className="spinner" />}
                  Predicted Race Classification
                </h2>
                <p className="panel-desc">
                  Model: <strong style={{ color: 'var(--text-primary)' }}>{racePred?.model_used || 'Awaiting API'}</strong> ·{' '}
                  Weather: <strong style={{ color: 'var(--text-primary)' }}>{weather}</strong> · Win probabilities normalized to 100%.
                </p>
              </div>
              {racePred?.favorite && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="badge badge-teal">
                    Favorite: {racePred.favorite.driver_code} ({racePred.favorite.win_probability}%)
                  </span>
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() =>
                      exportToCsv(`prediction_${circuitId}_${weather}.csv`, racePred.predictions, [
                        { key: 'predicted_rank', label: 'Rank' },
                        { key: 'driver_name', label: 'Driver' },
                        { key: 'team_name', label: 'Team' },
                        { key: 'grid', label: 'Grid' },
                        { key: 'win_probability', label: 'Win %' },
                        { key: 'podium_probability', label: 'Podium %' },
                        { key: 'points_probability', label: 'Points %' },
                        { key: 'expected_finish', label: 'Expected Finish' },
                      ])
                    }
                  >
                    <Download size={13} /> CSV
                  </button>
                </div>
              )}
            </div>

            {racePred && (
              <>
                <div style={{ width: '100%', height: 210, marginBottom: 14 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={racePred.predictions.slice(0, 10)} margin={{ top: 6, right: 12, left: -12, bottom: 2 }}>
                      <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                      <XAxis dataKey="driver_code" tick={{ fill: '#f4f5f7', fontSize: 11, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} unit="%" />
                      <Tooltip content={<CustomTooltip valueFormatter={(v) => `${Number(v).toFixed(2)}%`} />} />
                      <Bar dataKey="win_probability" name="Win %" radius={[5, 5, 0, 0]} barSize={28}>
                        {racePred.predictions.slice(0, 10).map((entry) => (
                          <Cell key={entry.driver_id} fill={entry.team_color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Rank</th>
                        <th>Driver</th>
                        <th className="num-col">Grid</th>
                        <th style={{ minWidth: 150 }}>Win Prob</th>
                        <th className="num-col">Podium %</th>
                        <th className="num-col">Points %</th>
                        <th className="num-col">Exp Fin</th>
                        <th className="num-col">Δ Pos</th>
                      </tr>
                    </thead>
                    <tbody>
                      {racePred.predictions.map((row) => {
                        const gain = row.position_delta
                        return (
                          <tr
                            key={row.driver_id}
                            style={{ cursor: 'pointer' }}
                            onClick={() => {
                              setSelectedDriverId(row.driver_id)
                              setSelectedGrid(row.grid)
                              switchSubTab('driver')
                            }}
                          >
                            <td className="mono" style={{ fontWeight: 700, color: row.predicted_rank <= 3 ? '#f4f5f7' : 'var(--text-secondary)' }}>
                              P{row.predicted_rank}
                            </td>
                            <td>
                              <div className="driver-cell">
                                <DriverAvatar
                                  name={row.driver_name}
                                  code={row.driver_code}
                                  number={row.driver_number}
                                  portraitUrl={row.portrait_url}
                                  teamColor={row.team_color}
                                  size={28}
                                />
                                <div>
                                  <div style={{ fontWeight: 600, lineHeight: 1.2 }}>{row.driver_name}</div>
                                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{row.team_name}</div>
                                </div>
                              </div>
                            </td>
                            <td className="num-col">P{row.grid}</td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                                <div className="prob-bar-track">
                                  <div
                                    className="prob-bar-fill"
                                    style={{
                                      width: `${Math.min(100, row.win_probability * 1.45)}%`,
                                      background: row.team_color,
                                    }}
                                  />
                                </div>
                                <span className="mono" style={{ fontSize: 12, fontWeight: 600, width: 48, textAlign: 'right' }}>
                                  {row.win_probability.toFixed(1)}%
                                </span>
                              </div>
                            </td>
                            <td className="num-col">{row.podium_probability.toFixed(1)}%</td>
                            <td className="num-col">{row.points_probability.toFixed(0)}%</td>
                            <td className="num-col" style={{ fontWeight: 600 }}>P{row.expected_finish.toFixed(1)}</td>
                            <td
                              className="num-col"
                              style={{ color: gain > 0.2 ? 'var(--green)' : gain < -0.2 ? '#ff6961' : 'var(--text-muted)', fontWeight: 600 }}
                            >
                              {gain > 0 ? `+${gain.toFixed(1)}` : gain.toFixed(1)}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab: Single Driver Deep Dive */}
      {effectiveSubTab === 'driver' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="panel" style={{ padding: '16px 20px' }}>
            <div className="control-row" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
              <div className="control-row">
                <div className="field" style={{ minWidth: 220 }}>
                  <span className="field-label">Select Driver</span>
                  <select className="select-input" value={effectiveDriverId} onChange={(e) => setSelectedDriverId(e.target.value)}>
                    {drivers.map((d) => (
                      <option key={d.driver_id} value={d.driver_id}>
                        {d.driver_name} ({d.team_name})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field" style={{ minWidth: 210 }}>
                  <span className="field-label">Starting Grid Position: P{selectedGrid}</span>
                  <input
                    className="range-input"
                    type="range"
                    min="1"
                    max="22"
                    value={selectedGrid}
                    onChange={(e) => setSelectedGrid(Number(e.target.value))}
                    style={{ marginTop: 9 }}
                  />
                </div>
              </div>
              {weather === 'DRY' ? <Sun size={18} color="#f5a623" /> : <CloudRain size={18} color="#4c8dff" />}
            </div>
          </div>

          {loadingDriver && !driverPred ? (
            <div className="skeleton" style={{ height: 340 }} />
          ) : driverPred && (
            <>
              <div className="grid-kpi">
                <StatCard
                  label="Win Probability"
                  value={`${driverPred.win_probability.toFixed(1)}%`}
                  sub={`Ranked P${driverPred.predicted_rank} on grid · ${driverPred.tier}`}
                  icon={Target}
                  accent={driverPred.driver.team_color}
                />
                <StatCard
                  label="Podium Probability"
                  value={`${driverPred.podium_probability.toFixed(1)}%`}
                  sub={`Confidence: ${driverPred.confidence}`}
                  accent="#00d2be"
                />
                <StatCard
                  label="Points Finish"
                  value={`${driverPred.points_probability.toFixed(1)}%`}
                  sub={`DNF Risk: ${driverPred.dnf_risk_pct}%`}
                  accent="#00e676"
                />
                <StatCard
                  label="Expected Finish"
                  value={`P${driverPred.expected_finish.toFixed(1)}`}
                  sub={`From P${driverPred.grid} (${driverPred.position_delta >= 0 ? '+' : ''}${driverPred.position_delta.toFixed(1)} places)`}
                  accent="#f5a623"
                />
              </div>

              <div className="grid-asym">
                {/* Explainable Factors */}
                <div className="panel">
                  <div className="panel-header">
                    <div>
                      <h2 className="panel-title">Explainable Model Factors</h2>
                      <p className="panel-desc">Standardized log-odds impact showing what pushes {driverPred.driver.driver_code}&apos;s win odds up or down.</p>
                    </div>
                  </div>
                  <div>
                    {(() => {
                      const maxAbs = Math.max(...driverPred.factors.map((f) => Math.abs(f.impact)), 0.1)
                      return driverPred.factors.map((f) => {
                        const widthPct = Math.min(48, (Math.abs(f.impact) / maxAbs) * 48)
                        const isPos = f.impact >= 0
                        return (
                          <div key={f.feature} className="factor-row">
                            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                              {f.label}
                            </div>
                            <div className="factor-bar-shell">
                              <div className="factor-bar-center" />
                              <div
                                className="factor-bar-fill"
                                style={{
                                  background: isPos ? '#00e676' : '#ff4b46',
                                  width: `${widthPct}%`,
                                  left: isPos ? '50%' : `${50 - widthPct}%`,
                                }}
                              />
                            </div>
                            <div
                              className="mono"
                              style={{
                                fontSize: 12,
                                fontWeight: 600,
                                textAlign: 'right',
                                color: isPos ? 'var(--green)' : '#ff6961',
                              }}
                            >
                              {isPos ? '+' : ''}{f.impact.toFixed(2)}
                            </div>
                          </div>
                        )
                      })
                    })()}
                  </div>
                </div>

                {/* Driver Card */}
                <div className="panel" style={{ borderColor: `${driverPred.driver.team_color}44` }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 18 }}>
                    <DriverAvatar
                      name={driverPred.driver.driver_name}
                      code={driverPred.driver.driver_code}
                      number={driverPred.driver.driver_number}
                      portraitUrl={driverPred.driver.portrait_url}
                      teamColor={driverPred.driver.team_color}
                      size={74}
                    />
                    <div>
                      <span className="badge badge-neutral" style={{ marginBottom: 6 }}>#{driverPred.driver.driver_number || driverPred.driver.driver_code}</span>
                      <h2 style={{ fontSize: 22 }}>{driverPred.driver.driver_name}</h2>
                      <div style={{ color: driverPred.driver.team_color, fontWeight: 600, fontSize: 13 }}>
                        {driverPred.driver.team_name}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    {[
                      ['2026 Points', driverPred.driver.season_points],
                      ['2026 Wins', driverPred.driver.season_wins],
                      ['2026 Rank', `P${driverPred.driver.season_rank}`],
                      ['Career Wins (22-26)', driverPred.driver.wins_total],
                      ['Last 5 Avg Fin', `P${driverPred.driver.driver_finish_avg_last5.toFixed(1)}`],
                      ['Last 5 Avg Grid', `P${driverPred.driver.driver_grid_avg_last5.toFixed(1)}`],
                    ].map(([k, v]) => (
                      <div key={k} style={{ background: 'var(--bg-input)', borderRadius: 10, padding: '10px 12px', border: '1px solid var(--border-subtle)' }}>
                        <div className="field-label">{k}</div>
                        <div className="mono" style={{ fontSize: 18, fontWeight: 700, marginTop: 3 }}>{v}</div>
                      </div>
                    ))}
                  </div>
                  {driverPred.top_rival && (
                    <div style={{ marginTop: 14, fontSize: 12, color: 'var(--text-secondary)', borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
                      Biggest rival on grid: <strong style={{ color: 'var(--text-primary)' }}>{driverPred.top_rival.driver_name}</strong> ({driverPred.top_rival.win_probability.toFixed(1)}% win prob)
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Sub-tab: 2026 Backtest */}
      {effectiveSubTab === 'backtest' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="panel" style={{ padding: '16px 20px' }}>
            <div className="control-row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="field" style={{ minWidth: 290 }}>
                <span className="field-label">Select Completed 2026 Grand Prix</span>
                <select className="select-input" value={effectiveBtRound} onChange={(e) => { onClearBacktestRound?.(); setLoadingBt(true); setBtRound(Number(e.target.value)) }}>
                  {calendar.map((r) => (
                    <option key={r.round} value={r.round}>
                      R{r.round} · {r.race_name} ({r.actual_winner_code || '—'})
                    </option>
                  ))}
                </select>
              </div>
              {btData && btData.has_backtest && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span className={`badge ${btData.winner_hit_top1 ? 'badge-green' : btData.winner_hit_top3 ? 'badge-teal' : 'badge-amber'}`}>
                    {btData.winner_hit_top1 ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                    {btData.winner_hit_top1 ? 'Top-1 Winner Hit' : btData.winner_hit_top3 ? 'Top-3 Winner Hit' : 'Surprise Winner'}
                  </span>
                  <span className="badge badge-neutral">MAE: ±{btData.mae} positions</span>
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() => exportToCsv(`backtest_2026_r${btData.round}.csv`, btData.results)}
                  >
                    <Download size={13} /> CSV
                  </button>
                </div>
              )}
            </div>
          </div>

          {loadingBt ? (
            <div className="skeleton" style={{ height: 360 }} />
          ) : btData && (
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">
                    Round {btData.round} · {btData.race_name} ({btData.date})
                  </h2>
                  <p className="panel-desc">
                    Strictly out-of-sample walk-forward prediction: model only saw races prior to Round {btData.round}.
                    Predicted <strong style={{ color: 'var(--text-primary)' }}>{btData.predicted_winner}</strong> ({btData.predicted_winner_prob}%) · Actual Winner:{' '}
                    <strong style={{ color: 'var(--green)' }}>{btData.actual_winner}</strong>
                  </p>
                </div>
              </div>

              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Actual</th>
                      <th>Driver</th>
                      <th className="num-col">Grid</th>
                      <th className="num-col">Model Rank</th>
                      <th className="num-col">Pre-Race Win %</th>
                      <th className="num-col">Exp Finish</th>
                      <th className="num-col">Error</th>
                      <th className="num-col">Pts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {btData.results.map((r) => {
                      const err = r.predicted_finish !== null ? r.predicted_finish - r.actual_position : null
                      return (
                        <tr key={r.driver_id}>
                          <td className="mono" style={{ fontWeight: 700, color: r.actual_position <= 3 ? 'var(--teal)' : 'var(--text-primary)' }}>
                            {r.actual_position_text === 'R' ? 'DNF' : `P${r.actual_position}`}
                          </td>
                          <td>
                            <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                              <span className="team-stripe" style={{ background: r.team_color, height: 15 }} />
                              <strong style={{ marginRight: 6 }}>{r.driver_name}</strong>
                              <span style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>{r.team_name}</span>
                            </span>
                          </td>
                          <td className="num-col">P{r.grid}</td>
                          <td className="num-col">{r.predicted_rank ? `P${r.predicted_rank}` : '—'}</td>
                          <td className="num-col">{r.predicted_win_prob !== null ? `${r.predicted_win_prob.toFixed(1)}%` : '—'}</td>
                          <td className="num-col">{r.predicted_finish !== null ? `P${r.predicted_finish.toFixed(1)}` : '—'}</td>
                          <td
                            className="num-col"
                            style={{ color: err !== null && Math.abs(err) <= 2 ? 'var(--green)' : 'var(--text-secondary)' }}
                          >
                            {err !== null ? `${err > 0 ? '+' : ''}${err.toFixed(1)}` : '—'}
                          </td>
                          <td className="num-col" style={{ fontWeight: 600 }}>{r.actual_points}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
