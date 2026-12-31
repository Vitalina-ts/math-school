import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  draftErrors,
  isValid,
  move,
  newDraft,
  toDraft,
  toGame,
  toStored,
} from '../../src/features/studio/editor/draft.ts'

const filled = (change = {}) => {
  const draft = newDraft()
  Object.assign(
    draft.questions[0],
    { id: 'q', text: ' 6 × 9 ', correct: '54 ', wrong: ['56', ' ', '45'] },
    change,
  )
  return { ...draft, title: 'Гра' }
}

test('порожню гру не зберегти: названо кожне поле', () => {
  const draft = newDraft()
  const errors = draftErrors(draft)
  assert.equal(isValid(errors), false)
  assert.ok(errors.title)
  const [found] = Object.values(errors.questions)
  assert.ok(found.text && found.correct && found.wrong[0])
})

test('досить одного неправильного варіанта в будь-якому полі', () => {
  assert.equal(isValid(draftErrors(filled({ wrong: ['', '', '5'] }))), true)
})

test('однакові варіанти позначено, навіть із пропусками', () => {
  const { wrong } = draftErrors(filled({ wrong: ['54', '5', ' 5'] })).questions
    .q
  assert.deepEqual(wrong.map(Boolean), [true, false, true])
})

test('у базу йде лише заповнене, а форма отримує все назад', () => {
  const draft = filled({ hint: ' так ' })
  const stored = toStored(draft)
  assert.deepEqual(stored, [
    { id: 'q', text: '6 × 9', correct: '54', wrong: ['56', '45'], hint: 'так' },
  ])
  const back = toDraft('Гра', draft.settings, stored)
  assert.deepEqual(back.questions[0].wrong, ['56', '45', ''])
  assert.equal(back.questions[0].explanation, '')
})

test('у грі рівно один правильний варіант', () => {
  const draft = filled()
  const game = toGame('Гра', draft.settings, toStored(draft))
  assert.deepEqual(
    game.questions[0].options.map(({ text, correct }) => [text, correct]),
    [
      ['54', true],
      ['56', false],
      ['45', false],
    ],
  )
})

test('завдання міняються місцями, крайні лишаються', () => {
  assert.deepEqual(move([1, 2, 3], 1, -1), [2, 1, 3])
  assert.deepEqual(move([1, 2, 3], 2, 1), [1, 2, 3])
  assert.deepEqual(move([1, 2, 3], 0, -1), [1, 2, 3])
})
