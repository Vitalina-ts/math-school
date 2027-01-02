import assert from 'node:assert/strict'
import { test } from 'node:test'
import { demoGame, fractionsGame } from '../../src/data/demoGame.ts'
import { readable } from '../../src/math/parseMath.ts'
import {
  mistakesOnly,
  startSession,
  step,
  summary,
} from '../../src/engine/session.ts'

const right = (session) =>
  session.questions[session.index].options.find(({ correct }) => correct).id
const wrong = (session) =>
  session.questions[session.index].options.find(({ correct }) => !correct).id
const answer = (session, pick, at) =>
  step(session, { type: 'answer', optionId: pick(session), at })
const next = (session) => step(session, { type: 'next' })

test('пауза не йде в час гри, навіть якщо їх кілька', () => {
  const game = { ...demoGame, questions: demoGame.questions.slice(0, 2) }
  let session = startSession(game, 1000)
  session = step(session, { type: 'pause', at: 2000 })
  session = step(session, { type: 'resume', at: 12_000 })
  session = next(answer(session, right, 13_000))
  session = step(session, { type: 'pause', at: 14_000 })
  session = step(session, { type: 'resume', at: 15_000 })
  session = next(answer(session, right, 16_000))
  assert.equal(session.phase, 'finished')
  assert.equal(summary(session).ms, 4000)
})

test('на паузі відповідь і «Далі» не діють, друга пауза нічого не змінює', () => {
  const start = startSession(demoGame, 0)
  const paused = step(start, { type: 'pause', at: 10 })
  assert.equal(answer(paused, right, 20), paused)
  assert.equal(step(paused, { type: 'pause', at: 30 }), paused)
  assert.equal(step(start, { type: 'resume', at: 5 }), start)
  const answered = step(answer(start, wrong, 5), { type: 'pause', at: 10 })
  assert.equal(next(answered), answered)
})

test('пауза після останньої відповіді не змінює часу', () => {
  const game = { ...demoGame, questions: demoGame.questions.slice(0, 1) }
  let session = answer(startSession(game, 0), right, 3000)
  session = step(session, { type: 'pause', at: 4000 })
  session = next(step(session, { type: 'resume', at: 9000 }))
  assert.equal(session.phase, 'finished')
  assert.equal(summary(session).ms, 3000)
  // Фінальну сцену теж можна спинити, але час і відповіді вже не міняються.
  const paused = step(session, { type: 'pause', at: 9999 })
  assert.deepEqual(paused, { ...session, pausedAt: 9999 })
  const resumed = step(paused, { type: 'resume', at: 20_000 })
  assert.deepEqual(resumed, session)
  assert.equal(summary(resumed).ms, 3000)
})

test('повтор бере лише помилки: не правильні й не ті, до яких не дійшли', () => {
  let session = startSession(demoGame, 0)
  for (const pick of [wrong, right, wrong, right, wrong])
    session = next(answer(session, pick, 1))
  assert.equal(session.phase, 'finished')
  const again = mistakesOnly(demoGame, session)
  assert.deepEqual(
    again.questions.map(({ id }) => id),
    ['4x7', '7x8', '8x6'],
  )
  assert.equal(again.title, demoGame.title)
  assert.equal(startSession(again, 0).lives, 3)
  assert.equal(demoGame.questions.length, 8)
})

test('правильна відповідь однаково часто стоїть на кожному місці', () => {
  // Свій генератор, щоб перевірка щоразу давала те саме.
  let seed = 20261231
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
  const rounds = 5000
  const places = demoGame.questions.map(() => [0, 0, 0, 0])
  let same = 0
  for (let i = 0; i < rounds; i++) {
    const found = startSession(demoGame, 0, random).questions.map(
      ({ options }) => options.findIndex(({ correct }) => correct),
    )
    found.forEach((place, question) => places[question][place]++)
    if (found[0] === found[1]) same++
  }
  const chi = (counts, expected) =>
    counts.reduce((sum, n) => sum + (n - expected) ** 2 / expected, 0)
  // 3 ступені свободи: 21,1 перевищують раз на 10 000 чесних перевірок.
  for (const counts of places)
    assert.ok(chi(counts, rounds / 4) < 21.1, String(counts))
  // Сусідні завдання не повʼязані між собою.
  assert.ok(Math.abs(same / rounds - 0.25) < 0.03, String(same))
})

test('приклад із дробами: відповідь правильна, варіанти різні за значенням', () => {
  const value = (text) => {
    const [a, b] = text.match(/\d+/g).map(Number)
    return a / b
  }
  for (const { text, options } of fractionsGame.questions) {
    const [first, sign, second] = text.match(/\{\d+\/\d+\}|[+−]/g)
    const result = value(first) + (sign === '+' ? 1 : -1) * value(second)
    const [correct, ...others] = [...options].sort(
      (a, b) => Number(b.correct) - Number(a.correct),
    )
    assert.ok(Math.abs(value(correct.text) - result) < 1e-9, text)
    assert.equal(others.filter((option) => option.correct).length, 0)
    const values = options.map((option) => value(option.text).toFixed(9))
    assert.equal(new Set(values).size, 4, text)
  }
})

test('формула має читабельний запис для зчитувача екрана', () => {
  for (const [value, expected] of [
    ['{1/2} + {1/4} = ?', '1/2 + 1/4 = ?'],
    ['{x+1/2}', '(x+1)/2'],
    ['{{1/2}/3}', '(1/2)/3'],
    ['x^2 = 49', 'x^2 = 49'],
    ['{1; 2}', '{1; 2}'],
    ['$\\log_2 8$', '\\log_2 8'],
  ])
    assert.equal(readable(value), expected)
})
