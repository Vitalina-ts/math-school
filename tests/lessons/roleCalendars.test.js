import assert from 'node:assert/strict'
import { test } from 'node:test'
import { URLSearchParams } from 'node:url'
import {
  matchesFilters,
  readCalendarFilters,
} from '../../src/features/lessons/calendarFilters.ts'
import { checkDraft, newDraft } from '../../src/features/lessons/lessonDraft.ts'
import { dayName, formatTimes } from '../../src/lib/dates.ts'

const [first, second] = [1, 2].map(
  (n) => `00000000-0000-4000-8000-00000000000${n}`,
)

test('фільтри календаря діють разом, сміття в адресі не заважає', () => {
  const lessons = [
    { id: 1, teacher_id: first, type: 'individual', status: 'planned' },
    { id: 2, teacher_id: first, type: 'group', status: 'planned' },
    { id: 3, teacher_id: first, type: 'group', status: 'cancelled' },
    { id: 4, teacher_id: second, type: 'group', status: 'planned' },
  ]
  const found = (search) => {
    const filters = readCalendarFilters(new URLSearchParams(search))
    return lessons
      .filter((lesson) => matchesFilters(lesson, filters))
      .map(({ id }) => id)
  }
  assert.deepEqual(found(''), [1, 2, 3, 4])
  assert.deepEqual(found(`teacher=${first}`), [1, 2, 3])
  assert.deepEqual(found(`teacher=${first}&type=group`), [2, 3])
  assert.deepEqual(found(`teacher=${first}&type=group&status=planned`), [2])
  assert.deepEqual(found(`teacher=${second}&status=cancelled`), [])
  assert.deepEqual(found('teacher=x&type=toString&status=1'), [1, 2, 3, 4])
})

test('«сьогодні» й «завтра» — за київським календарем', () => {
  // 23:30 у Києві 27 березня; вночі 28-го переводять годинник.
  const night = new Date('2027-03-27T21:30:00Z')
  assert.equal(dayName('2027-03-27T21:45:00Z', night), 'сьогодні')
  assert.equal(dayName('2027-03-27T22:15:00Z', night), 'завтра')
  assert.equal(dayName('2027-03-28T20:30:00Z', night), 'завтра')
  assert.match(dayName('2027-03-28T21:30:00Z', night), /^понеділок, 29 березня/)
  assert.equal(
    dayName('2027-01-01T10:00:00Z', new Date('2026-12-31T10:00:00Z')),
    'завтра',
  )
  assert.equal(
    formatTimes('2027-01-04T14:00:00Z', '2027-01-04T14:55:00Z'),
    '16:00–16:55',
  )
})

test('форма адміністратора вимагає викладача, форма викладача — ні', () => {
  const draft = {
    ...newDraft('2027-01-04', '16:00'),
    studentId: 's',
    minutes: '60',
  }
  assert.equal(checkDraft(draft, true).errors.teacherId, 'Виберіть викладача')
  assert.equal(checkDraft(draft).changes.teacher_id, null)
  const chosen = checkDraft({ ...draft, teacherId: first }, true)
  assert.equal(chosen.changes.teacher_id, first)
})
