import { useEffect, useEffectEvent, useRef } from 'react'

/**
 * Кріт стоїть ms, тоді onEnd. Кадрів не рахує, тож поле не перемальовується.
 * На паузі відлік спиняється й далі йде з того самого місця.
 */
export function useStand(
  id: number,
  running: boolean,
  ms: number,
  onEnd: () => void,
) {
  const spent = useRef({ id, ms: 0 })
  const end = useEffectEvent(onEnd)
  useEffect(() => {
    if (!running) return
    if (spent.current.id !== id) spent.current = { id, ms: 0 }
    const now = spent.current
    const started = performance.now()
    const timer = setTimeout(() => end(), Math.max(0, ms - now.ms))
    return () => {
      clearTimeout(timer)
      now.ms += performance.now() - started
    }
  }, [id, running, ms])
}
