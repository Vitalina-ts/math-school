import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { URL } from 'node:url'

/** Заголовки для всіх сторінок. Cloudflare Pages читає їх із dist/_headers. */
async function siteHeaders() {
  const text = await readFile(
    new URL('../public/_headers', import.meta.url),
    'utf8',
  )
  const [, block = ''] = text.split(/^\/\*\s*$/m)
  return new Map(
    [...block.matchAll(/^ +([\w-]+): (.+)$/gm)].map(([, name, value]) => [
      name.toLowerCase(),
      value.trim(),
    ]),
  )
}

test('сайт не можна показати всередині чужої сторінки', async () => {
  const headers = await siteHeaders()
  assert.equal(headers.get('x-frame-options'), 'DENY')
  assert.match(
    headers.get('content-security-policy'),
    /(^|; )frame-ancestors 'none'(;|$)/,
  )
})

test('чужий код на сторінках не запускається', async () => {
  const rules = new Map(
    (await siteHeaders())
      .get('content-security-policy')
      .split(';')
      .map((rule) => {
        const [name, ...sources] = rule.trim().split(/\s+/)
        return [name, sources]
      }),
  )
  assert.deepEqual(rules.get('default-src'), ["'self'"])
  // Turnstile захищає форму заявки, більше нічого стороннього немає.
  assert.deepEqual(rules.get('script-src'), [
    "'self'",
    'https://challenges.cloudflare.com',
  ])
  assert.deepEqual(rules.get('object-src'), ["'none'"])
  assert.deepEqual(rules.get('base-uri'), ["'self'"])
  assert.deepEqual(rules.get('form-action'), ["'self'"])
})
