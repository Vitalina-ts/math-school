import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  fromWeekDraft,
  intervalError,
  movedLessons,
  offLessons,
  offPeriods,
  offReason,
  toWeekDraft,
} from '../../src/features/hours/workingHours.ts'
import { addDays, fromKyivFields } from '../../src/lib/dates.ts'

const at = (date, time) => fromKyivFields(date, time).toISOString()
const lesson = (date, from, to, endDate = date) => ({
  starts_at: at(date, from),
  ends_at: at(endDate, to),
})
const hour = (weekday, starts_at, ends_at) => ({ weekday, starts_at, ends_at })
// 4 січня 2027 — понеділок.
const schedule = {
  hours: [
    hour(1, '10:00:00', '13:00:00'),
    hour(1, '13:00:00', '15:00:00'),
    hour(1, '16:00:00', '20:00:00'),
    hour(2, '18:00:00', '24:00:00'),
    hour(3, '00:00:00', '02:00:00'),
  ],
  timeOff: [{ id: '1', starts_on: '2027-01-11', ends_on: '2027-01-12' }],
}
const reason = (item, of = schedule) =>
  offReason(of, item.starts_at, item.ends_at)

test('урок у робочий і неробочий час', () => {
  assert.equal(reason(lesson('2027-01-04', '10:00', '11:00')), null)
  assert.equal(reason(lesson('2027-01-04', '19:00', '20:00')), null)
  // Проміжки впритул — суцільний робочий час.
  assert.equal(reason(lesson('2027-01-04', '12:30', '13:30')), null)
  assert.equal(reason(lesson('2027-01-04', '09:59', '11:00')), 'hours')
  assert.equal(reason(lesson('2027-01-04', '14:30', '15:01')), 'hours')
  assert.equal(reason(lesson('2027-01-04', '14:30', '16:30')), 'hours')
  assert.equal(reason(lesson('2027-01-10', '12:00', '13:00')), 'hours')
})

test('урок через північ', () => {
  assert.equal(
    reason(lesson('2027-01-05', '23:00', '01:00', '2027-01-06')),
    null,
  )
  assert.equal(
    reason(lesson('2027-01-05', '23:00', '00:00', '2027-01-06')),
    null,
  )
  assert.equal(
    reason(lesson('2027-01-04', '23:00', '01:00', '2027-01-05')),
    'hours',
  )
})

test('відпустка перекриває звичайний тиждень', () => {
  assert.equal(reason(lesson('2027-01-11', '10:00', '11:00')), 'time_off')
  assert.equal(reason(lesson('2027-01-12', '19:00', '20:00')), 'time_off')
  assert.equal(reason(lesson('2027-01-18', '10:00', '11:00')), null)
})

test('години не задано: попереджає лише відпустка', () => {
  const empty = { ...schedule, hours: [] }
  assert.equal(reason(lesson('2027-01-10', '03:00', '04:00'), empty), null)
  assert.equal(
    reason(lesson('2027-01-11', '10:00', '11:00'), empty),
    'time_off',
  )
  assert.deepEqual(
    offPeriods({ hours: [], timeOff: [] }, '2027-01-04', '2027-01-11', false),
    [],
  )
})

test('літній час: ті самі години на годиннику', () => {
  // 29 березня 2027 — понеділок після переведення.
  assert.equal(reason(lesson('2027-03-29', '10:00', '11:00')), null)
  assert.equal(reason(lesson('2027-03-29', '09:00', '10:00')), 'hours')
})

test('фон календаря', () => {
  assert.deepEqual(offPeriods(schedule, '2027-01-04', '2027-01-05', false), [
    { start: at('2027-01-04', '00:00'), end: at('2027-01-04', '10:00') },
    { start: at('2027-01-04', '15:00'), end: at('2027-01-04', '16:00') },
    { start: at('2027-01-04', '20:00'), end: at('2027-01-05', '00:00') },
  ])
  assert.deepEqual(
    offPeriods(schedule, '2027-01-09', '2027-01-13', true).map(
      ({ start }) => start,
    ),
    ['2027-01-09', '2027-01-10', '2027-01-11', '2027-01-12'],
  )
})

test('серія: усі неробочі дати й перенесення', () => {
  const series = ['2027-01-04', '2027-01-11', '2027-01-18'].map((date) =>
    lesson(date, '10:00', '11:00'),
  )
  assert.deepEqual(offLessons(schedule, series), [
    { at: at('2027-01-11', '10:00'), reason: 'time_off' },
  ])
  const moved = movedLessons(
    series,
    series[0],
    lesson('2027-01-05', '18:30', '20:00'),
  )
  assert.deepEqual(moved, [
    lesson('2027-01-05', '18:30', '20:00'),
    lesson('2027-01-12', '18:30', '20:00'),
    lesson('2027-01-19', '18:30', '20:00'),
  ])
  // Через переведення годинника час на годиннику лишається.
  const spring = [
    lesson('2027-03-22', '10:00', '11:00'),
    lesson('2027-03-29', '10:00', '11:00'),
  ]
  assert.deepEqual(movedLessons(spring, spring[0], spring[0]), spring)
})

test('форма: туди й назад, помилки', () => {
  const draft = toWeekDraft(schedule.hours)
  assert.equal(draft.length, 7)
  assert.deepEqual(draft[1], [{ from: '18:00', to: '00:00' }])
  assert.deepEqual(draft[6], [])
  assert.deepEqual(
    fromWeekDraft(draft).map((item) => Object.values(item).join(' ')),
    schedule.hours.map(
      ({ weekday, starts_at, ends_at }) =>
        `${weekday} ${starts_at.slice(0, 5)} ${ends_at.slice(0, 5)}`,
    ),
  )
  const errors = (...day) => day.map((_, index) => intervalError(day, index))
  const span = (from, to) => ({ from, to })
  assert.deepEqual(errors(span('09:00', '12:00'), span('12:00', '00:00')), [
    undefined,
    undefined,
  ])
  assert.deepEqual(errors(span('09:00', '12:00'), span('11:00', '13:00')), [
    'Проміжки накладаються',
    'Проміжки накладаються',
  ])
  assert.deepEqual(errors(span('', '12:00')), ['Вкажіть початок і кінець'])
  assert.deepEqual(errors(span('12:00', '12:00')), [
    'Кінець має бути після початку',
  ])
  assert.equal(addDays('2027-01-31', 1), '2027-02-01')
})
