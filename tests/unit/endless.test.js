import assert from 'node:assert/strict'
import test from 'node:test'
import {
  newGame,
  newQuestion,
  newSet,
  toGame,
} from '../../src/authoring/model.ts'
import { parseGame } from '../../src/authoring/parse.ts'
import { templateProblems } from '../../src/authoring/problems.ts'
import { demoGame } from '../../src/data/demoGame.ts'
import { gameDefects } from '../../src/engine/defects.ts'
import {
  mistakesOnly,
  startSession,
  step,
  stepTurn,
  summary,
} from '../../src/engine/session.ts'

const pick = (session, correct) =>
  session.questions[session.index].options.find(
    (option) => option.correct === correct,
  ).id
const answer = (session, correct, mark) =>
  step(session, {
    type: 'answer',
    optionId: pick(session, correct),
    at: 1,
    mark,
  })
const next = (session) => step(session, { type: 'next' })
const many = (count, settings = {}) => ({
  ...demoGame,
  settings: { ...demoGame.settings, ...settings },
  questions: Array.from({ length: count }, (_, i) => ({
    ...demoGame.questions[0],
    id: `q${i}`,
  })),
})

test('без обмеження: 50 помилок поспіль не завершують гри', () => {
  const game = many(50, { endless: true })
  assert.deepEqual(gameDefects(game), [])
  let session = startSession(game, 0)
  for (let i = 0; i < 50; i++) {
    assert.equal(session.phase, 'asking', `завдання ${i + 1}`)
    session = next(answer(session, false))
  }
  assert.equal(session.phase, 'finished')
  assert.equal(session.lives, game.settings.lives)
  assert.equal(summary(session).wrong, 50)
  const again = mistakesOnly(game, session)
  assert.equal(again.questions.length, 50)
  assert.equal(startSession(again, 0).endless, true)
})

test('нові поля не зʼявляються там, де їх не вмикали', () => {
  for (const settings of [{}, { endless: false }]) {
    const session = answer(startSession(many(2, settings), 0), false)
    assert.equal('endless' in session, false)
    assert.equal(session.lives, demoGame.settings.lives - 1)
    assert.deepEqual(Object.keys(session.answers[0]), [
      'questionId',
      'optionId',
      'correct',
    ])
  }
})

test('позначка пишеться разом із відповіддю, і змінити її не можна', () => {
  const start = startSession(many(3), 0)
  const done = answer(start, true, 'nitro')
  assert.equal(done.answers[0].mark, 'nitro')
  assert.equal(answer(done, true, 'інша'), done)
  const paused = step(start, { type: 'pause', at: 1 })
  assert.equal(answer(paused, true, 'nitro'), paused)
  // Запізніла відповідь із попереднього завдання й попереднього проходження.
  const second = next(done)
  for (const turn of [
    { run: 0, questionId: 'q0' },
    { run: 1, questionId: 'q1' },
  ])
    assert.equal(
      stepTurn(second, {
        turn,
        action: {
          type: 'answer',
          optionId: pick(second, true),
          at: 99_999,
          mark: 'nitro',
        },
      }),
      second,
    )
})

test('сховище: правило зберігається, без нього запис не міняється', () => {
  const saved = { ...newGame('race', 'set1', 'game1', 'Гра') }
  assert.equal('endless' in saved.settings, false)
  assert.deepEqual(parseGame(saved), saved)
  const endless = { ...saved, settings: { ...saved.settings, endless: true } }
  assert.deepEqual(parseGame(JSON.parse(JSON.stringify(endless))), endless)
  for (const wrong of ['так', 1, null]) {
    const broken = { ...saved, settings: { ...saved.settings, endless: wrong } }
    assert.equal(parseGame(broken), undefined)
    const game = many(1, { endless: wrong })
    assert.deepEqual(gameDefects(game), ['Правила гри пошкоджено.'])
  }
  const set = {
    ...newSet('set1'),
    questions: [
      { ...newQuestion(), text: 'a', correct: '1', wrong: ['2', '', ''] },
    ],
  }
  assert.equal(toGame({ game: endless, set }).settings.endless, true)
})

test('короткий набір: порада, а не заборона', () => {
  const short = { below: 4, message: 'Коротко' }
  const info = {
    id: 'x',
    name: 'Гра',
    limits: { minQuestions: 1, answers: [], short },
  }
  const tools = { formulaOk: () => true, fits: () => true }
  const set = (count) => ({
    ...newSet(),
    questions: Array.from({ length: count }, newQuestion),
  })
  assert.deepEqual(templateProblems(set(3), info, tools), [
    { level: 'warning', message: 'Коротко' },
  ])
  assert.deepEqual(templateProblems(set(4), info, tools), [])
})
