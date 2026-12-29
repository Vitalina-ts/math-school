import { signedOutText } from '../../lib/errorText'
import { supabase } from '../../lib/supabase'
import { connectionError } from '../accounts/accounts'
import type {
  Account,
  Overview,
  PaymentErrors,
  PaymentFields,
} from './payments'

/** month — «2026-12». null — не вдалося завантажити. */
export async function fetchPayments(month: string) {
  const answer = await supabase?.rpc('payments_overview', {
    p_month: `${month}-01`,
  })
  return answer && !answer.error ? (answer.data as Overview | null) : null
}

/** Текст помилки або стан, який повернула база. */
async function call(name: string, args: object) {
  const answer = await supabase?.rpc(name, args)
  if (!answer || answer.error) {
    // Відмова сервера повторенням не лікується, на відміну від обриву.
    const refused = answer && answer.status >= 400 && answer.status < 500
    return {
      message: refused
        ? signedOutText
        : `Не вдалося зберегти. ${connectionError}`,
    }
  }
  const result = answer.data as string
  return result === 'missing' ? { message: signedOutText } : { result }
}

type Failure = { message?: string; errors?: PaymentErrors; exists?: boolean }

/** id вигадує форма: повтор із тим самим id не створить другого платежу. */
export async function addPayment(
  id: string,
  fields: PaymentFields,
): Promise<Failure | undefined> {
  const { message, result } = await call('add_payment', {
    p_id: id,
    p_student_id: fields.student_id,
    p_kind: fields.kind,
    p_amount: fields.amount,
    p_paid_on: fields.paid_on,
    p_note: fields.note || null,
    p_package_price: fields.package_price,
    p_return_lessons: fields.return_lessons,
  })
  if (message) return { message }
  if (result === 'date') return { errors: { paid_on: 'Дата ще не настала' } }
  if (result === 'lessons')
    return { errors: { return_lessons: 'У пакеті вже немає стільки занять' } }
  if (result === 'too_much')
    return {
      errors: {
        amount:
          'Це більше, ніж можна повернути: аванс учня разом із вартістю занять, які він віддає',
      },
    }
  if (result === 'exists')
    return {
      exists: true,
      message:
        'Попередня спроба вже записала платіж, але з іншими даними. Перевірте список платежів. Якщо потрібен ще один, натисніть «Записати» ще раз.',
    }
}

/** Повертає текст помилки або undefined, якщо скасовано. */
export async function cancelPayment(id: string, reason: string) {
  const { message, result } = await call('cancel_payment', {
    p_id: id,
    p_reason: reason,
  })
  if (result === 'refunded')
    return 'За цим платежем уже повертали гроші. Спершу скасуйте повернення.'
  if (result === 'used')
    return 'Із цього пакета вже були уроки, тому скасувати його не можна. Щоб віддати гроші, запишіть повернення.'
  return message
}

/** null — не вдалося завантажити. */
export async function fetchStudentAccount(studentId: string) {
  const answer = await supabase?.rpc('student_account', {
    p_student_id: studentId,
  })
  return answer && !answer.error ? (answer.data as Account | null) : null
}

/** Ціна уроку в копійках. null — не вдалося завантажити. */
export async function fetchLessonPrice(studentId: string) {
  const answer = await supabase?.rpc('get_student_price', {
    p_student_id: studentId,
  })
  return answer && !answer.error ? (answer.data as number | null) : null
}

/** Повертає текст помилки або undefined, якщо збережено. */
export const saveLessonPrice = async (studentId: string, price: number) =>
  (await call('set_student_price', { p_student_id: studentId, p_price: price }))
    .message
