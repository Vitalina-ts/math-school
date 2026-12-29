import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  errorPlace,
  isOrdinaryRefusal,
  requestTarget,
} from '../../src/lib/errorDetails.ts'

test('з адреси запиту лишається тільки таблиця або функція', () => {
  const target = (path) => requestTarget(`https://x.supabase.co${path}`)
  assert.equal(target('/rest/v1/students?phone=eq.0671234567'), 'students')
  assert.equal(target('/rest/v1/rpc/save_lesson'), 'rpc/save_lesson')
  assert.equal(target('/auth/v1/token?grant_type=password'), 'auth/token')
  assert.equal(target('/functions/v1/create-lead'), 'functions/create-lead')
  assert.equal(target('/storage/v1/object/sign/homework/s/1.jpg'), 'storage')
})

test('звичайні відмови не є збоями', () => {
  const ordinary = (...args) => isOrdinaryRefusal(...args)
  assert.ok(ordinary('auth/token', 400, { code: 'invalid_credentials' }))
  assert.ok(ordinary('functions/create-lead', 429, null))
  assert.ok(ordinary('rpc/save_lesson', 400, { message: 'Час зайнято' }))
  assert.ok(ordinary('lessons', 409, { code: '23P01', message: 'conflict' }))
  assert.ok(ordinary('lessons', 401, { code: 'PGRST301', message: 'JWT' }))

  assert.ok(!ordinary('auth/token', 500, null))
  assert.ok(!ordinary('functions/create-lead', 404, null))
  assert.ok(!ordinary('rpc/save_lesson', 404, { code: 'PGRST202' }))
  assert.ok(!ordinary('lessons', 400, { code: '42703', message: 'no column' }))
  assert.ok(!ordinary('lessons', 503, { message: 'Час зайнято' }))
})

test('місце помилки — лише файл нашого сайту', () => {
  const origin = 'https://site.test'
  const chrome = `TypeError: Олена https://site.test/a.js:1:1
    at f (chrome-extension://abc/x.js:1:2)
    at g (https://site.test/assets/index-B1.js:12:345)`
  assert.equal(errorPlace(chrome, origin), 'index-B1.js:12:345')
  assert.equal(
    errorPlace('g@https://site.test/assets/index-B1.js:12:345', origin),
    'index-B1.js:12:345',
  )
  assert.equal(
    errorPlace(
      '    at App (http://localhost:5173/src/App.tsx?t=17:3:9)',
      'http://localhost:5173',
    ),
    'App.tsx:3:9',
  )
  assert.equal(errorPlace('at f (chrome-extension://a/x.js:1:2)', origin), '')
})
