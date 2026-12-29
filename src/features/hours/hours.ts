import { supabase } from '../../lib/supabase'
import { myId } from '../lessons/lessons'
import type { Schedule, TimeOff, WorkingHour } from './workingHours'

/**
 * Робочі години й відпустка викладача. Без teacherId — власні: чужих база
 * викладачеві не віддає. null — не вдалося завантажити.
 */
export async function fetchSchedule(
  teacherId?: string,
): Promise<Schedule | null> {
  const owner = teacherId ?? (await myId())
  if (!supabase || !owner) return null
  const [hours, timeOff] = await Promise.all([
    supabase
      .from('working_hours')
      .select('weekday, starts_at, ends_at')
      .eq('teacher_id', owner),
    supabase
      .from('time_off')
      .select('id, starts_on, ends_on')
      .eq('teacher_id', owner)
      .order('starts_on'),
  ])
  if (hours.error || timeOff.error) return null
  return { hours: hours.data, timeOff: timeOff.data }
}

/** Замінює весь тиждень. */
export async function saveHours(hours: WorkingHour[], teacherId?: string) {
  if (!supabase) return false
  const { data, error } = await supabase.rpc('save_working_hours', {
    p_hours: hours,
    p_teacher_id: teacherId ?? null,
  })
  return !error && data === true
}

export async function addTimeOff(
  { starts_on, ends_on }: Omit<TimeOff, 'id'>,
  teacherId?: string,
): Promise<TimeOff | 'overlap' | null> {
  const owner = teacherId ?? (await myId())
  if (!supabase || !owner) return null
  const { data, error } = await supabase
    .from('time_off')
    .insert({ teacher_id: owner, starts_on, ends_on })
    .select('id, starts_on, ends_on')
    .single()
  // 23P01 — ці дні вже є в іншому записі.
  if (error) return error.code === '23P01' ? 'overlap' : null
  return data
}

export async function removeTimeOff(id: string) {
  if (!supabase) return false
  const { error } = await supabase.from('time_off').delete().eq('id', id)
  return !error
}
