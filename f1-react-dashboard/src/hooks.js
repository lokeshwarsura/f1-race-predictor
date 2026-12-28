import { useCallback, useEffect, useRef, useState } from 'react'

/** Load data whenever `key` changes. Previous data stays visible while the next loads. */
export function useLoad(key, load) {
  const [state, setState] = useState({ key: null, data: null, error: null })
  const [attempt, setAttempt] = useState(0)
  const loader = useRef(load)
  useEffect(() => {
    loader.current = load
  })
  const wanted = key === null ? null : `${key}#${attempt}`
  useEffect(() => {
    if (wanted === null) return undefined
    const controller = new AbortController()
    loader.current(controller.signal).then(
      (data) => setState({ key: wanted, data, error: null }),
      (error) => error.name !== 'AbortError' && setState((s) => ({ key: wanted, data: s.data, error: error.message })),
    )
    return () => controller.abort()
  }, [wanted])
  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  const loading = wanted !== null && state.key !== wanted
  return { data: state.data, error: loading ? null : state.error, loading, retry }
}

export function useHashPage(pages) {
  const read = () => {
    const id = window.location.hash.slice(1)
    return pages.includes(id) ? id : pages[0]
  }
  const [page, setPage] = useState(read)
  useEffect(() => {
    const onChange = () => {
      setPage(read())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  })
  return page
}

export function useWidth() {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

/** A lap counter that advances while playing and stops on the last step. */
export function usePlayback(length, ms = 280) {
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!playing) return undefined
    const timer = setTimeout(() => {
      if (step >= length - 1) setPlaying(false)
      else setStep(step + 1)
    }, ms)
    return () => clearTimeout(timer)
  }, [playing, step, length, ms])
  const toggle = () => {
    if (!playing && step >= length - 1) setStep(0)
    setPlaying(!playing)
  }
  return { step: Math.min(step, Math.max(length - 1, 0)), setStep, playing, toggle }
}
