import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CloudRain,
  Download,
  Flag,
  Gauge,
  Loader2,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Shield,
  Sun,
  Thermometer,
  Zap,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { CompoundBadge } from '../components/CompoundBadge'
import { CustomTooltip } from '../components/CustomTooltip'
import { StatCard } from '../components/StatCard'
import { TrackMapSvg } from '../components/TrackMapSvg'
import { api } from '../services/api'
import { getCompoundColor } from '../utils/compounds'
import { exportToCsv } from '../utils/exportCsv'

export function SimulatorView({ circuits }) {
  const [circuitId, setCircuitId] = useState('yas_marina')
  const [weather, setWeather] = useState('DRY')
  const [iterations, setIterations] = useState(1000)
  const [scRisk, setScRisk] = useState(0.35)
  const [chaos, setChaos] = useState(1.0)
  const [seed, setSeed] = useState(42)

  const [simData, setSimData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [focusDriverId, setFocusDriverId] = useState(null)
  const [boxCompound, setBoxCompound] = useState('MEDIUM')
  const [overrides, setOverrides] = useState([])

  // Replay playback state
  const [lapIdx, setLapIdx] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(2)

  const runSimulation = async (seedValue = Math.floor(Math.random() * 10000), nextOverrides = [], keepLapIdx = false) => {
    setLoading(true)
    if (!keepLapIdx) setPlaying(false)
    try {
      const res = await api.simulateRace({
        circuit_id: circuitId,
        iterations,
        weather,
        safety_car_risk: scRisk,
        chaos_factor: chaos,
        seed: seedValue,
        strategy_overrides: nextOverrides.length ? nextOverrides : undefined,
      })
      setSeed(seedValue)
      setOverrides(nextOverrides)
      setSimData(res)
      if (!keepLapIdx) {
        setLapIdx(0)
        setFocusDriverId(res.most_likely_winner?.driver_id || null)
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!circuits.length || simData) return
    let active = true
    api
      .simulateRace({
        circuit_id: circuitId,
        iterations,
        weather,
        safety_car_risk: scRisk,
        chaos_factor: chaos,
        seed: 42,
      })
      .then((res) => {
        if (!active) return
        setSimData(res)
        setLapIdx(0)
        setFocusDriverId(res.most_likely_winner?.driver_id || null)
      })
      .catch(console.error)
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [circuits.length])

  useEffect(() => {
    if (!playing || !simData?.replay?.frames?.length) return
    const totalFrames = simData.replay.frames.length
    const ms = speed === 5 ? 240 : speed === 2 ? 520 : 1000
    const timer = setInterval(() => {
      setLapIdx((prev) => {
        if (prev >= totalFrames - 1) {
          setPlaying(false)
          return totalFrames - 1
        }
        return prev + 1
      })
    }, ms)
    return () => clearInterval(timer)
  }, [playing, speed, simData])

  const replay = simData?.replay
  const frame = replay?.frames?.[lapIdx]
  const currentLap = frame?.lap || 1
  const totalLaps = replay?.total_laps || 58
  const visibleEvents = (replay?.events || []).filter((e) => e.lap <= currentLap).slice(-7).reverse()

  const focusedDriverMc = simData?.results?.find((r) => r.driver_id === focusDriverId) || simData?.results?.[0]
  const focusedLive = frame?.standings?.find((c) => c.driver_id === focusDriverId)
  const distChartData = (focusedDriverMc?.position_distribution || []).slice(0, 14).map((pct, i) => ({ pos: `P${i + 1}`, pct }))

  const issueStrategyCall = (action, compound = null) => {
    if (!focusDriverId || loading) return
    const nextOverride = {
      driver_id: focusDriverId,
      lap: Math.min(totalLaps, currentLap + 1),
      action,
      compound: action === 'BOX' ? (compound || boxCompound) : null,
    }
    const updated = [...overrides, nextOverride]
    runSimulation(seed, updated, true)
  }

  const flagBadgeClass =
    frame?.flag === 'SAFETY CAR' ? 'badge-amber' : frame?.flag === 'CHECKERED' ? 'badge-teal' : 'badge-green'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="panel" style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 14 }}>
          <div className="control-row">
            <div className="field" style={{ minWidth: 195 }}>
              <span className="field-label">Circuit</span>
              <select className="select-input" value={circuitId} onChange={(e) => setCircuitId(e.target.value)}>
                {circuits.map((c) => <option key={c.circuit_id} value={c.circuit_id}>{c.name}</option>)}
              </select>
            </div>
            <div className="field" style={{ minWidth: 112 }}>
              <span className="field-label">Weather</span>
              <select className="select-input" value={weather} onChange={(e) => setWeather(e.target.value)}>
                <option value="DRY">Dry</option>
                <option value="MIXED">Mixed</option>
                <option value="WET">Full Wet</option>
              </select>
            </div>
            <div className="field" style={{ minWidth: 116 }}>
              <span className="field-label">Iterations</span>
              <select className="select-input" value={iterations} onChange={(e) => setIterations(Number(e.target.value))}>
                <option value={500}>500 runs</option>
                <option value={1000}>1,000 runs</option>
                <option value={2500}>2,500 runs</option>
                <option value={5000}>5,000 runs</option>
              </select>
            </div>
            <div className="field" style={{ minWidth: 126 }}>
              <span className="field-label">SC Chance ({Math.round(scRisk * 100)}%)</span>
              <input className="range-input" type="range" min="0" max="0.95" step="0.05" value={scRisk} onChange={(e) => setScRisk(Number(e.target.value))} style={{ marginTop: 8 }} />
            </div>
            <div className="field" style={{ minWidth: 118 }}>
              <span className="field-label">Chaos ({chaos.toFixed(1)}x)</span>
              <input className="range-input" type="range" min="0.6" max="1.8" step="0.1" value={chaos} onChange={(e) => setChaos(Number(e.target.value))} style={{ marginTop: 8 }} />
            </div>
          </div>

          <button className="btn btn-primary" disabled={loading} onClick={() => runSimulation()}>
            {loading ? <Loader2 size={15} className="spinner" /> : <Play size={15} />}
            Run Simulation
          </button>
        </div>
      </div>

      {!simData && loading ? (
        <div className="skeleton" style={{ height: 420 }} />
      ) : simData && frame && (
        <>
          <div className="grid-kpi">
            <StatCard
              label="Current Lap"
              value={`${currentLap} / ${totalLaps}`}
              sub={`${Math.round((currentLap / totalLaps) * 100)}% distance · DRS ${frame.drs_enabled ? 'OPEN' : 'LOCKED'}`}
              icon={Flag}
              accent={frame.flag === 'SAFETY CAR' ? '#f5a623' : '#e10600'}
            />
            <StatCard
              label="Track Conditions"
              value={frame.weather.condition}
              sub={`Track ${frame.weather.track_temp}°C · Air ${frame.weather.air_temp}°C · Grip ${frame.weather.grip}`}
              icon={frame.weather.condition.includes('RAIN') ? CloudRain : Sun}
              accent={frame.weather.condition.includes('RAIN') ? '#4c8dff' : '#f5a623'}
            />
            <StatCard
              label="MC Projected Winner"
              value={simData.most_likely_winner.driver_code}
              sub={`${simData.most_likely_winner.mc_win_pct}% win · ${simData.most_likely_winner.mc_expected_points} exp pts`}
              icon={Gauge}
              accent={simData.most_likely_winner.team_color}
            />
            <StatCard
              label="Circuit Pit Loss"
              value={simData.circuit?.pit_stats?.median_pit_loss_s ? `${simData.circuit.pit_stats.median_pit_loss_s}s` : '21.8s'}
              sub={
                simData.circuit?.pit_stats
                  ? `2026 median stop L${simData.circuit.pit_stats.median_pit_lap_1} · ${simData.safety_car_rate_pct}% SC`
                  : `Default loss · ${simData.safety_car_rate_pct}% SC rate`
              }
              icon={AlertTriangle}
              accent="#00d2be"
            />
          </div>

          <div className="grid-asym">
            {/* Real Track Map + Replay + Stints */}
            <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="panel-header" style={{ marginBottom: 0 }}>
                <div>
                  <h2 className="panel-title">
                    {simData.circuit.name}
                    <span className={`badge ${flagBadgeClass}`}>{frame.flag}</span>
                    {simData.circuit.is_real_geometry && <span className="badge badge-neutral">Real GPS</span>}
                  </h2>
                  <p className="panel-desc">
                    Strategy overrides applied: <strong className="mono">{overrides.length}</strong> · Seed: <span className="mono">{seed}</span>
                  </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button className="btn btn-sm btn-primary" onClick={() => setPlaying((p) => !p)}>
                    {playing ? <Pause size={13} /> : <Play size={13} />}
                    {playing ? 'Pause' : 'Play'}
                  </button>
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() => {
                      setPlaying(false)
                      setLapIdx(0)
                    }}
                    title="Restart Replay"
                  >
                    <RotateCcw size={13} />
                  </button>
                  <select className="select-input" style={{ padding: '5px 8px', fontSize: 12 }} value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                    <option value={1}>1x</option>
                    <option value={2}>2x</option>
                    <option value={5}>5x</option>
                  </select>
                </div>
              </div>

              <TrackMapSvg
                svgPath={simData.circuit.svg_path}
                viewbox={simData.circuit.viewbox}
                sectorPaths={simData.circuit.sector_paths}
                startPoint={simData.circuit.start_point}
                showSectors={true}
                circuitName={simData.circuit.name}
                cars={frame.standings}
                highlightedDriverId={focusDriverId}
                height={240}
                flagStatus={frame.flag}
              />

              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', width: 52 }}>LAP 1</span>
                <input
                  className="range-input"
                  style={{ flex: 1 }}
                  type="range"
                  min={0}
                  max={replay.frames.length - 1}
                  value={lapIdx}
                  onChange={(e) => {
                    setPlaying(false)
                    setLapIdx(Number(e.target.value))
                  }}
                />
                <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', width: 62, textAlign: 'right' }}>
                  LAP {totalLaps}
                </span>
              </div>

              {/* Tire Stint Timeline */}
              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span className="field-label">Tire Stint Strategy (Top 8 Finishers)</span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET'].map((c) => <CompoundBadge key={c} compound={c} />)}
                  </div>
                </div>
                {replay.stint_summary.slice(0, 8).map((row) => (
                  <div key={row.driver_code} className="stint-row">
                    <span className="mono" style={{ fontSize: 11.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                      <span style={{ width: 3, height: 12, borderRadius: 2, background: row.team_color }} />
                      {row.driver_code}
                    </span>
                    <div className="stint-track">
                      {row.stints.map((st, idx) => {
                        const left = ((st.start_lap - 1) / totalLaps) * 100
                        const width = Math.max(4, ((st.end_lap - st.start_lap + 1) / totalLaps) * 100)
                        return (
                          <div
                            key={`${st.compound}-${idx}`}
                            className="stint-seg"
                            style={{ left: `${left}%`, width: `${width}%`, background: getCompoundColor(st.compound) }}
                            title={`${st.compound}: L${st.start_lap}–L${st.end_lap}`}
                          >
                            {width > 12 ? st.compound[0] : ''}
                          </div>
                        )
                      })}
                      <div
                        style={{
                          position: 'absolute',
                          top: 0,
                          bottom: 0,
                          left: `${(currentLap / totalLaps) * 100}%`,
                          width: 2,
                          background: '#fff',
                          boxShadow: '0 0 6px #fff',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Live Timing Tower */}
            <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="panel-header" style={{ marginBottom: 0 }}>
                <div>
                  <h2 className="panel-title">Live Timing Tower</h2>
                  <p className="panel-desc">Select a car to issue real pit-wall strategy calls.</p>
                </div>
                <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  <Thermometer size={12} style={{ verticalAlign: -2 }} /> {frame.weather.track_temp}°C
                </span>
              </div>

              <div className="table-wrap" style={{ maxHeight: 470, overflowY: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Pos</th>
                      <th>Driver</th>
                      <th className="num-col">Gap</th>
                      <th className="num-col">Tire</th>
                      <th className="num-col">Wear</th>
                      <th className="num-col">Pits</th>
                    </tr>
                  </thead>
                  <tbody>
                    {frame.standings.slice(0, 16).map((car) => (
                      <tr
                        key={car.driver_id}
                        className={focusDriverId === car.driver_id ? 'selected-row' : ''}
                        style={{ cursor: 'pointer', opacity: car.status === 'DNF' ? 0.45 : 1 }}
                        onClick={() => setFocusDriverId(car.driver_id)}
                      >
                        <td className="mono" style={{ fontWeight: 700, width: 34 }}>{car.status === 'DNF' ? 'OUT' : car.position}</td>
                        <td>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span className="team-stripe" style={{ background: car.team_color, height: 14, marginRight: 0 }} />
                            <strong className="mono" style={{ fontSize: 12 }}>{car.driver_code}</strong>
                            {car.mode && car.mode !== 'BALANCED' && (
                              <span className={`badge ${car.mode === 'PUSH' ? 'badge-red' : 'badge-teal'}`} style={{ fontSize: 8.5, padding: '1px 4px' }}>
                                {car.mode === 'PUSH' ? 'PSH' : 'CSV'}
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="num-col" style={{ fontSize: 11.5, color: car.position === 1 ? 'var(--teal)' : 'var(--text-secondary)' }}>
                          {car.status === 'DNF' ? 'DNF' : car.position === 1 ? 'LEAD' : `+${car.gap_s.toFixed(1)}s`}
                        </td>
                        <td className="num-col"><CompoundBadge compound={car.compound} /></td>
                        <td className="num-col" style={{ fontSize: 11.5, color: car.wear > 75 ? '#ff6961' : 'var(--text-secondary)' }}>{Math.round(car.wear)}%</td>
                        <td className="num-col" style={{ fontSize: 11.5 }}>{car.pit_stops}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Interactive Strategy Console + Gap Trace */}
          <div className="grid-2">
            <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="panel-header" style={{ marginBottom: 0 }}>
                <div>
                  <h2 className="panel-title">
                    <Radio size={15} color="#00d2be" />
                    Interactive Pit Wall — {focusedDriverMc?.driver_code}
                  </h2>
                  <p className="panel-desc">
                    Commands recompute remaining race laps live (real pace delta, tire deg &amp; pit loss). Current mode:{' '}
                    <strong className="mono" style={{ color: 'var(--text-primary)' }}>{focusedLive?.mode || 'BALANCED'}</strong>
                  </p>
                </div>
                {overrides.length > 0 && (
                  <button className="btn btn-sm btn-ghost" onClick={() => runSimulation(seed, [], true)}>
                    Clear Calls
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <button className="btn btn-sm btn-primary" disabled={loading} onClick={() => issueStrategyCall('PUSH')}>
                  <Zap size={12} /> Push (+pace / +deg)
                </button>
                <button className="btn btn-sm btn-secondary" disabled={loading} onClick={() => issueStrategyCall('BALANCED')}>
                  Balanced
                </button>
                <button className="btn btn-sm btn-secondary" disabled={loading} onClick={() => issueStrategyCall('CONSERVE')}>
                  <Shield size={12} /> Conserve Tires
                </button>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
                  <select className="select-input" style={{ padding: '5px 8px', fontSize: 12 }} value={boxCompound} onChange={(e) => setBoxCompound(e.target.value)}>
                    <option value="SOFT">Soft</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HARD">Hard</option>
                    <option value="INTERMEDIATE">Inter</option>
                    <option value="WET">Wet</option>
                  </select>
                  <button className="btn btn-sm btn-secondary" disabled={loading} onClick={() => issueStrategyCall('BOX', boxCompound)}>
                    Box L{Math.min(totalLaps, currentLap + 1)}
                  </button>
                </div>
              </div>

              <div className="event-feed">
                {visibleEvents.map((ev, idx) => (
                  <div
                    key={`ev-${idx}`}
                    className="event-item"
                    style={ev.type === 'STRATEGY' ? { borderColor: 'rgba(0,210,190,0.32)', background: 'var(--teal-soft)' } : undefined}
                  >
                    <span
                      className={`mono badge ${
                        ev.type === 'SC' ? 'badge-amber' : ev.type === 'DNF' ? 'badge-red' : ev.type === 'STRATEGY' ? 'badge-teal' : 'badge-neutral'
                      }`}
                      style={{ fontSize: 9.5 }}
                    >
                      L{ev.lap}
                    </span>
                    <span style={{ color: ev.type === 'STRATEGY' ? '#dcfffb' : 'var(--text-secondary)' }}>{ev.message}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Gap-to-Leader Evolution Chart */}
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Gap-to-Leader Race Trace (s)</h2>
                  <p className="panel-desc">Evolution of gaps across top 6 starters (pit stops &amp; SC visible).</p>
                </div>
              </div>
              <div style={{ width: '100%', height: 245 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={replay.gap_trace || []} margin={{ top: 6, right: 12, left: -12, bottom: 2 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="lap" tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} unit="s" />
                    <Tooltip content={<CustomTooltip valueFormatter={(v) => `+${Number(v).toFixed(1)}s`} />} />
                    <Legend wrapperStyle={{ fontSize: 11, fontFamily: 'JetBrains Mono' }} />
                    {(replay.top6_drivers || []).map((drv, idx) => (
                      <Line
                        key={drv.driver_code}
                        type="monotone"
                        dataKey={drv.driver_code}
                        stroke={drv.team_color}
                        strokeWidth={idx === 0 ? 2.2 : 1.7}
                        strokeDasharray={idx % 2 === 1 && idx >= 2 ? '4 3' : undefined}
                        dot={false}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Monte Carlo Histogram & Full Outcome Table */}
          <div className="grid-asym">
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Monte Carlo Outcome Table</h2>
                  <p className="panel-desc">Across {simData.iterations.toLocaleString()} simulated races.</p>
                </div>
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() =>
                    exportToCsv(`simulation_${circuitId}_${weather}.csv`, simData.results, [
                      { key: 'driver_name', label: 'Driver' },
                      { key: 'team_name', label: 'Team' },
                      { key: 'grid', label: 'Grid' },
                      { key: 'mc_win_pct', label: 'Win %' },
                      { key: 'mc_podium_pct', label: 'Podium %' },
                      { key: 'mc_points_pct', label: 'Points %' },
                      { key: 'mc_dnf_pct', label: 'DNF %' },
                      { key: 'mc_avg_finish', label: 'Avg Finish' },
                      { key: 'mc_expected_points', label: 'Expected Points' },
                    ])
                  }
                >
                  <Download size={13} /> Export CSV
                </button>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Rank</th>
                      <th>Driver</th>
                      <th className="num-col">Grid</th>
                      <th className="num-col">Win %</th>
                      <th className="num-col">Pod %</th>
                      <th className="num-col">DNF %</th>
                      <th className="num-col">Avg Fin</th>
                      <th className="num-col">Exp Pts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {simData.results.slice(0, 12).map((r, idx) => (
                      <tr
                        key={r.driver_id}
                        className={focusDriverId === r.driver_id ? 'selected-row' : ''}
                        style={{ cursor: 'pointer' }}
                        onClick={() => setFocusDriverId(r.driver_id)}
                      >
                        <td className="mono" style={{ fontWeight: 700 }}>P{idx + 1}</td>
                        <td>
                          <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                            <span className="team-stripe" style={{ background: r.team_color, height: 14 }} />
                            <strong>{r.driver_name}</strong>
                          </span>
                        </td>
                        <td className="num-col">P{r.grid}</td>
                        <td className="num-col" style={{ fontWeight: 700 }}>{r.mc_win_pct.toFixed(1)}%</td>
                        <td className="num-col">{r.mc_podium_pct.toFixed(1)}%</td>
                        <td className="num-col" style={{ color: r.mc_dnf_pct > 15 ? '#ff6961' : 'var(--text-secondary)' }}>{r.mc_dnf_pct.toFixed(1)}%</td>
                        <td className="num-col">P{r.mc_avg_finish.toFixed(2)}</td>
                        <td className="num-col" style={{ color: 'var(--teal)', fontWeight: 600 }}>{r.mc_expected_points.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Finish Distribution — {focusedDriverMc?.driver_code}</h2>
                  <p className="panel-desc">Avg P{focusedDriverMc?.mc_avg_finish} · Range P{focusedDriverMc?.mc_best_finish}–P{focusedDriverMc?.mc_worst_finish}</p>
                </div>
              </div>
              <div style={{ width: '100%', height: 270 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={distChartData} margin={{ top: 6, right: 8, left: -14, bottom: 2 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="pos" tick={{ fill: '#9ca3b2', fontSize: 11, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} unit="%" />
                    <Tooltip content={<CustomTooltip valueFormatter={(v) => `${Number(v).toFixed(1)}%`} />} />
                    <Bar dataKey="pct" name="Probability" radius={[4, 4, 0, 0]} barSize={20}>
                      {distChartData.map((d) => (
                        <Cell key={d.pos} fill={focusedDriverMc?.team_color || '#e10600'} fillOpacity={0.9} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
          <div className="panel" style={{ padding: '14px 18px', fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            <strong style={{ color: 'var(--text-primary)' }}>Transparent Simulation Assumptions:</strong>{' '}
            Latent pace combines ML expected finish and grid slot weighted by circuit overtaking difficulty (<span className="mono">grid_weight = 0.55 − 0.32 × overtaking</span>).
            Lap dispersion scales with chaos (<span className="mono">{chaos.toFixed(1)}×</span>) and weather (<span className="mono">Dry 1.00× / Mixed 1.28× / Wet 1.48×</span>).
            Safety Car chance (<span className="mono">{Math.round(scRisk * 100)}%</span>) applies field bunching noise; DNF probabilities come from each driver&apos;s Bayesian-smoothed historical reliability (capped at 45%).
            Interactive pit-wall commands apply real compound deltas, degradation multipliers (<span className="mono">Push 1.42× / Conserve 0.70×</span>), and empirical pit-lane loss.
          </div>
        </>
      )}
    </div>
  )
}
