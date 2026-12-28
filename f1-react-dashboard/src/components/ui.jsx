import { percent } from '../format.js'

export function Panel({ title, note, actions, children, className = '' }) {
  return (
    <section className={`panel ${className}`}>
      {(title || actions) && (
        <header className="panel-head">
          <div>
            {title && <h2>{title}</h2>}
            {note && <p className="note">{note}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  )
}

export function Segmented({ label, options, value, onChange }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>
          {text}
        </button>
      ))}
    </div>
  )
}

export function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  )
}

export function Status({ error, loading, retry, hasData }) {
  if (error) {
    return (
      <div className="alert" role="alert">
        <span>{error}</span>
        {retry && (
          <button type="button" className="button" onClick={retry}>
            Try again
          </button>
        )}
      </div>
    )
  }
  if (loading && !hasData) return <div className="loading" role="status">Loading…</div>
  return null
}

export function Driver({ color, code, name, team }) {
  return (
    <span className="driver" style={{ '--team': color }}>
      <i aria-hidden="true" />
      <b>{code}</b>
      {name && <span className="driver-name">{name}</span>}
      {team && <span className="driver-team">{team}</span>}
    </span>
  )
}

export function Meter({ value, max = 1, color }) {
  return (
    <span className="meter" style={{ '--team': color }}>
      <span className="meter-track">
        <span style={{ width: `${Math.min(value / max, 1) * 100}%` }} />
      </span>
      <span className="num">{percent(value)}</span>
    </span>
  )
}

export function Stat({ label, value, detail }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <strong>{value}</strong>
      {detail && <span className="note">{detail}</span>}
    </div>
  )
}

const TYRE_LETTER = { SOFT: 'S', MEDIUM: 'M', HARD: 'H', INTERMEDIATE: 'I', WET: 'W' }

export function Tyre({ compound }) {
  return (
    <span className={`tyre tyre-${compound.toLowerCase()}`} title={compound.toLowerCase()}>
      {TYRE_LETTER[compound] || '?'}
    </span>
  )
}

export function Stints({ stints, laps }) {
  return (
    <span className="stints">
      {stints.map((stint, i) => (
        <span key={i} className={`stint tyre-${stint.compound.toLowerCase()}`} style={{ flexGrow: stint.laps, flexBasis: laps ? `${(stint.laps / laps) * 100}%` : 0 }} title={`${stint.compound.toLowerCase()}, ${stint.laps} laps`}>
          {TYRE_LETTER[stint.compound] || '?'} {stint.laps}
        </span>
      ))}
    </span>
  )
}

/** Chance of each finishing position, one column per place. */
export function Distribution({ values, color }) {
  const max = Math.max(...values, 0.01)
  return (
    <div className="distribution" style={{ '--team': color }} role="img" aria-label="Chance of each finishing position">
      {values.map((value, i) => (
        <span key={i} title={`P${i + 1}: ${percent(value)}`}>
          <i style={{ height: `${(value / max) * 100}%` }} />
          <em>{i === 0 || (i + 1) % 5 === 0 ? i + 1 : ''}</em>
        </span>
      ))}
    </div>
  )
}

export function PageHead({ eyebrow, title, children }) {
  return (
    <div className="page-head">
      {eyebrow && <span className="eyebrow">{eyebrow}</span>}
      <h1>{title}</h1>
      {children}
    </div>
  )
}

/** Circular gauge for one headline probability. */
export function Ring({ value, color, label }) {
  return (
    <div className="ring" style={{ '--team': color }} role="img" aria-label={`${percent(value)} ${label}`}>
      <svg viewBox="0 0 120 120">
        <circle cx="60" cy="60" r="52" />
        <circle className="ring-value" cx="60" cy="60" r="52" pathLength="1" style={{ strokeDasharray: `${value} 1` }} />
      </svg>
      <div>
        <strong>{percent(value)}</strong>
        <span>{label}</span>
      </div>
    </div>
  )
}
