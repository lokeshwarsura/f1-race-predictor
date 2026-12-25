import { useEffect, useState } from 'react'
import {
  Activity,
  Cpu,
  Download,
  Loader2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { CircularGauge } from '../components/CircularGauge'
import { CustomTooltip } from '../components/CustomTooltip'
import { DriverAvatar } from '../components/DriverAvatar'
import { SegmentedBar } from '../components/SegmentedBar'
import { TrackMapSvg } from '../components/TrackMapSvg'
import { api } from '../services/api'
import { exportToCsv } from '../utils/exportCsv'

function formatLapTime(seconds) {
  if (!seconds) return '—'
  const m = Math.floor(seconds / 60)
  const s = (seconds % 60).toFixed(3).padStart(6, '0')
  return `${m}:${s}`
}

function heatColor(temp, warm = 100, hot = 112) {
  if (temp >= hot) return '#e10600'
  if (temp >= warm) return '#f5a623'
  return '#00e676'
}

export function TelemetryView({ drivers, circuits }) {
  const [circuitId, setCircuitId] = useState('yas_marina')
  const [driver1, setDriver1] = useState('antonelli')
  const [driver2, setDriver2] = useState('max_verstappen')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  // Live Pit Wall HUD playback along the 120 distance-aligned telemetry samples
  const [sampleIdx, setSampleIdx] = useState(18)
  const [playing, setPlaying] = useState(true)

  const effectiveD1 = drivers.some((d) => d.driver_id === driver1) ? driver1 : (drivers[0]?.driver_id || driver1)
  const effectiveD2 = drivers.some((d) => d.driver_id === driver2) ? driver2 : (drivers[1]?.driver_id || driver2)

  const loadTelemetry = async (fetchLive = false) => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.telemetryLap({
        season: 2026,
        circuit_id: circuitId,
        driver1: effectiveD1,
        driver2: effectiveD2,
        fetch_live: fetchLive,
      })
      setData(res)
      setSampleIdx(18)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!drivers.length) return
    let active = true
    api
      .telemetryLap({
        season: 2026,
        circuit_id: circuitId,
        driver1: effectiveD1,
        driver2: effectiveD2,
        fetch_live: false,
      })
      .then((res) => {
        if (!active) return
        setData(res)
        setSampleIdx(18)
        setError(null)
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [circuitId, effectiveD1, effectiveD2, drivers.length])

  // Smooth cockpit animation advancing through real telemetry samples
  useEffect(() => {
    if (!playing || !data?.samples?.length) return
    const total = data.samples.length
    const timer = setInterval(() => {
      setSampleIdx((prev) => (prev + 1) % total)
    }, 220)
    return () => clearInterval(timer)
  }, [playing, data])

  const c1 = data?.driver1?.driver_code || 'D1'
  const c2 = data?.driver2?.driver_code || 'D2'
  const col1 = data?.driver1?.team_color || '#00D2BE'
  const col2 = data?.driver2?.team_color === col1 ? '#FF8000' : (data?.driver2?.team_color || '#E8002D')
  const drv1Full = drivers.find((d) => d.driver_id === effectiveD1)
  const sum1 = data?.summary?.[c1]
  const sum2 = data?.summary?.[c2]
  const isOfficial = data?.source === 'openf1_cached' || data?.source === 'openf1_live'
  const samples = data?.samples || []
  const safeIdx = samples.length ? sampleIdx % samples.length : 0
  const curSample = samples[safeIdx] || {}

  // Current telemetry sample (REAL OpenF1 channels when official)
  const curSpeed = Number(curSample[`${c1}_speed`] || 0)
  const curThrottle = Number(curSample[`${c1}_throttle`] || 0)
  const curBrake = Number(curSample[`${c1}_brake`] || 0)
  const curGear = Number(curSample[`${c1}_gear`] || 1)
  const curRpm = Number(curSample[`${c1}_rpm`] || Math.round(7800 + (curSpeed / 350) * 4800))
  const curDelta = Number(curSample.delta_s || 0)
  const progressFrac = samples.length ? safeIdx / Math.max(samples.length - 1, 1) : 0

  // Windowed waveform slice (last 34 samples) for crisp broadcast oscilloscope look
  const winStart = Math.max(0, safeIdx - 32)
  const sparkSlice = samples.slice(winStart, safeIdx + 1).map((s) => ({
    dist: `${(s.distance_m / 1000).toFixed(2)}k`,
    speed: s[`${c1}_speed`],
    throttle: s[`${c1}_throttle`],
    brake: s[`${c1}_brake`],
    delta: s.delta_s,
  }))

  // Clearly labeled thermal/chassis estimates driven by live speed & braking load
  const speedRatio = curSpeed / 340
  const brakeLoad = curBrake / 100
  const trackBase = data?.weather?.track_temp_c ?? 28
  const flTireTemp = Math.round(86 + speedRatio * 18 + brakeLoad * 6 + (trackBase - 25) * 0.4)
  const frTireTemp = Math.round(87 + speedRatio * 19 + brakeLoad * 5 + (trackBase - 25) * 0.4)
  const rlTireTemp = Math.round(92 + speedRatio * 20 + (curThrottle / 100) * 6 + (trackBase - 25) * 0.4)
  const rrTireTemp = Math.round(94 + speedRatio * 21 + (curThrottle / 100) * 5 + (trackBase - 25) * 0.4)
  const flBrakeTemp = Math.round(360 + brakeLoad * 420 + speedRatio * 90)
  const frBrakeTemp = Math.round(350 + brakeLoad * 400 + speedRatio * 95)
  const rlBrakeTemp = Math.round(390 + brakeLoad * 380 + speedRatio * 110)
  const rrBrakeTemp = Math.round(385 + brakeLoad * 370 + speedRatio * 110)
  const estEngineTemp = Math.round(94 + (curRpm / 13500) * 24)
  const estFuelPct = Math.round(Math.max(8, 100 - progressFrac * 18))

  const carsOnTrack = data
    ? [
        {
          driver_id: data.driver1.driver_id,
          driver_code: c1,
          team_color: col1,
          position: 1,
          status: 'RUNNING',
          track_progress: progressFrac,
        },
        {
          driver_id: data.driver2.driver_id,
          driver_code: c2,
          team_color: col2,
          position: 2,
          status: 'RUNNING',
          track_progress: (progressFrac - 0.04 + 1) % 1,
        },
      ]
    : []

  const dominanceColors = { [c1]: col1, [c2]: col2 }
  const maxSpeedLap = sum1?.top_speed_kmh || 335
  const minSpeedLap = samples.length ? Math.min(...samples.map((s) => Number(s[`${c1}_speed`] || 0))) : 0

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Control Strip */}
      <div className="panel" style={{ padding: '14px 18px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
          <div className="control-row">
            <div className="field" style={{ minWidth: 205 }}>
              <span className="field-label">Circuit</span>
              <select className="select-input" value={circuitId} onChange={(e) => setCircuitId(e.target.value)}>
                {circuits.map((c) => <option key={c.circuit_id} value={c.circuit_id}>{c.name}</option>)}
              </select>
            </div>
            <div className="field" style={{ minWidth: 180 }}>
              <span className="field-label">Focus Driver</span>
              <select className="select-input" value={effectiveD1} onChange={(e) => setDriver1(e.target.value)}>
                {drivers.map((d) => <option key={d.driver_id} value={d.driver_id}>{d.driver_code} — {d.driver_name}</option>)}
              </select>
            </div>
            <div className="field" style={{ minWidth: 180 }}>
              <span className="field-label">Compare Driver</span>
              <select className="select-input" value={effectiveD2} onChange={(e) => setDriver2(e.target.value)}>
                {drivers.map((d) => <option key={d.driver_id} value={d.driver_id}>{d.driver_code} — {d.driver_name}</option>)}
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {data && (
              <span className={`badge ${isOfficial ? 'badge-green' : 'badge-purple'}`}>
                {isOfficial ? <Radio size={11} /> : <Cpu size={11} />}
                {isOfficial ? (data.source === 'openf1_cached' ? 'OpenF1 Official (Cached)' : 'OpenF1 Official (Live)') : 'Calibrated Fallback'}
              </span>
            )}
            <button className="btn btn-sm btn-secondary" disabled={loading} onClick={() => loadTelemetry(true)}>
              {loading ? <Loader2 size={13} className="spinner" /> : <RefreshCw size={13} />}
              Fetch Live OpenF1
            </button>
            {samples.length > 0 && (
              <button className="btn btn-sm btn-ghost" onClick={() => exportToCsv(`telemetry_${circuitId}_${c1}_vs_${c2}.csv`, samples)}>
                <Download size={13} /> CSV
              </button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="alert-banner">
          <span>{error}</span>
          <button className="btn btn-sm btn-secondary" onClick={() => loadTelemetry(false)}>Retry</button>
        </div>
      )}

      {!data && loading ? (
        <div className="skeleton" style={{ height: 540 }} />
      ) : data && (
        <>
          {/* ===== HERO PIT WALL CAR TELEMETRY COCKPIT ===== */}
          <section className="hud-shell" style={{ '--hud-accent': col1 }}>
            <div className="hud-topbar">
              <div className="hud-brand-row">
                <div>
                  <div className="mono" style={{ fontSize: 10.5, letterSpacing: '0.18em', color: col1, textTransform: 'uppercase' }}>
                    {data.driver1.team_name} · {data.circuit?.name}
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {isOfficial ? '2026 Qualifying Fastest Lap Telemetry (OpenF1)' : 'Calibrated Physics Lap Telemetry'}
                    {' · '}
                    <span style={{ color: 'var(--amber)' }}>Chassis thermals &amp; fuel: estimated</span>
                  </div>
                </div>
              </div>

              <div className="hud-driver-banner">
                <span className="hud-driver-name">{data.driver1.driver_name}</span>
                <span className="hud-driver-num-box">{data.driver1.driver_number || c1}</span>
                <DriverAvatar
                  name={data.driver1.driver_name}
                  code={c1}
                  number={data.driver1.driver_number}
                  portraitUrl={drv1Full?.portrait_url}
                  teamColor={col1}
                  size={44}
                />
              </div>
            </div>

            <div className="hud-grid">
              {/* LEFT COLUMN: Race Status + Onboard + Weather */}
              <div className="hud-col">
                <div className="hud-panel">
                  <div className="hud-label">
                    <span>Race Status</span>
                    <span className="mono" style={{ color: 'var(--text-secondary)', fontSize: 10 }}>
                      {data.circuit?.country?.toUpperCase()}
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: 12, alignItems: 'center' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div className="hud-pos-badge">P{drv1Full?.season_rank || 1}</div>
                        <div>
                          <div className="field-label" style={{ fontSize: 9.5 }}>Lap</div>
                          <div className="mono" style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.1 }}>
                            {sum1?.lap_number || 1}<span style={{ color: 'var(--text-muted)', fontSize: 13 }}>/{data.circuit?.laps}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                    <TrackMapSvg
                      svgPath={data.circuit?.svg_path}
                      viewbox={data.circuit?.viewbox}
                      startPoint={data.circuit?.start_point}
                      cars={carsOnTrack}
                      highlightedDriverId={data.driver1.driver_id}
                      circuitName={data.circuit?.name}
                      height={118}
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                    <div>
                      <div className="hud-weather-k">Top Speed</div>
                      <div className="mono" style={{ fontSize: 13, fontWeight: 700 }}>{sum1?.top_speed_kmh} km/h</div>
                    </div>
                    <div>
                      <div className="hud-weather-k">Lap Delta</div>
                      <div className="mono" style={{ fontSize: 13, fontWeight: 700, color: curDelta <= 0 ? 'var(--green)' : '#ff6961' }}>
                        {curDelta > 0 ? '+' : ''}{curDelta.toFixed(3)}s
                      </div>
                    </div>
                    <div>
                      <div className="hud-weather-k">Best Lap</div>
                      <div className="mono" style={{ fontSize: 13, fontWeight: 700 }}>{formatLapTime(sum1?.lap_time_s)}</div>
                    </div>
                  </div>
                </div>

                {/* Onboard Camera Frame */}
                <div className="hud-panel" style={{ padding: 10 }}>
                  <div className="hud-onboard-wrap">
                    <img src="/images/f1_onboard_cockpit.jpg" alt="Onboard cockpit perspective" />
                    <div className="hud-onboard-overlay">
                      <span style={{ color: col1, fontWeight: 700 }}>T-CAM VIEW · {c1}</span>
                      <span>GEAR <strong>G{curGear}</strong> · {Math.round(curSpeed)} KM/H</span>
                    </div>
                  </div>
                </div>

                {/* Weather Strip */}
                <div className="hud-panel">
                  <div className="hud-label">
                    <span>Weather</span>
                    <span className="mono" style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>
                      {data.weather ? 'OPENF1 RECORDED' : 'NO SENSOR CACHE'}
                    </span>
                  </div>
                  <div className="hud-weather-grid">
                    <div className="hud-weather-item">
                      <span className="hud-weather-k">Air Temp</span>
                      <span className="hud-weather-v">{data.weather?.air_temp_c ?? '—'}°C</span>
                    </div>
                    <div className="hud-weather-item">
                      <span className="hud-weather-k">Track</span>
                      <span className="hud-weather-v">{data.weather?.track_temp_c ?? '—'}°C</span>
                    </div>
                    <div className="hud-weather-item">
                      <span className="hud-weather-k">Humidity</span>
                      <span className="hud-weather-v">{data.weather?.humidity_pct ?? '—'}%</span>
                    </div>
                    <div className="hud-weather-item">
                      <span className="hud-weather-k">Pressure</span>
                      <span className="hud-weather-v">{data.weather?.pressure_hpa ? `${Math.round(data.weather.pressure_hpa)}mb` : '—'}</span>
                    </div>
                    <div className="hud-weather-item">
                      <span className="hud-weather-k">Wind</span>
                      <span className="hud-weather-v">{data.weather?.wind_speed_ms ?? '—'}m/s</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* CENTER COLUMN: Top-Down Car Chassis + Thermal Callouts + RPM/Engine/Fuel */}
              <div className="hud-col">
                <div className="hud-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div className="hud-label">
                    <span>Chassis Thermal Map</span>
                    <span className="badge badge-amber" style={{ fontSize: 8.5, padding: '1px 6px' }}>Estimate</span>
                  </div>

                  <div className="hud-chassis-stage">
                    <div className="hud-corner-col">
                      <div className="hud-corner-box">
                        <span className="hud-corner-title">FL TIRE</span>
                        <span className="hud-corner-sub">
                          <span className="hud-heat-swatch" style={{ background: heatColor(flTireTemp) }} /> Temp
                          <span className="hud-heat-swatch" style={{ background: '#00e676', marginLeft: 4 }} /> Bar
                        </span>
                        <span className="hud-corner-metrics">{flTireTemp}°c <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>1.6</span></span>
                        <span className="hud-corner-title" style={{ marginTop: 4 }}>FL BRAKES</span>
                        <span className="hud-corner-metrics" style={{ color: heatColor(flBrakeTemp, 520, 680) }}>{flBrakeTemp}°c</span>
                      </div>

                      <div className="hud-corner-box">
                        <span className="hud-corner-title">RL TIRE</span>
                        <span className="hud-corner-sub">
                          <span className="hud-heat-swatch" style={{ background: heatColor(rlTireTemp) }} /> Temp
                          <span className="hud-heat-swatch" style={{ background: '#f5a623', marginLeft: 4 }} /> Bar
                        </span>
                        <span className="hud-corner-metrics">{rlTireTemp}°c <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>1.4</span></span>
                        <span className="hud-corner-title" style={{ marginTop: 4 }}>RL BRAKES</span>
                        <span className="hud-corner-metrics" style={{ color: heatColor(rlBrakeTemp, 520, 680) }}>{rlBrakeTemp}°c</span>
                      </div>
                    </div>

                    <div className="hud-car-img-wrap">
                      <img src="/images/f1_car_topdown.jpg" alt="Top-down Formula 1 car telemetry diagram" className="hud-car-img" />
                    </div>

                    <div className="hud-corner-col">
                      <div className="hud-corner-box right">
                        <span className="hud-corner-title">FR TIRE</span>
                        <span className="hud-corner-sub">
                          Temp <span className="hud-heat-swatch" style={{ background: heatColor(frTireTemp) }} />
                          Bar <span className="hud-heat-swatch" style={{ background: '#00e676', marginLeft: 2 }} />
                        </span>
                        <span className="hud-corner-metrics">{frTireTemp}°c <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>1.6</span></span>
                        <span className="hud-corner-title" style={{ marginTop: 4 }}>FR BRAKES</span>
                        <span className="hud-corner-metrics" style={{ color: heatColor(frBrakeTemp, 520, 680) }}>{frBrakeTemp}°c</span>
                      </div>

                      <div className="hud-corner-box right">
                        <span className="hud-corner-title">RR TIRE</span>
                        <span className="hud-corner-sub">
                          Temp <span className="hud-heat-swatch" style={{ background: heatColor(rrTireTemp) }} />
                          Bar <span className="hud-heat-swatch" style={{ background: '#f5a623', marginLeft: 2 }} />
                        </span>
                        <span className="hud-corner-metrics">{rrTireTemp}°c <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>1.4</span></span>
                        <span className="hud-corner-title" style={{ marginTop: 4 }}>RR BRAKES</span>
                        <span className="hud-corner-metrics" style={{ color: heatColor(rrBrakeTemp, 520, 680) }}>{rrBrakeTemp}°c</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* RPM Bar */}
                <div className="hud-panel">
                  <SegmentedBar
                    label="RPM"
                    value={curRpm}
                    max={14000}
                    color="linear-gradient(90deg, #00d2be 0%, #f5a623 58%, #e10600 92%)"
                    showRedline={true}
                    ticks={['0', '2,000', '4,000', '6,000', '8,000', '10,000', '12,000']}
                    valueText={`${curRpm.toLocaleString()} RPM · G${curGear}`}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div className="hud-panel">
                    <SegmentedBar
                      label="Engine Temp (°C) · Est."
                      value={estEngineTemp}
                      max={140}
                      color="linear-gradient(90deg, #f5a623, #e10600)"
                      ticks={['0', '40', '80', '120', '140']}
                      valueText={`${estEngineTemp}°C`}
                    />
                  </div>
                  <div className="hud-panel">
                    <SegmentedBar
                      label="Fuel (%) · Est."
                      value={estFuelPct}
                      max={100}
                      color="linear-gradient(90deg, #006f62, #00d2be)"
                      ticks={['0', '50', '100']}
                      valueText={`${estFuelPct}%`}
                    />
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: 3 Ring-Gauge Live Sparkline Cards */}
              <div className="hud-col">
                <div className="hud-panel" style={{ flex: 1 }}>
                  <div className="hud-label">
                    <span>Speed Trace</span>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>0–355 KM/H</span>
                  </div>
                  <div className="hud-metric-card-body">
                    <div style={{ width: '100%', height: 118 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={sparkSlice} margin={{ top: 6, right: 4, left: -24, bottom: 0 }}>
                          <defs>
                            <linearGradient id="hudSpdFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor={col1} stopOpacity={0.35} />
                              <stop offset="100%" stopColor={col1} stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                          <XAxis dataKey="dist" hide />
                          <YAxis domain={[40, 360]} tick={{ fill: '#5a7076', fontSize: 9, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                          <Area type="monotone" dataKey="speed" stroke={col1} strokeWidth={2} fill="url(#hudSpdFill)" isAnimationActive={false} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="hud-ring-side">
                      <CircularGauge value={curSpeed} max={355} unit="KM/H" color={col1} />
                      <div className="hud-ring-stats">
                        <span>Peak: <strong>{maxSpeedLap}</strong></span>
                        <span>Min: <strong>{Math.round(minSpeedLap)}</strong></span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="hud-panel" style={{ flex: 1 }}>
                  <div className="hud-label">
                    <span>Throttle Input</span>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>0–100%</span>
                  </div>
                  <div className="hud-metric-card-body">
                    <div style={{ width: '100%', height: 118 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={sparkSlice} margin={{ top: 6, right: 4, left: -24, bottom: 0 }}>
                          <defs>
                            <linearGradient id="hudThrFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#2d9cff" stopOpacity={0.35} />
                              <stop offset="100%" stopColor="#2d9cff" stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                          <XAxis dataKey="dist" hide />
                          <YAxis domain={[0, 100]} tick={{ fill: '#5a7076', fontSize: 9, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                          <Area type="monotone" dataKey="throttle" stroke="#2d9cff" strokeWidth={2} fill="url(#hudThrFill)" isAnimationActive={false} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="hud-ring-side">
                      <CircularGauge value={curThrottle} max={100} unit="THR %" color="#2d9cff" />
                      <div className="hud-ring-stats">
                        <span>Full: <strong>{sum1?.full_throttle_pct}%</strong></span>
                        <span>Avg: <strong>{sum1?.avg_speed_kmh}</strong></span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="hud-panel" style={{ flex: 1 }}>
                  <div className="hud-label">
                    <span>Brake Pressure</span>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>0–100%</span>
                  </div>
                  <div className="hud-metric-card-body">
                    <div style={{ width: '100%', height: 118 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={sparkSlice} margin={{ top: 6, right: 4, left: -24, bottom: 0 }}>
                          <defs>
                            <linearGradient id="hudBrkFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#f5a623" stopOpacity={0.36} />
                              <stop offset="100%" stopColor="#00e676" stopOpacity={0.04} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                          <XAxis dataKey="dist" hide />
                          <YAxis domain={[0, 100]} tick={{ fill: '#5a7076', fontSize: 9, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                          <Area type="monotone" dataKey="brake" stroke="#f5a623" strokeWidth={2} fill="url(#hudBrkFill)" dot={{ r: 2, fill: '#f5a623' }} isAnimationActive={false} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="hud-ring-side">
                      <CircularGauge value={curBrake} max={100} unit="BRK %" color="#f5a623" />
                      <div className="hud-ring-stats">
                        <span>vs {c2}: <strong>{curDelta > 0 ? '+' : ''}{curDelta.toFixed(2)}s</strong></span>
                        <span>Dist: <strong>{((curSample.distance_m || 0) / 1000).toFixed(2)}k</strong></span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Synchronized Lap Scrubber */}
            <div className="hud-playback-bar">
              <button className="btn btn-sm btn-primary" onClick={() => setPlaying((p) => !p)}>
                {playing ? <Pause size={13} /> : <Play size={13} />}
                {playing ? 'Pause' : 'Play Lap'}
              </button>
              <button className="btn btn-sm btn-ghost" onClick={() => { setPlaying(false); setSampleIdx(0) }} title="Reset to Start/Finish">
                <RotateCcw size={13} />
              </button>
              <input
                className="range-input"
                style={{ flex: 1, minWidth: 160 }}
                type="range"
                min={0}
                max={Math.max(0, samples.length - 1)}
                value={safeIdx}
                onChange={(e) => {
                  setPlaying(false)
                  setSampleIdx(Number(e.target.value))
                }}
              />
              <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                {((curSample.distance_m || 0) / 1000).toFixed(2)} / {data.circuit?.length_km} km
              </span>
            </div>
          </section>

          {/* ===== DUAL-DRIVER ENGINEERING COMPARISON BELOW HUD ===== */}
          <div className="grid-asym">
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Mini-Sector Track Dominance — {c1} vs {c2}</h2>
                  <p className="panel-desc">12 real GPS track segments colored by faster average speed.</p>
                </div>
                <div style={{ display: 'flex', gap: 12, fontSize: 11.5 }} className="mono">
                  <span style={{ color: col1 }}>■ {c1}</span>
                  <span style={{ color: col2 }}>■ {c2}</span>
                </div>
              </div>
              <TrackMapSvg
                svgPath={data.circuit?.svg_path}
                viewbox={data.circuit?.viewbox}
                miniSectors={data.circuit?.mini_sectors || []}
                startPoint={data.circuit?.start_point}
                dominance={data.dominance || []}
                dominanceColors={dominanceColors}
                circuitName={data.circuit?.name}
                height={230}
              />
            </div>

            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Sector Split Comparison</h2>
                  <p className="panel-desc">Lap totals: {c1} {formatLapTime(sum1?.lap_time_s)} vs {c2} {formatLapTime(sum2?.lap_time_s)}</p>
                </div>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Sector</th>
                      <th className="num-col">{c1}</th>
                      <th className="num-col">{c2}</th>
                      <th className="num-col">Delta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.sectors.map((sec) => {
                      const d1Faster = sec[c1] <= sec[c2]
                      return (
                        <tr key={sec.sector}>
                          <td style={{ fontWeight: 600 }}>{sec.sector}</td>
                          <td className="num-col" style={{ color: d1Faster ? '#cf99ff' : 'var(--text-secondary)', fontWeight: d1Faster ? 700 : 400 }}>{sec[c1].toFixed(3)}s</td>
                          <td className="num-col" style={{ color: !d1Faster ? '#cf99ff' : 'var(--text-secondary)', fontWeight: !d1Faster ? 700 : 400 }}>{sec[c2].toFixed(3)}s</td>
                          <td className="num-col" style={{ color: sec.delta_s <= 0 ? 'var(--green)' : '#ff6961', fontWeight: 600 }}>
                            {sec.delta_s > 0 ? `+${sec.delta_s.toFixed(3)}` : sec.delta_s.toFixed(3)}s
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="grid-2">
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title"><Activity size={16} color={col1} /> Full-Lap Speed Comparison</h2>
                  <p className="panel-desc">Distance-aligned traces for {c1} vs {c2}.</p>
                </div>
              </div>
              <div style={{ width: '100%', height: 235 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={samples} margin={{ top: 6, right: 14, left: -12, bottom: 2 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="distance_m" tick={{ fill: '#687082', fontSize: 10, fontFamily: 'JetBrains Mono' }} tickFormatter={(v) => `${(v / 1000).toFixed(1)}k`} axisLine={false} tickLine={false} />
                    <YAxis domain={['auto', 'auto']} tick={{ fill: '#687082', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} unit=" km/h" width={66} />
                    <Tooltip content={<CustomTooltip valueFormatter={(v) => `${v} km/h`} />} />
                    <Line type="monotone" dataKey={`${c1}_speed`} name={`${c1} Speed`} stroke={col1} strokeWidth={2.2} dot={false} />
                    <Line type="monotone" dataKey={`${c2}_speed`} name={`${c2} Speed`} stroke={col2} strokeWidth={2} dot={false} strokeDasharray="5 3" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Cumulative Time Delta ({c1} vs {c2})</h2>
                  <p className="panel-desc">Negative = {c1} ahead · Positive = {c2} ahead.</p>
                </div>
              </div>
              <div style={{ width: '100%', height: 235 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={samples} margin={{ top: 6, right: 14, left: -12, bottom: 2 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="distance_m" tick={{ fill: '#687082', fontSize: 10, fontFamily: 'JetBrains Mono' }} tickFormatter={(v) => `${(v / 1000).toFixed(1)}k`} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#687082', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} unit="s" />
                    <ReferenceLine y={0} stroke="rgba(255,255,255,0.28)" strokeDasharray="3 3" />
                    <Tooltip content={<CustomTooltip valueFormatter={(v) => `${Number(v) > 0 ? '+' : ''}${Number(v).toFixed(3)}s`} />} />
                    <Line type="monotone" dataKey="delta_s" name="Delta" stroke="#b15cff" strokeWidth={2.2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
