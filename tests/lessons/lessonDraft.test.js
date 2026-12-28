import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  affectsSeries,
  checkDraft,
  isChanged,
  newDraft,
  toDraft,
} from '../../src/features/lessons/lessonDraft.ts'
import {
  addKyivWeeks,
  formatKyivFields,
  fromKyivFields,
  toKyivFields,
} from '../../src/lib/dates.ts'

const lesson = {
  id: '1',
  type: 'individual',
  student_id: '2',
  series_id: null,
  group_id: null,
  group_url: null,
  status: 'planned',
  starts_at: '2027-07-05T13:00:00.000Z',
  ends_at: '2027-07-05T13:55:00.000Z',
  lesson_url: null,
  topic: 'Дроби',
  preparation: null,
  note: null,
}

test('київський час → UTC узимку, улітку й у дні переведення', () => {
  const utc = (date, time) => fromKyivFields(date, time)?.toISOString()
  assert.equal(utc('2027-01-04', '16:00'), '2027-01-04T14:00:00.000Z')
  assert.equal(utc('2027-07-05', '16:00'), '2027-07-05T13:00:00.000Z')
  assert.equal(utc('2027-01-05', '00:30'), '2027-01-04T22:30:00.000Z')
  // 28 березня після 02:59 одразу 04:00.
  assert.equal(utc('2027-03-28', '02:59'), '2027-03-28T00:59:00.000Z')
  assert.equal(utc('2027-03-28', '03:30'), undefined)
  assert.equal(utc('2027-03-28', '04:00'), '2027-03-28T01:00:00.000Z')
  // 31 жовтня 03:30 буває двічі: беремо перше.
  assert.equal(utc('2027-10-31', '03:30'), '2027-10-31T00:30:00.000Z')
  assert.equal(utc('2027-10-31', '16:00'), '2027-10-31T14:00:00.000Z')
  assert.equal(utc('', '16:00'), undefined)
  assert.deepEqual(toKyivFields('2027-01-04T22:30:00Z'), {
    date: '2027-01-05',
    time: '00:30',
  })
})

test('урок → форма → урок без змін', () => {
  const draft = toDraft(lesson)
  assert.equal(draft.time, '16:00')
  assert.equal(draft.minutes, '55')
  assert.equal(isChanged(draft, { ...draft }), false)
  const { changes } = checkDraft(draft)
  assert.equal(changes.starts_at, lesson.starts_at)
  assert.equal(changes.ends_at, lesson.ends_at)
  assert.equal(changes.lesson_url, null)
})

test('форма показує помилки біля полів', () => {
  const fields = (change) =>
    Object.keys(checkDraft({ ...toDraft(lesson), ...change }).errors)
  assert.deepEqual(Object.keys(checkDraft(newDraft()).errors), [
    'studentId',
    'date',
    'time',
    'minutes',
  ])
  for (const minutes of ['0', '4', '481', '10.5', '-30', 'x']) {
    assert.deepEqual(fields({ minutes }), ['minutes'], minutes)
  }
  assert.deepEqual(fields({ url: 'http://x.test' }), ['url'])
  assert.deepEqual(fields({ date: '2027-03-28', time: '03:30' }), ['time'])
  assert.deepEqual(fields({ topic: 'x'.repeat(201) }), ['topic'])
})

test('той самий київський час через тиждень у дні переведення', () => {
  const next = (iso, weeks = 1) => addKyivWeeks(iso, weeks)?.toISOString()
  // Березень: 16:00 — це 14:00 UTC, а після переведення 13:00.
  assert.equal(next('2027-03-22T14:00:00Z'), '2027-03-29T13:00:00.000Z')
  // Жовтень: навпаки.
  assert.equal(next('2027-10-25T13:00:00Z'), '2027-11-01T14:00:00.000Z')
  // Урок одразу після півночі: в UTC це ще попередній день.
  assert.equal(next('2027-03-22T22:30:00Z'), '2027-03-29T21:30:00.000Z')
  assert.equal(next('2027-03-21T01:30:00Z'), undefined)
  assert.equal(next('2027-12-27T14:00:00Z'), '2028-01-03T14:00:00.000Z')
  assert.match(formatKyivFields('2027-03-28T03:30'), /28 березня 2027.*03:30/)
})

test('про серію питаємо лише тоді, коли зміна її стосується', () => {
  const series = { ...lesson, series_id: '9' }
  const before = Date.parse('2027-07-01T00:00:00Z')
  const asks = (change, of = series, now = before) =>
    affectsSeries(of, { ...toDraft(of), ...change }, now)
  assert.equal(asks({ time: '17:00' }), true)
  assert.equal(asks({ status: 'cancelled' }), true)
  assert.equal(asks({}), false)
  assert.equal(asks({ note: 'Лише тут' }), false)
  assert.equal(asks({ status: 'done', topic: 'x' }), false)
  assert.equal(asks({ topic: 'x' }, lesson), false)
  assert.equal(asks({ topic: 'x' }, { ...series, status: 'done' }), false)
  assert.equal(asks({ topic: 'x' }, series, before + 30 * 86_400_000), false)
})

test('груповий урок: група замість учня, посилання групи не копіюється', () => {
  const url = 'https://example.test/group'
  const group = {
    ...lesson,
    type: 'group',
    student_id: null,
    group_id: '7',
    group_url: url,
  }
  const draft = toDraft(group)
  assert.equal(draft.url, url, 'підставлено')
  const saved = (change) => checkDraft({ ...draft, ...change }).changes
  assert.equal(saved({}).student_id, null)
  assert.equal(saved({}).group_id, '7')
  assert.equal(saved({}).lesson_url, null)
  assert.equal(saved({ url: '' }).lesson_url, null)
  assert.equal(
    saved({ url: 'https://example.test/one' }).lesson_url,
    'https://example.test/one',
  )
  const { errors } = checkDraft({ ...newDraft(), type: 'group' })
  assert.equal(errors.groupId, 'Виберіть групу')
  assert.equal(errors.studentId, undefined)
})
