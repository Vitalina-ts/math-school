import type { Group, GroupChanges } from './groups'

/** Поля форми. Усе — рядки, як у полях вводу. */
export type GroupDraft = {
  name: string
  teacherId: string
  lessonUrl: string
  color: string
}

export type GroupErrors = Partial<Record<keyof GroupDraft, string>>

export const toDraft = (group?: Group): GroupDraft => ({
  name: group?.name ?? '',
  teacherId: group?.teacher_id ?? '',
  lessonUrl: group?.lesson_url ?? '',
  color: group?.color ?? '',
})

export const isChanged = (before: GroupDraft, after: GroupDraft) =>
  (Object.keys(before) as (keyof GroupDraft)[]).some(
    (field) => before[field] !== after[field],
  )

const isHttps = (value: string) =>
  /^https:\/\/\S+$/.test(value) && URL.canParse(value)

export function checkDraft(draft: GroupDraft): {
  changes?: GroupChanges
  errors: GroupErrors
} {
  const errors: GroupErrors = {}
  const name = draft.name.trim()
  const lessonUrl = draft.lessonUrl.trim()

  if (!name) errors.name = 'Введіть назву групи'
  else if (name.length > 100) errors.name = 'Назва задовга'
  if (!draft.teacherId) errors.teacherId = 'Виберіть викладача'
  if (lessonUrl && !isHttps(lessonUrl)) {
    errors.lessonUrl = 'Посилання має починатися з https://'
  } else if (lessonUrl.length > 500) errors.lessonUrl = 'Посилання задовге'

  if (Object.keys(errors).length > 0) return { errors }
  return {
    errors,
    changes: {
      name,
      teacher_id: draft.teacherId,
      lesson_url: lessonUrl || null,
      color: draft.color || null,
    },
  }
}
