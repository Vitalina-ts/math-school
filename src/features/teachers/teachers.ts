import { supabase } from '../../lib/supabase'
import { fetchTeachers, type Teacher } from '../accounts/accounts'
import type { Member } from '../groups/groups'

export type TeacherGroup = { id: string; name: string; members: Member[] }

export type TeacherProfile = {
  teacher: Teacher
  /** Усі викладачі: серед них вибирають, кому передати учня. */
  teachers: Teacher[]
  /** Індивідуальні учні. */
  students: Member[]
  /** Активні групи з теперішнім складом. */
  groups: TeacherGroup[]
}

type Row = Pick<Member, 'id' | 'grade' | 'status'> & {
  person: Pick<Member, 'first_name' | 'last_name' | 'is_active'>
}
const studentFields =
  'id, grade, status, person:profiles!students_id_fkey(first_name, last_name, is_active)'

const toMembers = (rows: Row[]): Member[] =>
  rows
    .map(({ person, ...student }) => ({ ...student, ...person }))
    .sort(
      (a, b) =>
        a.last_name.localeCompare(b.last_name, 'uk') ||
        a.first_name.localeCompare(b.first_name, 'uk'),
    )

/** 'missing' — такого викладача немає, null — не вдалося завантажити. */
export async function fetchTeacherProfile(
  id: string,
): Promise<TeacherProfile | 'missing' | null> {
  if (!supabase) return null
  const [teachers, students, groups] = await Promise.all([
    fetchTeachers(),
    supabase.from('students').select(studentFields).eq('teacher_id', id),
    supabase
      .from('groups')
      .select(
        `id, name, members:group_members(student:students!inner(${studentFields}))`,
      )
      .eq('teacher_id', id)
      .eq('is_active', true)
      .is('members.left_at', null)
      .order('name'),
  ])
  if (!teachers || students.error || groups.error) return null
  const teacher = teachers.find((item) => item.id === id)
  if (!teacher) return 'missing'
  type GroupRow = { id: string; name: string; members: { student: Row }[] }
  return {
    teacher,
    teachers,
    students: toMembers(students.data as unknown as Row[]),
    groups: (groups.data as unknown as GroupRow[]).map(
      ({ members, ...group }) => ({
        ...group,
        members: toMembers(members.map(({ student }) => student)),
      }),
    ),
  }
}

export async function saveTeacherName(
  id: string,
  name: { first_name: string; last_name: string },
) {
  if (!supabase) return false
  const { data, error } = await supabase
    .from('profiles')
    .update(name)
    .eq('id', id)
    .eq('role', 'teacher')
    .select('id')
  return !error && data.length === 1
}

/**
 * Передає індивідуального учня від одного викладача до іншого, null — без
 * викладача. 'changed' — учня тим часом уже передали або додали до групи.
 */
export async function moveStudent(
  studentId: string,
  from: string | null,
  to: string | null,
): Promise<'saved' | 'changed' | 'failed'> {
  if (!supabase) return 'failed'
  const query = supabase
    .from('students')
    .update({ teacher_id: to })
    .eq('id', studentId)
    .eq('format', 'individual')
  const { data, error } = await (
    from ? query.eq('teacher_id', from) : query.is('teacher_id', null)
  ).select('id')
  if (error) return 'failed'
  return data.length === 1 ? 'saved' : 'changed'
}
