import { api } from '../api.js'
import { PageHead, Panel, Stat, Status } from '../components/ui.jsx'
import { percent, raceName } from '../format.js'
import { useLoad } from '../hooks.js'

export default function Model() {
  const model = useLoad('model', api.model)
  return (
    <>
      <PageHead eyebrow="Model report" title="How good are the forecasts?">
        <p className="note">Every score below comes from predicting a race using only what happened before it.</p>
      </PageHead>
      <Status {...model} hasData={Boolean(model.data)} />
      {model.data && <Report data={model.data} />}
    </>
  )
}

function Report({ data }) {
  const { test, comparison, weights, races, season } = data
  const [current, previous] = comparison
  return (
    <>
      <div className="stats big">
        <Stat label={`Winner picked, ${season}`} value={`${test.winner_hits} of ${test.races}`} />
        <Stat label="Winner in the top three picks" value={`${test.top3_hits} of ${test.races}`} />
        <Stat label="Average miss on finishing position" value={test.finish_error.toFixed(2)} detail="places" />
        <Stat label="Races learned from" value={data.races_trained_on} detail={`${data.entries_trained_on.toLocaleString()} entries`} />
      </div>

      <Panel title="Against the alternatives" note="Log loss measures how much probability went to the real winner. Lower is better.">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Model</th>
                {Object.keys(current.by_season).map((y) => <th key={y} className="right">{y} log loss</th>)}
                <th className="right">All three</th>
                <th className="right">Winners picked</th>
                <th className="right">Winner in top 3</th>
              </tr>
            </thead>
            <tbody>
              {comparison.map((c) => (
                <tr key={c.name}>
                  <th>{c.name}</th>
                  {Object.entries(c.by_season).map(([y, s]) => <td key={y} className="right num">{s.log_loss.toFixed(3)}</td>)}
                  <td className="right num">{c.log_loss.toFixed(3)}</td>
                  <td className="right num">{c.winner_hits}/{c.races}</td>
                  <td className="right num">{c.top3_hits}/{c.races}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          On {season}, the previous model put more probability on the actual winners ({previous.by_season[season].log_loss.toFixed(3)} against {current.by_season[season].log_loss.toFixed(3)}). This model replaced it because
          one set of strengths produces every number, so win, podium and expected finish can no longer contradict each other. Settings were tuned on the two seasons before {season}, which flatters this model in those columns.
        </p>
      </Panel>

      <div className="columns even">
        <Panel title="Are the percentages honest?" note={`Podium chances in ${season}, grouped by size. The two bars in each row should match.`}>
          <table>
            <thead>
              <tr><th>Forecast and outcome</th><th className="right">Said</th><th className="right">Happened</th><th className="right">Cases</th></tr>
            </thead>
            <tbody>
              {test.calibration.map((c) => (
                <tr key={c.predicted}>
                  <td className="pair">
                    <i style={{ width: `${c.predicted * 100}%` }} />
                    <i className="observed" style={{ width: `${c.observed * 100}%` }} />
                  </td>
                  <td className="right num">{percent(c.predicted)}</td>
                  <td className="right num">{percent(c.observed)}</td>
                  <td className="right num">{c.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <Panel title="What it weighs" note="Share of the model’s total weight.">
          <ul className="weights">
            {Object.entries(weights).sort((a, b) => b[1] - a[1]).map(([name, share]) => (
              <li key={name}>
                <span>{name}</span>
                <span className="meter-track"><span style={{ width: `${share * 100}%` }} /></span>
                <span className="num">{percent(share)}</span>
              </li>
            ))}
          </ul>
          <h3>How it works</h3>
          <p>
            Each driver gets one strength score from grid slot, qualifying gap, recent form and circuit record. A Plackett-Luce ranking model turns the scores into finishing orders, simulated 20,000 times with a separate chance of retiring.
          </p>
          <h3>What it cannot see</h3>
          <p>Weather, upgrades, grid penalties announced late, team orders and first-lap incidents.</p>
        </Panel>
      </div>

      <Panel title={`Every ${season} race`}>
        <div className="table-scroll">
          <table>
            <thead>
              <tr><th>Race</th><th>Model’s pick</th><th>Winner</th><th className="right">Chance given to winner</th><th className="right">Winner’s rank</th></tr>
            </thead>
            <tbody>
              {races.map((r) => (
                <tr key={r.round}>
                  <td><span className="num note">R{r.round}</span> {raceName(r.race_name)}</td>
                  <td><b>{r.favourite}</b> <span className="num note">{percent(r.favourite_chance)}</span></td>
                  <td><b>{r.winner}</b></td>
                  <td className="right num">{percent(r.winner_chance)}</td>
                  <td className={`right num ${r.winner_rank === 1 ? 'best' : ''}`}>{r.winner_rank}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  )
}
