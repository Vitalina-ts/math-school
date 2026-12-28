import { supabase } from '../../lib/supabase'

export type Group = {
  id: string
  name: string
  teacher_id: string
  teacher_name: string
  lesson_url: string | null
  color: string | null
  is_active: boolean
  member_count: number
  planned_lesson_count: number
  /** Майбутні уроки, які веде теперішній викладач групи. */
  teacher_lesson_count: number
}

export type GroupChanges = Pick<
  Group,
  'name' | 'teacher_id' | 'lesson_url' | 'color'
>

export type Member = {
  id: string
  first_name: string
  last_name: string
  grade: number
  status: 'active' | 'paused'
  is_active: boolean
}

export type AddResult =
  | 'added'
  | 'missing'
  | 'closed'
  | 'inactive'
  | 'member'
  | 'busy'
  | 'format'
  | 'overlap'
  | 'failed'

/** Урок учня, який накладається на урок групи. */
export type OverlapLesson = { starts_at: string; ends_at: string }

/** null — не вдалося завантажити. */
export async function fetchGroups() {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('list_groups')
  return error ? null : (data as Group[])
}

/** Теперішній склад. null — не вдалося завантажити. */
export async function fetchMembers(groupId: string): Promise<Member[] | null> {
  if (!supabase) return null
  const { data, error } = await supabase
    .from('group_members')
    .select(
      'student:students!inner(id, grade, status, person:profiles!students_id_fkey(first_name, last_name, is_active))',
    )
    .eq('group_id', groupId)
    .is('left_at', null)
  if (error) return null
  type Row = {
    student: Pick<Member, 'id' | 'grade' | 'status'> & {
      person: Pick<Member, 'first_name' | 'last_name' | 'is_active'>
    }
  }
  return (data as unknown as Row[])
    .map(({ student: { person, ...student } }) => ({ ...student, ...person }))
    .sort(
      (a, b) =>
        a.last_name.localeCompare(b.last_name, 'uk') ||
        a.first_name.localeCompare(b.first_name, 'uk'),
    )
}

/** Нова група, якщо id немає. */
export async function saveGroup(
  id: string | undefined,
  changes: GroupChanges,
): Promise<{
  result: 'saved' | 'missing' | 'teacher' | 'failed'
  id?: string
}> {
  if (!supabase) return { result: 'failed' }
  const { data, error } = await supabase
    .rpc('save_group', {
      p_id: id ?? null,
      p_name: changes.name,
      p_teacher_id: changes.teacher_id,
      p_lesson_url: changes.lesson_url,
      p_color: changes.color,
    })
    .single()
  if (error) return { result: 'failed' }
  const saved = data as {
    result: 'saved' | 'missing' | 'teacher'
    group_id: string | null
  }
  return { result: saved.result, id: saved.group_id ?? undefined }
}

/** Закрита група лишається в базі разом з історією. */
export async function setGroupActive(id: string, isActive: boolean) {
  if (!supabase) return false
  const { data, error } = await supabase
    .from('groups')
    .update({ is_active: isActive })
    .eq('id', id)
    .select('id')
  return !error && data.length === 1
}

/** changeFormat — згода перевести індивідуального учня на груповий формат. */
export async function addMember(
  groupId: string,
  studentId: string,
  changeFormat: boolean,
): Promise<{ result: AddResult; lessons?: OverlapLesson[] }> {
  if (!supabase) return { result: 'failed' }
  const { data, error } = await supabase.rpc('add_group_member', {
    p_group_id: groupId,
    p_student_id: studentId,
    p_change_format: changeFormat,
  })
  // 23P01 — накладання: база нічого не змінила й назвала уроки учня.
  if (error?.code === '23P01') {
    return { result: 'overlap', lessons: JSON.parse(error.details) }
  }
  return { result: error ? 'failed' : data }
}

export async function removeMember(groupId: string, studentId: string) {
  if (!supabase) return false
  const { data, error } = await supabase.rpc('remove_group_member', {
    p_group_id: groupId,
    p_student_id: studentId,
  })
  return !error && data === true
}
