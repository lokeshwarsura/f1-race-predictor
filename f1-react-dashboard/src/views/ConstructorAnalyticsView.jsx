import { useEffect, useState } from 'react'
import { Award, Download, ShieldCheck, Timer } from 'lucide-react'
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
import { api } from '../services/api'
import { exportToCsv } from '../utils/exportCsv'

const SEASONS = [2026, 2025, 2024, 2023, 2022]

export function ConstructorAnalyticsView() {
  const [season, setSeason] = useState(2026)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    api
      .constructorAnalytics(season)
      .then((res) => active && setData(res))
      .catch(console.error)
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [season])

  const teams = data?.constructors || []
  const pitChartData = teams.filter((t) => t.avg_pit_duration_s !== null)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="panel" style={{ padding: '15px 20px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div style={{ display: 'flex', gap: 6 }}>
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
        {teams.length > 0 && (
          <button
            className="btn btn-sm btn-ghost"
            onClick={() =>
              exportToCsv(`constructors_${season}.csv`, teams, [
                { key: 'standing_rank', label: 'Pos' },
                { key: 'team_name', label: 'Constructor' },
                { key: 'points', label: 'Points' },
                { key: 'wins', label: 'Wins' },
                { key: 'podiums', label: 'Podiums' },
                { key: 'poles', label: 'Poles' },
                { key: 'avg_finish', label: 'Avg Finish' },
                { key: 'avg_quali_gap_s', label: 'Avg Quali Gap (s)' },
                { key: 'reliability_pct', label: 'Reliability %' },
              ])
            }
          >
            <Download size={13} /> Export CSV
          </button>
        )}
      </div>

      {loading && !data ? (
        <div className="skeleton" style={{ height: 420 }} />
      ) : (
        <>
          <div className="grid-2">
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title"><Award size={15} color="#f5a623" /> Qualifying Pace Gap vs Pole (s)</h2>
                  <p className="panel-desc">Mean Q1–Q3 deficit across all {data.rounds_completed} rounds of {season}. Lower is faster.</p>
                </div>
              </div>
              <div style={{ width: '100%', height: 270 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={teams} layout="vertical" margin={{ top: 4, right: 20, left: 6, bottom: 2 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" horizontal={false} />
                    <XAxis type="number" unit="s" tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                    <YAxis dataKey="team_name" type="category" width={118} tick={{ fill: '#cbd2e1', fontSize: 11.5 }} axisLine={false} tickLine={false} />
                    <Tooltip content={<CustomTooltip valueFormatter={(v) => `+${Number(v).toFixed(3)}s`} />} />
                    <Bar dataKey="avg_quali_gap_s" name="Avg Gap to Pole" radius={[0, 5, 5, 0]} barSize={16}>
                      {teams.map((t) => <Cell key={t.constructor_id} fill={t.team_color} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">
                    {pitChartData.length > 0 ? <Timer size={15} color="#00d2be" /> : <ShieldCheck size={15} color="#00e676" />}
                    {pitChartData.length > 0 ? 'Average Pit-Lane Duration (2026 OpenF1)' : `${season} Reliability Rate (%)`}
                  </h2>
                  <p className="panel-desc">
                    {pitChartData.length > 0
                      ? 'Measured lane transit duration from 2026 Abu Dhabi Grand Prix.'
                      : 'Percentage of race starts classified without DNF.'}
                  </p>
                </div>
              </div>
              <div style={{ width: '100%', height: 270 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={pitChartData.length > 0 ? pitChartData : teams}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 6, bottom: 2 }}
                  >
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" horizontal={false} />
                    <XAxis
                      type="number"
                      domain={pitChartData.length > 0 ? ['auto', 'auto'] : [50, 100]}
                      unit={pitChartData.length > 0 ? 's' : '%'}
                      tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis dataKey="team_name" type="category" width={118} tick={{ fill: '#cbd2e1', fontSize: 11.5 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      content={
                        <CustomTooltip
                          valueFormatter={(v) => (pitChartData.length > 0 ? `${Number(v).toFixed(2)}s` : `${Number(v).toFixed(1)}%`)}
                        />
                      }
                    />
                    <Bar
                      dataKey={pitChartData.length > 0 ? 'avg_pit_duration_s' : 'reliability_pct'}
                      name={pitChartData.length > 0 ? 'Avg Pit Lane Time' : 'Reliability'}
                      radius={[0, 5, 5, 0]}
                      barSize={16}
                    >
                      {(pitChartData.length > 0 ? pitChartData : teams).map((t) => (
                        <Cell key={t.constructor_id} fill={t.team_color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">{season} Constructor Standings &amp; Verified Driver Lineups</h2>
                <p className="panel-desc">Source: {data.data_source} · Lineups strictly reflect official {season} race entries.</p>
              </div>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Pos</th>
                    <th>Constructor</th>
                    <th>Verified {season} Drivers</th>
                    <th className="num-col">Pts</th>
                    <th className="num-col">W</th>
                    <th className="num-col">Pod</th>
                    <th className="num-col">Poles</th>
                    <th className="num-col">Avg Fin</th>
                    <th className="num-col">Reliab.</th>
                    <th className="num-col">Pit Lane</th>
                  </tr>
                </thead>
                <tbody>
                  {teams.map((t) => (
                    <tr key={t.constructor_id}>
                      <td className="mono" style={{ fontWeight: 700 }}>{t.standing_rank}</td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', fontWeight: 600 }}>
                          <span className="team-stripe" style={{ background: t.team_color, height: 15 }} />
                          {t.team_name}
                        </span>
                      </td>
                      <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {t.drivers.map((d) => `${d.driver_code} (${d.starts})`).join(' · ')}
                      </td>
                      <td className="num-col" style={{ fontWeight: 700 }}>{t.points}</td>
                      <td className="num-col">{t.wins}</td>
                      <td className="num-col">{t.podiums}</td>
                      <td className="num-col">{t.poles}</td>
                      <td className="num-col">P{t.avg_finish.toFixed(1)}</td>
                      <td className="num-col" style={{ color: t.reliability_pct >= 90 ? 'var(--green)' : t.reliability_pct < 80 ? '#ff6961' : 'var(--text-primary)' }}>
                        {t.reliability_pct.toFixed(1)}%
                      </td>
                      <td className="num-col">{t.avg_pit_duration_s ? `${t.avg_pit_duration_s.toFixed(2)}s` : '—'}</td>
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
