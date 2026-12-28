import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  checkDraft,
  isChanged,
  newDraft,
  toDraft,
} from '../../src/features/lessons/lessonDraft.ts'
import { fromKyivFields, toKyivFields } from '../../src/lib/dates.ts'

const lesson = {
  id: '1',
  type: 'individual',
  student_id: '2',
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
