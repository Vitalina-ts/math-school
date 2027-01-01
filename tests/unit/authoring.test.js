import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  copyGame,
  copyQuestion,
  limits,
  move,
  newGame,
  newId,
  newQuestion,
  newSet,
  toGame,
} from '../../src/authoring/model.ts'
import {
  parseGame,
  parseGameWithSet,
  parseSet,
} from '../../src/authoring/parse.ts'
import {
  describe,
  errorsOnly,
  gameProblems,
  setProblems,
  templateProblems,
} from '../../src/authoring/problems.ts'
import { gameDefects } from '../../src/engine/defects.ts'

const tools = { formulaOk: () => true, fits: () => true }
const template = (id, minQuestions = 1) => ({
  id,
  name: id,
  limits: { minQuestions, answers: [{ width: 9, height: 9, font: 9 }] },
})
const q = (part = {}) => ({
  ...newQuestion(),
  text: '6 × 9 = ?',
  correct: '54',
  wrong: ['63', '', ''],
  ...part,
})
const pair = (questions = [q()], part = {}) => {
  const set = { ...newSet(), title: 'Набір', questions }
  return { game: { ...newGame('a', set.id), title: 'Гра', ...part }, set }
}
const problem = (part, field, own = tools) =>
  setProblems(pair([q(part)]).set, own)
    .filter((one) => one.field === field)
    .map(({ level }) => level)

test('правильне завдання не має зауважень, порожні поля — помилки', () => {
  assert.deepEqual(gameProblems(pair(), [template('a')], tools), [])
  const empty = pair([newQuestion()], { title: ' ' })
  assert.deepEqual(
    errorsOnly(gameProblems(empty, [template('a')], tools)).map(
      ({ field, empty }) => [field, empty],
    ),
    [
      ['title', true],
      ['text', true],
      ['correct', true],
      ['wrong0', true],
    ],
  )
  // Досить будь-якої неправильної, не конче першої.
  assert.deepEqual(problem({ wrong: ['', '', '7'] }, 'wrong0'), [])
})

test('довжина: рівно межа — можна, на знак більше — ні', () => {
  for (const [field, max, value] of [
    ['text', limits.text, (text) => ({ text })],
    ['hint', limits.note, (hint) => ({ hint })],
    ['explanation', limits.note, (explanation) => ({ explanation })],
    ['wrong0', limits.answer, (one) => ({ wrong: [one, '', ''] })],
    ['correct', limits.answer, (correct) => ({ correct })],
  ]) {
    const errors = (length) =>
      problem(value('я'.repeat(length)), field).filter((x) => x === 'error')
    assert.deepEqual(errors(max), [], `${field} ${max}`)
    assert.deepEqual(errors(max + 1), ['error'], `${field} ${max + 1}`)
  }
  const title = (length) =>
    gameProblems(
      pair([q()], { title: 'я'.repeat(length) }),
      [template('a')],
      tools,
    ).length
  assert.equal(title(limits.title), 0)
  assert.equal(title(limits.title + 1), 1)
})

test('однакові відповіді впізнаємо попри інший мінус чи кому', () => {
  const twin = (correct, wrong) =>
    problem({ correct, wrong: [wrong, '', ''] }, 'wrong0')
  assert.deepEqual(twin('-5', '−5'), ['error'])
  assert.deepEqual(twin('0.5', '0,5'), ['error'])
  assert.deepEqual(twin('5', ' 5 '), ['error'])
  assert.deepEqual(twin('{1/2}', '{2/4}'), [])
  assert.deepEqual(problem({ wrong: ['7', '8', '7'] }, 'wrong2'), ['error'])
})

test('формули, дужки, повтор і довга правильна відповідь', () => {
  const bad = { ...tools, formulaOk: () => false }
  assert.deepEqual(problem({ hint: '{1/2}' }, 'hint', bad), ['error'])
  assert.deepEqual(problem({ hint: 'Просто текст' }, 'hint', bad), [])
  assert.deepEqual(problem({ text: '√(4 + 5' }, 'text'), ['warning'])
  assert.deepEqual(problem({ text: 'Проміжок [0; 5)' }, 'text'), [])
  assert.deepEqual(problem({ correct: 'дуже довга правильна' }, 'correct'), [
    'warning',
  ])
  const { set } = pair([q(), q()])
  assert.deepEqual(
    setProblems(set, tools).map(({ level, questionId }) => [level, questionId]),
    [['warning', set.questions[1].id]],
  )
})

test('шаблон має власні межі, а набір від них не змінюється', () => {
  const { set } = pair()
  assert.equal(templateProblems(set, template('b', 2), tools).length, 1)
  const narrow = { ...tools, fits: (text) => text !== '63' }
  assert.deepEqual(
    templateProblems(set, template('b'), narrow).map(({ field }) => field),
    ['wrong0'],
  )
  assert.equal(
    describe(templateProblems(set, template('b'), narrow)[0], set),
    'Завдання 1, неправильна відповідь: не вміщається у грі «b». Скоротіть.',
  )
  const unknown = gameProblems(
    pair([q()], { template: 'немає' }),
    [template('a')],
    tools,
  )
  assert.equal(errorsOnly(unknown).length, 1)
})

test('забагато завдань — помилка, вимкнені підказки — лише зауваження', () => {
  const many = pair(
    Array.from({ length: 51 }, (_, i) => q({ text: `${i} + 1` })),
  )
  assert.equal(errorsOnly(setProblems(many.set, tools)).length, 1)
  const hinted = pair([q({ hint: 'Так' })])
  hinted.game.settings.hints = false
  const found = gameProblems(hinted, [template('a')], tools)
  assert.deepEqual(
    found.map(({ level }) => level),
    ['warning'],
  )
})

test('гра для учня: без порожнього, без ознак правильної, лише свої правила', () => {
  const data = pair([q({ text: ' 6 × 9 ', wrong: ['63', '', ' 45 '] })], {
    title: ' Гра ',
    templateSettings: { a: { own: true, foreign: true }, b: { other: true } },
  })
  const game = toGame(data, { switches: [{ key: 'own' }] })
  assert.equal(game.title, 'Гра')
  assert.deepEqual(game.templateSettings, { own: true })
  assert.deepEqual(game.questions[0].options, [
    { id: '54', text: '54', correct: true },
    { id: '63', text: '63', correct: false },
    { id: '45', text: '45', correct: false },
  ])
  assert.ok(!('hint' in game.questions[0]))
  assert.deepEqual(gameDefects(game), [])
  // Правки в редакторі не зачіпають уже розпочатої гри.
  data.game.settings.lives = 1
  data.set.questions[0].text = 'Інше'
  assert.equal(game.settings.lives, 3)
  assert.equal(game.questions[0].text, '6 × 9')
})

test('копія гри має нові номери й нічого не ділить з оригіналом', () => {
  const data = pair([q()], { templateSettings: { a: { own: true } } })
  const before = structuredClone(data)
  const copy = copyGame(data)
  assert.equal(copy.game.setId, copy.set.id)
  assert.equal(
    new Set([
      ...[data.game, data.set, copy.game, copy.set].map(({ id }) => id),
      data.set.questions[0].id,
      copy.set.questions[0].id,
    ]).size,
    6,
  )
  copy.set.questions[0].wrong[0] = 'x'
  copy.game.settings.lives = 9
  copy.game.templateSettings.a.own = false
  assert.deepEqual(data, before)
  assert.equal(copy.game.title, 'Гра (копія)')
  assert.equal(copy.game.revision, 0)

  data.game.title = 'я'.repeat(limits.title)
  assert.ok(copyGame(data).game.title.length <= limits.title)

  const question = q()
  const twin = copyQuestion(question)
  twin.wrong[0] = 'x'
  assert.equal(question.wrong[0], '63')
  assert.notEqual(twin.id, question.id)
})

test('перестановка не виходить за край і не змінює початкового списку', () => {
  const list = [1, 2, 3]
  assert.deepEqual(move(list, 0, -1), [1, 2, 3])
  assert.deepEqual(move(list, 2, 1), [1, 2, 3])
  assert.deepEqual(move(list, 0, 1), [2, 1, 3])
  assert.deepEqual(move([1], 0, 1), [1])
  assert.deepEqual(list, [1, 2, 3])
})

test('номер є і без HTTPS', () => {
  const own = Object.getOwnPropertyDescriptor(globalThis, 'crypto')
  const real = globalThis.crypto
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: { getRandomValues: (bytes) => real.getRandomValues(bytes) },
  })
  try {
    assert.match(
      newId(),
      /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/,
    )
  } finally {
    Object.defineProperty(globalThis, 'crypto', own)
  }
})

test('чужі дані: недописане приймаємо, зламане — ні, зайве відкидаємо', () => {
  const { game, set } = pair([newQuestion()], { title: '' })
  assert.deepEqual(parseSet(JSON.parse(JSON.stringify(set))), set)
  assert.deepEqual(parseGame(JSON.parse(JSON.stringify(game))), game)
  assert.deepEqual(parseGameWithSet({ game, set }), { game, set })
  assert.equal(
    parseGameWithSet({ game: { ...game, setId: 'x' }, set }),
    undefined,
  )
  assert.ok(!('extra' in parseSet({ ...set, extra: 1 })))

  const [question] = set.questions
  for (const value of [
    null,
    [],
    'x',
    {},
    { ...set, id: '../x' },
    { ...set, id: 5 },
    { ...set, title: 5 },
    { ...set, title: 'я'.repeat(101) },
    { ...set, revision: -1 },
    { ...set, revision: '1' },
    { ...set, updatedAt: 'колись' },
    { ...set, questions: [] },
    { ...set, questions: [question, question] },
    { ...set, questions: [null] },
    { ...set, questions: [{ ...question, wrong: 'x' }] },
    { ...set, questions: [{ ...question, wrong: ['', '', '', ''] }] },
    { ...set, questions: [{ ...question, text: { a: 1 } }] },
    { ...set, questions: Array.from({ length: 51 }, () => newQuestion()) },
  ])
    assert.equal(
      parseSet(value),
      undefined,
      JSON.stringify(value)?.slice(0, 80),
    )
  for (const value of [
    { ...game, setId: undefined },
    { ...game, template: '' },
    { ...game, settings: null },
    { ...game, settings: { ...game.settings, lives: 0 } },
    { ...game, settings: { ...game.settings, lives: 10 } },
    { ...game, settings: { ...game.settings, speed: 'max' } },
    { ...game, settings: { ...game.settings, hints: 'так' } },
    { ...game, templateSettings: { a: 5 } },
    { ...game, templateSettings: { a: { own: {} } } },
  ])
    assert.equal(
      parseGame(value),
      undefined,
      JSON.stringify(value).slice(0, 80),
    )
})

test('__proto__ у чужому файлі лишається звичайним записом', () => {
  const { game } = pair()
  const text = JSON.stringify(game).replace(
    '"templateSettings":{}',
    '"templateSettings":{"__proto__":{"own":true}}',
  )
  const parsed = parseGame(JSON.parse(text))
  assert.equal(parsed.templateSettings.own, undefined)
  assert.equal({}.own, undefined)
})

test('остання перевірка перед грою не пропускає зламаного', () => {
  const good = () => toGame(pair([q(), q({ text: '1 + 1', correct: '2' })]))
  assert.deepEqual(gameDefects(good()), [])
  for (const [name, spoil] of [
    ['назва', (g) => (g.title = ' ')],
    ['порожньо', (g) => (g.questions = [])],
    ['понад 50', (g) => (g.questions = Array(51).fill(g.questions[0]))],
    ['повтор', (g) => (g.questions[1].id = g.questions[0].id)],
    ['умова', (g) => (g.questions[0].text = '')],
    ['одна відповідь', (g) => (g.questions[0].options.length = 1)],
    ['дві правильні', (g) => (g.questions[0].options[1].correct = true)],
    ['без правильної', (g) => (g.questions[0].options[0].correct = false)],
    [
      'однакові',
      (g) => (g.questions[0].options[1].text = g.questions[0].options[0].text),
    ],
    ['підказка', (g) => (g.questions[0].hint = {})],
    ['життя', (g) => (g.settings.lives = 0)],
    ['швидкість', (g) => (g.settings.speed = 'max')],
    ['без правил', (g) => delete g.settings],
    ['правила шаблону', (g) => (g.templateSettings = { a: {} })],
  ]) {
    const game = good()
    spoil(game)
    assert.notDeepEqual(gameDefects(game), [], name)
  }
  assert.notDeepEqual(gameDefects(null), [])
})
