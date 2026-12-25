import { useEffect, useState } from 'react'
import { AlertTriangle, Clock, GitCompareArrows, Layers } from 'lucide-react'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { CompoundBadge } from '../components/CompoundBadge'
import { CustomTooltip } from '../components/CustomTooltip'
import { StatCard } from '../components/StatCard'
import { api } from '../services/api'
import { getCompoundColor } from '../utils/compounds'

export function RaceStrategyView({ circuits }) {
  const [circuitId, setCircuitId] = useState('yas_marina')
  const [scLap, setScLap] = useState(24)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    api
      .strategy(circuitId, scLap)
      .then((res) => active && setData(res))
      .catch(console.error)
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [circuitId, scLap])

  const totalLaps = data?.circuit?.laps || 58

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="panel" style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 14 }}>
        <div className="control-row">
          <div className="field" style={{ minWidth: 220 }}>
            <span className="field-label">Circuit</span>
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
          <div className="field" style={{ minWidth: 210 }}>
            <span className="field-label">Safety Car Lap Scenario: L{scLap}</span>
            <input
              className="range-input"
              type="range"
              min={6}
              max={Math.max(12, totalLaps - 6)}
              value={scLap}
              onChange={(e) => setScLap(Number(e.target.value))}
              style={{ marginTop: 8 }}
            />
          </div>
        </div>
        <span className="badge badge-amber">Strategy Model: Estimate (Empirical Pit Loss)</span>
      </div>

      {loading && !data ? (
        <div className="skeleton" style={{ height: 400 }} />
      ) : data && (
        <>
          <div className="grid-kpi">
            <StatCard label="Pit Window (2026)" value={`L${data.pit_window.start}–L${data.pit_window.end}`} sub={`Median first stop: Lap ${data.pit_window.median}`} icon={Layers} accent="#e10600" />
            <StatCard label="Green-Flag Pit Loss" value={`${data.pit_loss_s.toFixed(1)}s`} sub={data.pit_loss_source} icon={Clock} accent="#f5a623" />
            <StatCard label="SC Pit Saving" value={`-${data.sc_time_saved_s.toFixed(1)}s`} sub={`Estimated SC pit loss: ${data.sc_pit_loss_s.toFixed(1)}s`} icon={AlertTriangle} accent="#00d2be" />
            <StatCard label="Preferred Call" value={data.undercut_overcut.preferred} sub={`Undercut +${data.undercut_overcut.undercut_1lap_gain_s}s · Overcut +${data.undercut_overcut.overcut_1lap_gain_s}s`} icon={GitCompareArrows} accent="#00e676" />
          </div>

          <div className="grid-asym">
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">1-Stop vs 2-Stop Cumulative Time Delta (s)</h2>
                  <p className="panel-desc">Relative to 1-Stop Medium→Hard baseline (0.0s). Negative means faster.</p>
                </div>
              </div>
              <div style={{ width: '100%', height: 280 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.cumulative_delta_chart} margin={{ top: 8, right: 16, left: -12, bottom: 2 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="lap" tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} unit="s" axisLine={false} tickLine={false} />
                    <ReferenceLine y={0} stroke="rgba(255,255,255,0.28)" strokeDasharray="3 3" />
                    <Tooltip content={<CustomTooltip valueFormatter={(v) => `${Number(v) > 0 ? '+' : ''}${Number(v).toFixed(2)}s`} />} />
                    <Legend wrapperStyle={{ fontSize: 11.5 }} />
                    <Line type="monotone" dataKey="1-Stop M→H" stroke="#00d2be" strokeWidth={2.2} dot={false} />
                    <Line type="monotone" dataKey="1-Stop S→H" stroke="#f5a623" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="2-Stop S→M→M" stroke="#ff4b46" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Undercut vs Overcut Assessment</h2>
                  <p className="panel-desc">Model estimate calibrated to {data.circuit.name} wear &amp; track type.</p>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ padding: 14, borderRadius: 12, background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
                  <div className="field-label">1-Lap Undercut Gain (Estimate)</div>
                  <div className="mono" style={{ fontSize: 22, fontWeight: 700, color: 'var(--green)', marginTop: 3 }}>
                    +{data.undercut_overcut.undercut_1lap_gain_s.toFixed(2)}s
                  </div>
                </div>
                <div style={{ padding: 14, borderRadius: 12, background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
                  <div className="field-label">1-Lap Overcut Gain (Estimate)</div>
                  <div className="mono" style={{ fontSize: 22, fontWeight: 700, color: 'var(--teal)', marginTop: 3 }}>
                    +{data.undercut_overcut.overcut_1lap_gain_s.toFixed(2)}s
                  </div>
                </div>
                <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  {data.undercut_overcut.rationale}
                </p>
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Projected Race Strategy Comparison ({totalLaps} Laps)</h2>
                <p className="panel-desc">All strategy durations are modeled estimates combining empirical pit-lane loss with power-law tire degradation.</p>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {data.strategies.map((st) => (
                <div key={st.id} style={{ padding: '12px 14px', borderRadius: 12, background: 'var(--bg-input)', border: st.recommended ? '1px solid rgba(0,230,118,0.35)' : '1px solid var(--border-subtle)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong>{st.name}</strong>
                      {st.recommended && <span className="badge badge-green">Fastest Green-Flag</span>}
                    </div>
                    <div className="mono" style={{ fontSize: 12.5 }}>
                      {Math.floor(st.total_time_s / 60)}m {(st.total_time_s % 60).toFixed(1)}s{' '}
                      <span style={{ color: st.delta_vs_best_s < 0 ? 'var(--green)' : 'var(--text-muted)' }}>
                        ({st.delta_vs_best_s > 0 ? '+' : ''}{st.delta_vs_best_s.toFixed(1)}s)
                      </span>
                    </div>
                  </div>
                  <div className="stint-track" style={{ height: 22 }}>
                    {st.stints.map((seg, idx) => {
                      const left = ((seg.start - 1) / totalLaps) * 100
                      const width = Math.max(4, ((seg.end - seg.start + 1) / totalLaps) * 100)
                      return (
                        <div
                          key={`${st.id}-${idx}`}
                          className="stint-seg"
                          style={{ left: `${left}%`, width: `${width}%`, background: getCompoundColor(seg.compound) }}
                        >
                          {seg.compound[0]} · L{seg.start}–{seg.end}
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', paddingTop: 4 }}>
                {['SOFT', 'MEDIUM', 'HARD'].map((c) => <CompoundBadge key={c} compound={c} showLabel />)}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
