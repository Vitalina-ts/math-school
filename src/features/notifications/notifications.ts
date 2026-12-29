import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import { supabase } from '../../lib/supabase'
import type { Notification } from './notificationText'

/** Скільки сповіщень завантажуємо за раз. */
export const pageSize = 30

const person = 'person:profiles!students_id_fkey(first_name, last_name)'
const columns = `id, kind, created_at, read_at, event_at, event_ends_at, lesson_count,
  submission_id, lead_id,
  submission:submissions(student:students(${person}), assignments(title, due_at)),
  student:students(${person}), group:groups(name), lead:leads(name)`

/** Найновіші сповіщення. null — не вдалося завантажити. */
export async function getNotifications(limit: number) {
  if (!supabase) return null
  const { data, error } = await supabase
    .from('notifications')
    .select(columns)
    .order('created_at', { ascending: false })
    .order('id')
    .limit(limit)
  return error ? null : (data as unknown as Notification[])
}

export async function markRead(ids: string[]) {
  if (!supabase) return false
  const { error } = await supabase.rpc('mark_notifications_read', {
    p_ids: ids,
  })
  return !error
}

/** Просить меню перерахувати непрочитані. */
export const UnreadContext = createContext<() => void>(() => {})
export const useRefreshUnread = () => useContext(UnreadContext)

/**
 * Скільки непрочитаних. Перевіряє після переходу між сторінками, повернення на
 * вкладку й щохвилини: нагадування про урок має зʼявитися само.
 */
export function useUnreadCount(pathname: string) {
  const [count, setCount] = useState(0)
  // Відповідь на старіший запит не має замінити новішу.
  const version = useRef(0)

  const refresh = useCallback(() => {
    if (!supabase || document.visibilityState !== 'visible') return
    const current = ++version.current
    void supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .is('read_at', null)
      .then(({ count, error }) => {
        // Без інтернету лишаємо відоме число.
        if (version.current === current && !error) setCount(count ?? 0)
      })
  }, [])

  useEffect(refresh, [refresh, pathname])
  useEffect(() => {
    const timer = window.setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [refresh])

  return { count, refresh }
}
