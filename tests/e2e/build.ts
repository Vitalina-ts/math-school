import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const files = (folder: string): string[] =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
const newest = (paths: string[]) =>
  Math.max(...paths.map((path) => statSync(path).mtimeMs))

/** Чому тестувати цей сервер не можна. undefined — можна. */
export async function wrongBuild(site: string, dist = 'dist') {
  for (const path of files(dist)) {
    const url = `/${path.slice(dist.length + 1).replaceAll('\\', '/')}`
    const answer = await fetch(site + url)
    const served = Buffer.from(await answer.arrayBuffer())
    if (!answer.ok || !served.equals(readFileSync(path)))
      return `На ${site} працює не ця збірка: ${url} відрізняється. Закрийте той сервер і повторіть.`
  }
}

/** Чи збірка новіша за код. Повернення старого файлу теж вимагає збірки. */
export const staleBuild = (sources: string[], dist = 'dist') =>
  newest(sources) > newest(files(dist))
    ? 'Код змінено після збірки. Спершу npm run build.'
    : undefined

export default async function setup() {
  const sources = [
    ...files('src'),
    ...files('public'),
    'index.html',
    'vite.config.ts',
    'package-lock.json',
  ]
  const problem =
    staleBuild(sources) ?? (await wrongBuild('http://localhost:4174'))
  if (problem) throw new Error(problem)
}
