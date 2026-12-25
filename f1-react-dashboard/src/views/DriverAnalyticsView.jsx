import { useEffect, useState } from 'react'
import { Award, Download, Gauge, TrendingUp, UserCheck } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { CustomTooltip } from '../components/CustomTooltip'
import { DriverAvatar } from '../components/DriverAvatar'
import { StatCard } from '../components/StatCard'
import { api } from '../services/api'
import { exportToCsv } from '../utils/exportCsv'

const SEASONS = [2026, 2025, 2024, 2023, 2022]

export function DriverAnalyticsView() {
  const [season, setSeason] = useState(2026)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState(null)
  const [compareId, setCompareId] = useState(null)

  useEffect(() => {
    let active = true
    api
      .driverAnalytics(season)
      .then((res) => active && setData(res))
      .catch(console.error)
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [season])

  const drivers = data?.drivers || []
  const primary = drivers.find((d) => d.driver_id === selectedId) || drivers[0]
  const secondary = drivers.find((d) => d.driver_id === compareId) || drivers[1]

  const comparisonData = primary && secondary
    ? [
        { metric: 'Points', [primary.driver_code]: primary.points, [secondary.driver_code]: secondary.points },
        { metric: 'Race Pace', [primary.driver_code]: primary.race_pace_score, [secondary.driver_code]: secondary.race_pace_score },
        { metric: 'Consistency', [primary.driver_code]: primary.consistency_score, [secondary.driver_code]: secondary.consistency_score },
        { metric: 'Finish Rate', [primary.driver_code]: primary.finish_rate_pct, [secondary.driver_code]: secondary.finish_rate_pct },
      ]
    : []

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="panel" style={{ padding: '15px 20px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {SEASONS.map((y) => (
              <button
                key={y}
                className={`btn btn-sm ${season === y ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => {
                  setLoading(true)
                  setSelectedId(null)
                  setCompareId(null)
                  setSeason(y)
                }}
              >
                {y}
              </button>
            ))}
          </div>
          {drivers.length > 0 && (
            <div className="control-row">
              <div className="field" style={{ minWidth: 180 }}>
                <span className="field-label">Profile Driver</span>
                <select className="select-input" value={primary?.driver_id || ''} onChange={(e) => setSelectedId(e.target.value)}>
                  {drivers.map((d) => <option key={d.driver_id} value={d.driver_id}>{d.driver_name} ({d.team_name})</option>)}
                </select>
              </div>
              <div className="field" style={{ minWidth: 180 }}>
                <span className="field-label">Compare Against</span>
                <select className="select-input" value={secondary?.driver_id || ''} onChange={(e) => setCompareId(e.target.value)}>
                  {drivers.map((d) => <option key={d.driver_id} value={d.driver_id}>{d.driver_name} ({d.team_name})</option>)}
                </select>
              </div>
              <button
                className="btn btn-sm btn-ghost"
                onClick={() =>
                  exportToCsv(`driver_analytics_${season}.csv`, drivers, [
                    { key: 'standing_rank', label: 'Rank' },
                    { key: 'driver_name', label: 'Driver' },
                    { key: 'team_name', label: `${season} Team` },
                    { key: 'points', label: 'Points' },
                    { key: 'wins', label: 'Wins' },
                    { key: 'podiums', label: 'Podiums' },
                    { key: 'poles', label: 'Poles' },
                    { key: 'avg_finish', label: 'Avg Finish' },
                    { key: 'avg_quali_pos', label: 'Avg Quali' },
                    { key: 'consistency_score', label: 'Consistency' },
                  ])
                }
              >
                <Download size={13} /> CSV
              </button>
            </div>
          )}
        </div>
      </div>

      {loading && !data ? (
        <div className="skeleton" style={{ height: 420 }} />
      ) : primary && (
        <>
          {/* Selected Driver Header */}
          <div className="panel" style={{ borderLeft: `4px solid ${primary.team_color}`, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <DriverAvatar
                name={primary.driver_name}
                code={primary.driver_code}
                number={primary.driver_number}
                portraitUrl={primary.portrait_url}
                teamColor={primary.team_color}
                size={68}
              />
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="badge badge-neutral">{season} Season · P{primary.standing_rank}</span>
                  <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>#{primary.driver_number} · {primary.nationality}</span>
                </div>
                <h2 style={{ fontSize: 23, marginTop: 4 }}>{primary.driver_name}</h2>
                <div style={{ fontSize: 13.5, color: primary.team_color, fontWeight: 600 }}>
                  {primary.teams_in_season.join(' / ')}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }}>
              {[
                ['Points', primary.points],
                ['Wins', primary.wins],
                ['Podiums', primary.podiums],
                ['Poles', primary.poles],
                ['Avg Quali Gap', primary.avg_quali_gap_s !== null ? `+${primary.avg_quali_gap_s.toFixed(3)}s` : '—'],
              ].map(([k, v]) => (
                <div key={k} style={{ textAlign: 'right' }}>
                  <div className="field-label">{k}</div>
                  <div className="mono" style={{ fontSize: 21, fontWeight: 700 }}>{v}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid-kpi">
            <StatCard label="Avg Finish" value={`P${primary.avg_finish.toFixed(2)}`} sub={`Avg Grid P${primary.avg_grid.toFixed(2)} (${primary.avg_positions_gained >= 0 ? '+' : ''}${primary.avg_positions_gained.toFixed(2)} gained)`} icon={Award} accent={primary.team_color} />
            <StatCard label="Race Pace Score" value={`${primary.race_pace_score}`} sub="Derived strictly from season avg finish" icon={Gauge} accent="#00d2be" />
            <StatCard label="Consistency Score" value={`${primary.consistency_score}`} sub={`Finish rate ${primary.finish_rate_pct}% (${primary.dnfs} DNF)`} icon={TrendingUp} accent="#00e676" />
            <StatCard label="Qualifying Avg" value={`P${primary.avg_quali_pos.toFixed(2)}`} sub={`${primary.poles} pole positions in ${primary.races} races`} icon={UserCheck} accent="#f5a623" />
          </div>

          <div className="grid-2">
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">{season} Race Finish &amp; Grid Trend — {primary.driver_code}</h2>
                  <p className="panel-desc">Lower is better (P1 at top). Real round-by-round results.</p>
                </div>
              </div>
              <div style={{ width: '100%', height: 250 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={primary.trend} margin={{ top: 8, right: 14, left: -16, bottom: 2 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="race" tick={{ fill: '#687082', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                    <YAxis reversed domain={[1, 22]} tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<CustomTooltip valueFormatter={(v) => `P${v}`} />} />
                    <Legend wrapperStyle={{ fontSize: 11.5 }} />
                    <Line type="monotone" dataKey="position" name="Finish Pos" stroke={primary.team_color} strokeWidth={2.4} dot={{ r: 2.8 }} />
                    <Line type="monotone" dataKey="grid" name="Grid Pos" stroke="#687082" strokeWidth={1.6} strokeDasharray="4 3" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Driver Comparison: {primary.driver_code} vs {secondary?.driver_code}</h2>
                  <p className="panel-desc">Season-specific performance indices ({season}).</p>
                </div>
              </div>
              <div style={{ width: '100%', height: 250 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparisonData} margin={{ top: 8, right: 14, left: -14, bottom: 2 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="metric" tick={{ fill: '#cbd2e1', fontSize: 11.5 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 11.5 }} />
                    <Bar dataKey={primary.driver_code} fill={primary.team_color} radius={[4, 4, 0, 0]} barSize={24} />
                    {secondary && (
                      <Bar
                        dataKey={secondary.driver_code}
                        fill={secondary.team_color === primary.team_color ? '#f5a623' : secondary.team_color}
                        radius={[4, 4, 0, 0]}
                        barSize={24}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">{season} Full Driver Metrics Table</h2>
                <p className="panel-desc">Source: {data.data_source} · Accurate season-specific team mappings only.</p>
              </div>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Pos</th>
                    <th>Driver</th>
                    <th>{season} Team</th>
                    <th className="num-col">Pts</th>
                    <th className="num-col">W</th>
                    <th className="num-col">Pod</th>
                    <th className="num-col">Poles</th>
                    <th className="num-col">Avg Fin</th>
                    <th className="num-col">Avg Q</th>
                    <th className="num-col">Q Gap</th>
                    <th className="num-col">Cons.</th>
                  </tr>
                </thead>
                <tbody>
                  {drivers.map((d) => (
                    <tr
                      key={d.driver_id}
                      className={primary.driver_id === d.driver_id ? 'selected-row' : ''}
                      style={{ cursor: 'pointer' }}
                      onClick={() => setSelectedId(d.driver_id)}
                    >
                      <td className="mono" style={{ fontWeight: 700 }}>{d.standing_rank}</td>
                      <td><strong>{d.driver_name}</strong></td>
                      <td style={{ color: 'var(--text-secondary)', fontSize: 12.5 }}>
                        <span className="team-stripe" style={{ background: d.team_color, height: 13 }} />
                        {d.team_name}
                      </td>
                      <td className="num-col" style={{ fontWeight: 700 }}>{d.points}</td>
                      <td className="num-col">{d.wins}</td>
                      <td className="num-col">{d.podiums}</td>
                      <td className="num-col">{d.poles}</td>
                      <td className="num-col">P{d.avg_finish.toFixed(1)}</td>
                      <td className="num-col">P{d.avg_quali_pos.toFixed(1)}</td>
                      <td className="num-col">{d.avg_quali_gap_s !== null ? `+${d.avg_quali_gap_s.toFixed(3)}s` : '—'}</td>
                      <td className="num-col">{d.consistency_score}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
