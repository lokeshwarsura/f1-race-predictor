import { useState } from 'react'
import { api } from '../api.js'
import LineChart from '../components/LineChart.jsx'
import TrackMap from '../components/TrackMap.jsx'
import { Driver, Field, PageHead, Panel, Stat, Status } from '../components/ui.jsx'
import { date, lapTime, percent } from '../format.js'
import { useLoad } from '../hooks.js'

export default function Telemetry() {
  const sessions = useLoad('sessions', api.sessions)
  return (
    <>
      <Status {...sessions} hasData={Boolean(sessions.data)} />
      {sessions.data && <Compare sessions={sessions.data} />}
    </>
  )
}

/** Start on two drivers whose laps are already saved, if the session has them. */
function defaultPair(session) {
  const saved = session.drivers.filter((d) => d.saved)
  const pool = saved.length >= 2 ? saved : session.drivers
  return [pool[0].driver_id, pool[1].driver_id]
}

function Compare({ sessions }) {
  const initial = [...sessions].reverse().find((s) => s.drivers.filter((d) => d.saved).length >= 2) || sessions.at(-1)
  const [circuit, setCircuit] = useState(initial.circuit_id)
  const [pair, setPair] = useState(() => defaultPair(initial))
  const [requested, setRequested] = useState(null)

  const session = sessions.find((s) => s.circuit_id === circuit)
  const picked = pair.map((id) => session.drivers.find((d) => d.driver_id === id))
  const key = `${circuit}:${pair.join(':')}`
  // Saved laps load straight away; anything else waits for a click, since it calls OpenF1.
  const wanted = pair[0] !== pair[1] && (picked.every((d) => d?.saved) || requested === key)
  const lap = useLoad(wanted ? key : null, (signal) => api.telemetry(circuit, pair[0], pair[1], signal))

  const changeSession = (id) => {
    setCircuit(id)
    setPair(defaultPair(sessions.find((s) => s.circuit_id === id)))
  }

  return (
    <>
      <div className="toolbar">
        <Field label="Qualifying session">
          <select value={circuit} onChange={(e) => changeSession(e.target.value)}>
            {sessions.map((s) => (
              <option key={s.circuit_id} value={s.circuit_id}>
                {s.race_name}{s.drivers.some((d) => d.saved) ? ' (saved)' : ''}
              </option>
            ))}
          </select>
        </Field>
        {[0, 1].map((i) => (
          <Field key={i} label={i ? 'Compared with' : 'Driver'}>
            <select value={pair[i]} onChange={(e) => setPair(pair.map((p, j) => (i === j ? e.target.value : p)))}>
              {session.drivers.map((d) => (
                <option key={d.driver_id} value={d.driver_id}>{d.code} · {d.name}{d.saved ? ' (saved)' : ''}</option>
              ))}
            </select>
          </Field>
        ))}
        {!wanted && pair[0] !== pair[1] && (
          <button type="button" className="button primary" onClick={() => setRequested(key)}>Fetch from OpenF1</button>
        )}
      </div>

      <PageHead eyebrow={`Telemetry · ${session.race_name}`} title="Fastest qualifying laps">
        <p className="note">Recorded car data from OpenF1. Nothing here is modelled; if a lap is missing, it is not shown.</p>
      </PageHead>

      {pair[0] === pair[1] && <p className="alert">Pick two different drivers.</p>}
      {wanted && <Status {...lap} hasData={false} />}
      {wanted && lap.data && !lap.loading && !lap.error && <Traces key={key} data={lap.data} />}
    </>
  )
}

function Traces({ data }) {
  const [index, setIndex] = useState(null)
  const [first, second] = data.drivers
  const sameColor = first.color === second.color
  const colors = [first.color, sameColor ? 'var(--ink)' : second.color]
  const series = (field) => data.drivers.map((d, i) => ({ id: d.code, label: d.code, color: colors[i], dashed: i === 1, values: d[field] }))
  const shared = { x: data.distance_m, index, onIndex: setIndex, xFormat: (v) => `${(v / 1000).toFixed(1)} km` }
  const length = data.distance_m.at(-1)
  const markers = index === null ? [] : [{ id: 'cursor', color: 'var(--ink)', at: data.distance_m[index] / length, big: true }]

  return (
    <>
      <div className="columns">
        <Panel title="Who was quicker where" note={date(data.session_date)} className="wide">
          <TrackMap circuit={data.circuit} segments={data.mini_sectors.map((i) => colors[i])} markers={markers} />
          <div className="key">
            {data.drivers.map((d, i) => <Driver key={d.code} color={colors[i]} code={d.code} name={d.name} />)}
          </div>
        </Panel>
        <Panel title="The two laps">
          <div className="table-scroll">
            <table>
              <thead>
                <tr><th />{data.drivers.map((d) => <th key={d.code} className="right">{d.code}</th>)}</tr>
              </thead>
              <tbody>
                <tr><th>Lap</th>{data.drivers.map((d) => <td key={d.code} className="right num">{lapTime(d.lap_time_s)}</td>)}</tr>
                {[0, 1, 2].map((s) => (
                  <tr key={s}>
                    <th>Sector {s + 1}</th>
                    {data.drivers.map((d, i) => (
                      <td key={d.code} className={`right num ${d.sectors[s] <= data.drivers[1 - i].sectors[s] ? 'best' : ''}`}>{d.sectors[s].toFixed(3)}</td>
                    ))}
                  </tr>
                ))}
                <tr><th>Top speed</th>{data.drivers.map((d) => <td key={d.code} className="right num">{Math.round(d.top_speed)} km/h</td>)}</tr>
                <tr><th>Full throttle</th>{data.drivers.map((d) => <td key={d.code} className="right num">{percent(d.full_throttle)}</td>)}</tr>
              </tbody>
            </table>
          </div>
          {data.weather && (
            <div className="stats">
              <Stat label="Air" value={`${data.weather.air_temp_c}°C`} />
              <Stat label="Track" value={`${data.weather.track_temp_c}°C`} />
              <Stat label="Humidity" value={`${data.weather.humidity_pct}%`} />
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Speed" note="km/h. Move across any chart to read all of them at that point.">
        <LineChart {...shared} label="Speed along the lap" series={series('speed')} height={260} />
      </Panel>
      <Panel title={`Gap: ${first.code} against ${second.code}`} note={`Above zero, ${first.code} is ahead. Short spikes under braking come from car data sampled only about four times a second.`}>
        <LineChart {...shared} label="Time gap along the lap" series={[{ id: 'gap', label: 'Gap', color: 'var(--ink)', values: data.gap_s }]} yFormat={(v) => `${v > 0 ? '+' : ''}${v.toFixed(2)}s`} height={180} />
      </Panel>
      <Panel title="Throttle" note="Percent of full pedal.">
        <LineChart {...shared} label="Throttle along the lap" series={series('throttle')} yDomain={[0, 104]} height={180} />
      </Panel>
      <div className="columns even">
        <Panel title="Gear">
          <LineChart {...shared} label="Gear along the lap" series={series('gear')} yDomain={[1, 8]} height={180} />
        </Panel>
        <Panel title="Brake" note="OpenF1 records brake as on or off.">
          <LineChart {...shared} label="Braking along the lap" series={series('brake')} yDomain={[0, 104]} height={180} />
        </Panel>
      </div>
    </>
  )
}
