import { supabase } from '../../lib/supabase'
import {
  linkError,
  newPasswordError,
  resetRequestError,
} from './passwordErrors'

const notConfigured = 'Вхід ще не налаштовано. Зверніться до адміністратора.'

export type PasswordLink = { tokenHash: string; type: 'recovery' | 'invite' }

/**
 * Дані з листа: /new-password#token_hash=…&type=recovery. Вони після #,
 * щоб код не потрапляв у журнали сервера.
 */
export function readPasswordLink(hash: string): PasswordLink | null {
  const params = new URLSearchParams(hash.slice(1))
  const tokenHash = params.get('token_hash')
  const type = params.get('type')
  if (!tokenHash || (type !== 'recovery' && type !== 'invite')) return null
  return { tokenHash, type }
}

/** Повертає текст помилки або null. null не означає, що така пошта існує. */
export async function requestPasswordReset(email: string) {
  if (!supabase) return notConfigured
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/new-password`,
  })
  return error ? resetRequestError(error) : null
}

/** Посилання одноразове: після успіху людина вже увійшла. */
export async function openPasswordLink({ tokenHash, type }: PasswordLink) {
  if (!supabase) return { expired: false, error: notConfigured }
  const { error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type,
  })
  if (!error) return { expired: false, error: null }
  const message = linkError(error)
  return { expired: message === null, error: message }
}

/** Повертає текст помилки або null, якщо пароль збережено. */
export async function saveNewPassword(password: string) {
  if (!supabase) return notConfigured
  const { error } = await supabase.auth.updateUser({ password })
  if (error) return newPasswordError(error)
  // Хто знав старий пароль, не повинен лишитися в кабінеті на іншому пристрої.
  await supabase.auth.signOut({ scope: 'others' })
  return null
}
