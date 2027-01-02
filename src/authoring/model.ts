import type { Game, Settings, TemplateSettings } from '../engine/game'

/** Набір завдань, гра й шаблон окремі: один набір іде в кілька ігор. */

export type SetQuestion = {
  id: string
  text: string
  correct: string
  /** Порожні поля дозволено, доки набір не дописано. */
  wrong: string[]
  hint: string
  explanation: string
}

type Saved = {
  id: string
  title: string
  /** Зростає з кожним збереженням. 0 — ще не збережено. */
  revision: number
  /** Неповторна позначка останнього запису. У давніх записів її немає. */
  stamp?: string
  createdAt: string
  updatedAt: string
}

/** Не знає ні шаблону, ні правил. */
export type QuestionSet = Saved & { questions: SetQuestion[] }

/** Самих завдань не має, лише номер набору. */
export type SavedGame = Saved & {
  setId: string
  template: string
  settings: Settings
  /** Окремо для кожного шаблону: повернулися до нього — правила ті самі. */
  templateSettings: Record<string, TemplateSettings>
}

export type GameWithSet = { game: SavedGame; set: QuestionSet }

export const limits = {
  title: 100,
  text: 200,
  answer: 60,
  /** Підказка й пояснення. */
  note: 500,
  questions: 50,
  wrong: 3,
  lives: 9,
}

/** crypto.randomUUID є лише на HTTPS і localhost. */
export function newId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0'))
  return [4, 2, 2, 2, 6].map((count) => hex.splice(0, count).join('')).join('-')
}

type Version = Pick<Saved, 'revision' | 'stamp'>

/** Самого номера замало: видалене й відновлене знову починає з 1. */
export const sameVersion = (a: Version, b: Version) =>
  a.revision === b.revision && a.stamp === b.stamp

/** Той самий зміст поверх цієї версії. Немає її — як новий запис. */
export const onto = <T extends Saved>(item: T, stored?: Version): T => ({
  ...item,
  revision: stored?.revision ?? 0,
  stamp: stored?.stamp,
})

/** Дописане на екрані — поверх щойно збереженого. */
export const rebase = <T extends Saved>(now: T, stored: T): T => ({
  ...onto(now, stored),
  createdAt: stored.createdAt,
  updatedAt: stored.updatedAt,
})

const unsaved = (title: string): Saved => ({
  id: newId(),
  title,
  revision: 0,
  createdAt: '',
  updatedAt: '',
})

export const newQuestion = (): SetQuestion => ({
  id: newId(),
  text: '',
  correct: '',
  wrong: Array<string>(limits.wrong).fill(''),
  hint: '',
  explanation: '',
})

export const newSet = (id = newId()): QuestionSet => ({
  ...unsaved(''),
  id,
  questions: [newQuestion()],
})

export const newGame = (
  template: string,
  setId: string,
  id = newId(),
  title = '',
): SavedGame => ({
  ...unsaved(title),
  id,
  setId,
  template,
  settings: {
    speed: 'calm',
    lives: 3,
    hints: true,
    explanations: true,
    still: false,
  },
  templateSettings: {},
})

const mark = (title: string, note: string) =>
  `${title.slice(0, limits.title - note.length - 3).trim()} (${note})`

export const copyQuestion = (question: SetQuestion): SetQuestion => ({
  ...question,
  id: newId(),
  wrong: [...question.wrong],
})

export const copySet = (set: QuestionSet, note = 'копія'): QuestionSet => ({
  ...unsaved(mark(set.title, note)),
  questions: set.questions.map(copyQuestion),
})

/** Незалежна копія: правка завдань не змінить оригіналу. */
export function copyGame(
  { game, set }: GameWithSet,
  note = 'копія',
): GameWithSet {
  const copy = copySet(set, note)
  return {
    set: copy,
    game: {
      ...structuredClone(game),
      ...unsaved(mark(game.title, note)),
      setId: copy.id,
    },
  }
}

/** Міняє місцями сусідні завдання. За край нічого не рухає. */
export function move<T>(items: T[], index: number, by: -1 | 1) {
  const result = [...items]
  const target = index + by
  if (target < 0 || target >= items.length) return result
  ;[result[index], result[target]] = [result[target], result[index]]
  return result
}

/** Власні правила шаблону: «так чи ні» та вибір з кількох. */
export type OwnRules = {
  switches?: { key: string }[]
  picks?: { key: string; options: { value: string }[]; initial: string }[]
}

/** Правила, які шаблон знає. Решту, зокрема з чужого файлу, відкидаємо. */
export const knownSettings = (
  settings: TemplateSettings | undefined,
  { switches = [], picks = [] }: OwnRules = {},
): TemplateSettings =>
  Object.fromEntries([
    ...switches.map(({ key }) => [key, settings?.[key] === true]),
    ...picks.map(({ key, options, initial }) => [
      key,
      options.find(({ value }) => value === settings?.[key])?.value ?? initial,
    ]),
  ])

/**
 * Єдиний міст до плеєра. Номер варіанта — сам його текст: інакше шаблон
 * упізнав би правильну відповідь за номером ще до вибору учня.
 */
export function toGame({ game, set }: GameWithSet, template?: OwnRules): Game {
  return {
    title: game.title.trim(),
    template: game.template,
    settings: { ...game.settings },
    templateSettings: knownSettings(
      game.templateSettings[game.template],
      template,
    ),
    questions: set.questions.map((question) => ({
      id: question.id,
      text: question.text.trim(),
      options: [question.correct, ...question.wrong]
        .map((text, i) => ({ text: text.trim(), correct: i === 0 }))
        .filter(({ text }) => text)
        .map((option) => ({ id: option.text, ...option })),
      ...(question.hint.trim() && { hint: question.hint.trim() }),
      ...(question.explanation.trim() && {
        explanation: question.explanation.trim(),
      }),
    })),
  }
}
