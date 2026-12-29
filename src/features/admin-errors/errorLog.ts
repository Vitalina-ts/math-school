import { supabase } from '../../lib/supabase'
import type { Role } from '../auth/authContext'

export type LoggedError = {
  id: string
  page: string
  role: Role | null
  version: string
  message: string
  count: number
  last_at: string
}

/** Скільки останніх помилок показує сторінка. */
export const shownErrors = 200

/** null — не вдалося завантажити. */
export async function getErrors() {
  const answer = await supabase
    ?.from('error_log')
    .select('id, page, role, version, message, count, last_at')
    .order('last_at', { ascending: false })
    .order('id')
    .limit(shownErrors)
  return answer?.data ? (answer.data as LoggedError[]) : null
}

/** Скільки різних помилок було за добу. null — невідомо. */
export async function countRecentErrors() {
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const answer = await supabase
    ?.from('error_log')
    .select('id', { count: 'exact', head: true })
    .gte('last_at', dayAgo)
  return answer?.count ?? null
}
