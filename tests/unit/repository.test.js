import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  compareBackup,
  leftOut,
  maxBackupSize,
  planImport,
  readBackup,
  writeBackup,
} from '../../src/authoring/backup.ts'
import { copyGame, newGame, newSet } from '../../src/authoring/model.ts'
import {
  createLocalDrafts,
  createLocalRepository,
} from '../../src/data/localRepository.ts'

class FakeStorage {
  items = new Map()
  room = Infinity
  get length() {
    return this.items.size
  }
  key(i) {
    return [...this.items.keys()][i] ?? null
  }
  getItem(key) {
    return this.items.get(key) ?? null
  }
  removeItem(key) {
    this.items.delete(key)
  }
  setItem(key, value) {
    let size = key.length + value.length
    for (const [name, text] of this.items)
      if (name !== key) size += name.length + text.length
    if (size > this.room) {
      const error = new Error('full')
      error.name = 'QuotaExceededError'
      throw error
    }
    this.items.set(key, value)
  }
}

const make = (title = 'Гра', setId) => {
  const set = { ...newSet(setId), title }
  set.questions[0] = {
    ...set.questions[0],
    text: '{1/2} + 1',
    correct: '{3/2}',
    wrong: ['1', '', ''],
  }
  const game = { ...newGame('train', set.id), title }
  game.templateSettings = { train: { schedule: true } }
  return { game, set }
}

let clock = 0
const now = () => new Date(Date.UTC(2027, 0, 1, 0, 0, clock++)).toISOString()

/** Те, чого конструктор чекає від будь-якого сховища, не лише від цього. */
function repositorySuite(name, create) {
  test(`${name}: зберігає гру з набором і читає їх`, async () => {
    const repository = create()
    const data = make()
    const saved = await repository.save(data)
    assert.ok(saved.ok)
    assert.equal(saved.value.game.revision, 1)
    const read = await repository.getGame(data.game.id)
    assert.deepEqual(read, { game: saved.value.game, set: saved.value.set })
    assert.deepEqual(read.set.questions, data.set.questions)
    assert.deepEqual(await repository.getSet(data.set.id), saved.value.set)
    assert.equal(await repository.getGame('інша'), undefined)
    const library = await repository.load()
    assert.equal(library.games.length, 1)
    assert.deepEqual(library.broken, [])
  })

  test(`${name}: повторне збереження старої версії не затирає нової`, async () => {
    const repository = create()
    const data = make()
    const first = (await repository.save(data)).value
    const other = await repository.save({
      game: { ...first.game, title: 'З іншої вкладки' },
    })
    assert.ok(other.ok)
    const late = await repository.save({
      game: { ...first.game, title: 'Моя' },
    })
    assert.deepEqual(late, { ok: false, problem: 'conflict' })
    const title = async () =>
      (await repository.getGame(data.game.id)).game.title
    assert.equal(await title(), 'З іншої вкладки')
    assert.ok(
      (await repository.save({ game: { ...first.game, title: 'Моя' } }, true))
        .ok,
    )
    assert.equal(await title(), 'Моя')
    // Після заміни версія новіша за обидві: третя вкладка це помітить.
    assert.equal((await repository.getGame(data.game.id)).game.revision, 3)
  })

  test(`${name}: видалене в іншій вкладці не воскресає мовчки`, async () => {
    const repository = create()
    const data = make()
    const { game, set } = (await repository.save(data)).value
    await repository.removeGame(game.id, true)
    assert.equal(await repository.getSet(set.id), undefined)
    assert.equal((await repository.save({ game, set })).problem, 'conflict')
    assert.equal((await repository.save({ game }, true)).problem, 'conflict')
    assert.ok((await repository.save({ game, set }, true)).ok)
  })

  test(`${name}: спільний набір не видаляється`, async () => {
    const repository = create()
    const data = make()
    await repository.save(data)
    const second = { ...newGame('balloons', data.set.id), title: 'Друга' }
    assert.ok((await repository.save({ game: second })).ok)
    assert.equal((await repository.removeSet(data.set.id)).problem, 'used')
    assert.equal((await repository.removeGame(second.id, true)).problem, 'used')
    assert.equal((await repository.load()).games.length, 2)
    assert.ok((await repository.removeGame(second.id, false)).ok)
    assert.ok((await repository.removeGame(data.game.id, false)).ok)
    assert.ok((await repository.removeSet(data.set.id)).ok)
    assert.deepEqual(await repository.load(), {
      games: [],
      sets: [],
      broken: [],
    })
  })
}
repositorySuite('localStorage', () => {
  const storage = new FakeStorage()
  return createLocalRepository(() => storage, now)
})

test('не вистачило місця на грі — набір повертається до попереднього', async () => {
  const storage = new FakeStorage()
  const repository = createLocalRepository(() => storage, now)
  const { game, set } = (await repository.save(make())).value
  const before = new Map(storage.items)
  const size = [...before].reduce((sum, [k, v]) => sum + k.length + v.length, 0)
  storage.room = size + 60
  // Набір іде першим і вміщається, гра — вже ні.
  const result = await repository.save({
    set: { ...set, title: set.title + 'я'.repeat(50) },
    game: { ...game, title: game.title + 'я'.repeat(50) },
  })
  assert.deepEqual(result, { ok: false, problem: 'full' })
  assert.deepEqual(
    new Map([...storage.items].sort()),
    new Map([...before].sort()),
  )
})

test('заборонене сховище — зрозуміла відмова, а не збій', async () => {
  const denied = () => {
    throw new DOMException('denied', 'SecurityError')
  }
  const repository = createLocalRepository(denied, now)
  assert.deepEqual(await repository.save(make()), {
    ok: false,
    problem: 'unavailable',
  })
  await assert.rejects(repository.load())
  const drafts = createLocalDrafts(denied, now)
  assert.equal(drafts.put('game', 'a', 's', {}), false)
  assert.deepEqual(drafts.list('game'), [])
  drafts.remove('game', 'a')
  drafts.remove('game', 'a', 's')
})

test('зламаний запис не заважає решті й видаляється лише він', async () => {
  const storage = new FakeStorage()
  const repository = createLocalRepository(() => storage, now)
  await repository.save(make())
  const bad = ['math-studio:v1:game:a', 'math-studio:v1:set:b']
  storage.setItem(bad[0], '{"id":')
  storage.setItem(bad[1], '{"id":"b"}')
  storage.setItem('чуже', 'x')
  const library = await repository.load()
  assert.equal(library.games.length, 1)
  assert.deepEqual(library.broken.sort(), [...bad].sort())
  const good = `math-studio:v1:game:${library.games[0].id}`
  for (const key of [bad[0], good, 'чуже']) await repository.removeBroken(key)
  assert.equal(storage.getItem(bad[0]), null)
  assert.ok(storage.getItem(good))
  assert.equal(storage.getItem('чуже'), 'x')
})

test('чернетки окремі від ігор', async () => {
  const storage = new FakeStorage()
  const repository = createLocalRepository(() => storage, now)
  const drafts = createLocalDrafts(() => storage, now)
  assert.ok(drafts.put('game', 'a', 's', { x: 1 }))
  assert.ok(drafts.put('set', 'b', 's', { y: 1 }))
  assert.deepEqual(drafts.list('game', 'a')[0].value, { x: 1 })
  assert.deepEqual(
    drafts.list('game').map(({ id }) => id),
    ['a'],
  )
  const library = await repository.load()
  assert.deepEqual([library.games, library.sets, library.broken], [[], [], []])
  storage.setItem('math-studio:v1:draft:game:c', 'зламано')
  assert.deepEqual(drafts.list('game', 'c'), [])
  storage.room = 1
  assert.equal(drafts.put('game', 'a', 's', { x: 2 }), false)
})

test('кожен редактор має свою чернетку, а стару без номера видно', () => {
  const storage = new FakeStorage()
  const drafts = createLocalDrafts(() => storage, now)
  storage.setItem(
    'math-studio:v1:draft:game:a',
    JSON.stringify({ value: 'стара', at: now() }),
  )
  drafts.put('game', 'a', 'one', 'перша')
  drafts.put('game', 'a', 'two', 'друга')
  drafts.put('game', 'ab', 'one', 'інша гра')
  const values = () => drafts.list('game', 'a').map(({ value }) => value)
  assert.deepEqual(values(), ['друга', 'перша', 'стара'])
  drafts.remove('game', 'a', 'two')
  assert.deepEqual(values(), ['перша', 'стара'])
  drafts.remove('game', 'a', '')
  assert.deepEqual(values(), ['перша'])
  drafts.remove('game', 'a')
  assert.deepEqual(values(), [])
  assert.equal(drafts.list('game').length, 1)
})

const filled = async (...items) => {
  const storage = new FakeStorage()
  const repository = createLocalRepository(() => storage, now)
  for (const item of items) assert.ok((await repository.save(item)).ok)
  return { storage, repository, library: await repository.load() }
}
const contents = ({ games, sets }) =>
  [...games, ...sets]
    .map((item) =>
      JSON.stringify({ ...item, revision: 0, createdAt: '', updatedAt: '' }),
    )
    .sort()

test('копія в чистому браузері дає ті самі ігри, правила й формули', async () => {
  const from = await filled(make('Перша'), make('Друга'))
  const read = readBackup(writeBackup(from.library, now()), [])
  assert.ok(read.ok)
  assert.deepEqual(read.skipped, [])
  const to = await filled()
  const result = await to.repository.importAll(
    planImport(to.library, read.backup, 'both'),
  )
  assert.ok(result.ok)
  assert.deepEqual(contents(await to.repository.load()), contents(from.library))
  // Вдруге той самий файл нічого не додає.
  const again = await to.repository.load()
  for (const choice of ['both', 'mine', 'file'])
    assert.deepEqual(planImport(again, read.backup, choice), {
      games: [],
      sets: [],
      needs: [],
    })
})

test('чужий, зламаний, новіший і завеликий файл мають свої пояснення', () => {
  const file = JSON.parse(writeBackup(make2(), now()))
  for (const [text, message] of [
    ['{', /пошкоджено/],
    ['null', /не копія/],
    ['[]', /не копія/],
    ['{"format":"x"}', /не копія/],
    [JSON.stringify({ ...file, version: 2 }), /новішою/],
    [JSON.stringify({ ...file, version: 'x' }), /бракує/],
    [JSON.stringify({ ...file, sets: {} }), /бракує/],
    [JSON.stringify({ ...file, sets: [], games: [] }), /немає ігор/],
    [JSON.stringify({ ...file, sets: [5], games: [5] }), /Жодного/],
    ['x'.repeat(maxBackupSize + 1), /завеликий/],
  ]) {
    const result = readBackup(text, [])
    assert.equal(result.ok, false)
    assert.match(result.message, message)
  }
  // Частина записів зламана: решту можна взяти, і число видно.
  const part = readBackup(
    JSON.stringify({
      ...file,
      sets: [...file.sets, { id: 'x' }],
      games: [...file.games, { ...file.games[0], id: 'y', setId: 'немає' }],
    }),
    [],
  )
  assert.equal(part.skipped.length, 2)
  assert.equal(part.backup.games.length, 1)
})

test('кожен пропущений запис має назву й справжню причину', () => {
  const { game, set } = make('Добра')
  const question = set.questions[0]
  const sets = [
    [{ ...set, id: 'не номер' }, /номера немає/],
    [{ ...set, id: 'a', title: 'x'.repeat(101) }, /назви немає/],
    [{ ...set, id: 'b', revision: -1 }, /версію або дату/],
    [{ ...set, id: 'c', questions: [] }, /немає завдань/],
    [{ ...set, id: 'd', questions: Array(51).fill(question) }, /більше ніж 50/],
    [{ ...set, id: 'e', questions: [question, {}] }, /завдання 2/],
    [{ ...set, id: 'f', questions: [question, question] }, /той самий номер/],
    [set, /повторює номер/],
    [null, /не запис набору/],
  ]
  const games = [
    [{ ...game, id: 'new' }, /зайнято/],
    [{ ...game, id: 'a', settings: { ...game.settings, lives: 0 } }, /правила/],
    [{ ...game, id: 'b', templateSettings: [] }, /власні правила/],
    [{ ...game, id: 'c', template: '' }, /шаблон/],
    [{ ...game, id: 'd', setId: 5 }, /набір завдань/],
    [{ ...game, id: 'f', setId: 'nowhere' }, /ні у файлі, ні тут/],
    [{ ...game, id: 'g', setId: 'c' }, /теж пропущено/],
  ]
  const read = readBackup(
    JSON.stringify({
      format: 'math-studio-backup',
      version: 1,
      sets: [set, ...sets.map(([one]) => one)],
      games: [game, ...games.map(([one]) => one)],
    }),
    [],
  )
  assert.equal(read.backup.sets.length + read.backup.games.length, 2)
  const reasons = [...sets, ...games].map(([, reason]) => reason)
  assert.equal(read.skipped.length, reasons.length)
  read.skipped.forEach(({ reason }, i) => assert.match(reason, reasons[i]))
  assert.match(read.skipped[0].name, /Набір «Добра»/)
  assert.match(read.skipped[8].name, /Набір № 10/)
})

test('що не запишеться за кожного вибору, названо', async () => {
  const mine = await filled(make('Та сама'), make('Моя'))
  const own = mine.library.games.find(({ title }) => title === 'Моя')
  const { games, sets } = mine.library
  const backup = {
    sets,
    games: games.map((one) => (one === own ? { ...one, title: 'Інша' } : one)),
  }
  const names = (choice) =>
    leftOut(mine.library, backup, choice).map(({ name }) => name)
  for (const choice of ['both', 'file'])
    assert.deepEqual(names(choice).sort(), [
      'Гра «Та сама»',
      'Набір «Моя»',
      'Набір «Та сама»',
    ])
  assert.ok(names('mine').includes('Гра «Інша»'))
  // Однакова гра з іншими завданнями теж стає копією.
  const set = structuredClone(sets.find(({ id }) => id === own.setId))
  set.questions[0].text = 'Інше'
  const changed = { games: [own], sets: [set] }
  assert.deepEqual(leftOut(mine.library, changed, 'both'), [])
})

test('гра без набору не записується, хоч би як її подали', async () => {
  const { storage, repository, library } = await filled(make('Моя'))
  const [set] = library.sets
  const added = { ...newGame('train', set.id), title: 'З файлу' }
  const plan = planImport(library, { games: [added], sets: [] }, 'both')
  assert.deepEqual(plan.needs, [{ id: set.id, revision: set.revision }])

  // Набір переписали: людина погоджувалася на інші завдання.
  await repository.save({ set: { ...set, title: 'Інший' } })
  const before = new Map(storage.items)
  assert.equal((await repository.importAll(plan)).problem, 'conflict')
  assert.deepEqual(storage.items, before)

  // Набору вже немає, а план узагалі про нього не згадує.
  const other = await filled()
  const orphan = { games: [{ ...added, revision: 1 }], sets: [], needs: [] }
  assert.equal((await other.repository.importAll(orphan)).problem, 'conflict')
  assert.equal(other.storage.length, 0)
})
function make2() {
  const { game, set } = make()
  return { games: [game], sets: [set] }
}

test('відмінні версії: обидві, лише мої або з файлу', async () => {
  const mine = await filled(make('Спільна'), make('Лише моя'))
  const game = mine.library.games.find(({ title }) => title === 'Спільна')
  const set = mine.library.sets.find(({ id }) => id === game.setId)
  const changed = structuredClone(set)
  changed.questions[0].text = 'З файлу'
  const backup = { games: [{ ...game, title: 'Інша назва' }], sets: [changed] }
  const compared = compareBackup(mine.library, backup)
  assert.equal(compared.games.different.length, 1)
  assert.equal(compared.sets.different.length, 1)

  const apply = async (choice) => {
    const { repository, storage } = await filled()
    storage.items = new Map(mine.storage.items)
    const plan = planImport(await repository.load(), backup, choice)
    assert.ok((await repository.importAll(plan)).ok, choice)
    return repository.load()
  }

  assert.deepEqual(contents(await apply('mine')), contents(mine.library))

  const both = await apply('both')
  assert.equal(both.games.length, 3)
  assert.equal(both.sets.length, 3)
  for (const old of contents(mine.library))
    assert.ok(contents(both).includes(old))
  const added = both.games.find(({ title }) => title.includes('Інша назва'))
  assert.equal(
    both.sets.find(({ id }) => id === added.setId).questions[0].text,
    'З файлу',
  )

  const file = await apply('file')
  assert.equal(file.games.length, 2)
  assert.ok(file.games.some(({ title }) => title === 'Лише моя'))
  assert.equal(file.games.find(({ id }) => id === game.id).title, 'Інша назва')
  assert.ok(file.sets.find(({ id }) => id === set.id).revision > set.revision)
})

test('нова гра з файлу бере свої завдання, навіть якщо набір тут інший', async () => {
  const mine = await filled(make('Моя'))
  const set = structuredClone(mine.library.sets[0])
  set.questions[0].text = 'З файлу'
  const game = { ...copyGame({ ...make(), set }).game, setId: set.id }
  const plan = planImport(mine.library, { games: [game], sets: [set] }, 'mine')
  assert.equal(plan.sets.length, 1)
  assert.equal(plan.games[0].setId, plan.sets[0].id)
  assert.equal(plan.sets[0].questions[0].text, 'З файлу')
  assert.notEqual(plan.sets[0].id, set.id)
})

test('не вистачило місця посеред відновлення — усе як було', async () => {
  const mine = await filled(make('Моя'))
  const items = Array.from({ length: 10 }, (_, i) => make(`Гра ${i}`))
  const backup = {
    games: items.map(({ game }) => game),
    sets: items.map(({ set }) => set),
  }
  const before = new Map(mine.storage.items)
  mine.storage.room = 5000
  const plan = planImport(mine.library, backup, 'both')
  assert.deepEqual(await mine.repository.importAll(plan), {
    ok: false,
    problem: 'full',
  })
  assert.deepEqual(mine.storage.items, before)
})

test('запис змінили після порівняння з файлом — нічого не замінюємо', async () => {
  const mine = await filled(make('Моя'))
  const [game] = mine.library.games
  const backup = { games: [{ ...game, title: 'З файлу' }], sets: [] }
  const plan = planImport(mine.library, backup, 'file')
  await mine.repository.save({ game: { ...game, title: 'Щойно' } })
  assert.equal((await mine.repository.importAll(plan)).problem, 'conflict')
  assert.equal((await mine.repository.load()).games[0].title, 'Щойно')
})
