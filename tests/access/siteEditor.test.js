import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, before, test } from 'node:test'
import {
  createDatabase,
  createEmptyDatabase,
  id,
  inTransaction,
  siteContent,
} from './db.js'

let pg
before(async () => {
  pg = await createDatabase()
})
after(() => pg?.close())

const DENIED = '42501'
const REFUSED = '22023'
const CHECK = '23514'
const check = (name, run) => test(name, () => inTransaction(pg, run))

const saveDraft = 'select save_site_draft($1, $2) as revision'
const publish = 'select publish_site($1, $2) as revision'
const live = `select published_site() -> 'hero' ->> 'title' as title`
const open = `select name from storage.objects where bucket_id = 'site' and name = $1`
const upload = `insert into storage.objects (bucket_id, name, owner_id) values ('site', $1, $2)`
const erase = `delete from storage.objects where bucket_id = 'site' and name = $1`

const outsiders = [
  'anon',
  'solo',
  'teacher',
  'disabledTeacher',
  'disabledStudent',
]
const photos = ['oldPhoto', 'livePhoto', 'draftPhoto']

const seen = async (server) =>
  (await server('select max(revision)::int as r from site_versions'))[0].r

check('усі отримують лише опубліковане, без чернетки', async ({ as }) => {
  for (const who of [...outsiders, 'admin']) {
    const { rows } = await as(who, 'select published_site() as site')
    assert.deepEqual(rows[0].site, siteContent('Живе', id.livePhoto), who)
  }
})

check('доки нічого не опубліковано, відповідь порожня', async (t) => {
  await t.server('delete from site_versions where published_at is not null')
  assert.equal((await t.as('anon', live)).rows[0].title, null)
  assert.equal((await t.as('anon', open, [id.draftPhoto])).rows.length, 0)
})

for (const who of outsiders) {
  check(`${who} відкриває лише опубліковане фото`, async ({ as }) => {
    for (const photo of photos) {
      const { rows, error } = await as(who, open, [id[photo]])
      assert.equal(error, undefined)
      assert.equal(rows.length, photo === 'livePhoto' ? 1 : 0, photo)
    }
  })
  check(`${who} нічого на сайті не змінює`, async ({ as, server }) => {
    const revision = await seen(server)
    const content = siteContent('Зламано')
    for (const sql of [saveDraft, publish])
      assert.equal((await as(who, sql, [content, revision])).error, DENIED)
    for (const sql of [
      `insert into site_versions (content) values ('{}')`,
      `update site_versions set published_at = now()`,
      `delete from site_versions`,
    ])
      assert.equal((await as(who, sql)).error, DENIED, sql)
    assert.equal(
      (await as(who, upload, [randomUUID(), id[who] ?? null])).error,
      DENIED,
    )
    assert.equal((await as(who, erase, [id.livePhoto])).changed, 0)
    assert.equal(await seen(server), revision)
  })
}

check('напряму таблицю не змінює навіть адміністратор', async ({ as }) => {
  for (const sql of [
    `update site_versions set content = content`,
    `delete from site_versions`,
  ])
    assert.equal((await as('admin', sql)).error, DENIED)
})

check('чернетка не змінює сайту, публікація змінює', async (t) => {
  const draft = await t.as('admin', saveDraft, [
    siteContent('Нове'),
    await seen(t.server),
  ])
  assert.equal(draft.error, undefined, draft.message)
  assert.equal((await t.as('anon', live)).rows[0].title, 'Живе')

  const { revision } = draft.rows[0]
  const done = await t.as('admin', publish, [siteContent('Нове'), revision])
  assert.equal(done.error, undefined, done.message)
  assert.equal((await t.as('anon', live)).rows[0].title, 'Нове')

  // Старі версії на місці, чернетки більше немає.
  assert.deepEqual(
    await t.server(
      `select content -> 'hero' ->> 'title' as title, published_at is null as draft
       from site_versions order by revision`,
    ),
    ['Старе', 'Живе', 'Нове'].map((title) => ({ title, draft: false })),
  )
})

check('чернетка завжди одна', async (t) => {
  let revision = await seen(t.server)
  for (const title of ['А', 'Б']) {
    const { rows } = await t.as('admin', saveDraft, [
      siteContent(title),
      revision,
    ])
    revision = rows[0].revision
  }
  assert.deepEqual(
    await t.server(
      `select content -> 'hero' ->> 'title' as title from site_versions where published_at is null`,
    ),
    [{ title: 'Б' }],
  )
})

check('друга вкладка не стирає змін першої', async (t) => {
  const revision = await seen(t.server)
  await t.as('admin', saveDraft, [siteContent('Перша'), revision])
  for (const sql of [saveDraft, publish]) {
    const answer = await t.as('admin', sql, [siteContent('Друга'), revision])
    assert.equal(answer.error, REFUSED)
    assert.match(answer.message, /в іншій вкладці/)
  }
})

check('повтор після обриву звʼязку не створює другої версії', async (t) => {
  const revision = await seen(t.server)
  const first = await t.as('admin', publish, [siteContent('Раз'), revision])
  const again = await t.as('admin', publish, [siteContent('Раз'), revision])
  assert.equal(again.error, undefined, again.message)
  assert.deepEqual(again.rows, first.rows)
  assert.equal(
    (await t.server('select count(*)::int as n from site_versions'))[0].n,
    3,
  )
})

check('фото: має бути у сховищі, а для публікації — з описом', async (t) => {
  const revision = await seen(t.server)
  const path = randomUUID()
  const lost = await t.as('admin', saveDraft, [
    siteContent('А', path),
    revision,
  ])
  assert.equal(lost.error, REFUSED)
  assert.match(lost.message, /Фото не завантажено/)

  assert.equal((await t.as('admin', upload, [path, id.admin])).changed, 1)
  const bare = siteContent('А', path, ' ')
  const refused = await t.as('admin', publish, [bare, revision])
  assert.match(refused.message, /опис/)
  const draft = await t.as('admin', saveDraft, [bare, revision])
  assert.equal(draft.error, undefined, draft.message)
  assert.equal((await t.as('anon', open, [path])).rows.length, 0)
})

check('фото викладача перевіряємо й відкриваємо так само', async (t) => {
  const path = randomUUID()
  await t.as('admin', upload, [path, id.admin])
  const content = {
    ...siteContent('А'),
    teachers: { items: [{ name: 'Тест', photo: { path, alt: '' } }] },
  }
  const revision = await seen(t.server)
  assert.match(
    (await t.as('admin', publish, [content, revision])).message,
    /опис/,
  )
  content.teachers.items[0].photo.alt = 'Портрет'
  const done = await t.as('admin', publish, [content, revision])
  assert.equal(done.error, undefined, done.message)
  assert.equal((await t.as('anon', open, [path])).rows.length, 1)
  // Фото попередньої версії з відкритого доступу зникло.
  assert.equal((await t.as('anon', open, [id.livePhoto])).rows.length, 0)
})

check('фото з версій не видалити, зайві прибираються', async (t) => {
  for (const photo of photos)
    assert.equal((await t.as('admin', erase, [id[photo]])).changed, 0, photo)
  const path = randomUUID()
  await t.as('admin', upload, [path, id.admin])
  const list = 'select abandoned_site_photos() as name'
  assert.deepEqual((await t.as('admin', list)).rows, [])
  await t.server(
    `update storage.objects set created_at = now() - interval '2 hours' where bucket_id = 'site'`,
  )
  assert.deepEqual((await t.as('admin', list)).rows, [{ name: path }])
  assert.deepEqual((await t.as('teacher', list)).rows, [])
  assert.equal((await t.as('admin', erase, [path])).changed, 1)
})

check('назва файлу — лише випадковий номер', async ({ as }) => {
  for (const name of ['photo.jpg', '../x', `site/${randomUUID()}`])
    assert.equal((await as('admin', upload, [name, id.admin])).error, DENIED)
})

check('чужу форму та завеликий текст база не приймає', async (t) => {
  const revision = await seen(t.server)
  for (const content of [
    {},
    [],
    'текст',
    { ...siteContent('А'), extra: 'я'.repeat(60001) },
  ])
    assert.equal(
      (await t.as('admin', saveDraft, [JSON.stringify(content), revision]))
        .error,
      CHECK,
    )
})

check('сховище закрите: лише JPEG до 2 МБ', async ({ server }) => {
  const [bucket] = await server(
    `select * from storage.buckets where id = 'site'`,
  )
  assert.equal(bucket.public, false)
  assert.equal(Number(bucket.file_size_limit), 2 * 1024 * 1024)
  assert.deepEqual(bucket.allowed_mime_types, ['image/jpeg'])
})

test('перше збереження в порожній базі', async () => {
  const empty = await createEmptyDatabase()
  try {
    await empty.exec(`
      insert into auth.users (id) values ('${id.admin}');
      insert into profiles (id, role, first_name, last_name)
        values ('${id.admin}', 'admin', 'А', 'Б');`)
    await inTransaction(empty, async ({ as }) => {
      const { error, message } = await as('admin', publish, [
        siteContent('Перша'),
        0,
      ])
      assert.equal(error, undefined, message)
      assert.equal((await as('anon', live)).rows[0].title, 'Перша')
    })
  } finally {
    await empty.close()
  }
})
