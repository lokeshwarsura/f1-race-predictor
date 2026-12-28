import { useEffect, useId, useRef, useState } from 'react'

const NONE = []

/**
 * Circuit outline. `segments` colours each mini-sector; `markers` places dots at a
 * fraction (0–1) of the lap; `animate` draws the lap and sends a light round it.
 */
export default function TrackMap({ circuit, segments, markers = NONE, animate = false }) {
  const line = useRef(null)
  const [length, setLength] = useState(0)
  const id = useId()

  useEffect(() => {
    setLength(line.current.getTotalLength())
  }, [circuit.svg_path])

  return (
    <svg className={`track ${animate ? 'animated' : ''}`} viewBox={circuit.viewbox} role="img" aria-label={`${circuit.name} layout`}>
      <path className="track-bed" d={circuit.svg_path} />
      <path key={`line${circuit.svg_path}`} ref={line} id={id} className="track-line" d={circuit.svg_path} pathLength={animate ? 1 : undefined} />
      {segments?.map((color, i) => (
        <path key={i} className="track-segment" style={{ '--team': color }} d={circuit.mini_sectors[i]} />
      ))}
      {circuit.start_point && <circle className="track-start" cx={circuit.start_point[0]} cy={circuit.start_point[1]} r="3.5" />}
      {animate && (
        <circle key={`runner${circuit.svg_path}`} className="track-runner" r="4">
          <animateMotion dur="7s" repeatCount="indefinite">
            <mpath href={`#${id}`} />
          </animateMotion>
        </circle>
      )}
      {length > 0 && markers.length > 0 && <Cars path={line} length={length} markers={markers} />}
    </svg>
  )
}

function Cars({ path, length, markers }) {
  const [points, setPoints] = useState(NONE)
  const key = markers.map((m) => `${m.id}:${m.at.toFixed(4)}`).join()

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- positions come from the rendered SVG
    setPoints(markers.map((m) => ({ ...m, point: path.current.getPointAtLength((((m.at % 1) + 1) % 1) * length) })))
    // `key` stands in for `markers`, which is a new array on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, length, path])

  return points.map((m) => (
    <g key={m.id} style={{ '--team': m.color }}>
      <circle className="track-car" cx={m.point.x} cy={m.point.y} r={m.big ? 6 : 4} />
      {m.label && <text x={m.point.x + 8} y={m.point.y + 3}>{m.label}</text>}
    </g>
  ))
}
