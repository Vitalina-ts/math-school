/*
 * Перевірка полів заявки. Її використовують і форма на сайті, і сервер,
 * щоб правила не розійшлися. Межі довжини ті самі, що в таблиці leads.
 */
export const limits = {
  name: 200,
  goal: 500,
  phone: 50,
  telegram: 100,
  comment: 2000,
}

export type LeadField =
  keyof typeof limits | 'grade' | 'format' | 'consent' | 'contact' | 'id'

export type LeadProblem = 'required' | 'long' | 'invalid'

export type LeadErrors = Partial<Record<LeadField, LeadProblem>>

export type Lead = {
  id: string
  name: string
  grade: number | null
  goal: string | null
  format: 'individual' | 'group' | null
  phone: string | null
  telegram: string | null
  comment: string | null
}

export const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
export const telegramName =
  /^(?:@|(?:https?:\/\/)?(?:t\.me|telegram\.me)\/)?([a-z]\w{3,31})\/?$/i

export function isPhone(value: string) {
  const digits = value.replace(/\D/g, '').length
  return /^\+?[\d\s().-]+$/.test(value) && digits >= 9 && digits <= 15
}

/** Приймає будь-що: запит може надіслати не лише наша форма. */
export function parseLead(input: unknown): { lead?: Lead; errors: LeadErrors } {
  const data = (
    typeof input === 'object' && input !== null ? input : {}
  ) as Record<string, unknown>
  const errors: LeadErrors = {}

  function text(field: keyof typeof limits) {
    const value = data[field] ?? ''
    if (typeof value !== 'string') {
      errors[field] = 'invalid'
      return null
    }
    // Нульовий символ база не приймає.
    const clean = value.replaceAll('\0', '').trim()
    if (clean.length > limits[field]) errors[field] = 'long'
    return clean || null
  }

  const name = text('name')
  if (!name && !errors.name) errors.name = 'required'

  const goal = text('goal')
  const comment = text('comment')

  const phone = text('phone')
  if (phone && !errors.phone && !isPhone(phone)) errors.phone = 'invalid'

  let telegram = text('telegram')
  if (telegram && !errors.telegram) {
    const nick = telegramName.exec(telegram)?.[1]
    if (nick) telegram = `@${nick}`
    else errors.telegram = 'invalid'
  }
  if (!phone && !telegram && !errors.phone && !errors.telegram) {
    errors.contact = 'required'
  }

  const grade =
    data.grade === undefined || data.grade === null || data.grade === ''
      ? null
      : Number(data.grade)
  if (
    grade !== null &&
    !(
      /^(string|number)$/.test(typeof data.grade) &&
      Number.isInteger(grade) &&
      grade >= 1 &&
      grade <= 12
    )
  ) {
    errors.grade = 'invalid'
  }

  const format = data.format || null
  if (format !== null && format !== 'individual' && format !== 'group') {
    errors.format = 'invalid'
  }

  if (data.consent !== true) errors.consent = 'required'

  const id = data.id
  if (typeof id !== 'string' || !uuid.test(id)) errors.id = 'invalid'

  if (Object.keys(errors).length > 0) return { errors }
  return {
    errors,
    lead: {
      id: id as string,
      name: name as string,
      grade,
      goal,
      format: format as Lead['format'],
      phone,
      telegram,
      comment,
    },
  }
}
