import { useEffect, useState } from 'react'
import { CheckCircle2, Cpu, Database, Layers, ShieldCheck } from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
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
import { CustomTooltip } from '../components/CustomTooltip'
import { StatCard } from '../components/StatCard'
import { api } from '../services/api'

export function ModelLabView() {
  const [metrics, setMetrics] = useState(null)
  const [dataSources, setDataSources] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    Promise.all([api.modelMetrics(), api.dataSources()])
      .then(([m, ds]) => {
        if (!active) return
        setMetrics(m)
        setDataSources(ds?.sources || [])
      })
      .catch(console.error)
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [])

  if (loading && !metrics) return <div className="skeleton" style={{ height: 480 }} />
  if (!metrics) return null

  const best = metrics.best_metrics || {}
  const compareChartData = (metrics.model_comparison || []).map((item) => ({
    model: item.model
      .replace('Grid-Only Baseline', 'Baseline')
      .replace('Logistic Regression', 'LogReg')
      .replace('HistGradientBoosting', 'HistGBM'),
    'Late-2026 AUC': item.late_2026_holdout.roc_auc,
    'Full-2026 AUC': item.full_2026_holdout.roc_auc,
  }))

  // Build aligned ROC plot dataset
  const rocKeys = Object.keys(metrics.roc_curves || {})
  const rocData = Array.from({ length: 21 }, (_, idx) => {
    const fprTarget = idx / 20
    const row = { fpr: Number(fprTarget.toFixed(2)), Random: Number(fprTarget.toFixed(2)) }
    rocKeys.forEach((k) => {
      const pts = metrics.roc_curves[k] || []
      const closest = pts.reduce((a, b) => (Math.abs(b.fpr - fprTarget) < Math.abs(a.fpr - fprTarget) ? b : a), pts[0] || { fpr: 0, tpr: 0 })
      row[k] = closest?.tpr ?? fprTarget
    })
    return row
  })

  const calData = (metrics.calibration_curve || []).map((pt) => ({ ...pt, ideal: pt.predicted }))
  const topFeatures = (metrics.feature_importances || []).slice(0, 12)
  const brierSkill = best.brier_skill_vs_grid_baseline

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="grid-kpi">
        <StatCard
          label="Selected Model"
          value={metrics.selected_model === 'Logistic Regression' ? 'LogReg' : metrics.selected_model}
          sub={`${metrics.model_version || 'v2.1'} · Quali gaps: ${metrics.qualifying_features_enabled ? 'Enabled' : 'Fallback'}`}
          icon={Cpu}
          accent="#e10600"
        />
        <StatCard
          label="Win AUC (Late 2026)"
          value={best.win_roc_auc_late2026?.toFixed(3)}
          sub={`Log Loss ${best.win_log_loss_late2026} · Brier ${best.win_brier_late2026}`}
          icon={ShieldCheck}
          accent="#00e676"
        />
        <StatCard
          label="Brier Skill vs Baseline"
          value={brierSkill !== undefined ? `${brierSkill >= 0 ? '+' : ''}${(brierSkill * 100).toFixed(1)}%` : '—'}
          sub="Skill lift over Grid-Only Logistic baseline"
          icon={Layers}
          accent="#00d2be"
        />
        <StatCard
          label="Dataset Coverage"
          value={metrics.dataset_races}
          sub={`${metrics.dataset_rows?.toLocaleString()} rows · ${metrics.feature_count} pre-race features`}
          icon={Database}
          accent="#f5a623"
        />
      </div>

      <div className="panel" style={{ borderColor: 'rgba(0, 230, 118, 0.25)', background: 'linear-gradient(120deg, rgba(0,230,118,0.06), rgba(15,17,24,0.96) 55%)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
          <CheckCircle2 size={22} color="#00e676" style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h3 style={{ fontSize: 16 }}>Data Leakage Audit: {metrics.leakage_audit?.status}</h3>
              <span className="badge badge-green">Strictly Pre-Race Features</span>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              <strong>Legacy issue fixed:</strong> {metrics.leakage_audit?.legacy_bug_fixed}
            </p>
            <p style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              {metrics.leakage_audit?.methodology} {metrics.leakage_audit?.validation_scheme}
            </p>
          </div>
        </div>
      </div>

      {/* Model Benchmarks & Feature Importances */}
      <div className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Model Benchmark vs Naive Baseline</h2>
              <p className="panel-desc">Full-2026 tests regulation reset transfer; Late-2026 tests steady mid-season deployment.</p>
            </div>
          </div>
          <div style={{ width: '100%', height: 220, marginBottom: 14 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={compareChartData} margin={{ top: 8, right: 12, left: -12, bottom: 2 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="model" tick={{ fill: '#cbd2e1', fontSize: 11, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0.7, 1]} tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip valueFormatter={(v) => Number(v).toFixed(4)} />} />
                <Legend wrapperStyle={{ fontSize: 11.5 }} />
                <Bar dataKey="Full-2026 AUC" fill="#4c8dff" radius={[4, 4, 0, 0]} barSize={20} />
                <Bar dataKey="Late-2026 AUC" fill="#00e676" radius={[4, 4, 0, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th className="num-col">Acc</th>
                  <th className="num-col">Prec</th>
                  <th className="num-col">Rec</th>
                  <th className="num-col">F1</th>
                  <th className="num-col">AUC</th>
                  <th className="num-col">LogLoss</th>
                  <th className="num-col">Brier</th>
                </tr>
              </thead>
              <tbody>
                {metrics.model_comparison.map((row) => {
                  const m = row.late_2026_holdout
                  const selected = row.model === metrics.selected_model
                  return (
                    <tr key={row.model} className={selected ? 'selected-row' : ''}>
                      <td style={{ fontWeight: 600 }}>
                        {row.model}{' '}
                        {selected && <span className="badge badge-teal" style={{ fontSize: 9, padding: '1px 5px', marginLeft: 4 }}>Active</span>}
                        {row.is_baseline && <span className="badge badge-neutral" style={{ fontSize: 9, padding: '1px 5px', marginLeft: 4 }}>Baseline</span>}
                      </td>
                      <td className="num-col">{m.accuracy !== undefined ? `${m.accuracy}%` : '—'}</td>
                      <td className="num-col">{m.precision !== undefined ? `${m.precision}%` : '—'}</td>
                      <td className="num-col">{m.recall !== undefined ? `${m.recall}%` : '—'}</td>
                      <td className="num-col">{m.f1_score !== undefined ? `${m.f1_score}%` : '—'}</td>
                      <td className="num-col">{m.roc_auc.toFixed(3)}</td>
                      <td className="num-col">{m.log_loss.toFixed(3)}</td>
                      <td className="num-col">{m.brier_score.toFixed(3)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Top Pre-Race Feature Importances</h2>
              <p className="panel-desc">Relative contribution (%) across {metrics.feature_count} leak-free features.</p>
            </div>
          </div>
          <div style={{ width: '100%', height: 390 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topFeatures} layout="vertical" margin={{ top: 4, right: 18, left: 6, bottom: 4 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" horizontal={false} />
                <XAxis type="number" tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} unit="%" />
                <YAxis dataKey="label" type="category" tick={{ fill: '#cbd2e1', fontSize: 11 }} axisLine={false} tickLine={false} width={160} />
                <Tooltip content={<CustomTooltip valueFormatter={(v) => `${Number(v).toFixed(2)}%`} />} />
                <Bar dataKey="importance" name="Importance" fill="#e10600" radius={[0, 5, 5, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* ROC Curve & Calibration Reliability */}
      <div className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">ROC Curves (Full-2026 Unseen Season)</h2>
              <p className="panel-desc">True Positive Rate vs False Positive Rate compared to random chance.</p>
            </div>
          </div>
          <div style={{ width: '100%', height: 245 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rocData} margin={{ top: 6, right: 16, left: -14, bottom: 2 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="fpr" tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 1]} tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip valueFormatter={(v) => Number(v).toFixed(3)} />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="Random" stroke="rgba(255,255,255,0.22)" strokeDasharray="4 4" dot={false} strokeWidth={1.2} />
                {rocKeys.includes('Grid-Only Baseline') && <Line type="monotone" dataKey="Grid-Only Baseline" stroke="#f5a623" dot={false} strokeWidth={1.8} />}
                {rocKeys.includes('Logistic Regression') && <Line type="monotone" dataKey="Logistic Regression" stroke="#00e676" dot={false} strokeWidth={2.2} />}
                {rocKeys.includes('XGBoost') && <Line type="monotone" dataKey="XGBoost" stroke="#4c8dff" dot={false} strokeWidth={2.1} />}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Probability Calibration (Reliability Curve)</h2>
              <p className="panel-desc">Observed win frequency vs predicted probability quantiles (ideal = diagonal).</p>
            </div>
          </div>
          <div style={{ width: '100%', height: 245 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={calData} margin={{ top: 6, right: 16, left: -14, bottom: 2 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="predicted" tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} unit="%" axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} unit="%" axisLine={false} tickLine={false} />
                <ReferenceLine y={0} stroke="rgba(255,255,255,0.1)" />
                <Tooltip content={<CustomTooltip valueFormatter={(v) => `${Number(v).toFixed(1)}%`} />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="ideal" name="Perfect Calibration" stroke="rgba(255,255,255,0.28)" strokeDasharray="4 4" dot={false} />
                <Line type="monotone" dataKey="observed" name="Observed Win Rate" stroke="#00d2be" strokeWidth={2.4} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 2026 Expected vs Actual Points & Grid Conversion */}
      <div className="grid-asym">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">2026 Expected vs Actual Points (Walk-Forward)</h2>
              <p className="panel-desc">Out-of-sample residual analysis showing who outperformed pre-race expectations.</p>
            </div>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Driver</th>
                  <th className="num-col">Races</th>
                  <th className="num-col">xWins</th>
                  <th className="num-col">Wins</th>
                  <th className="num-col">xPts</th>
                  <th className="num-col">Actual</th>
                  <th className="num-col">Δ Pts</th>
                </tr>
              </thead>
              <tbody>
                {(metrics.expected_vs_actual_2026 || []).map((r) => (
                  <tr key={r.driver_id}>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                        <span className="team-stripe" style={{ background: r.team_color, height: 14 }} />
                        <strong>{r.driver_name}</strong>
                      </span>
                    </td>
                    <td className="num-col">{r.races}</td>
                    <td className="num-col">{r.expected_wins.toFixed(2)}</td>
                    <td className="num-col">{r.actual_wins}</td>
                    <td className="num-col">{r.expected_points.toFixed(0)}</td>
                    <td className="num-col" style={{ fontWeight: 700 }}>{r.actual_points.toFixed(0)}</td>
                    <td className="num-col" style={{ color: r.points_over_expected >= 0 ? 'var(--green)' : '#ff6961', fontWeight: 600 }}>
                      {r.points_over_expected >= 0 ? '+' : ''}{r.points_over_expected.toFixed(0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Grid-to-Result Conversion</h2>
              <p className="panel-desc">Empirical win, podium &amp; points rates (2022–2026).</p>
            </div>
          </div>
          <div style={{ width: '100%', height: 245, marginBottom: 14 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={metrics.grid_conversion_curve} margin={{ top: 8, right: 12, left: -16, bottom: 2 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="grid" tick={{ fill: '#9ca3b2', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} tickFormatter={(v) => `P${v}`} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} unit="%" axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip valueFormatter={(v) => `${v}%`} />} />
                <Area type="monotone" dataKey="points_rate" name="Points Rate" stroke="#4c8dff" fill="#4c8dff" fillOpacity={0.14} strokeWidth={1.8} />
                <Area type="monotone" dataKey="podium_rate" name="Podium Rate" stroke="#00d2be" fill="#00d2be" fillOpacity={0.2} strokeWidth={1.8} />
                <Area type="monotone" dataKey="win_rate" name="Win Rate" stroke="#e10600" fill="#e10600" fillOpacity={0.28} strokeWidth={2.2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Season</th>
                  <th className="num-col">Races</th>
                  <th className="num-col">Winners</th>
                  <th className="num-col">DNF %</th>
                </tr>
              </thead>
              <tbody>
                {(metrics.season_breakdown || []).map((row) => (
                  <tr key={row.season}>
                    <td className="mono" style={{ fontWeight: 700 }}>{row.season}</td>
                    <td className="num-col">{row.races}</td>
                    <td className="num-col">{row.unique_winners}</td>
                    <td className="num-col">{row.dnf_rate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Walk-Forward Accuracy Trend & SQLite Dataset Audit */}
      <div className="grid-2">
        {metrics.walkforward_trend?.length > 0 && (
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">2026 Prediction Accuracy Trend (Walk-Forward)</h2>
                <p className="panel-desc">Train: {metrics.train_period} · Test: {metrics.test_period}</p>
              </div>
            </div>
            <div style={{ width: '100%', height: 225 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={metrics.walkforward_trend} margin={{ top: 6, right: 14, left: -14, bottom: 2 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis dataKey="race" tick={{ fill: '#687082', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fill: '#687082', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip valueSuffix="%" />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="top3_cum_pct" name="Cumulative Top-3 Hit %" stroke="#00d2be" strokeWidth={2.2} dot={false} />
                  <Line type="monotone" dataKey="top1_cum_pct" name="Cumulative Top-1 Hit %" stroke="#00e676" strokeWidth={2.2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Data Lineage &amp; Source Audit (SQLite)</h2>
              <p className="panel-desc">Recorded source provenance, row counts &amp; UTC sync timestamps.</p>
            </div>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Dataset</th>
                  <th>Source</th>
                  <th className="num-col">Rows</th>
                  <th>Updated (UTC)</th>
                </tr>
              </thead>
              <tbody>
                {dataSources.map((s) => (
                  <tr key={s.dataset_key}>
                    <td className="mono" style={{ fontSize: 11.5, fontWeight: 600 }}>{s.dataset_key}</td>
                    <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{s.source_name}</td>
                    <td className="num-col">{s.row_count.toLocaleString()}</td>
                    <td className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>{String(s.updated_at).slice(0, 16).replace('T', ' ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
