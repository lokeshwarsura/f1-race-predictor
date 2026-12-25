import { useEffect, useRef, useState } from 'react'

const SECTOR_COLORS = ['#ff3b30', '#3b82f6', '#eab308']

export function TrackMapSvg({
  svgPath,
  viewbox = '0 0 340 200',
  sectorPaths = [],
  miniSectors = [],
  startPoint = null,
  dominance = [],
  dominanceColors = {},
  showSectors = false,
  circuitName,
  cars = [],
  highlightedDriverId = null,
  height = 200,
  flagStatus = 'GREEN',
}) {
  const pathRef = useRef(null)
  const [dotCoords, setDotCoords] = useState([])

  useEffect(() => {
    const el = pathRef.current
    if (!el || !cars.length) {
      return
    }
    let totalLen = 0
    try {
      totalLen = el.getTotalLength()
    } catch {
      return
    }
    if (!totalLen) return

    const next = cars
      .filter((c) => c.status !== 'DNF')
      .slice(0, 12)
      .map((c) => {
        const frac = ((c.track_progress ?? 0) % 1 + 1) % 1
        const pt = el.getPointAtLength(frac * totalLen)
        return {
          driver_id: c.driver_id,
          code: c.driver_code,
          color: c.team_color || '#fff',
          x: pt.x,
          y: pt.y,
          position: c.position,
        }
      })
    setDotCoords(next)
  }, [svgPath, cars])

  const renderedDots = cars.length ? dotCoords : []
  const strokeAccent =
    flagStatus === 'SAFETY CAR'
      ? '#F5A623'
      : flagStatus === 'CHECKERED'
        ? '#00E676'
        : 'rgba(255,255,255,0.24)'

  const hasDominance = miniSectors.length > 0 && dominance.length > 0
  const hasSectors = showSectors && sectorPaths.length === 3 && !hasDominance

  return (
    <div className="track-map-wrap" style={{ minHeight: height }}>
      <svg
        viewBox={viewbox}
        style={{ width: '100%', height: height - 18, maxWidth: 560, overflow: 'visible' }}
        role="img"
        aria-label={circuitName || 'Circuit track map'}
      >
        <defs>
          <filter id="glowSoft" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Tarmac halo */}
        <path
          d={svgPath}
          fill="none"
          stroke="rgba(0,0,0,0.72)"
          strokeWidth="12"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Reference geometry path (always mounted for getPointAtLength) */}
        <path
          ref={pathRef}
          d={svgPath}
          fill="none"
          stroke={hasDominance || hasSectors ? 'rgba(255,255,255,0.08)' : strokeAccent}
          strokeWidth={hasDominance || hasSectors ? '6.5' : '6'}
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Sector 1/2/3 colored overlay */}
        {hasSectors &&
          sectorPaths.map((sp, i) => (
            <path
              key={`sec-${i}`}
              d={sp}
              fill="none"
              stroke={SECTOR_COLORS[i]}
              strokeWidth="4.6"
              strokeOpacity="0.88"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}

        {/* Mini-sector Track Dominance overlay */}
        {hasDominance &&
          miniSectors.map((mp, i) => {
            const dom = dominance[i]
            const segColor = dom ? (dominanceColors[dom.winner_code] || '#ffffff') : 'rgba(255,255,255,0.2)'
            return (
              <path
                key={`dom-${i}`}
                d={mp}
                fill="none"
                stroke={segColor}
                strokeWidth="5.4"
                strokeOpacity="0.95"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )
          })}

        {/* Center racing line */}
        {!hasDominance && !hasSectors && (
          <path
            d={svgPath}
            fill="none"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="1"
            strokeDasharray="4 6"
            strokeLinejoin="round"
          />
        )}

        {/* Start/Finish marker */}
        {startPoint && (
          <g transform={`translate(${startPoint[0]}, ${startPoint[1]})`}>
            <circle r="4.8" fill="#090a0e" stroke="#f4f5f7" strokeWidth="1.8" />
            <circle r="1.8" fill="#e10600" />
          </g>
        )}

        {/* Animated race cars */}
        {[...renderedDots].reverse().map((dot) => {
          const isFocus = highlightedDriverId === dot.driver_id || dot.position === 1
          return (
            <g
              key={dot.driver_id}
              transform={`translate(${dot.x}, ${dot.y})`}
              style={{ transition: 'transform 0.35s linear' }}
            >
              {isFocus && <circle r="10.5" fill={dot.color} opacity="0.26" />}
              <circle
                r={isFocus ? 5.8 : 4.1}
                fill={dot.color}
                stroke="#090a0e"
                strokeWidth="1.6"
                filter={isFocus ? 'url(#glowSoft)' : undefined}
              />
              {(isFocus || dot.position <= 3) && (
                <text
                  y="-9.5"
                  textAnchor="middle"
                  fill="#F4F5F7"
                  fontSize="8.5"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  {dot.code}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
