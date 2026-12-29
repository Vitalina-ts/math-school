import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { URL } from 'node:url'
import {
  cleanPage,
  cleanRecord,
  cleanText,
} from '../../supabase/functions/log-error/record.ts'

/** Усе, чого в журналі бути не може, у різному написанні. */
const secrets = [
  'Олена',
  'Петренко',
  'Olena',
  'petrenko',
  'olena.petrenko@example.test',
  '+380 67 123 45 67',
  '0671234567',
  '(067)123-45-67',
  '@olena_p',
  'Не зрозумів другу задачу',
  'контрольна-Олени.jpg',
  'http://127.0.0.1:54321/storage/v1/object/sign/homework/s/1.jpg?token=eyJhbGciOi.eyJzdWIi.c2ln',
  'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl',
  'sb_secret_abc123',
  '1f3a5c7e-1111-4111-8111-111111111111',
]
const noSecrets = (record) => {
  const text = JSON.stringify(record).toLowerCase()
  for (const secret of secrets)
    for (const part of secret.toLowerCase().split(/[\s@.,()?=/:]+/))
      // Короткі шматки та назви з адреси самі нічого не кажуть.
      if (part.length > 4 && !['object', 'homework', 'token'].includes(part))
        assert.ok(!text.includes(part), `${part} у ${text}`)
}

test('імʼя, пошта, телефон, коментар, посилання й ключ не потрапляють у запис', () => {
  for (const secret of secrets) {
    for (const message of [
      secret,
      `Cannot read properties of undefined (reading '${secret}')`,
      `Unexpected token "${secret}", "${secret}" is not valid JSON`,
      `Failed:${secret}`,
    ])
      noSecrets(
        cleanRecord({
          kind: 'page',
          page: `/admin/students/${secret}?q=${secret}#${secret}`,
          version: secret,
          name: secret,
          message,
          place: secret,
        }),
      )
    const request = cleanRecord({
      kind: 'request',
      page: `/${secret}`,
      version: secret,
      method: secret,
      // Назву таблиці сайт бере з власної адреси запиту, людина її не вводить.
      target: `rpc/${secret}?name=${secret}`,
      status: 500,
      code: secret,
      comment: secret,
    })
    noSecrets(request)
  }
})

test('технічний зміст помилки лишається', () => {
  assert.deepEqual(
    cleanRecord({
      kind: 'page',
      page: '/admin/groups/1f3a5c7e-1111-4111-8111-111111111111',
      version: 'abc1234',
      name: 'TypeError',
      message: "Cannot read properties of undefined (reading 'lastName')",
      place: 'index-B1x_y.js:12:345',
    }),
    {
      kind: 'page',
      page: '/admin/groups/:id',
      version: 'abc1234',
      message:
        'TypeError: Cannot read properties of undefined reading … (index-B1x_y.js:12:345)',
    },
  )
  assert.equal(
    cleanText('Minified React error #418; visit'),
    'Minified React error #418; …',
  )
})

test('запит: дія, таблиця, відповідь і код', () => {
  const request = (change) =>
    cleanRecord({
      kind: 'request',
      page: '/',
      version: 'dev',
      method: 'POST',
      target: 'rpc/save_lesson',
      status: 500,
      code: '57014',
      ...change,
    })?.message
  assert.equal(request(), 'POST rpc/save_lesson: відповідь 500, код 57014')
  assert.equal(
    request({ status: 0, code: '' }),
    'POST rpc/save_lesson: немає відповіді',
  )
  assert.equal(request({ status: '500' }), undefined)
  assert.equal(request({ status: 1000 }), undefined)
})

test('повторне очищення на сервері нічого не змінює', () => {
  for (const text of [
    "Cannot read properties of undefined (reading 'x')",
    'Олена: failed to fetch, Minified React error #31;',
  ])
    assert.equal(cleanText(cleanText(text)), cleanText(text))
  const page = cleanPage('/admin/students/7?x=1')
  assert.equal(cleanPage(page), page)
})

test('чуже замість запису відхиляється, довге обрізається', () => {
  for (const input of [null, 1, 'x', [], {}, { page: '/' }, { kind: 'page' }])
    assert.equal(cleanRecord(input), null)
  const long = cleanRecord({
    kind: 'page',
    page: '/x'.repeat(500),
    message: 'failed '.repeat(5000),
  })
  assert.ok(long.page.length <= 200)
  assert.ok(long.message.length <= 400)
})

test('усі сталі частини адрес сайту відомі журналу', async () => {
  const read = (path) =>
    readFile(new URL(`../../src/${path}`, import.meta.url), 'utf8')
  const paths = [
    ...(await read('main.tsx')).matchAll(/path="([^"]+)"/g),
    ...(await read('features/cabinet/cabinets.ts')).matchAll(
      /path: '([^']+)'/g,
    ),
  ].flatMap(([, path]) => path.split('/'))
  assert.ok(paths.includes('errors'))
  for (const part of new Set(paths))
    if (part && part !== '*' && !part.startsWith(':'))
      assert.equal(cleanPage(`/${part}`), `/${part}`, `додайте ${part}`)
})
