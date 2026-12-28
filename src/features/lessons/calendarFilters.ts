import { isUuid } from '../../../supabase/functions/invite-user/account.ts'
import type { Lesson } from './lessons'

export type CalendarFilters = {
  teacher: string
  type: '' | Lesson['type']
  status: '' | Lesson['status']
}

const types: string[] = ['individual', 'trial', 'group']
const statuses: string[] = ['planned', 'done', 'missed', 'cancelled']

/** Адресу могли змінити вручну: усе незрозуміле означає «без фільтра». */
export function readCalendarFilters(params: URLSearchParams): CalendarFilters {
  const teacher = params.get('teacher')
  const type = params.get('type') ?? ''
  const status = params.get('status') ?? ''
  return {
    teacher: isUuid(teacher) ? teacher : '',
    type: types.includes(type) ? (type as Lesson['type']) : '',
    status: statuses.includes(status) ? (status as Lesson['status']) : '',
  }
}

/** Урок має підійти під усі вибрані фільтри. */
export const matchesFilters = (
  lesson: Pick<Lesson, 'teacher_id' | 'type' | 'status'>,
  { teacher, type, status }: CalendarFilters,
) =>
  (!teacher || lesson.teacher_id === teacher) &&
  (!type || lesson.type === type) &&
  (!status || lesson.status === status)
