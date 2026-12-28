import { supabase } from '../../lib/supabase'

export const lessonTypes = {
  individual: 'Індивідуальний',
  trial: 'Пробний',
  group: 'Груповий',
}

export const lessonStatuses = {
  planned: { label: 'Заплановано', tone: 'lav' },
  done: { label: 'Проведено', tone: 'mint' },
  missed: { label: 'Пропущено', tone: 'peach' },
  cancelled: { label: 'Скасовано', tone: 'pink' },
} as const

export type Lesson = {
  id: string
  /** Порожній у групового уроку. */
  student_id: string | null
  /** Власне посилання уроку, без посилання групи. */
  lesson_url: string | null
  type: keyof typeof lessonTypes
  status: keyof typeof lessonStatuses
  starts_at: string
  ends_at: string
  topic: string | null
  preparation: string | null
  /** Посилання уроку, а якщо його немає — посилання групи. */
  url: string | null
  /** Імʼя учня або назва групи. */
  name: string
  color: string | null
  note: string | null
}

/** Що і кому показує календар. Доступ до рядків перевіряє база. */
export type LessonScope = {
  /**
   * Лише уроки, які веде сам користувач. Викладачеві база відкриває ще й
   * історію його учнів з попередніми викладачами: у календарі вона зайва.
   */
  onlyOwn?: boolean
  /** Запитувати приватні нотатки. Для учня не вмикайте. */
  withNotes?: boolean
}

export type Period = { start: string; end: string }

type Row = Omit<Lesson, 'url' | 'name' | 'color' | 'note'> & {
  student: {
    color: string | null
    person: { first_name: string; last_name: string } | null
  } | null
  group: {
    name: string
    color: string | null
    lesson_url: string | null
  } | null
  note?: { body: string } | null
}

/** Уроки, які хоч частково потрапляють у період. null — не вдалося. */
export async function fetchLessons(
  { start, end }: Period,
  { onlyOwn, withNotes }: LessonScope,
): Promise<Lesson[] | null> {
  if (!supabase) return null
  const columns = [
    'id, student_id, type, status, starts_at, ends_at, topic, preparation, lesson_url',
    'student:students(color, person:profiles!students_id_fkey(first_name, last_name))',
    'group:groups(name, color, lesson_url)',
    withNotes && 'note:lesson_notes(body)',
  ]
  let query = supabase
    .from('lessons')
    .select(columns.filter(Boolean).join(', '))
    .lt('starts_at', end)
    .gt('ends_at', start)
    .order('starts_at')
  if (onlyOwn) {
    const teacherId = await myId()
    if (!teacherId) return null
    query = query.eq('teacher_id', teacherId)
  }
  const { data, error } = await query
  if (error) return null
  return (data as unknown as Row[]).map(
    ({ student, group, note, ...lesson }) => ({
      ...lesson,
      url: lesson.lesson_url ?? group?.lesson_url ?? null,
      name:
        group?.name ??
        (student?.person
          ? `${student.person.first_name} ${student.person.last_name}`
          : 'Учень'),
      color: (group ?? student)?.color ?? null,
      note: note?.body ?? null,
    }),
  )
}

export type LessonChanges = {
  type: 'individual' | 'trial'
  student_id: string
  starts_at: string
  ends_at: string
  status: Lesson['status']
  lesson_url: string | null
  topic: string | null
  preparation: string | null
  note: string | null
}

export type SaveResult =
  | 'saved'
  | 'missing'
  | 'student'
  | 'teacher_busy'
  | 'student_busy'
  | 'trial'
  | 'failed'

/** Новий урок, якщо id немає. Чий це урок і учень, перевіряє база. */
export async function saveLesson(
  id: string | undefined,
  changes: LessonChanges,
): Promise<SaveResult> {
  if (!supabase) return 'failed'
  const { data, error } = await supabase.rpc('save_lesson', {
    p_id: id ?? null,
    p_type: changes.type,
    p_student_id: changes.student_id,
    p_starts_at: changes.starts_at,
    p_ends_at: changes.ends_at,
    p_status: changes.status,
    p_lesson_url: changes.lesson_url,
    p_topic: changes.topic,
    p_preparation: changes.preparation,
    p_note: changes.note,
  })
  return error || !data ? 'failed' : data
}

async function myId() {
  const session = await supabase?.auth.getSession()
  return session?.data.session?.user.id
}

export type OwnStudent = { id: string; name: string }

/** Активні індивідуальні учні викладача. null — не вдалося завантажити. */
export async function fetchOwnStudents(): Promise<OwnStudent[] | null> {
  const teacherId = await myId()
  if (!supabase || !teacherId) return null
  const { data, error } = await supabase
    .from('students')
    .select(
      'id, person:profiles!students_id_fkey!inner(first_name, last_name, is_active)',
    )
    .eq('teacher_id', teacherId)
    .eq('status', 'active')
    .eq('person.is_active', true)
  if (error) return null
  const rows = data as unknown as {
    id: string
    person: { first_name: string; last_name: string }
  }[]
  return rows
    .map(({ id, person }) => ({
      id,
      name: `${person.first_name} ${person.last_name}`,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'uk'))
}

/**
 * Посилання з останнього уроку цього учня. Лише зі своїх уроків: у
 * попереднього викладача була власна кімната. '' — посилань ще не було.
 */
export async function fetchLastUrl(studentId: string): Promise<string | null> {
  const teacherId = await myId()
  if (!supabase || !teacherId) return null
  const { data, error } = await supabase
    .from('lessons')
    .select('lesson_url')
    .eq('student_id', studentId)
    .eq('teacher_id', teacherId)
    .not('lesson_url', 'is', null)
    .order('starts_at', { ascending: false })
    .limit(1)
  return error ? null : ((data[0]?.lesson_url as string | undefined) ?? '')
}
