import { supabase } from '../../lib/supabase'

export type MoveRole = 'student' | 'teacher'

export type RescheduleRequest = {
  id: string
  lesson_id: string
  old_starts_at: string
  old_ends_at: string
  new_starts_at: string
  new_ends_at: string
  reason: string | null
  /** Просив я: можу лише відкликати. */
  mine: boolean
  /** Імʼя іншої сторони. Порожнє, якщо його не видно. */
  other: string | null
}

type Person = { first_name: string; last_name: string }
type Row = Omit<RescheduleRequest, 'mine' | 'other'> & {
  asked_by: string
  teacher_id: string
  student: { person: Person | null } | null
}
const fullName = (person: Person) => `${person.first_name} ${person.last_name}`

/**
 * Запити, на які ще можна відповісти: усі або про один урок. Чиї саме,
 * вирішує база. null — не вдалося завантажити.
 */
export async function fetchRequests(
  role: MoveRole,
  lessonId?: string,
): Promise<RescheduleRequest[] | null> {
  if (!supabase) return null
  const now = new Date().toISOString()
  let query = supabase
    .from('reschedule_requests')
    .select(
      `id, lesson_id, old_starts_at, old_ends_at, new_starts_at, new_ends_at, reason,
       asked_by, teacher_id,
       student:students(person:profiles!students_id_fkey(first_name, last_name))`,
    )
    .eq('status', 'pending')
    // Прострочені база закриває раз на кілька хвилин.
    .gt('old_starts_at', now)
    .gt('new_starts_at', now)
    .order('old_starts_at')
  if (lessonId) query = query.eq('lesson_id', lessonId)
  const [session, { data, error }, teachers] = await Promise.all([
    supabase.auth.getSession(),
    query,
    role === 'student' ? supabase.rpc('my_lesson_teachers') : undefined,
  ])
  const me = session.data.session?.user.id
  if (error || !me || teachers?.error) return null
  const names = new Map(
    ((teachers?.data ?? []) as (Person & { id: string })[]).map((person) => [
      person.id,
      fullName(person),
    ]),
  )
  return (data as unknown as Row[]).map(
    ({ asked_by, teacher_id, student, ...request }) => ({
      ...request,
      mine: asked_by === me,
      other:
        role === 'student'
          ? (names.get(teacher_id) ?? null)
          : student?.person
            ? fullName(student.person)
            : null,
    }),
  )
}

export type Slots =
  { result: 'ok'; slots: string[] } | { result: 'no_hours' | 'missing' }

/** Вільний час для цього уроку. Рахує база. null — не вдалося. */
export async function fetchSlots(lessonId: string): Promise<Slots | null> {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('reschedule_slots', {
    p_lesson_id: lessonId,
  })
  return error || !data ? null : (data as Slots)
}

export type MoveResult =
  'saved' | 'missing' | 'late' | 'pending' | 'closed' | 'busy' | 'failed'

async function call(
  name: string,
  params: Record<string, unknown>,
): Promise<MoveResult> {
  if (!supabase) return 'failed'
  const { data, error } = await supabase.rpc(name, params)
  return error || !data ? 'failed' : (data as MoveResult)
}

/** answerTo — запит іншої сторони, замість якого пропонуємо свій час. */
export const askReschedule = (
  lessonId: string,
  start: string,
  reason: string,
  answerTo?: string,
) =>
  call('ask_reschedule', {
    p_lesson_id: lessonId,
    p_starts_at: start,
    p_reason: reason || null,
    p_answer_to: answerTo ?? null,
  })

export const answerReschedule = (id: string, accept: boolean) =>
  call('answer_reschedule', { p_id: id, p_accept: accept })

export const withdrawReschedule = (id: string) =>
  call('withdraw_reschedule', { p_id: id })

/** Чому не вийшло. Урок у кожному разі лишається в старий час. */
export const moveErrors: Record<Exclude<MoveResult, 'saved'>, string> = {
  busy: 'Цей час уже не вільний. Урок лишається в старий час.',
  closed:
    'Цей запит уже закрито: на нього відповіли, його відкликали або урок змінили.',
  late: 'До уроку менше ніж 12 годин: попросити перенести вже не можна.',
  pending: 'Про цей урок уже є запит, на який ще не відповіли.',
  missing: 'Цей урок уже не можна перенести: його змінили або скасували.',
  failed: 'Не вдалося зберегти. Перевірте інтернет і спробуйте ще раз.',
}
