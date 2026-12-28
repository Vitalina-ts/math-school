import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { URL } from 'node:url'
import { createEmptyDatabase } from './db.js'

const seedFile = new URL('../../supabase/seed.sql', import.meta.url)

let pg
let seed
before(async () => {
  pg = await createEmptyDatabase()
  seed = await readFile(seedFile, 'utf8')
  await pg.exec(seed)
})
after(() => pg?.close())

const rows = async (sql) => (await pg.query(sql)).rows

test('люди й група', async () => {
  assert.deepEqual(
    await rows(
      `select role::text, count(*)::int as n from profiles group by role order by 1`,
    ),
    [
      { role: 'admin', n: 1 },
      { role: 'student', n: 6 },
      { role: 'teacher', n: 2 },
    ],
  )
  assert.equal((await rows(`select id from groups`)).length, 1)
})

test('заявки в усіх статусах', async () => {
  const [{ missing }] = await rows(`
    select count(*)::int as missing from unnest(enum_range(null::lead_status)) needed
    where needed not in (select status from leads)`)
  assert.equal(missing, 0)
})

test('уроки на минулий, цей і наступний тижні', async () => {
  const weeks = await rows(`
    select distinct (date_trunc('week', starts_at at time zone 'Europe/Kyiv')::date
      - date_trunc('week', now() at time zone 'Europe/Kyiv')::date) / 7 as week
    from lessons order by 1`)
  assert.deepEqual(
    weeks.map((row) => row.week),
    [-1, 0, 1],
  )
  assert.deepEqual(
    await rows(
      `select id from lessons where status = 'planned' and ends_at < now()`,
    ),
    [],
  )
})

test('домашки в усіх станах, а стан збігається з останньою спробою', async () => {
  const states = await rows(
    `select distinct status::text as status from submissions order by 1`,
  )
  assert.deepEqual(
    states.map((row) => row.status),
    ['assigned', 'returned', 'reviewed', 'submitted'],
  )
  assert.deepEqual(
    await rows(`
      select s.id from submissions s
      left join lateral (
        select t.id, t.result from submission_attempts t
        where t.submission_id = s.id order by t.number desc limit 1
      ) last on true
      where s.status::text <> case
        when last.id is null then 'assigned'
        else coalesce(last.result::text, 'submitted') end`),
    [],
  )
})

test('усі адреси вигадані, пароль із README підходить', async () => {
  const readme = await readFile(
    new URL('../../README.md', import.meta.url),
    'utf8',
  )
  const users = await rows(`
    select email, encrypted_password = extensions.crypt('math-school-test', encrypted_password) as ok
    from auth.users`)
  assert.ok(readme.includes('math-school-test'))
  for (const { email, ok } of users) {
    assert.match(email, /@example\.test$/)
    assert.ok(ok)
    assert.ok(readme.includes(email), `${email} немає в README`)
  }
})

test('на непорожній базі тестові дані не додаються', async () => {
  await assert.rejects(pg.exec(seed), /База не порожня/)
  await pg.exec('rollback')
  assert.equal((await rows(`select id from profiles`)).length, 9)
})
