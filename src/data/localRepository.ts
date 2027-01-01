import type { QuestionSet, SavedGame } from '../authoring/model.ts'
import { parseGame, parseSet } from '../authoring/parse.ts'
import type {
  Draft,
  DraftKind,
  DraftStore,
  Library,
  Repository,
  Saved,
  SaveProblem,
} from '../authoring/repository.ts'

/** Тимчасове сховище: ігри живуть лише в цьому браузері. */

const prefix = 'math-studio:v1:'
const keyOf = (kind: 'game' | 'set', id: string) => `${prefix}${kind}:${id}`
const draftKey = (kind: DraftKind, id: string, session: string) =>
  `${prefix}draft:${kind}:${id}${session && `:${session}`}`

type StorageSource = () => Storage

const isFull = (error: unknown) =>
  error instanceof Error &&
  /QuotaExceeded|NS_ERROR_DOM_QUOTA_REACHED/.test(error.name)

const keys = (storage: Storage, start: string) =>
  Array.from({ length: storage.length }, (_, i) => storage.key(i) ?? '').filter(
    (key) => key.startsWith(start),
  )

function read<T>(
  storage: Storage,
  key: string,
  parse: (value: unknown) => T | undefined,
) {
  const text = storage.getItem(key)
  if (text === null) return
  try {
    return parse(JSON.parse(text))
  } catch {
    return
  }
}

/** Усі записи або жодного: після збою повертає попередні. */
function writeAll(storage: Storage, records: [string, string | null][]) {
  const before = records.map(([key]) => [key, storage.getItem(key)] as const)
  try {
    for (const [key, value] of records)
      if (value === null) storage.removeItem(key)
      else storage.setItem(key, value)
  } catch (error) {
    // Спершу звільняємо місце, тоді повертаємо старе: воно вже вміщалося.
    for (const [key] of before) storage.removeItem(key)
    for (const [key, value] of before)
      if (value !== null) storage.setItem(key, value)
    throw error
  }
}

const fail = (problem: SaveProblem) => ({ ok: false, problem }) as const

export function createLocalRepository(
  // Звертання може бути заборонене, тож беремо сховище лише під час дії.
  source?: StorageSource,
  now: () => string = () => new Date().toISOString(),
): Repository {
  const storage = source ?? (() => localStorage)

  async function change<T>(
    action: (storage: Storage) => Saved<T>,
  ): Promise<Saved<T>> {
    try {
      if (source) return action(storage())
      const locks = navigator.locks
      if (!locks) return fail('unavailable')
      return await locks.request(`${prefix}library`, () => action(storage()))
    } catch (error) {
      return fail(isFull(error) ? 'full' : 'unavailable')
    }
  }

  function load(storage: Storage): Library {
    const library: Library = { games: [], sets: [], broken: [] }
    for (const key of keys(storage, `${prefix}set:`)) {
      const set = read(storage, key, parseSet)
      if (set && keyOf('set', set.id) === key) library.sets.push(set)
      else library.broken.push(key)
    }
    for (const key of keys(storage, `${prefix}game:`)) {
      const game = read(storage, key, parseGame)
      if (game && keyOf('game', game.id) === key) library.games.push(game)
      else library.broken.push(key)
    }
    const newest = (a: { updatedAt: string }, b: { updatedAt: string }) =>
      a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0
    library.games.sort(newest)
    library.sets.sort(newest)
    return library
  }

  /** Чи можна писати поверх того, що зараз у сховищі. */
  function fits<T extends QuestionSet | SavedGame>(
    storage: Storage,
    kind: 'game' | 'set',
    item: T,
    overwrite: boolean,
  ) {
    const key = keyOf(kind, item.id)
    const stored = read<SavedGame | QuestionSet>(
      storage,
      key,
      kind === 'game' ? parseGame : parseSet,
    )
    const exists = storage.getItem(key) !== null
    if (
      !overwrite &&
      (exists ? stored?.revision !== item.revision : item.revision > 0)
    )
      return
    const at = now()
    return {
      ...item,
      revision: Math.max(stored?.revision ?? 0, item.revision) + 1,
      createdAt: item.createdAt || at,
      updatedAt: at,
    }
  }

  return {
    load: async () => load(storage()),

    getGame: async (id) => {
      const current = storage()
      const game = read(current, keyOf('game', id), parseGame)
      const set = game && read(current, keyOf('set', game.setId), parseSet)
      return game && set && { game, set }
    },

    getSet: async (id) => read(storage(), keyOf('set', id), parseSet),

    save: ({ game, set }, overwrite = false) =>
      change((storage) => {
        const newSet = set && fits(storage, 'set', set, overwrite)
        const newGame = game && fits(storage, 'game', game, overwrite)
        if ((set && !newSet) || (game && !newGame)) return fail('conflict')
        // Гра без завдань не відкрилася б: набір могли видалити деінде.
        if (game && !set && !read(storage, keyOf('set', game.setId), parseSet))
          return fail('conflict')
        writeAll(storage, [
          ...(newSet
            ? [
                [keyOf('set', newSet.id), JSON.stringify(newSet)] as [
                  string,
                  string,
                ],
              ]
            : []),
          ...(newGame
            ? [
                [keyOf('game', newGame.id), JSON.stringify(newGame)] as [
                  string,
                  string,
                ],
              ]
            : []),
        ])
        return { ok: true, value: { game: newGame, set: newSet } }
      }),

    removeGame: (id, withSet) =>
      change((storage) => {
        const { games } = load(storage)
        const game = games.find((one) => one.id === id)
        const shared = games.some(
          (one) => one.id !== id && one.setId === game?.setId,
        )
        if (withSet && shared) return fail('used')
        writeAll(storage, [
          [keyOf('game', id), null],
          ...(withSet && game
            ? [[keyOf('set', game.setId), null] as [string, null]]
            : []),
        ])
        return { ok: true, value: undefined }
      }),

    removeSet: (id) =>
      change((storage) => {
        if (load(storage).games.some(({ setId }) => setId === id))
          return fail('used')
        storage.removeItem(keyOf('set', id))
        return { ok: true, value: undefined }
      }),

    removeBroken: (key) =>
      change((storage) => {
        // Лише справді зламане: поки людина думала, запис могли виправити.
        if (load(storage).broken.includes(key)) storage.removeItem(key)
        return { ok: true, value: undefined }
      }),

    importAll: ({ games, sets, needs }) =>
      change((storage) => {
        const at = now()
        const setAt = (id: string) => read(storage, keyOf('set', id), parseSet)
        // Доки людина думала, набір могли видалити або переписати.
        const ready =
          needs.every(({ id, revision }) => setAt(id)?.revision === revision) &&
          games.every(
            ({ setId }) => sets.some(({ id }) => id === setId) || setAt(setId),
          )
        if (!ready) return fail('conflict')
        const record = (
          kind: 'game' | 'set',
          item: SavedGame | QuestionSet,
        ): [string, string] | undefined => {
          const key = keyOf(kind, item.id)
          const text = storage.getItem(key)
          const stored =
            text === null
              ? 0
              : read<SavedGame | QuestionSet>(
                  storage,
                  key,
                  kind === 'game' ? parseGame : parseSet,
                )?.revision
          // План рахували для іншого вмісту: хтось щойно змінив запис.
          if (stored === undefined || item.revision !== stored + 1) return
          return [
            key,
            JSON.stringify({
              ...item,
              createdAt: item.createdAt || at,
              updatedAt: item.updatedAt || at,
            }),
          ]
        }
        const records = [
          ...sets.map((set) => record('set', set)),
          ...games.map((game) => record('game', game)),
        ]
        if (records.includes(undefined)) return fail('conflict')
        writeAll(storage, records as [string, string][])
        return { ok: true, value: undefined }
      }),

    subscribe: (listener) => {
      const handle = ({ key }: StorageEvent) => {
        if (key === null || key.startsWith(prefix)) listener()
      }
      window.addEventListener('storage', handle)
      return () => window.removeEventListener('storage', handle)
    },
  }
}

const parseDraft = (value: unknown) => {
  const draft = value as Partial<Draft> | null
  return typeof draft?.at === 'string' &&
    !isNaN(Date.parse(draft.at)) &&
    draft.value
    ? { at: draft.at, value: draft.value }
    : undefined
}

export function createLocalDrafts(
  source: StorageSource = () => localStorage,
  now: () => string = () => new Date().toISOString(),
): DraftStore {
  const safely = <T>(action: (storage: Storage) => T, otherwise: T) => {
    try {
      return action(source())
    } catch {
      return otherwise
    }
  }
  const list = (kind: DraftKind, id?: string) =>
    safely((storage) => {
      const start = `${prefix}draft:${kind}:`
      return keys(storage, start)
        .flatMap((key): Draft[] => {
          // У старих чернеток session не було: math-studio:v1:draft:game:<id>.
          const [owner, session = ''] = key.slice(start.length).split(':')
          const draft =
            id === undefined || owner === id
              ? read(storage, key, parseDraft)
              : undefined
          return draft ? [{ id: owner, session, ...draft }] : []
        })
        .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    }, [])
  return {
    list,
    put: (kind, id, session, value) =>
      safely((storage) => {
        storage.setItem(
          draftKey(kind, id, session),
          JSON.stringify({ value, at: now() }),
        )
        return true
      }, false),
    remove: (kind, id, session) =>
      safely((storage) => {
        for (const own of session === undefined
          ? list(kind, id).map((draft) => draft.session)
          : [session])
          storage.removeItem(draftKey(kind, id, own))
      }, undefined),
    onRemoved: (kind, id, session, listener) => {
      const handle = ({ key, newValue }: StorageEvent) => {
        if (key === draftKey(kind, id, session) && newValue === null) listener()
      }
      window.addEventListener('storage', handle)
      return () => window.removeEventListener('storage', handle)
    },
  }
}
