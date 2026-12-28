import { fromKyivFields, toKyivFields } from '../../lib/dates.ts'
import { isHttpsUrl } from '../../lib/httpsUrl.ts'
import type { Lesson, LessonChanges } from './lessons'

/** Поля форми. Усе — рядки, як у полях вводу. Час — київський. */
export type LessonDraft = {
  /** Змінює лише адміністратор. */
  teacherId: string
  type: Lesson['type']
  studentId: string
  groupId: string
  /** Посилання вибраної групи. */
  groupUrl: string
  date: string
  time: string
  minutes: string
  status: Lesson['status']
  url: string
  topic: string
  preparation: string
  note: string
  /** Скільки тижнів повторювати. '' — не повторювати. */
  weeks: string
}

export type LessonErrors = Partial<Record<keyof LessonDraft, string>>

export const trialMinutes = '30'

export const newDraft = (date = '', time = ''): LessonDraft => ({
  teacherId: '',
  type: 'individual',
  studentId: '',
  groupId: '',
  groupUrl: '',
  date,
  time,
  // [текст від школи]: скільки триває звичайний урок, ще не вирішено.
  minutes: '',
  status: 'planned',
  url: '',
  topic: '',
  preparation: '',
  note: '',
  weeks: '',
})

export const toDraft = (lesson: Lesson): LessonDraft => ({
  ...toKyivFields(lesson.starts_at),
  teacherId: lesson.teacher_id,
  type: lesson.type,
  studentId: lesson.student_id ?? '',
  groupId: lesson.group_id ?? '',
  groupUrl: lesson.group_url ?? '',
  minutes: String(
    (Date.parse(lesson.ends_at) - Date.parse(lesson.starts_at)) / 60_000,
  ),
  status: lesson.status,
  url: lesson.lesson_url ?? lesson.group_url ?? '',
  topic: lesson.topic ?? '',
  preparation: lesson.preparation ?? '',
  note: lesson.note ?? '',
  weeks: '',
})

export const isChanged = (before: LessonDraft, after: LessonDraft) =>
  (Object.keys(before) as (keyof LessonDraft)[]).some(
    (field) => before[field] !== after[field],
  )

/**
 * Чи питати «Лише цей урок» чи «Цей і наступні». Нотатка в кожного уроку своя,
 * а проведений, пропущений, скасований чи минулий урок змінюють окремо.
 */
export const affectsSeries = (
  lesson: Lesson,
  draft: LessonDraft,
  now = Date.now(),
) =>
  lesson.series_id !== null &&
  lesson.status === 'planned' &&
  Date.parse(lesson.starts_at) > now &&
  (draft.status === 'planned' || draft.status === 'cancelled') &&
  isChanged(toDraft(lesson), { ...draft, note: lesson.note ?? '' })

/** Хто з групи зайнятий. Без подробиць: який у них урок, викладач не бачить. */
export const membersBusy = (students: string[] = []) =>
  students.length > 0
    ? `уже мають урок: ${students.join(', ')}`
    : 'хтось із групи вже має урок'

const limits = { topic: 200, preparation: 1000, note: 2000, url: 500 }

/** needsTeacher — форма адміністратора: без викладача урок не поставити. */
export function checkDraft(
  draft: LessonDraft,
  needsTeacher = false,
): {
  changes?: LessonChanges
  errors: LessonErrors
} {
  const errors: LessonErrors = {}
  const minutes = Number(draft.minutes)
  const text = {
    topic: draft.topic.trim(),
    preparation: draft.preparation.trim(),
    note: draft.note.trim(),
    url: draft.url.trim(),
  }

  const isGroup = draft.type === 'group'
  if (needsTeacher && !draft.teacherId) {
    errors.teacherId = 'Виберіть викладача'
  }
  if (isGroup && !draft.groupId) errors.groupId = 'Виберіть групу'
  if (!isGroup && !draft.studentId) errors.studentId = 'Виберіть учня'
  if (!draft.date) errors.date = 'Вкажіть дату'
  if (!draft.time) errors.time = 'Вкажіть час початку'
  const start =
    draft.date && draft.time ? fromKyivFields(draft.date, draft.time) : null
  if (draft.date && draft.time && !start) {
    errors.time =
      'Такого часу цього дня немає: годинник переводять на годину вперед'
  }
  if (!draft.minutes.trim()) errors.minutes = 'Вкажіть тривалість'
  else if (!Number.isInteger(minutes) || minutes < 5 || minutes > 480) {
    errors.minutes = 'Від 5 до 480 хвилин'
  }
  if (text.url && !isHttpsUrl(text.url)) {
    errors.url = 'Посилання має починатися з https://'
  }
  for (const field of ['topic', 'preparation', 'note', 'url'] as const) {
    if (text[field].length > limits[field]) errors[field] = 'Текст задовгий'
  }

  if (!start || Object.keys(errors).length > 0) return { errors }
  return {
    errors,
    changes: {
      teacher_id: draft.teacherId || null,
      type: draft.type,
      student_id: isGroup ? null : draft.studentId,
      group_id: isGroup ? draft.groupId : null,
      starts_at: start.toISOString(),
      ends_at: new Date(start.getTime() + minutes * 60_000).toISOString(),
      status: draft.status,
      // Посилання групи не копіюємо: коли його змінять, зміниться й в уроку.
      lesson_url:
        isGroup && text.url === draft.groupUrl ? null : text.url || null,
      topic: text.topic || null,
      preparation: text.preparation || null,
      note: text.note || null,
    },
  }
}
