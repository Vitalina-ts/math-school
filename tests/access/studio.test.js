import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, before, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

let pg
before(async () => {
  pg = await createDatabase()
})
after(() => pg?.close())

const DENIED = '42501'
const REFUSED = '22023'
const CHECK = '23514'
const check = (name, run) => test(name, () => inTransaction(pg, run))

const question = (key, change = {}) => ({
  id: key,
  text: '6 × 9 = ?',
  correct: '54',
  wrong: ['56', '45'],
  ...change,
})
const saving = `select save_studio_game($1, $2, $3, 'calm', $4, true, true)`
const save = (as, who, game, questions, title = 'Гра', lives = 3) =>
  as(who, saving, [game, title, JSON.stringify(questions), lives])
const versions = `select v.number, v.questions from studio_set_versions v
  join studio_games g on g.set_id = v.set_id where g.id = $1 order by v.number`

check('викладач створює гру, а повтор не створює другої', async (t) => {
  const game = randomUUID()
  for (let i = 0; i < 2; i++) {
    const result = await save(t.as, 'teacher', game, [question('a')])
    assert.equal(result.error, undefined, result.message)
  }
  const { rows } = await t.as('teacher', versions, [game])
  assert.equal(rows.length, 1)
  assert.deepEqual(rows[0].questions, [question('a')])
})

check('нова версія — лише коли змінилися завдання', async (t) => {
  const game = randomUUID()
  await save(t.as, 'teacher', game, [question('a')])
  await save(t.as, 'teacher', game, [question('a')], 'Інша назва', 5)
  assert.equal((await t.server(versions, [game])).length, 1)
  await save(t.as, 'teacher', game, [question('a'), question('b')])
  const rows = await t.server(versions, [game])
  assert.deepEqual(
    rows.map(({ number, questions }) => [number, questions.length]),
    [
      [1, 1],
      [2, 2],
    ],
  )
})

check('копія має власні завдання', async (t) => {
  const copy = randomUUID()
  const run = () =>
    t.as('teacher', 'select copy_studio_game($1, $2)', [id.teacherGame, copy])
  assert.equal((await run()).error, undefined)
  assert.equal((await run()).error, undefined)
  await save(t.as, 'teacher', copy, [question('new')], 'Копія')
  const [first] = await t.server(versions, [id.teacherGame])
  assert.notEqual(first.questions[0].id, 'new')
  assert.equal((await t.server(versions, [id.teacherGame])).length, 1)
})

check('прибрану гру не змінюють і не копіюють', async (t) => {
  const archive = 'select archive_studio_game($1)'
  assert.equal(
    (await t.as('teacher', archive, [id.teacherGame])).error,
    undefined,
  )
  assert.equal(
    (await save(t.as, 'teacher', id.teacherGame, [question('a')])).error,
    DENIED,
  )
  const copy = await t.as('teacher', 'select copy_studio_game($1, $2)', [
    id.teacherGame,
    randomUUID(),
  ])
  assert.equal(copy.error, DENIED)
})

for (const who of [
  'otherTeacher',
  'admin',
  'solo',
  'disabledTeacher',
  'anon',
]) {
  check(`${who} не змінює, не копіює й не прибирає чужу гру`, async (t) => {
    for (const result of [
      await save(t.as, who, id.teacherGame, [question('a')]),
      await t.as(who, 'select copy_studio_game($1, $2)', [
        id.teacherGame,
        randomUUID(),
      ]),
      await t.as(who, 'select archive_studio_game($1)', [id.teacherGame]),
    ]) {
      assert.equal(result.error, DENIED, result.message)
    }
    const [game] = await t.server(
      'select title, archived_at from studio_games where id = $1',
      [id.teacherGame],
    )
    assert.deepEqual(game, { title: 'Множення', archived_at: null })
  })
}

for (const who of ['admin', 'solo', 'disabledTeacher']) {
  check(`${who} не створює ігор`, async ({ as }) => {
    const result = await save(as, who, randomUUID(), [question('a')])
    assert.equal(result.error, DENIED)
  })
}

check('напряму таблиці не змінює ніхто', async ({ as }) => {
  for (const who of ['teacher', 'admin', 'solo']) {
    for (const sql of [
      `update studio_games set title = 'x'`,
      `update studio_set_versions set questions = '[]'`,
      `delete from studio_games`,
      `delete from studio_sets`,
      `insert into studio_sets (owner_id) values ('${id[who]}')`,
    ]) {
      assert.equal((await as(who, sql)).error, DENIED, `${who}: ${sql}`)
    }
  }
})

const long = (n) => 'x'.repeat(n)
for (const [name, questions] of Object.entries({
  'без завдань': [],
  'не список': { a: 1 },
  'null замість списку': null,
  'понад 50 завдань': Array.from({ length: 51 }, (_, i) => question(`q${i}`)),
  'завдання не обʼєкт': ['6 × 9'],
  'порожня умова': [question('a', { text: '  ' })],
  'задовга умова': [question('a', { text: long(201) })],
  'умова не текст': [question('a', { text: 5 })],
  'без правильної відповіді': [question('a', { correct: undefined })],
  'немає неправильних': [question('a', { wrong: [] })],
  'неправильні не список': [question('a', { wrong: '56' })],
  'чотири неправильні': [question('a', { wrong: ['1', '2', '3', '4'] })],
  'порожній варіант': [question('a', { wrong: ['56', ''] })],
  'варіанти повторюються': [question('a', { wrong: ['56', '56'] })],
  'неправильний дорівнює правильному': [question('a', { wrong: ['54 '] })],
  'однакові номери завдань': [question('a'), question('a')],
  'порожня підказка': [question('a', { hint: '' })],
  'зайве поле': [question('a', { script: 'x' })],
})) {
  check(`база не приймає: ${name}`, async ({ as }) => {
    const result = await save(as, 'teacher', randomUUID(), questions)
    assert.equal(result.error, REFUSED, result.message)
    assert.match(result.message, /[а-я]/)
  })
}

check('база перевіряє назву й кількість життів', async ({ as }) => {
  for (const [title, lives] of [
    [' ', 3],
    [long(101), 3],
    ['Гра', 0],
    ['Гра', 10],
  ]) {
    const result = await save(
      as,
      'teacher',
      randomUUID(),
      [question('a')],
      title,
      lives,
    )
    assert.equal(result.error, CHECK)
  }
})

// ───────────── Посилання для учнів ─────────────

const openLink = async (as, who = 'teacher', game = id.teacherGame) =>
  as(who, 'select open_studio_link($1) as code', [game])
const play = async (as, who, code) => {
  const result = await as(who, 'select shared_studio_game($1) as game', [code])
  assert.equal(result.error, undefined, result.message)
  return result.rows[0].game
}

check('за посиланням гра відкривається без входу', async ({ as }) => {
  const [{ code }] = (await openLink(as)).rows
  assert.equal((await openLink(as)).rows[0].code, code)
  for (const who of ['anon', 'solo', 'otherTeacher']) {
    const game = await play(as, who, code)
    // Рівно стільки: ні викладача, ні номерів гри й набору.
    assert.deepEqual(Object.keys(game).sort(), [
      'questions',
      'settings',
      'title',
    ])
    assert.equal(game.title, 'Множення')
    assert.deepEqual(Object.keys(game.settings).sort(), [
      'explanations',
      'hints',
      'lives',
      'speed',
    ])
    assert.equal(game.questions.length, 1)
  }
})

check('за посиланням завжди остання версія завдань', async ({ as }) => {
  const [{ code }] = (await openLink(as)).rows
  const questions = [question('a'), question('b')]
  await save(as, 'teacher', id.teacherGame, questions, 'Нова назва')
  const game = await play(as, 'anon', code)
  assert.equal(game.title, 'Нова назва')
  assert.deepEqual(game.questions, questions)
})

check('без посилання чи за номером гри не відкрити нічого', async ({ as }) => {
  await openLink(as)
  for (const code of [
    null,
    randomUUID(),
    id.teacherGame,
    id.teacherSet,
    id.otherTeacherGame,
  ]) {
    assert.equal(await play(as, 'anon', code), null)
  }
})

check('вимкнене посилання не оживає, нове має інший код', async ({ as }) => {
  const [{ code }] = (await openLink(as)).rows
  const closed = await as('teacher', 'select close_studio_link($1)', [
    id.teacherGame,
  ])
  assert.equal(closed.error, undefined)
  assert.equal(await play(as, 'anon', code), null)
  const [{ code: next }] = (await openLink(as)).rows
  assert.notEqual(next, code)
  assert.equal(await play(as, 'anon', code), null)
  assert.ok(await play(as, 'anon', next))
})

check('прибрана гра за посиланням не відкривається', async ({ as }) => {
  const [{ code }] = (await openLink(as)).rows
  await as('teacher', 'select archive_studio_game($1)', [id.teacherGame])
  assert.equal(await play(as, 'anon', code), null)
  assert.equal((await openLink(as)).error, DENIED)
})

check('вимкнули викладача — посилання не працює', async (t) => {
  const [{ code }] = (await openLink(t.as)).rows
  await t.server('update profiles set is_active = false where id = $1', [
    id.teacher,
  ])
  assert.equal(await play(t.as, 'anon', code), null)
})

check('копія не має посилання', async (t) => {
  const copy = randomUUID()
  await openLink(t.as)
  await t.as('teacher', 'select copy_studio_game($1, $2)', [
    id.teacherGame,
    copy,
  ])
  const [row] = await t.server(
    'select link_code from studio_games where id = $1',
    [copy],
  )
  assert.equal(row.link_code, null)
})

for (const who of [
  'otherTeacher',
  'admin',
  'solo',
  'disabledTeacher',
  'anon',
]) {
  check(`${who} не керує посиланням на чужу гру`, async (t) => {
    const [{ code }] = (await openLink(t.as)).rows
    assert.equal((await openLink(t.as, who)).error, DENIED)
    const closed = await t.as(who, 'select close_studio_link($1)', [
      id.teacherGame,
    ])
    assert.equal(closed.error, DENIED)
    assert.ok(await play(t.as, 'anon', code))
  })
}
