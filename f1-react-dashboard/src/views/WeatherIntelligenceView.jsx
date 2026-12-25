import { useEffect, useState } from 'react'
import { CloudRain, Droplets, Info, Thermometer, Wind } from 'lucide-react'
import {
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
import { StatCard } from '../components/StatCard'
import { api } from '../services/api'

export function WeatherIntelligenceView() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    api
      .weather()
      .then((res) => active && setData(res))
      .catch(console.error)
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [])

  if (loading && !data) return <div className="skeleton" style={{ height: 400 }} />
  if (!data) return null

  const latest = data.latest
  const summary = data.summary || {}

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Honest Data Mode Banner */}
      <div className="panel" style={{ borderColor: 'rgba(245,166,35,0.32)', background: 'linear-gradient(120deg, rgba(245,166,35,0.08), rgba(15,17,24,0.96) 55%)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <Info size={18} color="#f5a623" style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
              <span className="badge badge-amber">Live Weather Unavailable</span>
              <span className="badge badge-green">Historical OpenF1 Session Data</span>
              {data.session && (
                <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  {data.session.year} {data.session.circuit_short_name} {data.session.session_name}
                </span>
              )}
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              {data.message} Recorded UTC timestamp: <span className="mono">{latest?.timestamp || 'Unavailable'}</span>.
            </p>
          </div>
        </div>
      </div>

      {latest && (
        <>
          <div className="grid-kpi">
            <StatCard label="Track Temp (Final)" value={`${latest.track_temp_c}°C`} sub={`Range ${summary.track_temp_min}°C – ${summary.track_temp_max}°C`} icon={Thermometer} accent="#e10600" />
            <StatCard label="Air Temp (Final)" value={`${latest.air_temp_c}°C`} sub={`Range ${summary.air_temp_min}°C – ${summary.air_temp_max}°C`} icon={Thermometer} accent="#f5a623" />
            <StatCard label="Humidity / Pressure" value={`${latest.humidity_pct}%`} sub={`${latest.pressure_hpa} hPa barometric`} icon={Droplets} accent="#4c8dff" />
            <StatCard label="Wind & Rain" value={`${latest.wind_speed_ms} m/s`} sub={`Avg ${summary.avg_wind_ms} m/s · Rain obs ${summary.rain_probability_observed_pct}%`} icon={Wind} accent="#00d2be" />
          </div>

          <div className="grid-2">
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Track vs Air Temperature Timeline (UTC)</h2>
                  <p className="panel-desc">Official OpenF1 sensor stream recorded during the 2026 race.</p>
                </div>
              </div>
              <div style={{ width: '100%', height: 270 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.series} margin={{ top: 8, right: 16, left: -12, bottom: 2 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="time_label" tick={{ fill: '#687082', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                    <YAxis domain={['auto', 'auto']} unit="°C" tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<CustomTooltip valueSuffix="°C" />} />
                    <Legend wrapperStyle={{ fontSize: 11.5 }} />
                    <Line type="monotone" dataKey="track_temp_c" name="Track Temp" stroke="#ff4b46" strokeWidth={2.3} dot={false} />
                    <Line type="monotone" dataKey="air_temp_c" name="Air Temp" stroke="#f5a623" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Humidity (%) &amp; Wind Speed (m/s)</h2>
                  <p className="panel-desc">Atmospheric evolution impacting tire warm-up and aero balance.</p>
                </div>
              </div>
              <div style={{ width: '100%', height: 270 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.series} margin={{ top: 8, right: 16, left: -12, bottom: 2 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="time_label" tick={{ fill: '#687082', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 11.5 }} />
                    <Line type="monotone" dataKey="humidity_pct" name="Humidity %" stroke="#4c8dff" strokeWidth={2.2} dot={false} />
                    <Line type="monotone" dataKey="wind_speed_ms" name="Wind m/s" stroke="#00d2be" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title"><CloudRain size={15} color="#4c8dff" /> Weather Impact on Race Model &amp; Strategy</h2>
                <p className="panel-desc">How weather assumptions alter lap-time variance and win probabilities in Predictor &amp; Simulator.</p>
              </div>
            </div>
            <div className="grid-3">
              {data.weather_impact_notes.map((n) => (
                <div key={n.condition} style={{ background: 'var(--bg-input)', borderRadius: 12, padding: 14, border: '1px solid var(--border-subtle)' }}>
                  <div className="mono" style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>{n.condition}</div>
                  <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>{n.effect}</p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
