/* global URLSearchParams */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  changeFilters,
  readFilters,
} from '../../src/features/students/filters.ts'
import {
  checkDraft,
  isChanged,
  toDraft,
} from '../../src/features/students/studentDraft.ts'

const teacher = '11111111-1111-4111-8111-111111111111'

test('фільтри читаються з адреси, а незрозуміле ігнорується', () => {
  const read = (search) => readFilters(new URLSearchParams(search))
  assert.deepEqual(
    read(`q=їжак&teacher=${teacher}&format=group&status=paused&page=3`),
    { q: 'їжак', teacher, format: 'group', status: 'paused', page: 3 },
  )
  const empty = { q: '', teacher: '', format: '', status: '', page: 1 }
  assert.deepEqual(read(''), empty)
  assert.deepEqual(read('teacher=x&format=pair&status=toString&page=-2'), empty)
})

test('зміна фільтра зберігає решту й повертає на першу сторінку', () => {
  assert.equal(
    changeFilters('?q=a&page=3', { format: 'group' }).toString(),
    'q=a&format=group',
  )
  assert.equal(changeFilters('?q=a&page=3', { q: '' }).toString(), '')
  assert.equal(changeFilters('?q=a', { page: '2' }).toString(), 'q=a&page=2')
})

const student = {
  first_name: 'Марко',
  last_name: 'Перший',
  grade: 7,
  goal: null,
  phone: null,
  telegram: '@nick',
  format: 'individual',
  teacher_id: teacher,
  color: null,
}

test('профіль: без змін, перевірка полів, викладач зникає в групі', () => {
  const draft = toDraft(student)
  assert.equal(isChanged(draft, { ...draft }), false)
  assert.equal(isChanged(draft, { ...draft, goal: 'НМТ' }), true)
  const inGroup = { ...draft, format: 'group', teacherId: '' }
  assert.equal(isChanged(inGroup, { ...inGroup, teacherId: teacher }), false)
  assert.deepEqual(checkDraft(draft).changes, student)
  assert.equal(
    checkDraft({ ...draft, format: 'group' }).changes.teacher_id,
    null,
  )
  assert.equal(
    checkDraft({ ...draft, telegram: 't.me/other' }).changes.telegram,
    '@other',
  )
  const fields = (change) =>
    Object.keys(checkDraft({ ...draft, ...change }).errors)
  assert.deepEqual(fields({ firstName: ' ' }), ['firstName'])
  assert.deepEqual(fields({ telegram: '' }), ['phone'])
  assert.deepEqual(fields({ phone: '123' }), ['phone'])
  assert.deepEqual(fields({ teacherId: '' }), ['teacherId'])
  assert.deepEqual(fields({ goal: 'x'.repeat(501) }), ['goal'])
})
