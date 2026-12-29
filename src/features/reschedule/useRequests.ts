import { useCallback, useEffect, useState } from 'react'
import {
  fetchRequests,
  type MoveRole,
  type RescheduleRequest,
} from './reschedule'

/** Відкриті запити. undefined — завантажуються, null — не вдалося. */
export function useRequests(role: MoveRole, lessonId?: string) {
  const [requests, setRequests] = useState<RescheduleRequest[] | null>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    const load = () =>
      void fetchRequests(role, lessonId).then((found) => {
        // Без інтернету лишаємо відоме.
        if (current) setRequests((before) => found ?? before ?? null)
      })
    const onVisible = () => {
      if (document.visibilityState === 'visible') load()
    }
    load()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      current = false
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [role, lessonId, attempt])

  const reload = useCallback(() => setAttempt((value) => value + 1), [])
  const retry = useCallback(() => {
    setRequests(undefined)
    reload()
  }, [reload])
  return { requests, reload, retry }
}
