import { useEffect, useState } from 'react'
import { ArrowLeftRight, Award, Download, Trophy } from 'lucide-react'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { CustomTooltip } from '../components/CustomTooltip'
import { DriverAvatar } from '../components/DriverAvatar'
import { api } from '../services/api'
import { exportToCsv } from '../utils/exportCsv'

const SEASONS = [2026, 2025, 2024, 2023, 2022]

export function StandingsView({ drivers, circuits }) {
  const [tab, setTab] = useState('championship')
  const [season, setSeason] = useState(2026)
  const [standings, setStandings] = useState(null)
  const [loading, setLoading] = useState(false)

  // Head-to-Head state
  const [d1, setD1] = useState('antonelli')
  const [d2, setD2] = useState('max_verstappen')
  const [circuitId, setCircuitId] = useState('yas_marina')
  const [h2h, setH2h] = useState(null)
  const [loadingH2h, setLoadingH2h] = useState(false)

  useEffect(() => {
    let active = true
    api
      .standings(season)
      .then((res) => active && setStandings(res))
      .catch(console.error)
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [season])

  useEffect(() => {
    if (tab !== 'h2h' || !d1 || !d2) return
    let active = true
    api
      .compareDrivers({ driver1_id: d1, driver2_id: d2, circuit_id: circuitId })
      .then((res) => active && setH2h(res))
      .catch(console.error)
      .finally(() => active && setLoadingH2h(false))
    return () => {
      active = false
    }
  }, [tab, d1, d2, circuitId])

  const topDriverLines = (standings?.drivers || []).slice(0, 6)
  const leaderPts = standings?.drivers?.[0]?.points || 0

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="panel" style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div className="tab-bar">
            <button className={`tab-btn ${tab === 'championship' ? 'active' : ''}`} onClick={() => setTab('championship')}>
              <Trophy size={14} /> Championship Standings
            </button>
            <button className={`tab-btn ${tab === 'h2h' ? 'active' : ''}`} onClick={() => setTab('h2h')}>
              <ArrowLeftRight size={14} /> Head-to-Head Compare
            </button>
          </div>

          {tab === 'championship' ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {SEASONS.map((y) => (
                <button
                  key={y}
                  className={`btn btn-sm ${season === y ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => {
                    setLoading(true)
                    setSeason(y)
                  }}
                >
                  {y}
                </button>
              ))}
            </div>
          ) : (
            <div className="control-row">
              <div className="field" style={{ minWidth: 165 }}>
                <span className="field-label">Driver 1</span>
                <select className="select-input" value={d1} onChange={(e) => setD1(e.target.value)}>
                  {drivers.map((d) => <option key={d.driver_id} value={d.driver_id}>{d.driver_name}</option>)}
                </select>
              </div>
              <div className="field" style={{ minWidth: 165 }}>
                <span className="field-label">Driver 2</span>
                <select className="select-input" value={d2} onChange={(e) => setD2(e.target.value)}>
                  {drivers.map((d) => <option key={d.driver_id} value={d.driver_id}>{d.driver_name}</option>)}
                </select>
              </div>
              <div className="field" style={{ minWidth: 175 }}>
                <span className="field-label">Circuit</span>
                <select className="select-input" value={circuitId} onChange={(e) => setCircuitId(e.target.value)}>
                  {circuits.map((c) => <option key={c.circuit_id} value={c.circuit_id}>{c.name}</option>)}
                </select>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Championship Tab */}
      {tab === 'championship' && (
        loading && !standings ? (
          <div className="skeleton" style={{ height: 420 }} />
        ) : standings && (
          <>
            {/* Cumulative Points Chart */}
            {standings.driver_progression?.length > 0 && (
              <div className="panel">
                <div className="panel-header">
                  <div>
                    <h2 className="panel-title">{season} Title Race — Cumulative Points Progression</h2>
                    <p className="panel-desc">Real round-by-round Jolpica Ergast scoring across {standings.round} completed Grands Prix.</p>
                  </div>
                </div>
                <div style={{ width: '100%', height: 270 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={standings.driver_progression} margin={{ top: 8, right: 16, left: -8, bottom: 2 }}>
                      <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                      <XAxis dataKey="race" tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                      <Tooltip content={<CustomTooltip valueSuffix=" pts" />} />
                      <Legend wrapperStyle={{ fontSize: 11.5, fontFamily: 'JetBrains Mono' }} />
                      {topDriverLines.map((drv, idx) => (
                        <Line
                          key={drv.driver_code}
                          type="monotone"
                          dataKey={drv.driver_code}
                          stroke={drv.team_color}
                          strokeWidth={idx === 0 ? 2.6 : 1.9}
                          strokeDasharray={idx % 2 === 1 && idx >= 2 ? '5 3' : undefined}
                          dot={false}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            <div className="grid-asym">
              {/* Drivers Table */}
              <div className="panel">
                <div className="panel-header">
                  <div>
                    <h2 className="panel-title"><Trophy size={15} color="#f5a623" /> {season} Drivers&apos; Championship</h2>
                    <p className="panel-desc">Official standings after Round {standings.round}.</p>
                  </div>
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() =>
                      exportToCsv(`f1_driver_standings_${season}.csv`, standings.drivers, [
                        { key: 'position', label: 'Pos' },
                        { key: 'driver_name', label: 'Driver' },
                        { key: 'team_name', label: 'Team' },
                        { key: 'wins', label: 'Wins' },
                        { key: 'points', label: 'Points' },
                      ])
                    }
                  >
                    <Download size={13} /> CSV
                  </button>
                </div>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Pos</th>
                        <th>Driver</th>
                        <th>Team</th>
                        <th className="num-col">Wins</th>
                        <th className="num-col">Points</th>
                        <th className="num-col">Gap</th>
                      </tr>
                    </thead>
                    <tbody>
                      {standings.drivers.map((drv) => (
                        <tr key={drv.driver_id}>
                          <td className="mono" style={{ fontWeight: 700, color: drv.position === 1 ? '#f5a623' : 'var(--text-secondary)' }}>
                            {drv.position}
                          </td>
                          <td>
                            <div className="driver-cell">
                              <DriverAvatar
                                name={drv.driver_name}
                                code={drv.driver_code}
                                number={drv.driver_number}
                                portraitUrl={drv.portrait_url}
                                teamColor={drv.team_color}
                                size={26}
                              />
                              <span style={{ fontWeight: 600 }}>{drv.driver_name}</span>
                            </div>
                          </td>
                          <td style={{ color: 'var(--text-secondary)', fontSize: 12.5 }}>
                            <span className="team-stripe" style={{ background: drv.team_color, height: 13 }} />
                            {drv.team_name}
                          </td>
                          <td className="num-col">{drv.wins}</td>
                          <td className="num-col" style={{ fontWeight: 700 }}>{drv.points}</td>
                          <td className="num-col" style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                            {drv.position === 1 ? '—' : `-${(leaderPts - drv.points).toFixed(0)}`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Constructors Table */}
              <div className="panel">
                <div className="panel-header">
                  <div>
                    <h2 className="panel-title"><Award size={15} color="#00d2be" /> Constructors&apos; Championship</h2>
                    <p className="panel-desc">{season} team rankings.</p>
                  </div>
                </div>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Pos</th>
                        <th>Constructor</th>
                        <th className="num-col">Wins</th>
                        <th className="num-col">Points</th>
                      </tr>
                    </thead>
                    <tbody>
                      {standings.constructors.map((c) => (
                        <tr key={c.constructor_id}>
                          <td className="mono" style={{ fontWeight: 700 }}>{c.position}</td>
                          <td>
                            <span style={{ display: 'inline-flex', alignItems: 'center', fontWeight: 600 }}>
                              <span className="team-stripe" style={{ background: c.team_color, height: 15 }} />
                              {c.team_name}
                            </span>
                          </td>
                          <td className="num-col">{c.wins}</td>
                          <td className="num-col" style={{ fontWeight: 700 }}>{c.points}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        )
      )}

      {/* Head-to-Head Tab */}
      {tab === 'h2h' && (
        loadingH2h && !h2h ? (
          <div className="skeleton" style={{ height: 420 }} />
        ) : h2h && (
          <div className="grid-asym">
            {/* Radar Chart */}
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Driver Capability Radar — {h2h.circuit.name}</h2>
                  <p className="panel-desc">Computed strictly from 2022–2026 pace, qualifying, DNF reliability, racecraft &amp; circuit form.</p>
                </div>
              </div>
              <div style={{ width: '100%', height: 340 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={h2h.radar}>
                    <PolarGrid stroke="rgba(255,255,255,0.12)" />
                    <PolarAngleAxis dataKey="metric" tick={{ fill: '#cbd2e1', fontSize: 12, fontFamily: 'Inter' }} />
                    <PolarRadiusAxis domain={[20, 100]} tick={{ fill: '#687082', fontSize: 9 }} axisLine={false} />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 12, fontFamily: 'JetBrains Mono' }} />
                    <Radar
                      name={h2h.driver1.profile.driver_code}
                      dataKey={h2h.driver1.profile.driver_code}
                      stroke={h2h.driver1.profile.team_color}
                      fill={h2h.driver1.profile.team_color}
                      fillOpacity={0.28}
                      strokeWidth={2}
                    />
                    <Radar
                      name={h2h.driver2.profile.driver_code}
                      dataKey={h2h.driver2.profile.driver_code}
                      stroke={h2h.driver2.profile.team_color === h2h.driver1.profile.team_color ? '#FF8000' : h2h.driver2.profile.team_color}
                      fill={h2h.driver2.profile.team_color === h2h.driver1.profile.team_color ? '#FF8000' : h2h.driver2.profile.team_color}
                      fillOpacity={0.22}
                      strokeWidth={2}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Side-by-Side Comparison Card */}
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Tale of the Tape</h2>
                  <p className="panel-desc">Head-to-head stats &amp; ML prediction at typical qualifying grid.</p>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'center', marginBottom: 18 }}>
                {[h2h.driver1, h2h.driver2].map((item) => (
                  <div key={item.profile.driver_id} style={{ textAlign: 'center' }}>
                    <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
                      <DriverAvatar
                        name={item.profile.driver_name}
                        code={item.profile.driver_code}
                        number={item.profile.driver_number}
                        portraitUrl={item.profile.portrait_url}
                        teamColor={item.profile.team_color}
                        size={60}
                      />
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{item.profile.driver_code}</div>
                    <div style={{ fontSize: 11.5, color: item.profile.team_color }}>{item.profile.team_name}</div>
                  </div>
                ))}
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <tbody>
                    {[
                      ['Predicted Win %', `${h2h.driver1.prediction.win_probability.toFixed(1)}%`, `${h2h.driver2.prediction.win_probability.toFixed(1)}%`],
                      ['Podium Prob %', `${h2h.driver1.prediction.podium_probability.toFixed(1)}%`, `${h2h.driver2.prediction.podium_probability.toFixed(1)}%`],
                      ['Expected Finish', `P${h2h.driver1.prediction.expected_finish.toFixed(1)}`, `P${h2h.driver2.prediction.expected_finish.toFixed(1)}`],
                      ['2026 Points', h2h.driver1.profile.season_points, h2h.driver2.profile.season_points],
                      ['2026 Wins', h2h.driver1.profile.season_wins, h2h.driver2.profile.season_wins],
                      ['Career Wins (22-26)', h2h.driver1.profile.wins_total, h2h.driver2.profile.wins_total],
                      ['Last 5 Avg Fin', `P${h2h.driver1.profile.driver_finish_avg_last5.toFixed(1)}`, `P${h2h.driver2.profile.driver_finish_avg_last5.toFixed(1)}`],
                      ['Last 5 Avg Grid', `P${h2h.driver1.profile.driver_grid_avg_last5.toFixed(1)}`, `P${h2h.driver2.profile.driver_grid_avg_last5.toFixed(1)}`],
                      ['DNF Rate', `${(h2h.driver1.profile.driver_dnf_rate_prior * 100).toFixed(1)}%`, `${(h2h.driver2.profile.driver_dnf_rate_prior * 100).toFixed(1)}%`],
                    ].map(([label, v1, v2]) => (
                      <tr key={label}>
                        <td className="num-col" style={{ fontWeight: 700, textAlign: 'left' }}>{v1}</td>
                        <td style={{ textAlign: 'center', fontSize: 11.5, color: 'var(--text-muted)' }}>{label}</td>
                        <td className="num-col" style={{ fontWeight: 700 }}>{v2}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      )}
    </div>
  )
}
