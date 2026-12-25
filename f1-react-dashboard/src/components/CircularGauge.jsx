export function CircularGauge({ value, max = 100, unit = '', color = '#00d2be', size = 64 }) {
  const pct = Math.max(0, Math.min(1, value / Math.max(max, 1)))
  const stroke = 4.5
  const r = (size - stroke * 2) / 2
  const circ = 2 * Math.PI * r
  const dashOffset = circ * (1 - pct)

  return (
    <div style={{ position: 'relative', width: size, height: size, display: 'grid', placeItems: 'center' }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.09)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 0.18s linear' }}
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          lineHeight: 1.05,
        }}
      >
        <span className="mono" style={{ fontSize: size >= 64 ? 14 : 12, fontWeight: 700, color: '#eef4f5' }}>
          {Math.round(value)}
        </span>
        {unit && (
          <span className="mono" style={{ fontSize: 8.5, color: 'var(--text-muted)', letterSpacing: '0.06em' }}>
            {unit}
          </span>
        )}
      </div>
    </div>
  )
}
