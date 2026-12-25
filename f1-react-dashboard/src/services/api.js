const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')

async function request(path, options = {}) {
  const controller = new AbortController()
  const timeoutMs = options.timeoutMs ?? 25000
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    })
    if (!res.ok) {
      let detail = `HTTP ${res.status}`
      try {
        const body = await res.json()
        if (body?.detail) detail = body.detail
      } catch {
        // ignore JSON parse error
      }
      throw new Error(detail)
    }
    return await res.json()
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('Request timed out. Verify the FastAPI backend is running.', { cause: err })
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

export const api = {
  health: () => request('/api/health', { timeoutMs: 8000 }),
  overview: () => request('/api/overview'),
  drivers: () => request('/api/drivers'),
  constructors: () => request('/api/constructors'),
  circuits: () => request('/api/circuits'),
  calendar: (season = 2026) => request(`/api/calendar?season=${season}`),
  standings: (season = 2026) => request(`/api/standings?season=${season}`),
  raceDetail: (season, round) => request(`/api/races/${season}/${round}`),
  predictDriver: (payload) =>
    request('/api/predict/driver', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  predictRace: (payload) =>
    request('/api/predict/race', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  simulateRace: (payload) =>
    request('/api/simulate/race', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 35000,
    }),
  compareDrivers: (payload) =>
    request('/api/compare', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  modelMetrics: () => request('/api/model/metrics'),
  driverAnalytics: (season = 2026) => request(`/api/analytics/drivers?season=${season}`),
  constructorAnalytics: (season = 2026) => request(`/api/analytics/constructors?season=${season}`),
  strategy: (circuitId = 'yas_marina', safetyCarLap = null) =>
    request(`/api/strategy?circuit_id=${encodeURIComponent(circuitId)}${safetyCarLap ? `&safety_car_lap=${safetyCarLap}` : ''}`),
  tires: (circuitId = 'yas_marina') => request(`/api/tires?circuit_id=${encodeURIComponent(circuitId)}`),
  circuitIntelligence: (circuitId) => request(`/api/circuits/${encodeURIComponent(circuitId)}/intelligence`),
  weather: () => request('/api/weather'),
  timing: (lap = null) => request(`/api/timing${lap ? `?lap=${lap}` : ''}`),
  dataSources: () => request('/api/data/sources'),
  telemetryLap: ({ season = 2026, circuit_id, driver1, driver2, fetch_live = false }) => {
    const params = new URLSearchParams({
      season: String(season),
      circuit_id,
      driver1,
      driver2,
      fetch_live: String(fetch_live),
    })
    return request(`/api/telemetry/lap?${params.toString()}`, {
      timeoutMs: fetch_live ? 45000 : 20000,
    })
  },
}
