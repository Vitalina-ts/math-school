import {
  copyGame,
  copySet,
  limits,
  onto,
  type QuestionSet,
  type SavedGame,
} from './model.ts'
import { parseGame, parseSet, type Report } from './parse.ts'
import type { Library, Seen } from './repository.ts'

const format = 'math-studio-backup'
const version = 1
export const maxBackupSize = 10 * 1024 * 1024

export type Backup = { games: SavedGame[]; sets: QuestionSet[] }

export const writeBackup = ({ games, sets }: Backup, at: string) =>
  JSON.stringify({ format, version, createdAt: at, sets, games }, null, 1)

/** Запис, який не буде відновлено, і чому. */
export type Skipped = { name: string; reason: string }

export type ReadBackup =
  | { ok: true; backup: Backup; skipped: Skipped[] }
  | { ok: false; message: string; skipped?: Skipped[] }

export const nameOf = (kind: 'set' | 'game', title: string) =>
  `${kind === 'set' ? 'Набір' : 'Гра'} «${title.trim() || 'Без назви'}»`

/** Назва навіть зіпсованого запису: за нею людина впізнає втрачене. */
function rawName(kind: 'set' | 'game', value: unknown, index: number) {
  const title = (value as { title?: unknown } | null)?.title
  return typeof title === 'string' && title.trim()
    ? nameOf(kind, title.slice(0, limits.title))
    : `${kind === 'set' ? 'Набір' : 'Гра'} № ${index + 1} у файлі`
}

/** Перевіряє файл повністю. Нічого не записує. */
export function readBackup(text: string, known: QuestionSet[]): ReadBackup {
  const fail = (message: string): ReadBackup => ({ ok: false, message })
  if (text.length > maxBackupSize)
    return fail('Файл завеликий: можна до 10 МБ.')
  let raw: unknown
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    return fail('Файл пошкоджено, або це не копія Math Studio.')
  }
  const file = raw as Record<string, unknown> | null
  if (typeof file !== 'object' || file?.format !== format)
    return fail('Це не копія Math Studio.')
  if (typeof file.version === 'number' && file.version > version)
    return fail('Файл створено новішою версією сайту. Оновіть сторінку.')
  if (
    file.version !== version ||
    !Array.isArray(file.sets) ||
    !Array.isArray(file.games)
  )
    return fail('Файл пошкоджено: у ньому бракує частини даних.')

  const skipped: Skipped[] = []
  const sets = readAll('set', file.sets, parseSet, skipped)
  const ids = new Set([...sets, ...known].map(({ id }) => id))
  const lost = new Set(
    file.sets.map((set) => (set as { id?: unknown } | null)?.id),
  )
  const games = readAll('game', file.games, parseGame, skipped).filter(
    ({ setId, title }) => {
      if (ids.has(setId)) return true
      skipped.push({
        name: nameOf('game', title),
        reason: lost.has(setId)
          ? 'її набір теж пропущено'
          : 'її завдань немає ні у файлі, ні тут',
      })
      return false
    },
  )
  if (!sets.length && !games.length)
    return skipped.length
      ? {
          ok: false,
          message: 'Жодного запису у файлі не вдалося прочитати.',
          skipped,
        }
      : fail('У цій копії немає ігор.')
  return { ok: true, backup: { games, sets }, skipped }
}

/** Повторений номер — ознака поломки: лишаємо перший запис. */
function readAll<T extends { id: string }>(
  kind: 'set' | 'game',
  items: unknown[],
  parse: (value: unknown, report: Report) => T | undefined,
  skipped: Skipped[],
) {
  const found = new Map<string, T>()
  items.forEach((value, index) => {
    const skip = (reason: string) => {
      skipped.push({ name: rawName(kind, value, index), reason })
    }
    const item = parse(value, skip)
    if (item && found.has(item.id))
      skip('повторює номер іншого запису: узято перший')
    else if (item) found.set(item.id, item)
  })
  return [...found.values()]
}

/** Лише зміст: без номера версії та часу. */
const content = (item: QuestionSet | SavedGame) =>
  sorted({ ...onto(item), createdAt: '', updatedAt: '' })
/** Порядок полів у файлі нічого не означає. */
const sorted = (value: unknown): string =>
  JSON.stringify(value, (_, one: unknown) =>
    typeof one === 'object' && one !== null && !Array.isArray(one)
      ? Object.fromEntries(
          Object.entries(one).sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : one,
  )
export const sameContent = (
  a: QuestionSet | SavedGame,
  b: QuestionSet | SavedGame,
) => content(a) === content(b)

type Compared<T> = { fresh: T[]; same: T[]; different: T[] }
function compare<T extends QuestionSet | SavedGame>(
  mine: T[],
  file: T[],
): Compared<T> {
  const result: Compared<T> = { fresh: [], same: [], different: [] }
  for (const item of file) {
    const own = mine.find(({ id }) => id === item.id)
    result[!own ? 'fresh' : sameContent(own, item) ? 'same' : 'different'].push(
      item,
    )
  }
  return result
}

export const compareBackup = (mine: Library, { games, sets }: Backup) => ({
  games: compare(mine.games, games),
  sets: compare(mine.sets, sets),
})

/** Що робити із записами, які є тут і відрізняються. */
export type Choice = 'both' | 'mine' | 'file'

export type ImportPlan = Backup & {
  /** Тутешні набори, на які спираються нові ігри, у версії, яку бачила людина. */
  needs: Seen[]
}

/** Лише те, що треба записати, і поверх якої версії. Видалити звідси нічого неможливо. */
export function planImport(
  mine: Library,
  backup: Backup,
  choice: Choice,
): ImportPlan {
  const plan = chooseRecords(mine, backup, choice)
  const written = new Set(plan.sets.map(({ id }) => id))
  const used = new Set(plan.games.map(({ setId }) => setId))
  return {
    ...plan,
    needs: mine.sets
      .filter(({ id }) => used.has(id) && !written.has(id))
      .map(({ id, revision, stamp }) => ({ id, revision, stamp })),
  }
}

/** Тутешні записи, які план замінить, — під тутешніми назвами. */
export function replacedNames(mine: Library, plan: ImportPlan) {
  const names = (
    kind: 'set' | 'game',
    own: (QuestionSet | SavedGame)[],
    written: (QuestionSet | SavedGame)[],
  ) =>
    written.flatMap(({ id, title }) => {
      const old = own.find((one) => one.id === id)
      if (!old) return []
      const name = nameOf(kind, old.title)
      return old.title === title
        ? name
        : `${name} (у файлі — «${title.trim() || 'Без назви'}»)`
    })
  return [
    ...names('set', mine.sets, plan.sets),
    ...names('game', mine.games, plan.games),
  ]
}

/** Придатні записи файлу, які не запишуться за цього вибору, і чому. */
export function leftOut(
  mine: Library,
  backup: Backup,
  choice: Choice,
): Skipped[] {
  const { games, sets } = compareBackup(mine, backup)
  const changed = new Set(sets.different.map(({ id }) => id))
  const list = (
    kind: 'set' | 'game',
    items: { title: string }[],
    why: string,
  ) => items.map(({ title }) => ({ name: nameOf(kind, title), reason: why }))
  const same = 'тут уже є точно така'
  return [
    ...list('set', sets.same, 'тут уже є точно такий'),
    ...list(
      'game',
      // «Лишити обидва» додає і гру, у якої інші лише завдання.
      choice === 'both'
        ? games.same.filter(({ setId }) => !changed.has(setId))
        : games.same,
      same,
    ),
    ...(choice === 'mine'
      ? [
          ...list('set', sets.different, 'лишається ваша версія'),
          ...list('game', games.different, 'лишається ваша версія'),
        ]
      : []),
  ]
}

function chooseRecords(mine: Library, backup: Backup, choice: Choice): Backup {
  const { games, sets } = compareBackup(mine, backup)
  if (choice === 'file')
    return {
      games: [...games.fresh, ...games.different].map((game) =>
        onto(
          game,
          mine.games.find(({ id }) => id === game.id),
        ),
      ),
      sets: [...sets.fresh, ...sets.different].map((set) =>
        onto(
          set,
          mine.sets.find(({ id }) => id === set.id),
        ),
      ),
    }

  const note = 'з файлу'
  const copies = new Map<string, QuestionSet>()
  const copyOf = (set: QuestionSet) => {
    const copy = copies.get(set.id) ?? copySet(set, note)
    copies.set(set.id, copy)
    return copy
  }
  const changed = new Map(sets.different.map((set) => [set.id, set]))
  const added: SavedGame[] = []

  // Нова гра мусить мати завдання з файлу, навіть якщо тут набір інший.
  for (const game of games.fresh) {
    const set = changed.get(game.setId)
    added.push(set ? { ...game, setId: copyOf(set).id } : game)
  }
  if (choice === 'both') {
    changed.forEach(copyOf)
    const all = [...backup.sets, ...mine.sets]
    for (const game of [
      ...games.different,
      // Гра така сама, а завдання у файлі інші: це теж окрема версія.
      ...games.same.filter(({ setId }) => changed.has(setId)),
    ]) {
      const set = all.find(({ id }) => id === game.setId)
      // Без набору сховище відмовить: мовчки гру не губимо.
      added.push(
        set
          ? {
              ...copyGame({ game, set }, note).game,
              setId: changed.has(set.id) ? copyOf(set).id : set.id,
            }
          : game,
      )
    }
  }
  return {
    games: added.map((game) => onto(game)),
    sets: [...sets.fresh, ...copies.values()].map((set) => onto(set)),
  }
}
