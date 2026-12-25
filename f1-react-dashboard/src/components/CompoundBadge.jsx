import { COMPOUND_META } from '../utils/compounds'

export function CompoundBadge({ compound = 'MEDIUM', showLabel = false }) {
  const meta = COMPOUND_META[(compound || '').toUpperCase()] || COMPOUND_META.MEDIUM
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <span
        className="compound-badge"
        style={{ color: meta.color }}
        title={meta.label}
      >
        {meta.letter}
      </span>
      {showLabel && (
        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{meta.label}</span>
      )}
    </span>
  )
}
