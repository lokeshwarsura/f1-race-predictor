export function CustomTooltip({ active, payload, label, valueSuffix = '', valueFormatter }) {
  if (!active || !payload || !payload.length) return null
  return (
    <div className="chart-tooltip">
      {label !== undefined && label !== null && (
        <div className="chart-tooltip-title">{label}</div>
      )}
      {payload.map((entry, idx) => (
        <div className="chart-tooltip-row" key={`${entry.name}-${idx}`}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)' }}>
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: 2,
                background: entry.color || entry.fill || '#e10600',
              }}
            />
            {entry.name}
          </span>
          <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
            {valueFormatter ? valueFormatter(entry.value, entry.name) : `${entry.value}${valueSuffix}`}
          </span>
        </div>
      ))}
    </div>
  )
}
