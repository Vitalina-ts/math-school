import { useEffect, useState } from 'react'

/** Після згорнутої вкладки рух іде далі, а не перестрибує в кінець. */
const longestFrame = 100

/**
 * Скільки мілісекунд минуло для id, до limit. На паузі стоїть.
 * Новий id починає з нуля, а кадри попереднього скасовано.
 */
export function useClock(id: string, running: boolean, limit: number) {
  const [clock, setClock] = useState({ id, ms: 0 })
  const ms = clock.id === id ? clock.ms : 0
  const active = running && ms < limit

  useEffect(() => {
    if (!active) return
    let last: number | undefined
    let frame = requestAnimationFrame(function tick(now) {
      const passed = Math.min(longestFrame, now - (last ?? now))
      last = now
      setClock((current) => ({
        id,
        ms: Math.min(limit, (current.id === id ? current.ms : 0) + passed),
      }))
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [id, active, limit])

  return ms
}
