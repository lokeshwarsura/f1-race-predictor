import { useEffect, useState } from 'react'
import { Disc3 } from 'lucide-react'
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
import { api } from '../services/api'
import { getCompoundColor } from '../utils/compounds'

export function TireAnalysisView({ circuits }) {
  const [circuitId, setCircuitId] = useState('yas_marina')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    api
      .tires(circuitId)
      .then((res) => active && setData(res))
      .catch(console.error)
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [circuitId])

  const model = data?.degradation_model
  const actual = data?.actual_2026_stints

  // Group real stints by driver (top 12) for visual timeline
  const stintsByDrv = {}
  ;(actual?.stints || []).forEach((st) => {
    if (!stintsByDrv[st.driver_code]) {
      stintsByDrv[st.driver_code] = { code: st.driver_code, color: st.team_color, stints: [] }
    }
    stintsByDrv[st.driver_code].stints.push(st)
  })
  const actualDriverRows = Object.values(stintsByDrv).slice(0, 12)
  const maxActualLap = Math.max(58, ...(actual?.stints || []).map((s) => s.lap_end))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="panel" style={{ padding: '15px 20px', display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
        <div className="field" style={{ minWidth: 230 }}>
          <span className="field-label">Circuit Degradation Profile</span>
          <select
            className="select-input"
            value={circuitId}
            onChange={(e) => {
              setLoading(true)
              setCircuitId(e.target.value)
            }}
          >
            {circuits.map((c) => <option key={c.circuit_id} value={c.circuit_id}>{c.name}</option>)}
          </select>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-amber">Degradation Curves: Estimate</span>
          <span className="badge badge-green">2026 Abu Dhabi Stints: Actual OpenF1 Data</span>
        </div>
      </div>

      {loading && !data ? (
        <div className="skeleton" style={{ height: 420 }} />
      ) : data && (
        <>
          <div className="grid-3">
            {model.compound_summary.map((c) => (
              <div key={c.compound} className="panel" style={{ borderTop: `3px solid ${getCompoundColor(c.compound)}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <CompoundBadge compound={c.compound} showLabel />
                  <span className="badge badge-amber" style={{ fontSize: 9.5 }}>{c.label}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                  <div style={{ background: 'var(--bg-input)', padding: '8px', borderRadius: 8 }}>
                    <div className="field-label">Est Life</div>
                    <div className="mono" style={{ fontSize: 16, fontWeight: 700 }}>{c.estimated_life_laps} L</div>
                  </div>
                  <div style={{ background: 'var(--bg-input)', padding: '8px', borderRadius: 8 }}>
                    <div className="field-label">Pace Δ</div>
                    <div className="mono" style={{ fontSize: 16, fontWeight: 700 }}>{c.pace_offset_s > 0 ? `+${c.pace_offset_s}` : c.pace_offset_s}s</div>
                  </div>
                  <div style={{ background: 'var(--bg-input)', padding: '8px', borderRadius: 8 }}>
                    <div className="field-label">Deg/Lap</div>
                    <div className="mono" style={{ fontSize: 16, fontWeight: 700 }}>+{c.deg_per_lap_s}s</div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid-asym">
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title"><Disc3 size={15} color="#f5a623" /> Estimated Compound Degradation Curves</h2>
                  <p className="panel-desc">{model.methodology}</p>
                </div>
              </div>
              <div style={{ width: '100%', height: 270 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={model.curves} margin={{ top: 8, right: 16, left: -12, bottom: 2 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="stint_lap" tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} unit="s" axisLine={false} tickLine={false} />
                    <Tooltip content={<CustomTooltip valueFormatter={(v) => `${Number(v) > 0 ? '+' : ''}${Number(v).toFixed(3)}s`} />} />
                    <Legend wrapperStyle={{ fontSize: 11.5 }} />
                    <Line type="monotone" dataKey="SOFT" stroke="#FF3B30" strokeWidth={2.2} dot={false} />
                    <Line type="monotone" dataKey="MEDIUM" stroke="#FFD60A" strokeWidth={2.2} dot={false} />
                    <Line type="monotone" dataKey="HARD" stroke="#E5E7EB" strokeWidth={2.2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Actual 2026 Compound Usage</h2>
                  <p className="panel-desc">Official OpenF1 stints — {actual.session?.circuit_short_name || 'Yas Marina'} ({actual.stints.length} stints).</p>
                </div>
              </div>
              <div style={{ width: '100%', height: 210 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={actual.compound_stats} margin={{ top: 6, right: 14, left: -16, bottom: 2 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="compound" tick={{ fill: '#cbd2e1', fontSize: 11, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<CustomTooltip />} />
                    <Bar dataKey="avg_stint_laps" name="Avg Stint Laps" radius={[5, 5, 0, 0]} barSize={32}>
                      {actual.compound_stats.map((row) => <Cell key={row.compound} fill={getCompoundColor(row.compound)} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="table-wrap" style={{ marginTop: 8 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Compound</th>
                      <th className="num-col">Stints</th>
                      <th className="num-col">Avg Laps</th>
                      <th className="num-col">Max Laps</th>
                    </tr>
                  </thead>
                  <tbody>
                    {actual.compound_stats.map((row) => (
                      <tr key={row.compound}>
                        <td><CompoundBadge compound={row.compound} showLabel /></td>
                        <td className="num-col">{row.stints_used}</td>
                        <td className="num-col">{row.avg_stint_laps}</td>
                        <td className="num-col">{row.max_stint_laps}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Real 2026 Stint Timeline */}
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Recorded 2026 Abu Dhabi Grand Prix Tire Stints (OpenF1)</h2>
                <p className="panel-desc">Actual race stint intervals fetched from official OpenF1 timing records.</p>
              </div>
            </div>
            {actualDriverRows.map((row) => (
              <div key={row.code} className="stint-row">
                <span className="mono" style={{ fontSize: 11.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 3, height: 12, borderRadius: 2, background: row.color }} />
                  {row.code}
                </span>
                <div className="stint-track">
                  {row.stints.map((st) => {
                    const left = ((st.lap_start - 1) / maxActualLap) * 100
                    const width = Math.max(3, ((st.lap_end - st.lap_start + 1) / maxActualLap) * 100)
                    return (
                      <div
                        key={`${row.code}-${st.stint_number}`}
                        className="stint-seg"
                        style={{ left: `${left}%`, width: `${width}%`, background: getCompoundColor(st.compound) }}
                        title={`${st.compound}: L${st.lap_start}–L${st.lap_end} (${st.stint_laps} laps)`}
                      >
                        {width > 11 ? `${st.compound[0]} (${st.stint_laps})` : st.compound[0]}
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
