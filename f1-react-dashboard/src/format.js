export const percent = (value) => {
  if (value === 0) return '0%'
  if (value < 0.01) return '<1%'
  return `${Math.round(value * 100)}%`
}

export const lapTime = (seconds) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(3).padStart(6, '0')}`

export const date = (iso) =>
  new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export const raceName = (name) => name.replace(' Grand Prix', ' GP')
