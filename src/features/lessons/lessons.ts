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
  lesson_url: string | null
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
    'id, type, status, starts_at, ends_at, topic, preparation, lesson_url',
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
    const { data } = await supabase.auth.getSession()
    if (!data.session) return null
    query = query.eq('teacher_id', data.session.user.id)
  }
  const { data, error } = await query
  if (error) return null
  return (data as unknown as Row[]).map(
    ({ lesson_url, student, group, note, ...lesson }) => ({
      ...lesson,
      url: lesson_url ?? group?.lesson_url ?? null,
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
