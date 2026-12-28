import type { Lead } from '../admin-leads/leadsContext'
import type {
  AccountErrors,
  AccountField,
} from '../../../supabase/functions/invite-user/account.ts'

const required: Partial<Record<AccountField, string>> = {
  firstName: 'Введіть імʼя',
  lastName: 'Введіть прізвище',
  email: 'Введіть пошту',
  grade: 'Виберіть клас',
  format: 'Виберіть формат',
  teacherId: 'Виберіть викладача',
  contact: 'Вкажіть телефон або Telegram',
  consent: 'Без згоди батьків акаунт створити не можна',
}

const invalid: Partial<Record<AccountField, string>> = {
  email: 'Перевірте пошту, наприклад name@example.com',
  phone: 'Перевірте номер, наприклад +380 00 000 00 00',
  telegram: 'Перевірте нік, наприклад @nick',
}

export function fieldMessage(errors: AccountErrors, field: AccountField) {
  const problem = errors[field]
  if (!problem) return undefined
  if (problem === 'long') return 'Текст задовгий'
  if (problem === 'required') return required[field]
  return invalid[field] ?? 'Перевірте це поле'
}

/** У заявці імʼя — один рядок: перше слово — імʼя, решта — прізвище. */
export function splitName(name: Lead['name']) {
  const [firstName = '', ...rest] = name.trim().split(/\s+/)
  return { firstName, lastName: rest.join(' ') }
}

/** Відмінок після числа: 1 учень, 2 учні, 5 учнів. */
export function plural(count: number, one: string, few: string, many: string) {
  const lastTwo = count % 100
  const last = count % 10
  if (last === 1 && lastTwo !== 11) return `${count} ${one}`
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) {
    return `${count} ${few}`
  }
  return `${count} ${many}`
}
