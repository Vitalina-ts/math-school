import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, before, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

let db
before(async () => {
  db = await createDatabase()
})
after(async () => {
  await db?.close()
})

const limit = 30
const upload = `insert into storage.objects (bucket_id, name, owner_id)
  values ('homework', $1, $2)`
const pathFor = (work) => `submissions/${work}/${randomUUID()}`

/** Завантажує файли по одному й повертає шляхи прийнятих. */
async function fill(as, count) {
  const paths = []
  for (let i = 0; i < count; i++) {
    const path = pathFor(id.soloWork)
    const { error } = await as('solo', upload, [path, id.solo])
    if (!error) paths.push(path)
    else assert.equal(error, '42501')
  }
  return paths
}

test('незданих файлів в учня не більше 30: сховище не заповнити', () =>
  inTransaction(db, async ({ as }) => {
    assert.equal((await fill(as, limit + 5)).length, limit)
    // Чужий ліміт іншим не заважає.
    const other = await as('otherSolo', upload, [
      pathFor(id.otherWork),
      id.otherSolo,
    ])
    assert.equal(other.error, undefined)
  }))

test('ліміт один на всі роботи учня', () =>
  inTransaction(db, async ({ as, server }) => {
    const [{ id: second }] = await server(
      `insert into submissions (assignment_id, student_id) values ($1, $2) returning id`,
      [id.otherTask, id.solo],
    )
    await fill(as, limit)
    const answer = await as('solo', upload, [pathFor(second), id.solo])
    assert.equal(answer.error, '42501')
  }))

test('прибраний і зданий файли звільняють місце', () =>
  inTransaction(db, async ({ as, server }) => {
    const paths = await fill(as, limit)
    const removed = await as(
      'solo',
      'delete from storage.objects where name = $1',
      [paths[0]],
    )
    assert.equal(removed.changed, 1)
    assert.equal((await fill(as, 2)).length, 1)

    const sent = await as('solo', 'select submit_work($1, $2, $3, $4)', [
      id.soloWork,
      randomUUID(),
      null,
      JSON.stringify(
        paths.slice(1, 11).map((path) => ({ path, file_name: '1.jpg' })),
      ),
    ])
    assert.equal(sent.error, undefined)
    await server(`update submissions set status = 'returned' where id = $1`, [
      id.soloWork,
    ])
    assert.equal((await fill(as, 12)).length, 10)
  }))
