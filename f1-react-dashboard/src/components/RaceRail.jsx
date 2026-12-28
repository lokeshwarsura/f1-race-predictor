import { useEffect, useRef } from 'react'

/** The season as a scrollable timeline; click a round to open it. */
export default function RaceRail({ races, selected, onSelect }) {
  const rail = useRef(null)

  useEffect(() => {
    const box = rail.current
    const item = box.querySelector('[aria-pressed="true"]')
    if (item) box.scrollTo({ left: item.offsetLeft - box.clientWidth / 2 + item.clientWidth / 2 })
  }, [selected])

  const step = (direction) => rail.current.scrollBy({ left: direction * rail.current.clientWidth * 0.8, behavior: 'smooth' })

  return (
    <div className="rail-wrap">
      <button type="button" className="rail-arrow" onClick={() => step(-1)} aria-label="Earlier races">‹</button>
      <ol className="rail" ref={rail}>
        {races.map((r) => (
          <li key={r.round}>
            <button type="button" aria-pressed={r.round === selected} onClick={() => onSelect(r.round)} title={r.race_name}>
              <span>R{String(r.round).padStart(2, '0')}</span>
              <b>{r.locality}</b>
            </button>
          </li>
        ))}
      </ol>
      <button type="button" className="rail-arrow" onClick={() => step(1)} aria-label="Later races">›</button>
    </div>
  )
}
