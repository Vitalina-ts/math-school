import { supabase } from '../../lib/supabase'
import type { StudentFilters, studentStates } from './filters'

export type StudentRow = {
  id: string
  first_name: string
  last_name: string
  grade: number
  format: 'individual' | 'group'
  status: 'active' | 'paused'
  is_active: boolean
  teacher_name: string | null
  group_name: string | null
}

export type StudentPage = { rows: StudentRow[]; total: number; page: number }

export type Student = Omit<StudentRow, 'teacher_name'> & {
  goal: string | null
  phone: string | null
  telegram: string | null
  teacher_id: string | null
  color: string | null
  group_teacher_name: string | null
  planned_lesson_count: number
}

export type StudentChanges = Pick<
  Student,
  | 'first_name'
  | 'last_name'
  | 'grade'
  | 'goal'
  | 'phone'
  | 'telegram'
  | 'format'
  | 'teacher_id'
  | 'color'
>

export type Note = {
  id: string
  body: string
  created_at: string
  author_id: string
  author: { first_name: string; last_name: string } | null
}

export const studentState = ({
  is_active,
  status,
}: Pick<Student, 'is_active' | 'status'>): keyof typeof studentStates =>
  is_active ? status : 'disabled'

export const stateTones = {
  active: 'mint',
  paused: 'line',
  disabled: 'pink',
} as const

/** null — не вдалося завантажити. */
export async function fetchStudents(
  filters: StudentFilters,
): Promise<StudentPage | null> {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('list_students', {
    p_search: filters.q,
    p_teacher_id: filters.teacher || null,
    p_format: filters.format || null,
    p_status: filters.status || null,
    p_page: filters.page,
  })
  if (error) return null
  const rows = data as (StudentRow & { total: number; page: number })[]
  return { rows, total: rows[0]?.total ?? 0, page: rows[0]?.page ?? 1 }
}

/** null — учня немає або не вдалося завантажити. */
export async function fetchStudent(id: string) {
  if (!supabase) return null
  const { data, error } = await supabase
    .rpc('get_student', { p_id: id })
    .maybeSingle()
  return error ? null : (data as Student | null)
}

export type Profile = { student: Student; notes: Note[]; userId: string }

/** 'missing' — такого учня немає, null — не вдалося завантажити. */
export async function fetchProfile(
  id: string,
): Promise<Profile | 'missing' | null> {
  if (!supabase) return null
  const [student, notes, session] = await Promise.all([
    supabase.rpc('get_student', { p_id: id }).maybeSingle(),
    supabase
      .from('student_notes')
      .select(
        'id, body, created_at, author_id, author:profiles!author_id(first_name, last_name)',
      )
      .eq('student_id', id)
      .order('created_at', { ascending: false }),
    supabase.auth.getSession(),
  ])
  const userId = session.data.session?.user.id
  if (student.error || notes.error || !userId) return null
  if (!student.data) return 'missing'
  return {
    student: student.data as Student,
    notes: notes.data as unknown as Note[],
    userId,
  }
}

export async function saveStudent(
  id: string,
  changes: StudentChanges,
): Promise<'saved' | 'missing' | 'group' | 'teacher' | 'failed'> {
  if (!supabase) return 'failed'
  const { data, error } = await supabase.rpc('update_student', {
    p_id: id,
    p_first_name: changes.first_name,
    p_last_name: changes.last_name,
    p_grade: changes.grade,
    p_goal: changes.goal,
    p_phone: changes.phone,
    p_telegram: changes.telegram,
    p_format: changes.format,
    p_teacher_id: changes.teacher_id,
    p_color: changes.color,
  })
  return error ? 'failed' : data
}

export async function setStudentStatus(id: string, status: Student['status']) {
  if (!supabase) return false
  const { data, error } = await supabase
    .from('students')
    .update({ status })
    .eq('id', id)
    .select('id')
  return !error && data.length === 1
}

/**
 * Порожній текст прибирає нотатку. noteId — власна нотатка, якщо вона є.
 * Повертає id збереженої нотатки, null — не вдалося.
 */
export async function saveNote(
  studentId: string,
  noteId: string | undefined,
  body: string,
): Promise<{ id?: string } | null> {
  if (!supabase) return null
  const table = supabase.from('student_notes')
  if (!noteId && !body) return {}
  const { data, error } = await (
    !noteId
      ? table.insert({ student_id: studentId, body })
      : body
        ? table.update({ body }).eq('id', noteId)
        : table.delete().eq('id', noteId)
  ).select('id')
  if (error || data.length !== 1) return null
  return body ? { id: data[0].id as string } : {}
}
