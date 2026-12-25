import { useEffect, useState } from 'react'
import { Flag, MapPin, ShieldAlert, TrendingUp } from 'lucide-react'
import { StatCard } from '../components/StatCard'
import { TrackMapSvg } from '../components/TrackMapSvg'
import { api } from '../services/api'

export function CircuitIntelligenceView({ circuits }) {
  const [circuitId, setCircuitId] = useState('silverstone')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    api
      .circuitIntelligence(circuitId)
      .then((res) => active && setData(res))
      .catch(console.error)
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [circuitId])

  const c = data?.circuit

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="panel" style={{ padding: '15px 20px', display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
        <div className="field" style={{ minWidth: 260 }}>
          <span className="field-label">Select Grand Prix Circuit</span>
          <select
            className="select-input"
            value={circuitId}
            onChange={(e) => {
              setLoading(true)
              setCircuitId(e.target.value)
            }}
          >
            {circuits.map((item) => (
              <option key={item.circuit_id} value={item.circuit_id}>
                {item.name} ({item.country})
              </option>
            ))}
          </select>
        </div>
        {c && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge badge-neutral">{c.type}</span>
            <span className="badge badge-teal">{c.downforce} Downforce</span>
            {c.is_real_geometry && <span className="badge badge-green">Real GPS Layout</span>}
          </div>
        )}
      </div>

      {loading && !data ? (
        <div className="skeleton" style={{ height: 420 }} />
      ) : c && (
        <>
          <div className="grid-kpi">
            <StatCard label="Circuit Length" value={`${c.length_km} km`} sub={`${c.laps} laps · ${(c.length_km * c.laps).toFixed(1)} km race distance`} icon={MapPin} accent="#e10600" />
            <StatCard label="Pole Win Rate" value={c.pole_win_rate !== null ? `${c.pole_win_rate}%` : '—'} sub={`Across ${c.historical_races_count} races (2022–2026)`} icon={Flag} accent="#00d2be" />
            <StatCard label="Overtaking Index" value={c.overtaking_index !== null ? `${c.overtaking_index.toFixed(2)}` : '—'} sub="Avg absolute |grid − finish| positions" icon={TrendingUp} accent="#00e676" />
            <StatCard label="DNF / SC Profile" value={`${c.dnf_rate ?? '—'}%`} sub={`Historical SC chance est. ${Math.round((c.safety_car_prob || 0.35) * 100)}%`} icon={ShieldAlert} accent="#f5a623" />
          </div>

          <div className="grid-asym">
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">{c.name}</h2>
                  <p className="panel-desc">{c.locality}, {c.country} · Colored by Sector 1 (Red), Sector 2 (Blue), Sector 3 (Yellow).</p>
                </div>
              </div>
              <TrackMapSvg
                svgPath={c.svg_path}
                viewbox={c.viewbox}
                sectorPaths={c.sector_paths}
                startPoint={c.start_point}
                showSectors={true}
                circuitName={c.name}
                height={290}
              />
            </div>

            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Engineering Specification</h2>
                  <p className="panel-desc">Track configuration &amp; empirical 2026 pit stats.</p>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                {[
                  ['Corners', c.corners],
                  ['DRS Zones', c.drs_zones],
                  ['Top Speed Ref', `${c.top_speed_kmh} km/h`],
                  ['Tire Wear Index', `${Math.round((c.tire_wear || 0.65) * 100)} / 100`],
                  ['First GP', c.first_gp || '—'],
                  ['Median Pit Lap', c.pit_stats ? `Lap ${c.pit_stats.median_pit_lap_1}` : '—'],
                  ['Median Pit Loss', c.pit_stats ? `${c.pit_stats.median_pit_loss_s}s` : '—'],
                  ['Avg Stops / Car', c.pit_stats ? c.pit_stats.avg_stops_per_driver : '—'],
                ].map(([k, v]) => (
                  <div key={k} style={{ background: 'var(--bg-input)', borderRadius: 10, padding: '10px 12px', border: '1px solid var(--border-subtle)' }}>
                    <div className="field-label">{k}</div>
                    <div className="mono" style={{ fontSize: 16, fontWeight: 700, marginTop: 3 }}>{v}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Historical Race Results (2022–2026)</h2>
                <p className="panel-desc">Source: {data.data_source}</p>
              </div>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Season</th>
                    <th>Grand Prix</th>
                    <th>Winner</th>
                    <th className="num-col">Winner Grid</th>
                    <th>Pole</th>
                    <th>Podium</th>
                    <th>Fastest Lap</th>
                    <th className="num-col">DNFs</th>
                  </tr>
                </thead>
                <tbody>
                  {data.historical_races.map((r) => (
                    <tr key={`${r.season}-${r.round}`}>
                      <td className="mono" style={{ fontWeight: 700 }}>{r.season}</td>
                      <td>{r.race_name}</td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                          <span className="team-stripe" style={{ background: r.winner_color, height: 14 }} />
                          <strong>{r.winner_name}</strong>
                        </span>
                      </td>
                      <td className="num-col">P{r.winner_grid}</td>
                      <td className="mono">{r.pole_code}</td>
                      <td className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{r.podium.join(' / ')}</td>
                      <td className="mono" style={{ fontSize: 12 }}>{r.fastest_lap}</td>
                      <td className="num-col">{r.dnfs}</td>
                    </tr>
                  ))}
                  {data.historical_races.length === 0 && (
                    <tr><td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>No completed races recorded in 2022–2026 dataset for this circuit.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
