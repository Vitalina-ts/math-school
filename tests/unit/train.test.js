import assert from 'node:assert/strict'
import { test } from 'node:test'
import { demoGame } from '../../src/data/demoGame.ts'
import { startSession, stepTurn } from '../../src/engine/session.ts'
import {
  motionMs,
  placeTrain,
  planYard,
  timing,
  trackOf,
} from '../../src/templates/train/yard.ts'

const stages = [
  [360, 420],
  [390, 600],
  [639, 500],
  [640, 400],
  [768, 740],
  [820, 900],
  [1280, 570],
  [1440, 670],
  [568, 208],
  [667, 262],
]
const speeds = Object.keys(timing)

test('на кожному екрані колії не вужчі за 44 px і нічого не за краєм', () => {
  for (const [width, height] of stages)
    for (const count of [2, 3, 4]) {
      const yard = planYard(width, height, count, true)
      const name = `${width}×${height}, колій ${count}`
      assert.equal(yard.rails.length, count, name)
      assert.ok(yard.rowHeight >= 44, name)
      assert.ok(yard.rails.at(-1) <= height, name)
      assert.ok(yard.rails[0] - yard.wagon.height >= 0, name)
      assert.ok(yard.loco.x + yard.loco.width <= width, name)
      assert.ok(yard.curve.to > yard.curve.from + 40, name)
      assert.ok(yard.loco.x >= yard.curve.to, name)
    }
})

test('потяг доїжджає до вагона, рухається плавно і стає на місце', () => {
  for (const [width, height] of stages)
    for (const speed of speeds)
      for (const row of [0, 3])
        for (const coupled of [0, 1, 2, 7])
          for (const correct of [true, false]) {
            const yard = planYard(width, height, 4, true)
            const at = (ms) =>
              placeTrain(yard, row, coupled, ms, speed, correct)
            const name = JSON.stringify([width, speed, row, coupled, correct])
            const start = at(0)
            const end = at(motionMs(speed))
            let before = start
            for (let ms = 8; ms <= motionMs(speed); ms += 8) {
              const now = at(ms)
              const jump = Math.hypot(
                now.loco.x - before.loco.x,
                now.loco.y - before.loco.y,
              )
              assert.ok(jump < 45, `${name}: стрибок ${jump}`)
              assert.ok(Number.isFinite(now.picked.x + now.loco.angle), name)
              before = now
            }
            // Помилка: усе повернулося туди, де було.
            if (!correct) {
              assert.deepEqual(end.loco, start.loco, name)
              assert.ok(Math.abs(end.picked.x - start.picked.x) < 1e-6, name)
              assert.equal(end.hooked, false, name)
              continue
            }
            // Правильно: кінець руху збігається з початком наступного завдання.
            if (yard.shown === 0) continue
            const next = placeTrain(yard, row, coupled + 1, 0, speed, true)
            assert.ok(Math.abs(end.loco.x - next.loco.x) < 1e-6, name)
            assert.ok(Math.abs(end.picked.x - next.cars.at(-1).x) < 1e-6, name)
            assert.ok(Math.abs(end.picked.y - next.cars.at(-1).y) < 1e-6, name)
          }
})

test('хвіст потяга торкається вагона саме в мить зчеплення', () => {
  for (const [width, height] of stages) {
    const yard = planYard(width, height, 4, true)
    const { back } = timing.calm
    const { loco, picked } = placeTrain(yard, 3, 0, back, 'calm', true)
    const track = trackOf(yard, 3)
    const tail = yard.wagon.x + yard.wagon.width + 10 + yard.loco.width / 2
    assert.ok(Math.abs(loco.x - track.at(tail).x) < 0.5, `${width}`)
    assert.equal(picked.x, yard.wagon.x + yard.wagon.width / 2)
  }
})

test('запізніла відповідь чи «Далі» з іншого завдання або проходження не діє', () => {
  const first = startSession(demoGame, 0, Math.random, 1)
  const [one, two] = first.questions
  const event = (run, question, type = 'answer') => ({
    turn: { run, questionId: question.id },
    action:
      type !== 'answer'
        ? { type }
        : { type, at: 5, optionId: two.options[0].id },
  })
  // Чуже завдання і чуже проходження.
  assert.equal(stepTurn(first, event(1, two)), first)
  assert.equal(stepTurn(first, event(0, one)), first)
  const own = {
    turn: { run: 1, questionId: one.id },
    action: { type: 'answer', at: 5, optionId: one.options[0].id },
  }
  const answered = stepTurn(first, own)
  assert.equal(answered.answers.length, 1)
  assert.equal(stepTurn(answered, own), answered)
  // Старе «Далі» не перестрибує через завдання.
  const moved = stepTurn(answered, event(1, one, 'next'))
  assert.equal(moved.index, 1)
  assert.equal(stepTurn(moved, event(1, one, 'next')), moved)
  assert.equal(stepTurn(moved, own), moved)
  // Те саме завдання в наступному проходженні.
  const second = startSession(demoGame, 0, Math.random, 2)
  assert.equal(stepTurn(second, own), second)
  // Кінець руху: лише свого завдання, лише після відповіді й лише раз.
  const settle = (run, question) => event(run, question, 'settle')
  assert.equal(stepTurn(first, settle(1, one)), first)
  const settled = stepTurn(answered, settle(1, one))
  assert.equal(settled.settled, true)
  assert.equal(stepTurn(settled, settle(1, one)), settled)
  assert.equal(stepTurn(settled, settle(1, two)), settled)
  assert.equal(stepTurn(settled, settle(0, one)), settled)
  assert.equal(stepTurn(answered, settle(1, two)), answered)
  // Наступне завдання починається без чужого «завершено».
  assert.equal(stepTurn(settled, event(1, one, 'next')).settled, false)
  const paused = stepTurn(answered, { action: { type: 'pause', at: 9 } })
  assert.equal(stepTurn(paused, settle(1, one)).settled, true)
  // Пауза завданню не належить.
  assert.equal(
    stepTurn(second, { action: { type: 'pause', at: 1 } }).pausedAt,
    1,
  )
})
