import { useState } from 'react'
import { api } from '../api.js'
import LineChart from '../components/LineChart.jsx'
import { Driver, Field, PageHead, Panel, Segmented, Status } from '../components/ui.jsx'
import { date, raceName } from '../format.js'
import { useLoad } from '../hooks.js'

export default function Season({ boot }) {
  const [year, setYear] = useState(boot.season)
  const [view, setView] = useState('drivers')
  const season = useLoad(`season:${year}`, (signal) => api.season(year, signal))
  const data = season.data?.season === year ? season.data : null

  return (
    <>
      <div className="toolbar">
        <Field label="Season">
          <Segmented label="Season" value={year} onChange={setYear} options={boot.seasons.map((y) => [y, y])} />
        </Field>
        <Field label="Show">
          <Segmented label="Show" value={view} onChange={setView} options={[['drivers', 'Drivers'], ['teams', 'Teams'], ['races', 'Races']]} />
        </Field>
      </div>
      <PageHead eyebrow="Championship" title={`${year} season`}>
        {data?.sprint_points_excluded && <p className="note">Table totals are official. The progression charts count Grand Prix points only, so sprint points are missing from them.</p>}
      </PageHead>
      <Status {...season} hasData={Boolean(data)} />
      {data && <Champions data={data} />}
      {data && view === 'drivers' && <Standings key={`d${year}`} rows={data.drivers} races={data.races} kind="driver" />}
      {data && view === 'teams' && <Standings key={`t${year}`} rows={data.teams} races={data.races} kind="team" />}
      {data && view === 'races' && <Races key={`r${year}`} year={year} races={data.races} />}
    </>
  )
}

function Champions({ data }) {
  const [driver] = data.drivers
  const [team] = data.teams
  return (
    <div className="champions">
      {[
        ['Drivers’ champion', driver.name, driver.team, driver],
        ['Constructors’ champion', team.name, team.lineup.join(' · '), team],
      ].map(([title, name, detail, row]) => (
        <div key={title} className="champion" style={{ '--team': row.color }}>
          <span className="eyebrow">{title}</span>
          <strong>{name}</strong>
          <span className="note">{detail}</span>
          <span className="champion-figures">
            <span><b>{row.points}</b> points</span>
            <span><b>{row.wins}</b> wins</span>
            <span><b>{row.poles}</b> poles</span>
          </span>
        </div>
      ))}
    </div>
  )
}

function Standings({ rows, races, kind }) {
  const id = (r) => r.driver_id || r.constructor_id
  const [shown, setShown] = useState(() => rows.slice(0, 5).map(id))
  const toggle = (key) => setShown((list) => (list.includes(key) ? list.filter((k) => k !== key) : [...list.slice(-5), key]))
  const chosen = rows.filter((r) => shown.includes(id(r)))
  const label = (r) => r.code || r.name
  const series = chosen.map((r, i) => ({
    id: id(r),
    label: label(r),
    color: r.color,
    values: r.race_points,
    dashed: chosen.slice(0, i).some((other) => other.color === r.color),
  }))

  return (
    <>
      <Panel title="Points after each race" note="Select rows in the table to add or remove lines (up to six).">
        {series.length > 0 ? (
          <LineChart label="Cumulative points by round" x={races.map((r) => r.round)} series={series} height={300} endLabels={kind === 'driver'} xLabel={(v) => raceName(races[v - 1]?.race_name || `Round ${v}`)} xFormat={(v) => `R${v}`} />
        ) : (
          <p className="note">Nothing selected.</p>
        )}
      </Panel>

      <Panel title={kind === 'driver' ? 'Drivers’ championship' : 'Constructors’ championship'}>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th className="right">Pos</th>
                <th>{kind === 'driver' ? 'Driver' : 'Team'}</th>
                <th className="right">Points</th>
                <th className="right">Wins</th>
                <th className="right">Podiums</th>
                <th className="right">Poles</th>
                <th className="right">DNFs</th>
                <th className="right" title="Average gap to pole in qualifying">Quali gap</th>
                {kind === 'driver' && <th>Race by race</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={id(r)} className={shown.includes(id(r)) ? 'selected' : ''} onClick={() => toggle(id(r))}>
                  <td className="right num">{r.position}</td>
                  <td>
                    <button type="button" className="row-button" aria-pressed={shown.includes(id(r))}>
                      {kind === 'driver' ? (
                        <Driver color={r.color} code={r.code} name={r.name} team={r.team} />
                      ) : (
                        <Driver color={r.color} code={r.name} team={r.lineup.join(' · ')} />
                      )}
                    </button>
                  </td>
                  <td className="right num"><b>{r.points}</b></td>
                  <td className="right num">{r.wins}</td>
                  <td className="right num">{r.podiums}</td>
                  <td className="right num">{r.poles}</td>
                  <td className="right num">{r.dnfs}</td>
                  <td className="right num">{r.average_gap === null ? '—' : `+${r.average_gap.toFixed(3)}`}</td>
                  {kind === 'driver' && (
                    <td>
                      <span className="form">
                        {r.results.map((res, i) => (
                          <i key={i} className={!res ? 'none' : res.dnf ? 'dnf' : res.place === 1 ? 'won' : res.place <= 3 ? 'podium-place' : res.place <= 10 ? 'scored' : ''} title={`${raceName(races[i].race_name)}: ${!res ? 'did not start' : res.dnf ? 'retired' : `P${res.place}`}`}>
                            {!res ? '' : res.dnf ? '×' : res.place}
                          </i>
                        ))}
                      </span>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  )
}

function Races({ year, races }) {
  const [round, setRound] = useState(races.at(-1).round)
  const detail = useLoad(`race:${year}:${round}`, (signal) => api.race(year, round, signal))
  const data = detail.data?.round === round ? detail.data : null

  return (
    <div className="columns even">
      <Panel title="Calendar">
        <ul className="calendar">
          {races.map((r) => (
            <li key={r.round}>
              <button type="button" aria-pressed={r.round === round} onClick={() => setRound(r.round)}>
                <span className="num note">R{r.round}</span>
                <span>
                  {raceName(r.race_name)}
                  <span className="note">{date(r.date)}</span>
                </span>
                <span className="top3">{r.podium.map((p) => <Driver key={p.code} color={p.color} code={p.code} />)}</span>
              </button>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title={data?.race_name || 'Result'} className="sticky">
        <Status {...detail} hasData={Boolean(data)} />
        {data && (
          <div className="table-scroll">
            <table>
              <thead>
                <tr><th className="right">Pos</th><th>Driver</th><th className="right">Grid</th><th>Status</th><th className="right">Points</th></tr>
              </thead>
              <tbody>
                {data.results.map((r) => (
                  <tr key={r.code}>
                    <td className="right num">{r.position}</td>
                    <td><Driver color={r.color} code={r.code} name={r.name} /></td>
                    <td className="right num">{r.grid || 'Pit'}</td>
                    <td className="note">{r.status}</td>
                    <td className="right num">{r.points || ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  )
}
