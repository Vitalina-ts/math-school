import { isUuid } from '../../../supabase/functions/invite-user/account.ts'

export const studentStates = {
  active: 'Навчається',
  paused: 'На паузі',
  disabled: 'Доступ вимкнено',
}

export type StudentFilters = {
  q: string
  teacher: string
  format: '' | 'individual' | 'group'
  status: '' | keyof typeof studentStates
  page: number
}

/** Адресу могли змінити вручну: усе незрозуміле означає «без фільтра». */
export function readFilters(params: URLSearchParams): StudentFilters {
  const teacher = params.get('teacher')
  const format = params.get('format')
  const status = params.get('status')
  const page = Number(params.get('page'))
  return {
    q: (params.get('q') ?? '').trim(),
    teacher: isUuid(teacher) ? teacher : '',
    format: format === 'individual' || format === 'group' ? format : '',
    status:
      status && Object.hasOwn(studentStates, status)
        ? (status as keyof typeof studentStates)
        : '',
    page: Number.isInteger(page) && page > 1 && page < 1e6 ? page : 1,
  }
}

/** Порожні значення в адресу не пишемо. Будь-який фільтр повертає на початок. */
export function changeFilters(
  search: string,
  change: Partial<Record<keyof StudentFilters, string>>,
) {
  const params = new URLSearchParams(search)
  if (!('page' in change)) params.delete('page')
  for (const [name, value] of Object.entries(change)) {
    if (value) params.set(name, value)
    else params.delete(name)
  }
  return params
}
