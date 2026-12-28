import { useState } from 'react'
import { api } from '../api.js'
import RaceRail from '../components/RaceRail.jsx'
import TrackMap from '../components/TrackMap.jsx'
import { Distribution, Driver, Field, Meter, Panel, Ring, Segmented, Stat, Status } from '../components/ui.jsx'
import { date, percent, raceName } from '../format.js'
import { useLoad } from '../hooks.js'

export default function Forecast({ boot }) {
  const [target, setTarget] = useState(`round:${boot.races.at(-1).round}`)
  const [conditions, setConditions] = useState('dry')
  const [grid, setGrid] = useState(null)
  const [selected, setSelected] = useState(null)

  const [kind, value] = target.split(':')
  const request = { conditions, grid, ...(kind === 'round' ? { round: Number(value) } : { circuit_id: value }) }
  const forecast = useLoad(JSON.stringify(request), (signal) => api.forecast(request, signal))
  const data = forecast.data

  const choose = (next) => {
    setTarget(next)
    setGrid(null)
  }

  const moveTo = (driverId, slot) => {
    const order = [...(grid || data.official_grid)].filter((id) => id !== driverId)
    order.splice(slot - 1, 0, driverId)
    setGrid(order.join() === data.official_grid.join() ? null : order)
  }

  const focus = data && (data.drivers.find((d) => d.driver_id === selected) || data.drivers[0])
  const finished = data?.drivers.some((d) => d.actual_finish !== null)

  const favourite = data?.drivers[0]

  return (
    <>
      <RaceRail races={boot.races} selected={kind === 'round' ? Number(value) : null} onSelect={(round) => choose(`round:${round}`)} />

      <div className="toolbar">
        <Field label="Conditions">
          <Segmented label="Conditions" value={conditions} onChange={setConditions} options={[['dry', 'Dry'], ['mixed', 'Mixed'], ['wet', 'Wet']]} />
        </Field>
        <Field label="What if: today’s form at any circuit">
          <select value={kind === 'circuit' ? target : ''} onChange={(e) => choose(e.target.value || `round:${boot.races.at(-1).round}`)}>
            <option value="">Choose a circuit…</option>
            {boot.circuits.map((c) => (
              <option key={c.circuit_id} value={`circuit:${c.circuit_id}`}>
                {c.country} · {c.name}
              </option>
            ))}
          </select>
        </Field>
        {grid && (
          <button type="button" className="button" onClick={() => setGrid(null)}>
            Reset grid
          </button>
        )}
      </div>

      <Status {...forecast} hasData={Boolean(data)} />

      {data && (
        <div className={forecast.loading ? 'stale' : ''}>
          <section className="hero" style={{ '--team': favourite.color }}>
            <div className="hero-copy">
              <span className="eyebrow">{data.date ? `Round ${data.round} · ${date(data.date)}` : 'What-if forecast'}</span>
              <h1>{data.race_name ? data.race_name.replace(' Grand Prix', '') : data.circuit.locality}</h1>
              <span className="hero-sub">{data.race_name ? 'Grand Prix' : 'Today’s form'} · {data.circuit.name}</span>
              <dl className="hero-facts">
                <div><dt>Lap</dt><dd>{data.circuit.length_km.toFixed(3)} <small>km</small></dd></div>
                <div><dt>Distance</dt><dd>{data.circuit.laps} <small>laps</small></dd></div>
                <div><dt>Corners</dt><dd>{data.circuit.corners}</dd></div>
              </dl>
              {(data.grid_changed || data.conditions !== 'dry' || !data.date) && (
                <p className="note">
                  {!data.date && 'Grid ordered by recent qualifying form. '}
                  {data.grid_changed && 'Custom grid. '}
                  {data.conditions !== 'dry' && 'Wet and mixed forecasts are flattened by a hand-set factor, not learned from data.'}
                </p>
              )}
            </div>

            <div className="hero-track">
              <TrackMap circuit={data.circuit} animate />
            </div>

            <div className="hero-pick">
              <span className="eyebrow">Model favourite</span>
              <Ring value={favourite.win} color={favourite.color} label="to win" />
              <strong>{favourite.name}</strong>
              <span className="note">{favourite.team} · starts P{favourite.grid}</span>
              {favourite.actual_finish !== null && <span className="chip">Finished P{favourite.actual_finish}</span>}
            </div>
          </section>

          <ol className="podium">
            {data.drivers.slice(0, 3).map((d, i) => (
              <li key={d.driver_id} className={`place-${i + 1}`} style={{ '--team': d.color }}>
                <button type="button" onClick={() => setSelected(d.driver_id)}>
                  <span className="podium-code">{d.code}</span>
                  <span className="podium-name">{d.name}</span>
                  <span className="note">{d.team} · grid P{d.grid}</span>
                  <span className="podium-numbers">
                    <span><b>{percent(d.win)}</b> win</span>
                    <span><b>{percent(d.podium)}</b> podium</span>
                    {d.actual_finish !== null && <span><b>P{d.actual_finish}</b> actual</span>}
                  </span>
                </button>
                <span className="podium-step" aria-hidden="true">{i + 1}</span>
              </li>
            ))}
          </ol>

          <div className="columns">
            <Panel title="Full field" note="Select a driver to see why, or to move them on the grid." className="wide">
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Driver</th>
                      <th className="right">Grid</th>
                      <th>Win</th>
                      <th>Podium</th>
                      <th>Top 10</th>
                      <th className="right">Expected</th>
                      {finished && <th className="right">Actual</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {data.drivers.map((d) => (
                      <tr key={d.driver_id} className={d === focus ? 'selected' : ''} onClick={() => setSelected(d.driver_id)}>
                        <td>
                          <button type="button" className="row-button" aria-pressed={d === focus}>
                            <Driver color={d.color} code={d.code} name={d.name} />
                          </button>
                        </td>
                        <td className="right num">{d.grid}</td>
                        <td><Meter value={d.win} color={d.color} /></td>
                        <td><Meter value={d.podium} color={d.color} /></td>
                        <td><Meter value={d.points} color={d.color} /></td>
                        <td className="right num">P{d.expected_finish.toFixed(1)}</td>
                        {finished && <td className="right num">{d.actual_dnf ? 'DNF' : `P${d.actual_finish}`}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>

            <div className="stack">
              <DriverDetail driver={focus} field={data.drivers.length} onMove={moveTo} />
              <CircuitPanel circuit={data.circuit} />
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function DriverDetail({ driver, field, onMove }) {
  const largest = Math.max(...driver.reasons.map((r) => Math.abs(r.impact)), 0.5)
  return (
    <Panel title={driver.name} note={`${driver.team} · ${percent(driver.dnf)} chance of retiring`}>
      <div className="stepper">
        <span>Grid slot</span>
        <button type="button" className="button" disabled={driver.grid <= 1} onClick={() => onMove(driver.driver_id, driver.grid - 1)} aria-label="Move up one place">−</button>
        <strong className="num">P{driver.grid}</strong>
        <button type="button" className="button" disabled={driver.grid >= field} onClick={() => onMove(driver.driver_id, driver.grid + 1)} aria-label="Move back one place">+</button>
        <button type="button" className="button quiet" disabled={driver.grid === 1} onClick={() => onMove(driver.driver_id, 1)}>Put on pole</button>
      </div>

      <h3>What moves the forecast</h3>
      <p className="note">Compared with the average driver in this field.</p>
      <ul className="reasons">
        {driver.reasons.map((r) => (
          <li key={r.label}>
            <span>{r.label}</span>
            <span className="diverging">
              <i className={r.impact >= 0 ? 'up' : 'down'} style={{ width: `${(Math.abs(r.impact) / largest) * 50}%` }} />
            </span>
            <span className="num">{r.impact >= 0 ? '+' : '−'}{Math.abs(r.impact).toFixed(2)}</span>
          </li>
        ))}
      </ul>

      <h3>Where they finish</h3>
      <Distribution values={driver.distribution} color={driver.color} />
    </Panel>
  )
}

function CircuitPanel({ circuit }) {
  return (
    <Panel title={circuit.name} note={`${circuit.locality}, ${circuit.country} · ${circuit.type.toLowerCase()} circuit`}>
      <TrackMap circuit={circuit} />
      <div className="stats">
        <Stat label="Lap" value={`${circuit.length_km.toFixed(3)} km`} detail={`${circuit.laps} laps`} />
        <Stat label="Won from pole" value={circuit.races ? `${circuit.pole_wins} of ${circuit.races}` : 'New'} />
        <Stat label="Retirements" value={circuit.dnf_rate === null ? '—' : percent(circuit.dnf_rate)} />
      </div>
      {circuit.winners.length > 0 && (
        <ul className="winners">
          {circuit.winners.map((w) => (
            <li key={w.season}>
              <span className="num">{w.season}</span>
              <Driver color={w.color} code={w.code} name={raceName(w.name)} />
              <span className="note">from P{w.grid}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
