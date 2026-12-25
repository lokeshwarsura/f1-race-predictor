import { useState } from 'react'

export function DriverAvatar({ name, code, number, portraitUrl, teamColor = '#666', size = 34 }) {
  const [imgFailed, setImgFailed] = useState(false)
  const showImg = Boolean(portraitUrl && !imgFailed)

  return (
    <div
      className="driver-avatar"
      style={{
        width: size,
        height: size,
        '--team-color': teamColor,
        boxShadow: `0 0 0 1px ${teamColor}33`,
      }}
      title={name || code}
    >
      {showImg ? (
        <img
          src={portraitUrl}
          alt={name || code}
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <span
          className="driver-avatar-num"
          style={{
            fontSize: size >= 56 ? 18 : size >= 40 ? 13 : 10.5,
            color: '#f4f5f7',
          }}
        >
          {number ? `${number}` : (code || '?').slice(0, 3)}
        </span>
      )}
    </div>
  )
}
