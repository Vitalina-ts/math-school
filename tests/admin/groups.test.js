import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  checkDraft,
  isChanged,
  toDraft,
} from '../../src/features/groups/groupDraft.ts'

const group = {
  name: 'НМТ-1',
  teacher_id: '11111111-1111-4111-8111-111111111111',
  lesson_url: 'https://example.test/nmt',
  color: null,
}

test('група: зміни й перевірка полів', () => {
  const draft = toDraft(group)
  assert.equal(isChanged(draft, { ...draft }), false)
  assert.equal(isChanged(draft, { ...draft, color: '#a9b8ff' }), true)
  assert.deepEqual(checkDraft(draft).changes, group)
  assert.equal(
    checkDraft({ ...draft, lessonUrl: ' ' }).changes.lesson_url,
    null,
  )
  assert.deepEqual(Object.keys(checkDraft(toDraft()).errors), [
    'name',
    'teacherId',
  ])
})

test('посилання на урок лише https://', () => {
  const draft = toDraft(group)
  for (const lessonUrl of [
    'http://example.test',
    'example.test',
    'javascript:alert(1)',
    'https://',
    'https://a b',
  ]) {
    const { changes, errors } = checkDraft({ ...draft, lessonUrl })
    assert.equal(changes, undefined, lessonUrl)
    assert.match(errors.lessonUrl, /https/)
  }
})
