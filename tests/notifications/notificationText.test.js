import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  notificationLink,
  notificationText,
} from '../../src/features/notifications/notificationText.ts'

const item = (fields) => ({
  id: '1',
  created_at: '2027-01-01T10:00:00Z',
  read_at: null,
  event_at: null,
  event_ends_at: null,
  lesson_count: 1,
  submission_id: null,
  lead_id: null,
  submission: null,
  student: null,
  group: null,
  lead: null,
  ...fields,
})
const lesson = {
  // 00:30 за Києвом: дата в календарі вже наступна.
  event_at: '2027-01-04T22:30:00Z',
  event_ends_at: '2027-01-04T23:30:00Z',
}
const marko = { person: { first_name: 'Марко', last_name: 'Перший' } }

test('урок і серія', () => {
  const one = item({ kind: 'lesson_moved', ...lesson })
  assert.equal(notificationText(one).title, 'Змінено час уроку')
  assert.match(notificationText(one).lines[0], /5 січня.*00:30–01:30/)
  assert.deepEqual(notificationLink(one, 'student'), {
    to: '/student/calendar?date=2027-01-05',
    label: 'Відкрити календар',
  })
  const series = notificationText({ ...one, lesson_count: 8 })
  assert.equal(series.title, 'Змінено час щотижневих уроків')
  assert.match(series.lines[0], /^Уроків: 8\. Перший: /)
})

test('перенесення уроку: запит, згода, відмова', () => {
  const asked = item({ kind: 'reschedule_asked', student: marko, ...lesson })
  const text = notificationText(asked)
  assert.match(text.lines[0], /^Новий час: .*00:30–01:30/)
  assert.equal(text.lines[1], 'Марко Перший')
  assert.equal(notificationLink(asked, 'teacher').to, '/teacher')
  const declined = item({ kind: 'reschedule_declined', ...lesson })
  assert.match(notificationText(declined).lines[0], /^Урок лишається: /)
  const accepted = item({ kind: 'reschedule_accepted', ...lesson })
  assert.equal(
    notificationLink(accepted, 'student').to,
    '/student/calendar?date=2027-01-05',
  )
})

test('робота: учень, викладач, рядок без доступу', () => {
  const work = item({
    kind: 'work_submitted',
    submission_id: 'w',
    submission: {
      student: marko,
      assignments: { title: 'Дроби', due_at: '2027-01-04T18:00:00Z' },
    },
  })
  assert.deepEqual(notificationText(work), {
    title: 'Здано роботу',
    lines: ['Марко Перший', 'Дроби'],
  })
  assert.equal(notificationLink(work, 'teacher').to, '/teacher/homework/w')
  assert.match(
    notificationText({ ...work, kind: 'homework_due' }).lines[1],
    /^Здати до: .*20:00$/,
  )
  // Учня забрали: імені база вже не віддає.
  assert.deepEqual(notificationText({ ...work, submission: null }).lines, [])
})

test('новий учень і заявка', () => {
  const student = item({
    kind: 'student_new',
    student: marko,
    group: { name: 'НМТ' },
  })
  assert.deepEqual(notificationText(student).lines, [
    'Марко Перший',
    'Група «НМТ»',
  ])
  assert.equal(notificationLink(student, 'teacher').to, '/teacher/calendar')
  const lead = item({ kind: 'lead_new', lead_id: 'l', lead: { name: 'Оля' } })
  assert.deepEqual(notificationText(lead).lines, ['Оля'])
  assert.equal(notificationLink(lead, 'admin').to, '/admin/leads/l')
})
