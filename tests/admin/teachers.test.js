import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkName } from '../../src/features/teachers/nameDraft.ts'

test('імʼя викладача: пробіли прибираємо, порожнє й задовге відхиляємо', () => {
  assert.deepEqual(checkName({ firstName: ' Імʼя ', lastName: 'Прізвище' }), {
    errors: {},
    name: { first_name: 'Імʼя', last_name: 'Прізвище' },
  })
  const empty = checkName({ firstName: ' ', lastName: '' })
  assert.equal(empty.name, undefined)
  assert.deepEqual(Object.keys(empty.errors), ['firstName', 'lastName'])
  const long = checkName({ firstName: 'а'.repeat(101), lastName: 'Б' })
  assert.deepEqual(long.errors, { firstName: 'Текст задовгий' })
})
