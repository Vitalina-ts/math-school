import assert from 'node:assert/strict'
import { test } from 'node:test'
import { plural, splitName } from '../../src/features/accounts/accountText.ts'
import { parseAccount } from '../../supabase/functions/invite-user/account.ts'

const teacherId = '11111111-1111-4111-8111-111111111111'
const student = {
  role: 'student',
  firstName: ' Марко ',
  lastName: 'Перший',
  email: ' Marko@Example.test ',
  grade: '7',
  phone: '',
  telegram: 'https://t.me/marko_test',
  format: 'individual',
  teacherId,
  consent: true,
}

test('поля учня очищуються', () => {
  assert.deepEqual(parseAccount(student).account, {
    role: 'student',
    firstName: 'Марко',
    lastName: 'Перший',
    email: 'marko@example.test',
    grade: 7,
    phone: null,
    telegram: '@marko_test',
    format: 'individual',
    teacherId,
    leadId: null,
  })
})

test('учень групи створюється без викладача', () => {
  const { account } = parseAccount({ ...student, format: 'group' })
  assert.equal(account.teacherId, null)
})

test('помилки в полях', () => {
  const cases = [
    [{ firstName: ' ' }, { firstName: 'required' }],
    [{ lastName: 'x'.repeat(101) }, { lastName: 'long' }],
    [{ email: '' }, { email: 'required' }],
    [{ email: 'a@b' }, { email: 'invalid' }],
    [{ grade: '' }, { grade: 'required' }],
    [{ grade: 13 }, { grade: 'invalid' }],
    [{ telegram: '' }, { contact: 'required' }],
    [{ phone: '12' }, { phone: 'invalid' }],
    [{ format: '' }, { format: 'required' }],
    [{ teacherId: '' }, { teacherId: 'required' }],
    [{ consent: 'true' }, { consent: 'required' }],
    [{ leadId: '1' }, { leadId: 'invalid' }],
  ]
  for (const [change, errors] of cases) {
    assert.deepEqual(parseAccount({ ...student, ...change }), { errors })
  }
  for (const input of [null, 'x', 7, []]) {
    assert.equal(parseAccount(input).account, undefined)
  }
})

test('імʼя із заявки ділиться на імʼя та прізвище', () => {
  assert.deepEqual(splitName(' Ірина  Вигадана '), {
    firstName: 'Ірина',
    lastName: 'Вигадана',
  })
  assert.deepEqual(splitName('Ірина'), { firstName: 'Ірина', lastName: '' })
})

test('відмінки після чисел', () => {
  const pupils = (count) => plural(count, 'учень', 'учні', 'учнів')
  assert.deepEqual([0, 1, 3, 5, 11, 12, 21, 22].map(pupils), [
    '0 учнів',
    '1 учень',
    '3 учні',
    '5 учнів',
    '11 учнів',
    '12 учнів',
    '21 учень',
    '22 учні',
  ])
})
