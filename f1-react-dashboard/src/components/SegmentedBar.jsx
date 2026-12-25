export function SegmentedBar({ label, value, max, color, showRedline = false, ticks = [], valueText }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(max, 1)) * 100))

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
        <span className="hud-label" style={{ marginBottom: 0, fontSize: 10 }}>{label}</span>
        {valueText && <span className="mono" style={{ fontSize: 11.5, fontWeight: 700, color: '#eef4f5' }}>{valueText}</span>}
      </div>
      <div className="hud-seg-track">
        <div
          className="hud-seg-fill"
          style={{
            width: `${showRedline ? Math.min(pct, 86) : pct}%`,
            background: color,
          }}
        />
        {showRedline && <div className="hud-seg-redline" />}
      </div>
      {ticks.length > 0 && (
        <div className="hud-seg-ticks">
          {ticks.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
      )}
    </div>
  )
}
