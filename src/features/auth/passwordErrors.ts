type ServerError = { status?: number; code?: string }

const offline = 'Перевірте інтернет і спробуйте ще раз.'

/** Немає відповіді від сервера або він тимчасово недоступний. */
function isOffline({ status }: ServerError) {
  return !status || status === 502 || status === 503 || status === 504
}

/**
 * Помилка запиту на відновлення або null, якщо показати звичайну відповідь.
 * Ліміт листів і збій надсилання бувають лише для пошти, яка існує, тому
 * про них не кажемо: інакше сторінка видавала б, чи є такий акаунт.
 */
export function resetRequestError(error: ServerError): string | null {
  if (isOffline(error)) return `Не вдалося надіслати. ${offline}`
  if (error.code === 'over_request_rate_limit') {
    return 'Забагато спроб. Зачекайте кілька хвилин і спробуйте ще раз.'
  }
  return null
}

/** Помилка перевірки посилання або null, якщо воно вже не діє. */
export function linkError(error: ServerError): string | null {
  if (isOffline(error)) return `Не вдалося перевірити посилання. ${offline}`
  if (error.status === 429) {
    return 'Забагато спроб. Зачекайте кілька хвилин і спробуйте ще раз.'
  }
  return null
}

export function newPasswordError(error: ServerError): string {
  if (error.code === 'same_password') {
    return 'Це ваш старий пароль. Придумайте інший.'
  }
  if (error.status === 422) {
    return 'Цей пароль не підходить. Придумайте складніший.'
  }
  return `Не вдалося зберегти пароль. ${offline}`
}
