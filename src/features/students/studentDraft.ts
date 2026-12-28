import {
  isPhone,
  limits,
  telegramName,
} from '../../../supabase/functions/create-lead/lead.ts'
import type { Student, StudentChanges } from './students'

/** Поля форми. Усе — рядки, як у полях вводу. */
export type StudentDraft = {
  firstName: string
  lastName: string
  grade: string
  goal: string
  phone: string
  telegram: string
  format: Student['format']
  teacherId: string
  color: string
}

export type DraftErrors = Partial<Record<keyof StudentDraft, string>>

export const toDraft = (student: Student): StudentDraft => ({
  firstName: student.first_name,
  lastName: student.last_name,
  grade: String(student.grade),
  goal: student.goal ?? '',
  phone: student.phone ?? '',
  telegram: student.telegram ?? '',
  format: student.format,
  teacherId: student.teacher_id ?? '',
  color: student.color ?? '',
})

export const isChanged = (before: StudentDraft, after: StudentDraft) =>
  (Object.keys(before) as (keyof StudentDraft)[]).some(
    (field) =>
      before[field] !== after[field] &&
      // У групі викладача не вибирають, тож він не є зміною.
      !(field === 'teacherId' && after.format === 'group'),
  )

export function checkDraft(draft: StudentDraft): {
  changes?: StudentChanges
  errors: DraftErrors
} {
  const errors: DraftErrors = {}
  const firstName = draft.firstName.trim()
  const lastName = draft.lastName.trim()
  const goal = draft.goal.trim()
  const phone = draft.phone.trim()
  let telegram = draft.telegram.trim()

  if (!firstName) errors.firstName = 'Введіть імʼя'
  if (!lastName) errors.lastName = 'Введіть прізвище'
  for (const [field, value, limit] of [
    ['firstName', firstName, 100],
    ['lastName', lastName, 100],
    ['goal', goal, limits.goal],
  ] as const) {
    if (value.length > limit) errors[field] = 'Текст задовгий'
  }
  if (phone && !isPhone(phone)) {
    errors.phone = 'Перевірте номер, наприклад +380 00 000 00 00'
  }
  if (telegram) {
    const nick = telegramName.exec(telegram)?.[1]
    if (nick) telegram = `@${nick}`
    else errors.telegram = 'Перевірте нік, наприклад @nick'
  }
  if (!phone && !telegram) errors.phone = 'Вкажіть телефон або Telegram'
  if (draft.format === 'individual' && !draft.teacherId) {
    errors.teacherId = 'Виберіть викладача'
  }

  if (Object.keys(errors).length > 0) return { errors }
  return {
    errors,
    changes: {
      first_name: firstName,
      last_name: lastName,
      grade: Number(draft.grade),
      goal: goal || null,
      phone: phone || null,
      telegram: telegram || null,
      format: draft.format,
      teacher_id: draft.format === 'individual' ? draft.teacherId : null,
      color: draft.color || null,
    },
  }
}
