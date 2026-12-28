import { useState } from 'react'
import { api } from '../api.js'
import LineChart from '../components/LineChart.jsx'
import TrackMap from '../components/TrackMap.jsx'
import { Distribution, Driver, Field, PageHead, Panel, Segmented, Stat, Stints, Status, Tyre } from '../components/ui.jsx'
import { percent } from '../format.js'
import { useLoad, usePlayback } from '../hooks.js'

const COMPOUNDS = ['SOFT', 'MEDIUM', 'HARD']
const COMPOUND_COLOR = { SOFT: 'var(--tyre-soft)', MEDIUM: 'var(--tyre-medium)', HARD: 'var(--tyre-hard)' }

export default function Strategy({ boot }) {
  const [round, setRound] = useState(boot.races.at(-1).round)
  const race = boot.races.find((r) => r.round === round)
  const plans = useLoad(race.circuit_id, (signal) => api.strategy(race.circuit_id, signal))
  const field = useLoad(`field:${round}`, (signal) => api.forecast({ round }, signal))
  const ready = plans.data?.circuit_id === race.circuit_id && field.data?.round === round

  return (
    <>
      <div className="toolbar">
        <Field label="Race">
          <select value={round} onChange={(e) => setRound(Number(e.target.value))}>
            {boot.races.map((r) => (
              <option key={r.round} value={r.round}>R{r.round} · {r.race_name}</option>
            ))}
          </select>
        </Field>
      </div>
      <PageHead eyebrow={`Tyre strategy · Round ${round}`} title={race.race_name}>
        <p className="note">Pick a driver and a plan, then run the race 300 times. Tyre wear and overtaking are estimates, not measurements.</p>
      </PageHead>
      <Status {...plans} hasData={ready} />
      <Status {...field} hasData={ready} />
      {ready && <PitWall key={round} plans={plans.data} field={field.data} />}
    </>
  )
}

function PitWall({ plans, field }) {
  const [driverId, setDriverId] = useState(field.drivers[0].driver_id)
  const [stints, setStints] = useState(plans.plans[0].stints)
  const [safetyCar, setSafetyCar] = useState('random')
  const [run, setRun] = useState({ result: null, error: null, busy: false, count: 0 })

  const total = stints.reduce((sum, s) => sum + s.laps, 0)
  const problem =
    total !== plans.laps
      ? `Stints add up to ${total} laps; the race is ${plans.laps}.`
      : new Set(stints.map((s) => s.compound)).size < 2
        ? 'Use at least two different compounds.'
        : null

  const start = async () => {
    const count = run.count + 1
    setRun({ ...run, busy: true, error: null })
    try {
      const result = await api.simulate({ round: field.round, driver_id: driverId, stints, safety_car: safetyCar, seed: count })
      setRun({ result, error: null, busy: false, count })
    } catch (error) {
      setRun({ result: null, error: error.message, busy: false, count })
    }
  }

  const edit = (i, change) => setStints(stints.map((s, j) => (i === j ? { ...s, ...change } : s)))
  const addStop = () => {
    const longest = stints.reduce((best, s, i) => (s.laps > stints[best].laps ? i : best), 0)
    const half = Math.floor(stints[longest].laps / 2)
    setStints([...stints.slice(0, longest), { ...stints[longest], laps: stints[longest].laps - half }, { compound: 'MEDIUM', laps: half }, ...stints.slice(longest + 1)])
  }
  const removeStop = (i) => {
    const rest = stints.filter((_, j) => j !== i)
    const target = Math.max(i - 1, 0)
    rest[target] = { ...rest[target], laps: rest[target].laps + stints[i].laps }
    setStints(rest)
  }

  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

  return (
    <>
      <div className="columns">
        <Panel title="Quickest plans" note="Time lost against the fastest plan on a clear track." className="wide">
          <ul className="plans">
            {plans.plans.map((p, i) => (
              <li key={i}>
                <button type="button" aria-pressed={same(p.stints, stints)} onClick={() => setStints(p.stints)}>
                  <span>{p.stops}-stop</span>
                  <Stints stints={p.stints} laps={plans.laps} />
                  <span className="num">{p.delta_s ? `+${p.delta_s.toFixed(1)}s` : 'Fastest'}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="note">
            A stop costs {plans.pit_loss_s}s{plans.pit_loss_measured ? ' (median of the 2026 race here)' : ' (default estimate)'}.
            {plans.stops_per_driver && ` Drivers averaged ${plans.stops_per_driver} stops.`}
          </p>
        </Panel>

        <Panel title="Your plan">
          <Field label="Driver">
            <select value={driverId} onChange={(e) => setDriverId(e.target.value)}>
              {[...field.drivers].sort((a, b) => a.grid - b.grid).map((d) => (
                <option key={d.driver_id} value={d.driver_id}>P{d.grid} · {d.name}</option>
              ))}
            </select>
          </Field>
          <ol className="editor">
            {stints.map((s, i) => (
              <li key={i}>
                <Tyre compound={s.compound} />
                <select value={s.compound} onChange={(e) => edit(i, { compound: e.target.value })} aria-label={`Stint ${i + 1} compound`}>
                  {COMPOUNDS.map((c) => <option key={c} value={c}>{c[0] + c.slice(1).toLowerCase()}</option>)}
                </select>
                <input type="number" min="1" max={plans.laps} value={s.laps} onChange={(e) => edit(i, { laps: Number(e.target.value) })} aria-label={`Stint ${i + 1} laps`} />
                <span className="note">laps</span>
                {stints.length > 2 && <button type="button" className="button quiet" onClick={() => removeStop(i)}>Remove</button>}
              </li>
            ))}
          </ol>
          {stints.length < 4 && <button type="button" className="button quiet" onClick={addStop}>Add a stop</button>}
          <Field label="Safety car">
            <Segmented label="Safety car" value={safetyCar} onChange={setSafetyCar} options={[['none', 'Never'], ['random', 'As usual'], ['certain', 'Certain']]} />
          </Field>
          {problem && <p className="alert">{problem}</p>}
          {run.error && <p className="alert" role="alert">{run.error}</p>}
          <button type="button" className="button primary" disabled={Boolean(problem) || run.busy} onClick={start}>
            {run.busy ? 'Simulating…' : 'Run the race'}
          </button>
        </Panel>
      </div>

      {run.result && <Outcome key={run.count} result={run.result} circuit={field.circuit} />}

      <div className="columns">
        <Panel title="Tyre wear estimate" note="Seconds lost per lap against a fresh medium, by age of tyre." className="wide">
          <LineChart
            label="Estimated lap time loss by tyre age"
            x={plans.tyre_curves.SOFT.map((_, i) => i + 1)}
            series={COMPOUNDS.map((c) => ({ id: c, label: c.toLowerCase(), color: COMPOUND_COLOR[c], values: plans.tyre_curves[c] }))}
            yFormat={(v) => `${v.toFixed(1)}s`}
            xLabel={(v) => `Lap ${v} on the tyre`}
          />
        </Panel>
        {plans.actual_stints && (
          <Panel title="What the teams did" note="Recorded stints, in finishing order.">
            <ul className="actual">
              {plans.actual_stints.map((d) => (
                <li key={d.code}>
                  <span className="num">{d.position}</span>
                  <b>{d.code}</b>
                  <Stints stints={d.stints} laps={plans.laps} />
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </>
  )
}

function Outcome({ result, circuit }) {
  const { step, setStep, playing, toggle } = usePlayback(result.frames.length)
  const frame = result.frames[step]
  const focus = result.focus
  const focusIndex = result.drivers.findIndex((d) => d.driver_id === focus.driver_id)
  const me = result.drivers[focusIndex]
  const leaderLap = 90 // seconds, only used to spread dots around the map
  const markers = frame.cars
    .filter((c) => c.gap !== null)
    .map((c) => ({
      id: c.i,
      color: result.drivers[c.i].color,
      at: 0.98 - c.gap / leaderLap,
      big: c.i === focusIndex,
      label: c.i === focusIndex ? result.drivers[c.i].code : null,
    }))

  return (
    <div className="columns">
      <Panel title={`${me.name}: ${result.runs} simulated races`} className="wide">
        <div className="stats">
          <Stat label="Average finish" value={`P${focus.average_finish}`} detail={`from P${me.grid}`} />
          <Stat label="Win" value={percent(focus.win)} />
          <Stat label="Podium" value={percent(focus.podium)} />
          <Stat label="Points" value={percent(focus.points)} />
        </div>
        <Distribution values={focus.distribution} color={me.color} />
        <h3>One of those races, lap by lap</h3>
        <TrackMap circuit={circuit} markers={markers} />
      </Panel>

      <Panel title={`Lap ${frame.lap} of ${result.laps}`} actions={frame.safety_car && <span className="flag">Safety car</span>}>
        <div className="replay-controls">
          <button type="button" className="button" onClick={toggle}>{playing ? 'Pause' : 'Play'}</button>
          <input type="range" min="0" max={result.frames.length - 1} value={step} onChange={(e) => setStep(Number(e.target.value))} aria-label="Lap" />
        </div>
        <ol className="tower">
          {frame.cars.map((c, place) => {
            const d = result.drivers[c.i]
            return (
              <li key={c.i} className={c.i === focusIndex ? 'selected' : ''}>
                <span className="num">{place + 1}</span>
                <Driver color={d.color} code={d.code} />
                <span className="num">{c.gap === null ? 'Out' : place === 0 ? 'Leader' : `+${c.gap.toFixed(1)}`}</span>
                <span className="pit">{c.pit ? 'PIT' : ''}</span>
                <Tyre compound={c.tyre} />
                <span className="num note">{c.age}</span>
              </li>
            )
          })}
        </ol>
      </Panel>
    </div>
  )
}
