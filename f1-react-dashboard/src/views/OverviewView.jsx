import {
  Activity,
  ArrowRight,
  Award,
  CheckCircle2,
  Database,
  Flag,
  Play,
  Target,
  TrendingUp,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { CustomTooltip } from '../components/CustomTooltip'
import { DriverAvatar } from '../components/DriverAvatar'
import { StatCard } from '../components/StatCard'

export function OverviewView({ overview, loading, onNavigate, onInspectRace }) {
  if (loading && !overview) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div className="skeleton" style={{ height: 170 }} />
        <div className="grid-kpi">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ height: 112 }} />
          ))}
        </div>
        <div className="grid-asym">
          <div className="skeleton" style={{ height: 320 }} />
          <div className="skeleton" style={{ height: 320 }} />
        </div>
      </div>
    )
  }

  if (!overview) {
    return (
      <div className="panel" style={{ textAlign: 'center', padding: 48 }}>
        <h3 style={{ marginBottom: 8 }}>Waiting for Pitwall API</h3>
        <p style={{ color: 'var(--text-secondary)' }}>
          Start the FastAPI backend (`python backend/main.py --serve`) to load real 2022–2026 F1 predictions and standings.
        </p>
      </div>
    )
  }

  const {
    season,
    completed_rounds,
    driver_leader,
    constructor_leader,
    top_predictions = [],
    top_constructors = [],
    featured_circuit,
    recent_winners = [],
    model_summary,
  } = overview

  const best = model_summary?.best_metrics || {}
  const maxConsPts = top_constructors[0]?.points || 1

  const winChartData = top_predictions.map((d) => ({
    code: d.driver_code,
    name: d.driver_name,
    team: d.team_name,
    win: d.win_probability,
    podium: d.podium_probability,
    color: d.team_color,
  }))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Hero Banner */}
      <section className="hero-banner">
        <div>
          <span className="eyebrow">
            <span className="status-dot online" />
            {season} Season Complete · {completed_rounds} Rounds Analyzed
          </span>
          <h1 className="hero-title">
            Formula 1 Race Prediction &amp; Strategy Analytics
          </h1>
          <p className="hero-desc">
            Leak-free <strong style={{ color: 'var(--text-primary)' }}>{model_summary?.selected_model}</strong> ({model_summary?.model_version || 'v2.1'})
            trained on <strong style={{ color: 'var(--text-primary)' }}>{model_summary?.dataset_races} Grands Prix</strong> ({model_summary?.dataset_rows?.toLocaleString()} entries)
            with pre-race qualifying gaps, OpenF1 car telemetry, real GPS track geometry, and Monte Carlo strategy simulation.
          </p>
          <div className="hero-actions">
            <button className="btn btn-primary" onClick={() => onNavigate('predictor')}>
              <Target size={15} /> Open Race Predictor <ArrowRight size={14} />
            </button>
            <button className="btn btn-secondary" onClick={() => onNavigate('telemetry')}>
              <Activity size={15} /> Car Telemetry HUD
            </button>
            <button className="btn btn-ghost" onClick={() => onNavigate('simulator')}>
              <Play size={15} /> Monte Carlo Sim
            </button>
          </div>
        </div>

        {driver_leader && (
          <div className="hero-side-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span className="field-label">{season} World Champion</span>
              <span className="badge badge-teal">P1 · {driver_leader.wins} Wins</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <DriverAvatar
                name={driver_leader.driver_name}
                code={driver_leader.driver_code}
                number={driver_leader.driver_number}
                portraitUrl={driver_leader.portrait_url}
                teamColor={driver_leader.team_color}
                size={58}
              />
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 700 }}>
                  {driver_leader.driver_name}
                </div>
                <div style={{ fontSize: 12.5, color: driver_leader.team_color, fontWeight: 600 }}>
                  {driver_leader.team_name}
                </div>
                <div className="mono" style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
                  {driver_leader.points} PTS
                </div>
              </div>
            </div>
            {constructor_leader && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderTop: '1px solid var(--border-subtle)',
                  paddingTop: 10,
                  fontSize: 12,
                }}
              >
                <span style={{ color: 'var(--text-muted)' }}>Constructors&apos; Title</span>
                <span className="mono" style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                  <span
                    className="team-stripe"
                    style={{ height: 11, background: constructor_leader.team_color }}
                  />
                  {constructor_leader.team_name} · {constructor_leader.points}
                </span>
              </div>
            )}
          </div>
        )}
      </section>

      {/* KPI Strip */}
      <div className="grid-kpi">
        <StatCard
          label="Model Win ROC-AUC"
          value={best.win_roc_auc_late2026 ? best.win_roc_auc_late2026.toFixed(3) : '—'}
          sub={`Late-2026 holdout · Podium AUC ${best.podium_roc_auc_late2026?.toFixed(3) ?? '—'}`}
          icon={TrendingUp}
          accent="#00e676"
        />
        <StatCard
          label="Top-3 Winner Hit Rate"
          value={best.walkforward_2026_top3_pct ? `${best.walkforward_2026_top3_pct}%` : '—'}
          sub={`${best.walkforward_2026_top3_hits ?? 0} of ${best.walkforward_2026_races ?? 0} GPs in 2026 walk-forward`}
          icon={Target}
          accent="#00d2be"
        />
        <StatCard
          label="Finish Position MAE"
          value={best.walkforward_2026_mae ? `±${best.walkforward_2026_mae}` : '—'}
          sub={`Avg position error · Top-1 pick ${best.walkforward_2026_top1_pct ?? '—'}%`}
          icon={Activity}
          accent="#f5a623"
        />
        <StatCard
          label="Training Dataset"
          value={model_summary?.dataset_races ?? '—'}
          sub={`${model_summary?.dataset_rows?.toLocaleString() ?? 0} entries · ${model_summary?.feature_count ?? 0} pre-race features`}
          icon={Database}
          accent="#e10600"
        />
      </div>

      {/* Main Analytics Row */}
      <div className="grid-asym">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">
                <Flag size={16} color="#e10600" />
                Win Probability Forecast — {featured_circuit?.name || 'Next GP'}
              </h2>
              <p className="panel-desc">
                Normalized full-grid forecast using current 2026 form &amp; circuit affinity (sum = 100%).
              </p>
            </div>
            <button className="btn btn-sm btn-ghost" onClick={() => onNavigate('predictor')}>
              Customize Grid <ArrowRight size={13} />
            </button>
          </div>
          <div style={{ width: '100%', height: 290 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={winChartData} layout="vertical" margin={{ top: 4, right: 20, left: 4, bottom: 4 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fill: '#687082', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  axisLine={false}
                  tickLine={false}
                  unit="%"
                />
                <YAxis
                  dataKey="code"
                  type="category"
                  tick={{ fill: '#f4f5f7', fontSize: 12, fontFamily: 'JetBrains Mono', fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                  width={46}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                  content={<CustomTooltip valueFormatter={(v) => `${Number(v).toFixed(2)}%`} />}
                />
                <Bar dataKey="win" name="Win Probability" radius={[0, 6, 6, 0]} barSize={19}>
                  {winChartData.map((entry) => (
                    <Cell key={entry.code} fill={entry.color} fillOpacity={0.92} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">
                <Award size={16} color="#f5a623" />
                {season} Constructors&apos; Battle
              </h2>
              <p className="panel-desc">Official season points distribution across top 6 teams.</p>
            </div>
            <button className="btn btn-sm btn-ghost" onClick={() => onNavigate('standings')}>
              Full Table <ArrowRight size={13} />
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 8 }}>
            {top_constructors.map((team) => {
              const pct = Math.max(4, (team.points / maxConsPts) * 100)
              return (
                <div key={team.constructor_id}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 6,
                      fontSize: 13,
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', fontWeight: 600 }}>
                      <span className="mono" style={{ width: 22, color: 'var(--text-muted)', fontSize: 11.5 }}>
                        P{team.position}
                      </span>
                      <span className="team-stripe" style={{ background: team.team_color, height: 14 }} />
                      {team.team_name}
                    </span>
                    <span className="mono" style={{ fontWeight: 600, fontSize: 12.5 }}>
                      {team.points} <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>PTS · {team.wins}W</span>
                    </span>
                  </div>
                  <div className="prob-bar-track" style={{ height: 8 }}>
                    <div
                      className="prob-bar-fill"
                      style={{
                        width: `${pct}%`,
                        background: team.team_color,
                      }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
          <div
            style={{
              marginTop: 20,
              padding: '11px 13px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--green-soft)',
              border: '1px solid rgba(0, 230, 118, 0.22)',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 12,
              color: '#b7ffd9',
            }}
          >
            <CheckCircle2 size={16} color="#00e676" style={{ flexShrink: 0 }} />
            <span>
              <strong>Leakage Audit: {model_summary?.leakage_status}.</strong> Pre-race rolling features only — legacy post-race `Points` leakage removed.
            </span>
          </div>
        </div>
      </div>

      {/* Recent 2026 Winners & Out-of-Sample Hits */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Recent {season} Grands Prix &amp; Backtest Checks</h2>
            <p className="panel-desc">Click any completed race to compare out-of-sample pre-race predictions vs actual finishing order.</p>
          </div>
        </div>
        <div className="winners-grid">
          {recent_winners.map((r) => (
            <button
              key={r.round}
              className="winner-chip"
              onClick={() => onInspectRace(season, r.round)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>R{r.round}</span>
                {r.hit_top1 ? (
                  <span className="badge badge-green" style={{ fontSize: 9, padding: '2px 6px' }}>Top-1 Hit</span>
                ) : r.hit_top3 ? (
                  <span className="badge badge-teal" style={{ fontSize: 9, padding: '2px 6px' }}>Top-3 Hit</span>
                ) : (
                  <span className="badge badge-amber" style={{ fontSize: 9, padding: '2px 6px' }}>Upset</span>
                )}
              </div>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                {r.race_name.replace(' Grand Prix', ' GP')}
              </div>
              <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Winner: <strong style={{ color: 'var(--text-primary)' }}>{r.winner_code}</strong>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
