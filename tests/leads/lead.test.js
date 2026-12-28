import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseLead } from '../../supabase/functions/create-lead/lead.ts'

const valid = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Заявник',
  phone: '+380 00 000 00 00',
  consent: true,
}
const errorsOf = (change) => parseLead({ ...valid, ...change }).errors

test('досить імені, згоди й одного контакту', () => {
  assert.deepEqual(parseLead(valid), {
    errors: {},
    lead: {
      id: valid.id,
      name: 'Заявник',
      grade: null,
      goal: null,
      format: null,
      phone: '+380 00 000 00 00',
      telegram: null,
      comment: null,
    },
  })
  assert.deepEqual(errorsOf({ phone: '', telegram: '@nick' }), {})
})

test('обовʼязкові поля', () => {
  assert.deepEqual(errorsOf({ name: '  ' }), { name: 'required' })
  assert.deepEqual(errorsOf({ phone: ' ' }), { contact: 'required' })
  for (const consent of [false, undefined, 'true', 1]) {
    assert.deepEqual(errorsOf({ consent }), { consent: 'required' })
  }
})

test('довжина: рівно межа проходить, на символ більше — ні', () => {
  for (const [field, limit] of [
    ['name', 200],
    ['goal', 500],
    ['comment', 2000],
  ]) {
    assert.deepEqual(errorsOf({ [field]: 'я'.repeat(limit) }), {})
    assert.deepEqual(errorsOf({ [field]: 'я'.repeat(limit + 1) }), {
      [field]: 'long',
    })
  }
  assert.deepEqual(errorsOf({ phone: '0'.repeat(51) }), { phone: 'long' })
  assert.deepEqual(errorsOf({ telegram: 'a'.repeat(101) }), {
    telegram: 'long',
  })
})

test('клас від 1 до 12, з форми приходить рядком', () => {
  for (const grade of [1, 12, '7']) {
    assert.equal(parseLead({ ...valid, grade }).lead.grade, Number(grade))
  }
  assert.equal(parseLead({ ...valid, grade: '' }).lead.grade, null)
  for (const grade of [0, 13, 7.5, 'сьомий', true, [7], {}]) {
    assert.deepEqual(errorsOf({ grade }), { grade: 'invalid' })
  }
})

test('формат лише з двох значень', () => {
  assert.equal(parseLead({ ...valid, format: 'group' }).lead.format, 'group')
  assert.equal(parseLead({ ...valid, format: '' }).lead.format, null)
  assert.deepEqual(errorsOf({ format: 'pair' }), { format: 'invalid' })
})

test('телефон', () => {
  for (const phone of ['0000000000', '(000) 000-00-00', '+48 000 000 000']) {
    assert.deepEqual(errorsOf({ phone }), {})
  }
  for (const phone of ['12345', 'подзвоніть мені', '0000000000000000']) {
    assert.deepEqual(errorsOf({ phone }), { phone: 'invalid' })
  }
})

test('Telegram: нік або посилання стають @ніком', () => {
  for (const telegram of ['nick', '@nick', 't.me/nick', 'https://t.me/nick/']) {
    assert.equal(parseLead({ ...valid, telegram }).lead.telegram, '@nick')
  }
  for (const telegram of ['@нік', '0000000000', 'https://example.test/nick']) {
    assert.deepEqual(errorsOf({ telegram }), { telegram: 'invalid' })
  }
})

test('чужі типи, зайві поля й нульовий символ', () => {
  for (const input of [null, undefined, 'x', 7, []]) {
    assert.equal(parseLead(input).lead, undefined)
  }
  assert.deepEqual(errorsOf({ name: { a: 1 } }), { name: 'invalid' })
  assert.deepEqual(errorsOf({ id: 'x' }), { id: 'invalid' })
  const { lead } = parseLead({
    ...valid,
    name: 'За\0явник',
    status: 'active',
    admin_comment: 'x',
  })
  assert.equal(lead.name, 'Заявник')
  assert.equal('status' in lead || 'admin_comment' in lead, false)
})
