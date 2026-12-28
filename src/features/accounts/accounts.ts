import { FunctionsHttpError } from '@supabase/supabase-js'
import type { AccountErrors } from '../../../supabase/functions/invite-user/account.ts'
import { supabase } from '../../lib/supabase'

export type Teacher = {
  id: string
  first_name: string
  last_name: string
  is_active: boolean
  email: string
  is_pending: boolean
  student_count: number
  group_names: string[]
  week_lesson_count: number
}

export const connectionError = 'Перевірте інтернет і спробуйте ще раз.'

const messages: Record<string, string> = {
  email: 'Акаунт із цією поштою вже є. Вкажіть іншу пошту.',
  lead: 'Із цієї заявки акаунт уже створено. Оновіть сторінку.',
  teacher: 'Цей викладач уже недоступний. Виберіть іншого.',
  limited:
    'Забагато листів за короткий час. Зачекайте кілька хвилин і спробуйте ще раз.',
  activated: 'Людина вже активувала запрошення.',
  missing: 'Доступ вимкнено або акаунта немає.',
  signedOut: 'Вхід завершився. Увійдіть ще раз.',
  forbidden: 'Запрошувати може лише адміністратор.',
  cleanup:
    'Лист не надіслано, а акаунт створено не повністю. Зверніться до розробника.',
}

export type InviteResult = {
  ok: boolean
  /** Текст для людини, якщо не вдалося. */
  message?: string
  fields?: AccountErrors
  /** Акаунт змінився, доки сторінка була відкрита: дані треба оновити. */
  outdated?: boolean
}

async function callInvite(body: object): Promise<InviteResult> {
  const failed = {
    ok: false,
    message: `Не вдалося надіслати запрошення. ${connectionError}`,
  }
  if (!supabase) return failed
  const { error } = await supabase.functions.invoke('invite-user', {
    body,
    timeout: 30_000,
  })
  if (!error) return { ok: true }
  if (!(error instanceof FunctionsHttpError)) return failed

  const reply = await (error.context as Response).json().catch(() => null)
  if (reply?.error === 'invalid' && reply.fields) {
    return { ok: false, fields: reply.fields }
  }
  const message = messages[reply?.error]
  const outdated = reply?.error === 'activated' || reply?.error === 'missing'
  return message ? { ok: false, message, outdated } : failed
}

export const inviteAccount = (account: object) =>
  callInvite({ action: 'invite', account })

export const resendInvite = (id: string) => callInvite({ action: 'resend', id })

/** null — не вдалося завантажити. */
export async function fetchTeachers() {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('list_teachers')
  return error ? null : (data as Teacher[])
}

/** null — не вдалося завантажити. */
export async function fetchAccount(id: string) {
  if (!supabase) return null
  const { data, error } = await supabase
    .rpc('get_account', { p_id: id })
    .maybeSingle()
  return error ? null : (data as { email: string; is_pending: boolean } | null)
}

/** Доступ змінює база за правилом адміністратора. */
export async function setAccess(
  id: string,
  role: 'student' | 'teacher',
  isActive: boolean,
) {
  if (!supabase) return false
  const { data, error } = await supabase
    .from('profiles')
    .update({ is_active: isActive })
    .eq('id', id)
    .eq('role', role)
    .select('id')
  return !error && data.length === 1
}
