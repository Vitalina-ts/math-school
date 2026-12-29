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
  teacher_id: string
  /** Імʼя викладача. Порожнє, якщо його не запитували. */
  teacher: string | null
  /** Порожній у групового уроку. */
  student_id: string | null
  /** Порожній у решти уроків. */
  group_id: string | null
  /** Посилання групи: діє, доки в уроку немає власного. */
  group_url: string | null
  /** Закриту групу змінювати не можна. */
  group_active: boolean | null
  /** Власне посилання уроку, без посилання групи. */
  lesson_url: string | null
  /** Спільний для уроків, які повторюються щотижня. */
  series_id: string | null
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
  /**
   * Імена викладачів: join — для адміністратора, mine — для учня. Чужих
   * профілів учень не читає, імена йому віддає окрема функція бази.
   */
  teacherNames?: 'join' | 'mine'
}

export type Period = { start: string; end: string }

type Row = Omit<
  Lesson,
  'url' | 'name' | 'color' | 'note' | 'teacher' | 'group_url' | 'group_active'
> & {
  student: {
    color: string | null
    person: Person | null
  } | null
  group: {
    name: string
    color: string | null
    lesson_url: string | null
    is_active: boolean
  } | null
  note?: { body: string } | null
  teacher?: Person | null
}

type Person = { first_name: string; last_name: string }
const fullName = (person: Person) => `${person.first_name} ${person.last_name}`

const lessonRows = (client: NonNullable<typeof supabase>, columns: string) =>
  client.from('lessons').select(columns)
type LessonQuery = ReturnType<typeof lessonRows>

/** Імена викладачів, чиї уроки бачить учень. null — не вдалося. */
async function fetchMyTeachers() {
  const answer = await supabase?.rpc('my_lesson_teachers')
  if (!answer || answer.error) return null
  const rows = answer.data as (Person & { id: string })[]
  return new Map(rows.map((row) => [row.id, fullName(row)]))
}

async function selectLessons(
  { onlyOwn, withNotes, teacherNames }: LessonScope,
  narrow: (query: LessonQuery) => LessonQuery,
): Promise<Lesson[] | null> {
  if (!supabase) return null
  const columns = [
    'id, teacher_id, student_id, group_id, type, status, starts_at, ends_at, topic, preparation, lesson_url, series_id',
    'student:students(color, person:profiles!students_id_fkey(first_name, last_name))',
    'group:groups(name, color, lesson_url, is_active)',
    withNotes && 'note:lesson_notes(body)',
    teacherNames === 'join' &&
      'teacher:profiles!lessons_teacher_id_fkey(first_name, last_name)',
  ]
  let query = narrow(
    lessonRows(supabase, columns.filter(Boolean).join(', ')),
  ).order('starts_at')
  if (onlyOwn) {
    const teacherId = await myId()
    if (!teacherId) return null
    query = query.eq('teacher_id', teacherId)
  }
  const [{ data, error }, teachers] = await Promise.all([
    query,
    teacherNames === 'mine' ? fetchMyTeachers() : undefined,
  ])
  if (error || teachers === null) return null
  return (data as unknown as Row[]).map(
    ({ student, group, note, teacher, ...lesson }) => ({
      ...lesson,
      teacher: teacher
        ? fullName(teacher)
        : (teachers?.get(lesson.teacher_id) ?? null),
      group_url: group?.lesson_url ?? null,
      group_active: group?.is_active ?? null,
      url: lesson.lesson_url ?? group?.lesson_url ?? null,
      name:
        group?.name ?? (student?.person ? fullName(student.person) : 'Учень'),
      color: (group ?? student)?.color ?? null,
      note: note?.body ?? null,
    }),
  )
}

/** Уроки, які хоч частково потрапляють у період. null — не вдалося. */
export const fetchLessons = ({ start, end }: Period, scope: LessonScope) =>
  selectLessons(scope, (query) =>
    query.lt('starts_at', end).gt('ends_at', start),
  )

/**
 * Урок, який іде зараз або буде найближчим. Скасованих, проведених і
 * пропущених не рахуємо. undefined — уроків немає, null — не вдалося.
 */
export async function fetchNextLesson(scope: LessonScope, now = new Date()) {
  const lessons = await selectLessons(scope, (query) =>
    query.eq('status', 'planned').gt('ends_at', now.toISOString()).limit(1),
  )
  return lessons && lessons[0]
}

/** Майбутні заплановані уроки: власні або, для адміністратора, викладача. */
export const fetchPlannedLessons = (ofTeacher?: string, now = new Date()) =>
  selectLessons({ onlyOwn: ofTeacher === undefined }, (query) => {
    const planned = query
      .eq('status', 'planned')
      .gt('starts_at', now.toISOString())
    return ofTeacher ? planned.eq('teacher_id', ofTeacher) : planned
  })

export type LessonChanges = {
  /** Діє лише для адміністратора: викладач завжди ставить урок собі. */
  teacher_id: string | null
  type: Lesson['type']
  /** Рівно одне з двох: учень або група. */
  student_id: string | null
  group_id: string | null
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
  | 'group'
  | 'teacher_busy'
  | 'student_busy'
  | 'group_busy'
  | 'members_busy'
  | 'trial'
  | 'failed'

/** Новий урок, якщо id немає. Чий це урок, учень і група, перевіряє база. */
export async function saveLesson(
  id: string | undefined,
  changes: LessonChanges,
): Promise<{ result: SaveResult; students?: string[] }> {
  if (!supabase) return { result: 'failed' }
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
    p_group_id: changes.group_id,
    p_teacher_id: changes.teacher_id,
  })
  return error || !data ? { result: 'failed' } : data
}

/** Дата, через яку серію не збережено. at — київський час: «2027-01-04T16:00». */
export type BusyDate = {
  at: string
  reason: 'teacher' | 'student' | 'group' | 'members' | 'no_time'
  /** Для members — хто зайнятий: лише учні цього викладача. */
  students?: string[]
}

export type SeriesResult = {
  result:
    | 'saved'
    | 'busy'
    | 'missing'
    | 'student'
    | 'group'
    | 'teacher'
    | 'extended'
    | 'failed'
  busy: BusyDate[]
}

async function callSeries(
  name: string,
  params: Record<string, unknown>,
): Promise<SeriesResult> {
  if (!supabase) return { result: 'failed', busy: [] }
  const { data, error } = await supabase.rpc(name, params)
  if (error || !data) return { result: 'failed', busy: [] }
  return { busy: [], ...(data as Omit<SeriesResult, 'busy'>) }
}

/** Уся серія або жодного уроку. Дати наступних тижнів рахує база. */
export const createSeries = (weeks: number, changes: LessonChanges) =>
  callSeries('create_lesson_series', {
    p_weeks: weeks,
    p_student_id: changes.student_id,
    p_group_id: changes.group_id,
    p_teacher_id: changes.teacher_id,
    p_starts_at: changes.starts_at,
    p_ends_at: changes.ends_at,
    p_lesson_url: changes.lesson_url,
    p_topic: changes.topic,
    p_preparation: changes.preparation,
    p_note: changes.note,
  })

/** «Цей і наступні»: наступним передається лише те, що змінили. */
export const updateSeries = (id: string, changes: LessonChanges) =>
  callSeries('update_lesson_series', {
    p_id: id,
    p_starts_at: changes.starts_at,
    p_ends_at: changes.ends_at,
    p_cancel: changes.status === 'cancelled',
    p_teacher_id: changes.teacher_id,
    p_lesson_url: changes.lesson_url,
    p_topic: changes.topic,
    p_preparation: changes.preparation,
    p_note: changes.note,
  })

/** lastId — останній урок, який бачить викладач: захист від дублікатів. */
export const extendSeries = (seriesId: string, lastId: string, weeks: number) =>
  callSeries('extend_lesson_series', {
    p_series_id: seriesId,
    p_last_id: lastId,
    p_weeks: weeks,
  })

/** Цей і наступні уроки серії, яких торкнеться updateSeries. */
export async function fetchFollowing(
  lesson: Lesson,
  now = new Date(),
): Promise<{ starts_at: string; ends_at: string }[] | null> {
  if (!supabase || !lesson.series_id) return null
  const { data, error } = await supabase
    .from('lessons')
    .select('starts_at, ends_at')
    .eq('series_id', lesson.series_id)
    .eq('teacher_id', lesson.teacher_id)
    .eq('status', 'planned')
    .gte('starts_at', lesson.starts_at)
    .gt('starts_at', now.toISOString())
    .order('starts_at')
  return error ? null : data
}

export type SeriesEnd = {
  id: string
  teacher_id: string
  starts_at: string
  ends_at: string
}

/** Останній урок серії. null — не вдалося завантажити. */
export async function fetchLastInSeries(
  seriesId: string,
): Promise<SeriesEnd | null> {
  if (!supabase) return null
  const { data, error } = await supabase
    .from('lessons')
    .select('id, teacher_id, starts_at, ends_at')
    .eq('series_id', seriesId)
    .order('starts_at', { ascending: false })
    .order('id')
    .limit(1)
  return error ? null : ((data[0] as SeriesEnd | undefined) ?? null)
}

/** id людини, яка зараз увійшла. */
export async function myId() {
  const session = await supabase?.auth.getSession()
  return session?.data.session?.user.id
}

export type OwnStudent = { id: string; name: string }

/**
 * Активні індивідуальні учні викладача: свої або, для адміністратора,
 * вибраного. null — не вдалося завантажити.
 */
export async function fetchOwnStudents(
  ofTeacher?: string,
): Promise<OwnStudent[] | null> {
  const teacherId = ofTeacher ?? (await myId())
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

export type OwnGroup = { id: string; name: string; lesson_url: string | null }

/** Активні групи викладача. null — не вдалося завантажити. */
export async function fetchOwnGroups(
  ofTeacher?: string,
): Promise<OwnGroup[] | null> {
  const teacherId = ofTeacher ?? (await myId())
  if (!supabase || !teacherId) return null
  const { data, error } = await supabase
    .from('groups')
    .select('id, name, lesson_url')
    .eq('teacher_id', teacherId)
    .eq('is_active', true)
    .order('name')
  return error ? null : data
}

/**
 * Посилання з останнього уроку цього учня. Лише зі своїх уроків: у
 * попереднього викладача була власна кімната. '' — посилань ще не було.
 */
export async function fetchLastUrl(
  studentId: string,
  ofTeacher?: string,
): Promise<string | null> {
  const teacherId = ofTeacher ?? (await myId())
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
