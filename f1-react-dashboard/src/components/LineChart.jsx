import { useState } from 'react'
import { useWidth } from '../hooks.js'

const PAD = { left: 46, right: 12, top: 10, bottom: 24 }

function ticks(min, max, count) {
  const raw = (max - min) / count || 1
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw)
  const out = []
  for (let t = Math.ceil(min / step) * step; t <= max + step * 1e-6; t += step) out.push(Number(t.toFixed(6)))
  return out
}

/**
 * series: [{ id, label, color, values, dashed }]. Pass `index` and `onIndex` to share the
 * crosshair between charts.
 */
export default function LineChart({ x, series, height = 220, yDomain, yFormat = String, xFormat = String, xLabel, index, onIndex, endLabels, label }) {
  const [ref, width] = useWidth()
  const [own, setOwn] = useState(null)
  const active = index === undefined ? own : index
  const setActive = onIndex || setOwn

  const all = series.flatMap((s) => s.values)
  const [lo, hi] = yDomain || [Math.min(...all, 0), Math.max(...all)]
  const right = endLabels ? 44 : PAD.right
  const innerW = Math.max(width - PAD.left - right, 10)
  const innerH = height - PAD.top - PAD.bottom
  const x0 = x[0]
  const span = x[x.length - 1] - x0 || 1
  const px = (v) => PAD.left + ((v - x0) / span) * innerW
  const py = (v) => PAD.top + innerH - ((v - lo) / (hi - lo || 1)) * innerH

  const move = (event) => {
    const box = event.currentTarget.getBoundingClientRect()
    const target = x0 + ((event.clientX - box.left - PAD.left) / innerW) * span
    let best = 0
    for (let i = 1; i < x.length; i++) if (Math.abs(x[i] - target) < Math.abs(x[best] - target)) best = i
    setActive(best)
  }

  // Spread end labels apart so they never overlap.
  const labels = endLabels ? series.map((s) => ({ ...s, y: py(s.values[s.values.length - 1]) })).sort((a, b) => a.y - b.y) : []
  for (let i = 1; i < labels.length; i++) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + 13)

  return (
    <figure className="chart" ref={ref}>
      {series.length > 1 && (
        <figcaption className="legend">
          {series.map((s) => (
            <span key={s.id} style={{ '--team': s.color }}>
              <i className={s.dashed ? 'dashed' : ''} />
              {s.label}
              {active !== null && <b className="num">{yFormat(s.values[active])}</b>}
            </span>
          ))}
        </figcaption>
      )}
      {width > 0 && (
        <svg width={width} height={height} onPointerMove={move} onPointerLeave={() => setActive(null)} role="img" aria-label={label}>
          {ticks(lo, hi, 4).map((t) => (
            <g key={t}>
              <line className="grid-line" x1={PAD.left} x2={PAD.left + innerW} y1={py(t)} y2={py(t)} />
              <text x={PAD.left - 8} y={py(t) + 4} textAnchor="end">{yFormat(t)}</text>
            </g>
          ))}
          {ticks(x0, x0 + span, Math.max(Math.floor(innerW / 90), 2)).map((t) => (
            <text key={t} x={px(t)} y={height - 6} textAnchor="middle">{xFormat(t)}</text>
          ))}
          {series.map((s) => (
            <path key={s.id} className={`series ${s.dashed ? 'dashed' : ''}`} style={{ '--team': s.color }} d={s.values.map((v, i) => `${i ? 'L' : 'M'}${px(x[i]).toFixed(1)} ${py(v).toFixed(1)}`).join('')} />
          ))}
          {labels.map((s) => (
            <text key={s.id} className="end-label" x={PAD.left + innerW + 6} y={s.y + 4}>{s.label}</text>
          ))}
          {active !== null && active < x.length && (
            <g>
              <line className="crosshair" x1={px(x[active])} x2={px(x[active])} y1={PAD.top} y2={PAD.top + innerH} />
              {series.map((s) => (
                <circle key={s.id} className="dot" style={{ '--team': s.color }} cx={px(x[active])} cy={py(s.values[active])} r="4" />
              ))}
              <text className="readout" x={Math.min(Math.max(px(x[active]), PAD.left + 40), PAD.left + innerW - 40)} y={PAD.top + 10} textAnchor="middle">
                {xLabel ? xLabel(x[active]) : xFormat(x[active])}
                {series.length === 1 ? ` · ${yFormat(series[0].values[active])}` : ''}
              </text>
            </g>
          )}
        </svg>
      )}
    </figure>
  )
}
