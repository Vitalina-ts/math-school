import { addDays } from '../../lib/dates.ts'

export type PaymentKind = 'lessons' | 'package' | 'refund'
export type StudentMoney = {
  id: string
  name: string
  /** Усі суми — цілі копійки. */
  lesson_price: number
  /** Менше нуля — борг, більше — аванс. */
  balance: number
}
export type Package = {
  id: string
  student_id: string
  name: string
  amount: number
  lessons: number
  lessons_left: number
  charged_on: string
}
export type Payment = {
  id: string
  name: string
  kind: PaymentKind
  amount: number
  paid_on: string
  note: string | null
  cancel_reason: string | null
}
export type Overview = {
  /** Перший день місяця. */
  month: string
  received: number
  refunded: number
  debts: number
  advances: number
  students: StudentMoney[]
  packages: Package[]
  payments: Payment[]
}

export const kindNames: Record<PaymentKind, string> = {
  lessons: 'Уроки',
  package: 'Пакет',
  refund: 'Повернення',
}
export type AccountEntry = {
  id: string
  kind: keyof typeof entryNames
  /** Вплив на залишок: платіж додає, нарахування віднімає. */
  amount: number
  /** Заняття пакета: +8 — новий пакет, −1 — урок із пакета. */
  lessons: number
  day: string
  note: string | null
  cancelled: boolean
}
export type Account = {
  balance: number
  lessons_left: number
  entries: AccountEntry[]
}
export const entryNames = {
  individual_lesson: 'Індивідуальний урок',
  group_lesson: 'Груповий урок',
  package: 'Новий пакет',
  package_return: 'Заняття повернено',
  payment: 'Платіж',
  refund: 'Повернення грошей',
}

/** Ціна з головної сторінки: 2800 грн за 8 занять. */
export const packagePrice = 280_000
const maxAmount = 10_000_000

const whole = new Intl.NumberFormat('uk-UA')
const exact = new Intl.NumberFormat('uk-UA', { minimumFractionDigits: 2 })

/** 280000 → «2 800 грн», 35050 → «350,50 грн». */
export const formatMoney = (kopecks: number) =>
  `${(kopecks % 100 ? exact : whole).format(kopecks / 100)}\u00a0грн`

/** Для поля вводу: 35050 → «350,50». */
export const moneyField = (kopecks: number) =>
  kopecks % 100
    ? (kopecks / 100).toFixed(2).replace('.', ',')
    : String(kopecks / 100)

/** «2 800,50» → 280050. null — це не сума. Без дробів, щоб не губити копійок. */
export function parseMoney(text: string) {
  const parts = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(text.replace(/\s/g, ''))
  if (!parts) return null
  const kopecks =
    Number(parts[1]) * 100 + Number((parts[2] ?? '').padEnd(2, '0'))
  return kopecks <= maxAmount ? kopecks : null
}

export function balanceText(balance: number) {
  if (balance < 0) return `Зараз борг ${formatMoney(-balance)}`
  if (balance > 0) return `Зараз аванс ${formatMoney(balance)}`
  return 'Боргу й авансу немає'
}

/** Місяць з адреси: «2026-12». Невідомий — поточний. */
export const readMonth = (value: string | null, today: string) =>
  value && /^20\d\d-(0[1-9]|1[0-2])$/.test(value) ? value : today.slice(0, 7)

export function shiftMonth(month: string, step: 1 | -1) {
  const first = `${month}-01`
  return addDays(first, step === 1 ? 31 : -1).slice(0, 7)
}

const monthName = new Intl.DateTimeFormat('uk-UA', {
  timeZone: 'UTC',
  month: 'long',
  year: 'numeric',
})
/** «грудень 2026 р.» */
export const formatMonth = (month: string) =>
  monthName.format(new Date(`${month}-01T00:00:00Z`))

/** «2026-12-29» → «29.12.2026». */
export const shortDay = (date: string) => date.split('-').reverse().join('.')

export type PaymentFields = {
  student_id: string
  kind: PaymentKind
  amount: number
  paid_on: string
  note: string
  /** Лише для нового пакета. */
  package_price: number | null
  /** Лише для повернення: скільки занять пакета учень віддає. */
  return_lessons: number | null
}
export const paymentFieldOrder = [
  'student_id',
  'kind',
  'package_price',
  'return_lessons',
  'amount',
  'paid_on',
  'note',
] as const
export type PaymentErrors = Partial<
  Record<(typeof paymentFieldOrder)[number], string>
>

const isKind = (value: string): value is PaymentKind =>
  Object.hasOwn(kindNames, value)

export function parsePayment(read: (name: string) => string, today: string) {
  const errors: PaymentErrors = {}
  const money = (name: 'amount' | 'package_price') => {
    const value = parseMoney(read(name))
    if (!value)
      errors[name] = 'Впишіть суму в гривнях, наприклад 350 або 350,50'
    return value ?? 0
  }
  const student_id = read('student_id')
  if (!student_id) errors.student_id = 'Виберіть учня'
  const kind = read('kind')
  if (!isKind(kind)) {
    errors.kind = 'Виберіть, за що платіж'
    return { errors }
  }
  const amount = money('amount')
  const package_price = kind === 'package' ? money('package_price') : null
  const paid_on = read('paid_on')
  if (!/^\d{4}-\d\d-\d\d$/.test(paid_on) || paid_on < '2020-01-01')
    errors.paid_on = 'Виберіть дату'
  else if (paid_on > today) errors.paid_on = 'Дата ще не настала'
  const fields: PaymentFields = {
    student_id,
    kind,
    amount,
    paid_on,
    note: read('note').trim(),
    package_price,
    return_lessons:
      kind === 'refund' ? Number(read('return_lessons')) || null : null,
  }
  return Object.keys(errors).length ? { errors } : { fields, errors }
}
