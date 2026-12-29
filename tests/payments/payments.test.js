import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  formatMoney,
  moneyField,
  parseMoney,
  parsePayment,
  readMonth,
  shiftMonth,
} from '../../src/features/payments/payments.ts'

const plain = (text) => text.replace(/\s/g, '')

test('гривні з поля стають цілими копійками', () => {
  assert.equal(parseMoney('350'), 35000)
  assert.equal(parseMoney(' 2 800 '), 280000)
  assert.equal(parseMoney('350,5'), 35050)
  assert.equal(parseMoney('0.29'), 29)
  assert.equal(parseMoney('1.15'), 115)
  assert.equal(parseMoney('100000'), 10_000_000)
  for (const bad of ['', '-5', '1,234', 'сто', '1e3', '100000,01'])
    assert.equal(parseMoney(bad), null, bad)
})

test('копійки показуються гривнями', () => {
  assert.equal(plain(formatMoney(280000)), '2800грн')
  assert.equal(plain(formatMoney(35050)), '350,50грн')
  for (const sum of [29, 35000, 35050, 280000])
    assert.equal(parseMoney(moneyField(sum)), sum)
})

test('місяць береться з адреси й гортається через рік', () => {
  assert.equal(readMonth('2026-11', '2026-12-29'), '2026-11')
  for (const bad of [null, '', '2026-13', 'abc'])
    assert.equal(readMonth(bad, '2026-12-29'), '2026-12')
  assert.equal(shiftMonth('2026-12', 1), '2027-01')
  assert.equal(shiftMonth('2027-01', -1), '2026-12')
  assert.equal(shiftMonth('2027-01', 1), '2027-02')
})

const parse = (change) => {
  const form = {
    student_id: 'a',
    kind: 'lessons',
    amount: '350',
    paid_on: '2026-12-29',
    package_price: '2800',
    return_lessons: '3',
    ...change,
  }
  return parsePayment((name) => form[name] ?? '', '2026-12-29')
}

test('ціна пакета й повернені заняття йдуть лише зі своїм видом', () => {
  const lessons = parse({}).fields
  assert.equal(lessons.package_price, null)
  assert.equal(lessons.return_lessons, null)
  assert.equal(parse({ kind: 'package' }).fields.package_price, 280000)
  assert.equal(parse({ kind: 'refund' }).fields.return_lessons, 3)
  assert.equal(
    parse({ kind: 'refund', return_lessons: '0' }).fields.return_lessons,
    null,
  )
})

test('порожні й неправильні поля названо', () => {
  const { fields, errors } = parse({
    student_id: '',
    amount: '0',
    paid_on: '2026-12-30',
  })
  assert.equal(fields, undefined)
  assert.deepEqual(Object.keys(errors).sort(), [
    'amount',
    'paid_on',
    'student_id',
  ])
  assert.ok(parse({ kind: 'package', package_price: 'х' }).errors.package_price)
  assert.ok(parse({ kind: 'toString' }).errors.kind)
})
