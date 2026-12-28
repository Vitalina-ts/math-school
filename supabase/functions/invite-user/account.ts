import { isPhone, limits, telegramName, uuid } from '../create-lead/lead.ts'

/*
 * Перевірка полів нового акаунта. Її використовують і форма адміністратора,
 * і сервер, щоб правила не розійшлися.
 */
export type AccountField =
  | 'role'
  | 'firstName'
  | 'lastName'
  | 'email'
  | 'grade'
  | 'phone'
  | 'telegram'
  | 'contact'
  | 'format'
  | 'teacherId'
  | 'consent'
  | 'leadId'

export type AccountProblem = 'required' | 'long' | 'invalid'

export type AccountErrors = Partial<Record<AccountField, AccountProblem>>

type Person = { firstName: string; lastName: string; email: string }

export type Account =
  | (Person & { role: 'teacher' })
  | (Person & {
      role: 'student'
      grade: number
      phone: string | null
      telegram: string | null
      format: 'individual' | 'group'
      teacherId: string | null
      leadId: string | null
    })

export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && uuid.test(value)

/** Приймає будь-що: запит може надіслати не лише наша форма. */
export function parseAccount(input: unknown): {
  account?: Account
  errors: AccountErrors
} {
  const data = (
    typeof input === 'object' && input !== null ? input : {}
  ) as Record<string, unknown>
  const errors: AccountErrors = {}

  function text(field: AccountField, max: number) {
    const value = data[field] ?? ''
    if (typeof value !== 'string') {
      errors[field] = 'invalid'
      return ''
    }
    // Нульовий символ база не приймає.
    const clean = value.replaceAll('\0', '').trim()
    if (clean.length > max) errors[field] = 'long'
    return clean
  }

  const person = {
    firstName: text('firstName', 100),
    lastName: text('lastName', 100),
    email: text('email', 254).toLowerCase(),
  }
  for (const field of ['firstName', 'lastName', 'email'] as const) {
    if (!person[field]) errors[field] ??= 'required'
  }
  if (person.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(person.email)) {
    errors.email ??= 'invalid'
  }

  const { role } = data
  if (role !== 'teacher' && role !== 'student') {
    return { errors: { ...errors, role: 'invalid' } }
  }
  if (role === 'teacher') {
    if (Object.keys(errors).length > 0) return { errors }
    return { errors, account: { role, ...person } }
  }

  const grade = Number(data.grade)
  if (data.grade === undefined || data.grade === null || data.grade === '') {
    errors.grade = 'required'
  } else if (
    !/^(string|number)$/.test(typeof data.grade) ||
    !Number.isInteger(grade) ||
    grade < 1 ||
    grade > 12
  ) {
    errors.grade = 'invalid'
  }

  const phone = text('phone', limits.phone)
  if (phone && !isPhone(phone)) errors.phone ??= 'invalid'
  let telegram = text('telegram', limits.telegram)
  if (telegram && !errors.telegram) {
    const nick = telegramName.exec(telegram)?.[1]
    if (nick) telegram = `@${nick}`
    else errors.telegram = 'invalid'
  }
  if (!phone && !telegram && !errors.phone && !errors.telegram) {
    errors.contact = 'required'
  }

  const { format } = data
  if (!format) errors.format = 'required'
  else if (format !== 'individual' && format !== 'group') {
    errors.format = 'invalid'
  }
  // Учня групи веде викладач групи.
  const teacherId = format === 'individual' ? data.teacherId || null : null
  if (format === 'individual') {
    if (!teacherId) errors.teacherId = 'required'
    else if (!isUuid(teacherId)) errors.teacherId = 'invalid'
  }

  if (data.consent !== true) errors.consent = 'required'
  const leadId = data.leadId || null
  if (leadId && !isUuid(leadId)) errors.leadId = 'invalid'

  if (Object.keys(errors).length > 0) return { errors }
  return {
    errors,
    account: {
      role,
      ...person,
      grade,
      phone: phone || null,
      telegram: telegram || null,
      format: format as 'individual' | 'group',
      teacherId: teacherId as string | null,
      leadId: leadId as string | null,
    },
  }
}
