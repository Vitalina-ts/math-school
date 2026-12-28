import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  contrast,
  lessonColors,
} from '../../src/features/lessons/lessonColors.ts'
import { studentColors } from '../../src/features/students/studentColors.ts'
import { visibleHours } from '../../src/features/lessons/visibleHours.ts'
import { formatPeriod } from '../../src/lib/dates.ts'

test('текст на будь-якому кольорі читабельний, зокрема скасований', () => {
  const colors = [
    ...studentColors.map(({ value }) => value),
    '#000000',
    '#ffffff',
    '#808080',
    '#2540cf',
    null,
    'червоний',
    'url(x)',
  ]
  for (const color of colors) {
    for (const cancelled of [false, true]) {
      const { background, text } = lessonColors(color, cancelled)
      assert.match(background, /^#[0-9a-f]{6}$/i)
      assert.ok(contrast(background, text) >= 4, `${color} ${cancelled}`)
    }
  }
})

const lesson = (starts_at, ends_at) => ({ starts_at, ends_at })

test('години тижня розширюються, щоб показати кожен урок', () => {
  assert.deepEqual(visibleHours([]), { min: '08:00:00', max: '21:00:00' })
  assert.deepEqual(
    visibleHours([
      lesson('2027-01-04T04:30:00Z', '2027-01-04T05:30:00Z'),
      lesson('2027-01-04T19:00:00Z', '2027-01-04T20:00:00Z'),
    ]),
    { min: '06:00:00', max: '22:00:00' },
  )
  // До київської півночі включно й через неї.
  assert.equal(
    visibleHours([lesson('2027-01-04T21:00:00Z', '2027-01-04T22:00:00Z')]).max,
    '24:00:00',
  )
  assert.deepEqual(
    visibleHours([lesson('2027-01-04T21:30:00Z', '2027-01-04T22:30:00Z')]),
    { min: '00:00:00', max: '24:00:00' },
  )
})

test('час уроку за Києвом узимку й улітку', () => {
  assert.match(
    formatPeriod('2027-01-04T14:00:00Z', '2027-01-04T15:00:00Z'),
    /^понеділок, 4 січня 2027.*16:00–17:00$/,
  )
  assert.match(
    formatPeriod('2027-07-05T14:00:00Z', '2027-07-05T15:00:00Z'),
    /17:00–18:00$/,
  )
})
