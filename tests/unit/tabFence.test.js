import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout } from 'node:timers'
import { createTabFence } from '../../src/data/tabFence.ts'

const epoch = 'math-studio:v1:epoch'

/** Сховище однієї вкладки: чужі записи приходять, лише коли їх передали. */
const view = (value) => {
  const items = new Map(value ? [[epoch, value]] : [])
  return {
    items,
    full: false,
    getItem: (key) => items.get(key) ?? null,
    setItem(key, text) {
      if (this.full) throw new Error('full')
      items.set(key, text)
    },
  }
}

/** Спільні для всіх вкладок замки. */
const lockManager = () => {
  const names = new Set()
  return {
    names,
    query: async () => ({ held: [...names].map((name) => ({ name })) }),
    async request(name, action) {
      names.add(name)
      try {
        return await action()
      } finally {
        names.delete(name)
      }
    },
  }
}

const soon = () => new Promise((done) => setTimeout(done, 20))

test('наступна вкладка чекає, доки побачить останній запис', async () => {
  const locks = lockManager()
  const [a, b] = [view(), view()]
  await createTabFence().publish(a, locks)
  let ready
  const waiting = createTabFence()
    .caughtUp(b, locks)
    .then((result) => (ready = result))
  await soon()
  assert.equal(ready, undefined)
  b.items.set(epoch, a.items.get(epoch))
  await waiting
  assert.equal(ready, true)
})

test('той самий номер з іншим хвостом — ще не той запис', async () => {
  const locks = lockManager()
  const alive = view('000000000004:спільний')
  await createTabFence().publish(alive, locks)
  // Вкладка з таким самим номером 5 загинула, її запис дійшов першим.
  const other = view('000000000005:загибла')
  const fence = createTabFence(30)
  assert.equal(await fence.caughtUp(other, locks), false)
  other.items.set(epoch, alive.items.get(epoch))
  assert.equal(await fence.caughtUp(other, locks), true)
})

test('вкладка тримає один замок і сама на себе не чекає', async () => {
  const locks = lockManager()
  const mine = view()
  const fence = createTabFence(30)
  for (let i = 0; i < 3; i++) await fence.publish(mine, locks)
  await soon()
  assert.equal(locks.names.size, 1)
  assert.match(mine.items.get(epoch), /^000000000003:/)
  // Дані сайту очистили: сама вкладка пише далі, номер не зменшується.
  mine.items.clear()
  assert.equal(await fence.caughtUp(mine, locks), true)
  assert.equal(await createTabFence(30).caughtUp(mine, locks), false)
  await fence.publish(mine, locks)
  assert.match(mine.items.get(epoch), /^000000000004:/)
})

test('повне сховище: номера немає, а попередній замок лишається', async () => {
  const locks = lockManager()
  const mine = view()
  const fence = createTabFence(30)
  await fence.publish(mine, locks)
  const before = [[...locks.names], [...mine.items]]
  mine.full = true
  await fence.publish(mine, locks)
  assert.deepEqual([[...locks.names], [...mine.items]], before)
})

test('зіпсований номер не блокує записів назавжди', async () => {
  const locks = lockManager()
  for (const broken of ['нісенітниця', '9'.repeat(400), '-5:х']) {
    const shared = view(broken)
    const fence = createTabFence(30)
    await fence.publish(shared, locks)
    await fence.publish(shared, locks)
    await soon()
    assert.equal(await createTabFence(30).caughtUp(shared, locks), true)
    locks.names.clear()
  }
})

test('замка не дали: головний не висить', async () => {
  const locks = {
    request: async () => {
      throw new Error('заборонено')
    },
  }
  const done = createTabFence()
    .publish(view(), locks)
    .then(() => 'готово')
  assert.equal(await Promise.race([done, soon()]), 'готово')
})
