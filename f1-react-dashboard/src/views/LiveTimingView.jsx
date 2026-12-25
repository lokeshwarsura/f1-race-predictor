import { useEffect, useState } from 'react'
import { Download, Info, Radio } from 'lucide-react'
import { CompoundBadge } from '../components/CompoundBadge'
import { api } from '../services/api'
import { exportToCsv } from '../utils/exportCsv'

export function LiveTimingView() {
  const [lap, setLap] = useState(null)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    api
      .timing(lap)
      .then((res) => {
        if (!active) return
        setData(res)
        if (lap === null && res?.max_lap) setLap(res.max_lap)
      })
      .catch(console.error)
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [lap])

  const formatS = (v) => (v !== null && v !== undefined ? `${Number(v).toFixed(3)}s` : '—')
  const formatLap = (sec) => {
    if (!sec) return '—'
    const m = Math.floor(sec / 60)
    const s = (sec % 60).toFixed(3).padStart(6, '0')
    return `${m}:${s}`
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="panel" style={{ borderColor: 'rgba(245,166,35,0.3)', background: 'linear-gradient(120deg, rgba(245,166,35,0.08), rgba(15,17,24,0.96) 55%)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <Info size={18} color="#f5a623" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                <span className="badge badge-amber"><Radio size={10} /> Live Feed Unavailable</span>
                <span className="badge badge-teal">Historical Session Data</span>
                {data?.session && (
                  <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    {data.session.year} {data.session.circuit_short_name} — {data.session.session_name}
                  </span>
                )}
              </div>
              <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                {data?.disclaimer || 'Loading recorded official OpenF1 timing classification.'}
              </p>
            </div>
          </div>
          {data?.rows?.length > 0 && (
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => exportToCsv(`timing_2026_abu_dhabi_lap_${data.lap_number}.csv`, data.rows)}
            >
              <Download size={13} /> CSV
            </button>
          )}
        </div>
      </div>

      {data && (
        <div className="panel" style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <span className="field-label" style={{ minWidth: 115 }}>
            Replay Lap: <strong className="mono" style={{ color: 'var(--text-primary)' }}>{data.lap_number} / {data.max_lap}</strong>
          </span>
          <input
            className="range-input"
            style={{ flex: 1, minWidth: 200 }}
            type="range"
            min={1}
            max={data.max_lap}
            value={lap ?? data.max_lap}
            onChange={(e) => setLap(Number(e.target.value))}
          />
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Source: OpenF1 · Fetched {data.fetched_at?.slice(0, 16).replace('T', ' ')} UTC
          </span>
        </div>
      )}

      {loading && !data ? (
        <div className="skeleton" style={{ height: 460 }} />
      ) : data && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Timing Tower — Lap {data.lap_number}</h2>
              <p className="panel-desc">Positions, lap times, sector splits, gaps, intervals, tire compounds, and pit stops from recorded OpenF1 laps.</p>
            </div>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Pos</th>
                  <th>Driver</th>
                  <th>Team</th>
                  <th className="num-col">Gap</th>
                  <th className="num-col">Interval</th>
                  <th className="num-col">Last Lap</th>
                  <th className="num-col">S1</th>
                  <th className="num-col">S2</th>
                  <th className="num-col">S3</th>
                  <th className="num-col">Trap</th>
                  <th className="num-col">Tire</th>
                  <th className="num-col">Age</th>
                  <th className="num-col">Pits</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.driver_number}>
                    <td className="mono" style={{ fontWeight: 700 }}>{r.position}</td>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                        <span className="team-stripe" style={{ background: r.team_color, height: 14 }} />
                        <strong className="mono">{r.driver_code}</strong>
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: 12 }}>{r.team_name}</td>
                    <td className="num-col" style={{ color: r.position === 1 ? 'var(--teal)' : 'var(--text-primary)', fontWeight: r.position === 1 ? 700 : 400 }}>{r.gap_to_leader}</td>
                    <td className="num-col" style={{ color: 'var(--text-secondary)' }}>{r.interval}</td>
                    <td className="num-col" style={{ fontWeight: 600 }}>{formatLap(r.last_lap_s)}</td>
                    <td className="num-col" style={{ fontSize: 12 }}>{formatS(r.s1)}</td>
                    <td className="num-col" style={{ fontSize: 12 }}>{formatS(r.s2)}</td>
                    <td className="num-col" style={{ fontSize: 12 }}>{formatS(r.s3)}</td>
                    <td className="num-col" style={{ fontSize: 12 }}>{r.speed_trap_kmh ? `${r.speed_trap_kmh}` : '—'}</td>
                    <td className="num-col"><CompoundBadge compound={r.compound} /></td>
                    <td className="num-col">{r.stint_age ? `${r.stint_age}L` : '—'}</td>
                    <td className="num-col">{r.pit_stops}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
