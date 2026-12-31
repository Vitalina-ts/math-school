import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  formatTime,
  startSession,
  step,
  summary,
} from '../../src/features/studio/core/session.ts'
import { demoGame } from '../../src/features/studio/demoGame.ts'

const question = (id) => ({
  id,
  text: id,
  options: ['ok', 'a', 'b', 'c'].map((option) => ({
    id: option,
    text: option,
    correct: option === 'ok',
  })),
})
const game = (count, lives) => ({
  title: 'Гра',
  questions: Array.from({ length: count }, (_, i) => question(`q${i}`)),
  settings: { speed: 'calm', lives, hints: true, explanations: true },
})
const play = (session, ...answers) =>
  answers.reduce(
    (now, [optionId, at]) =>
      step(step(now, { type: 'answer', optionId, at }), { type: 'next' }),
    session,
  )

test('правильна відповідь не забирає життя, далі — наступне завдання', () => {
  const session = play(startSession(game(3, 3), 0), ['ok', 10])
  assert.equal(session.index, 1)
  assert.equal(session.lives, 3)
  assert.equal(session.phase, 'asking')
})

test('помилка забирає життя, але гра йде до наступного завдання', () => {
  const session = play(startSession(game(3, 3), 0), ['a', 10])
  assert.equal(session.index, 1)
  assert.equal(session.lives, 2)
})

test('остання відповідь завершує гру й зупиняє час', () => {
  const session = play(
    startSession(game(2, 3), 1000),
    ['ok', 3000],
    ['b', 6000],
  )
  assert.equal(session.phase, 'finished')
  assert.deepEqual(summary(session), {
    total: 2,
    correct: 1,
    wrong: 1,
    skipped: 0,
    ms: 5000,
  })
})

test('скінчилися життя — гра завершується достроково', () => {
  const session = play(startSession(game(5, 2), 0), ['a', 1], ['b', 2])
  assert.equal(session.phase, 'finished')
  assert.equal(session.lives, 0)
  assert.equal(summary(session).skipped, 3)
})

test('друге натискання, чужий варіант і зайве «Далі» нічого не змінюють', () => {
  const start = startSession(game(3, 3), 0)
  assert.equal(step(start, { type: 'next' }), start)
  assert.equal(step(start, { type: 'answer', optionId: 'немає', at: 1 }), start)
  const answered = step(start, { type: 'answer', optionId: 'a', at: 1 })
  assert.equal(
    step(answered, { type: 'answer', optionId: 'ok', at: 2 }),
    answered,
  )
  const finished = play(startSession(game(1, 1), 0), ['ok', 1])
  assert.equal(step(finished, { type: 'next' }), finished)
})

test('варіанти перемішані, але всі на місці; сама гра не змінюється', () => {
  const source = game(1, 3)
  const [shuffled] = startSession(source, 0, () => 0).questions
  assert.notDeepEqual(shuffled.options, source.questions[0].options)
  assert.deepEqual(shuffled.options.map(({ id }) => id).sort(), [
    'a',
    'b',
    'c',
    'ok',
  ])
  assert.equal(source.questions[0].options[0].id, 'ok')
})

test('час показуємо хвилинами й секундами', () => {
  assert.equal(formatTime(154_000), '2:34')
  assert.equal(formatTime(59_700), '1:00')
  assert.equal(formatTime(5_000), '0:05')
})

test('у прикладі одна правильна відповідь і варіанти не повторюються', () => {
  for (const { text, options } of demoGame.questions) {
    const [a, b] = text.match(/\d+/g).map(Number)
    assert.deepEqual(
      options.filter(({ correct }) => correct).map(({ text }) => text),
      [String(a * b)],
    )
    assert.equal(new Set(options.map(({ text }) => text)).size, 4, text)
  }
})
