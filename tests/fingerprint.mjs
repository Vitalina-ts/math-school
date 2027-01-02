/**
 * Єдиний відбиток перевіреного коду: SHA-256 від шляху, розміру й вмісту
 * кожного файлу за порядком. Шляхи завжди через «/».
 *
 *   node tests/fingerprint.mjs         код, тести й збірка
 */
import console from 'node:console'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

export const root = resolve(import.meta.dirname, '..')
/** Усе, від чого залежать збірка й перевірки. Документів тут немає. */
export const inputs = [
  'src',
  'public',
  'tests',
  'package.json',
  'package-lock.json',
  'index.html',
  'tsconfig.json',
  'tsconfig.engine.json',
  'vite.config.ts',
  'playwright.config.ts',
  'eslint.config.js',
]

export function fingerprint(paths = inputs, base = root) {
  const hash = createHash('sha256')
  const read = (file) => {
    const path = join(base, file)
    const stat = lstatSync(path)
    if (stat.isSymbolicLink()) throw new Error('Unexpected link: ' + file)
    if (stat.isDirectory()) {
      for (const name of readdirSync(path).sort()) read(`${file}/${name}`)
    } else {
      hash.update(JSON.stringify([file, stat.size]))
      hash.update(readFileSync(path))
    }
  }
  paths.forEach(read)
  return hash.digest('hex')
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  console.log('код і тести ', fingerprint())
  if (existsSync(join(root, 'dist')))
    console.log('dist        ', fingerprint(['dist']))
}
