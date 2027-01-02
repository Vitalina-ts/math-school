import type { ImportPlan } from './backup.ts'
import type { GameWithSet, QuestionSet, SavedGame } from './model.ts'

/**
 * Де живуть ігри. Конструктор знає лише цей опис: localStorage можна замінити
 * базою, не змінюючи жодного екрана.
 */

export type SaveProblem =
  /** Запис змінили або видалили в іншій вкладці. */
  | 'conflict'
  /** Не вистачило місця. Нічого не змінено. */
  | 'full'
  /** Сховище заборонене або не відповідає. */
  | 'unavailable'
  /** Записів іншої вкладки ще не видно. Нічого не змінено. */
  | 'busy'
  /** Набір потрібен іншій грі. */
  | 'used'

export type Saved<T> =
  { ok: true; value: T } | { ok: false; problem: SaveProblem }

/** Запис у тій версії, яку бачила людина. */
export type Seen = Pick<SavedGame, 'id' | 'revision' | 'stamp'>

export type Library = {
  games: SavedGame[]
  sets: QuestionSet[]
  /** Записи, які не вдалося прочитати. Самі їх не стираємо. */
  broken: string[]
}

export type Repository = {
  /** Відмова — сховище недоступне. */
  load: () => Promise<Library>
  getGame: (id: string) => Promise<GameWithSet | undefined>
  getSet: (id: string) => Promise<QuestionSet | undefined>
  /**
   * Гра й, якщо є, набір разом: або обидва, або нічого. Пише лише поверх
   * версії, названої в записі. Щоб замінити іншу, людина має її побачити.
   */
  save: (input: {
    game?: SavedGame
    set?: QuestionSet
  }) => Promise<Saved<{ game?: SavedGame; set?: QuestionSet }>>
  /**
   * Видаляє лише ту версію, яку бачила людина: змінили чи вже видалили —
   * conflict. Набір іде разом, якщо його подано й він не потрібен іншій грі.
   */
  removeGame: (game: Seen, set?: Seen) => Promise<Saved<void>>
  removeSet: (set: Seen) => Promise<Saved<void>>
  removeBroken: (key: string) => Promise<Saved<void>>
  /**
   * Кілька записів одразу. Перед записом ще раз звіряє версії й набори кожної
   * гри: змінилися — conflict, і не записано нічого.
   */
  importAll: (plan: ImportPlan) => Promise<Saved<void>>
  /** Зміни з інших вкладок. Повертає відписку. */
  subscribe: (listener: () => void) => () => void
}

/**
 * Незбережені зміни. Навіть із базою лишаються в браузері. Кожен відкритий
 * редактор (session) пише лише свою чернетку, тож вкладки не затирають чужих.
 */
export type DraftKind = 'game' | 'set'
export type Draft = {
  id: string
  session: string
  value: unknown
  at: string
}
export type DraftStore = {
  /** Від найновішої. Без id — усі чернетки цього виду. */
  list: (kind: DraftKind, id?: string) => Draft[]
  /** false — не вдалося записати. */
  put: (kind: DraftKind, id: string, session: string, value: unknown) => boolean
  /** Без session — усі чернетки запису. */
  remove: (kind: DraftKind, id: string, session?: string) => void
  /** Чернетку прибрали в іншій вкладці. Повертає відписку. */
  onRemoved: (
    kind: DraftKind,
    id: string,
    session: string,
    listener: () => void,
  ) => () => void
}
