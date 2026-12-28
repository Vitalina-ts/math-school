import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  linkError,
  newPasswordError,
  resetRequestError,
} from '../../src/features/auth/passwordErrors.ts'

test('запит на відновлення не видає, чи існує пошта', () => {
  // Ці відмови сервер дає лише для наявної пошти.
  for (const error of [
    { status: 429, code: 'over_email_send_rate_limit' },
    { status: 500, code: 'unexpected_failure' },
    { status: 400, code: 'validation_failed' },
  ]) {
    assert.equal(resetRequestError(error), null)
  }
})

test('збій мережі й ліміт спроб пояснюємо: вони не залежать від пошти', () => {
  for (const status of [undefined, 0, 503]) {
    assert.match(resetRequestError({ status }), /інтернет/)
    assert.match(linkError({ status }), /інтернет/)
  }
  assert.match(
    resetRequestError({ status: 429, code: 'over_request_rate_limit' }),
    /Забагато спроб/,
  )
  assert.match(linkError({ status: 429 }), /Забагато спроб/)
})

test('прострочене посилання — це не збій', () => {
  assert.equal(linkError({ status: 403, code: 'otp_expired' }), null)
})

test('помилки нового пароля', () => {
  assert.match(
    newPasswordError({ status: 422, code: 'same_password' }),
    /старий пароль/,
  )
  assert.match(
    newPasswordError({ status: 422, code: 'weak_password' }),
    /складніший/,
  )
  assert.match(newPasswordError({ status: 0 }), /інтернет/)
})
