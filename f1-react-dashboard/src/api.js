const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')

async function request(path, body, signal) {
  const response = await fetch(BASE + path, {
    signal,
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch((error) => {
    if (error.name === 'AbortError') throw error
    throw new Error('Cannot reach the API. Is it running?')
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || data === null) {
    throw new Error(typeof data?.detail === 'string' ? data.detail : `The API returned an error (${response.status}).`)
  }
  return data
}

export const api = {
  bootstrap: (signal) => request('/api/bootstrap', null, signal),
  forecast: (body, signal) => request('/api/forecast', body, signal),
  season: (year, signal) => request(`/api/seasons/${year}`, null, signal),
  race: (year, round, signal) => request(`/api/seasons/${year}/races/${round}`, null, signal),
  strategy: (circuit, signal) => request(`/api/strategy/${circuit}`, null, signal),
  simulate: (body) => request('/api/strategy/race', body),
  sessions: (signal) => request('/api/telemetry', null, signal),
  telemetry: (circuit, a, b, signal) => request(`/api/telemetry/${circuit}?a=${a}&b=${b}`, null, signal),
  model: (signal) => request('/api/model', null, signal),
}
