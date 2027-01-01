import assert from 'node:assert/strict'
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { staleBuild, wrongBuild } from '../e2e/build.ts'

const folder = mkdtempSync(join(tmpdir(), 'math-studio-'))
after(() => rmSync(folder, { recursive: true }))
const dist = join(folder, 'dist')
mkdirSync(join(dist, 'assets'), { recursive: true })
writeFileSync(join(dist, 'index.html'), 'нова')
writeFileSync(join(dist, 'assets', 'a.js'), 'код')

async function serve(pages, run) {
  // Як Vite: невідома адреса віддає index.html зі станом 200.
  const server = createServer((request, response) =>
    response.end(pages[request.url] ?? pages['/index.html']),
  )
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  await run(`http://127.0.0.1:${server.address().port}`)
  server.close()
}

test('тести приймають лише цю збірку', async () => {
  await serve({ '/index.html': 'нова', '/assets/a.js': 'код' }, async (site) =>
    assert.equal(await wrongBuild(site, dist), undefined),
  )
  await serve({ '/index.html': 'стара' }, async (site) =>
    assert.match(await wrongBuild(site, dist), /не ця збірка/),
  )
  await serve({ '/index.html': 'нова' }, async (site) =>
    assert.match(await wrongBuild(site, dist), /assets\/a\.js/),
  )
})

test('код, новіший за збірку, зупиняє тести', () => {
  const source = join(folder, 'main.ts')
  writeFileSync(source, '')
  utimesSync(source, 1, 1)
  assert.equal(staleBuild([source], dist), undefined)
  const later = Date.now() / 1000 + 60
  utimesSync(source, later, later)
  assert.match(staleBuild([source], dist), /npm run build/)
})
