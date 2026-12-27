import assert from 'node:assert/strict'
import { test } from 'node:test'
import { signInErrorMessage } from '../../src/features/auth/signInError.ts'

test('усі відмови сервера мають однаковий текст', () => {
  const texts = [400, 401, 403, 404, 422].map(signInErrorMessage)
  assert.deepEqual(new Set(texts), new Set(['Неправильна пошта або пароль.']))
})

test('ліміт спроб і збій мережі не схожі на неправильний пароль', () => {
  assert.match(signInErrorMessage(429), /Забагато спроб/)
  for (const status of [undefined, 0, 500, 503]) {
    assert.match(signInErrorMessage(status), /Перевірте інтернет/)
  }
})
