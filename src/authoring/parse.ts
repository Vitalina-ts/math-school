import type { Settings, TemplateSettings } from '../engine/game'
import {
  limits,
  type GameWithSet,
  type QuestionSet,
  type SavedGame,
  type SetQuestion,
} from './model.ts'

/**
 * Записи зі сховища й файлів — чужі дані: тип перевіряємо, зайве відкидаємо.
 * Недописане (порожні поля) — не поломка. undefined — запис зламано.
 */

/** Чому запис не підійшов — словами для людини. */
export type Report = (reason: string) => void

type Raw = Record<string, unknown>
const isRecord = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length <= max
export const isId = (value: unknown): value is string =>
  typeof value === 'string' && /^[\w-]{1,64}$/.test(value)
const isDate = (value: unknown): value is string =>
  value === '' ||
  (typeof value === 'string' && value.length <= 40 && !isNaN(Date.parse(value)))

function parseSaved(value: Raw, report?: Report) {
  const { id, title, revision, stamp, createdAt, updatedAt } = value
  if (!isId(id)) return void report?.('номера немає або його зіпсовано')
  if (!isText(title, limits.title))
    return void report?.(`назви немає або вона довша за ${limits.title} знаків`)
  if (
    !Number.isSafeInteger(revision) ||
    (revision as number) < 0 ||
    !isDate(createdAt) ||
    !isDate(updatedAt)
  )
    return void report?.('зіпсовано версію або дату')
  return {
    id,
    title,
    revision: revision as number,
    ...(isId(stamp) && { stamp }),
    createdAt,
    updatedAt,
  }
}

function parseQuestion(value: unknown): SetQuestion | undefined {
  if (!isRecord(value)) return
  const { id, text, correct, wrong, hint = '', explanation = '' } = value
  if (
    !isId(id) ||
    !isText(text, limits.text) ||
    !isText(correct, limits.answer) ||
    !isText(hint, limits.note) ||
    !isText(explanation, limits.note) ||
    !Array.isArray(wrong) ||
    wrong.length > limits.wrong ||
    !wrong.every((one) => isText(one, limits.answer))
  )
    return
  return {
    id,
    text,
    correct,
    // У формі завжди три поля.
    wrong: Array.from(
      { length: limits.wrong },
      (_, i) => (wrong as string[])[i] ?? '',
    ),
    hint,
    explanation,
  }
}

export function parseSet(
  value: unknown,
  report?: Report,
): QuestionSet | undefined {
  if (!isRecord(value)) return void report?.('це не запис набору')
  const saved = parseSaved(value, report)
  if (!saved) return
  if (!Array.isArray(value.questions) || !value.questions.length)
    return void report?.('у наборі немає завдань')
  if (value.questions.length > limits.questions)
    return void report?.(`завдань більше ніж ${limits.questions}`)
  const questions = value.questions.map(parseQuestion)
  const bad = questions.indexOf(undefined)
  if (bad >= 0)
    return void report?.(
      `завдання ${bad + 1} зіпсовано, або текст у ньому задовгий`,
    )
  if (new Set(questions.map((one) => one?.id)).size < questions.length)
    return void report?.('два завдання мають той самий номер')
  return { ...saved, questions: questions as SetQuestion[] }
}

function parseSettings(value: unknown): Settings | undefined {
  if (!isRecord(value)) return
  const { speed, lives, endless, hints, explanations, still } = value
  if (
    (speed !== 'calm' && speed !== 'normal' && speed !== 'fast') ||
    !Number.isInteger(lives) ||
    (lives as number) < 1 ||
    (lives as number) > limits.lives ||
    (endless !== undefined && typeof endless !== 'boolean') ||
    typeof hints !== 'boolean' ||
    typeof explanations !== 'boolean' ||
    typeof still !== 'boolean'
  )
    return
  return {
    speed,
    lives: lives as number,
    ...(endless === true && { endless }),
    hints,
    explanations,
    still,
  }
}

function parseTemplateSettings(value: unknown) {
  if (!isRecord(value) || Object.keys(value).length > 20) return
  const result: Record<string, TemplateSettings> = {}
  for (const [template, settings] of Object.entries(value)) {
    if (!isId(template) || !isRecord(settings)) return
    const entries = Object.entries(settings)
    if (
      entries.length > 20 ||
      !entries.every(
        ([key, one]) =>
          isId(key) &&
          (typeof one === 'boolean' ||
            isText(one, 100) ||
            (typeof one === 'number' && Number.isFinite(one))),
      )
    )
      return
    // __proto__ не має стати прототипом.
    Object.defineProperty(result, template, {
      value: Object.fromEntries(entries),
      enumerable: true,
      writable: true,
      configurable: true,
    })
  }
  return result
}

/** /teach/games/new — сторінка нової гри: гра з таким номером не відкрилася б. */
export const isGameId = (value: unknown): value is string =>
  isId(value) && value.toLowerCase() !== 'new'

export function parseGame(
  value: unknown,
  report?: Report,
): SavedGame | undefined {
  if (!isRecord(value)) return void report?.('це не запис гри')
  const saved = parseSaved(value, report)
  if (!saved) return
  if (!isGameId(saved.id)) return void report?.('номер зайнято сторінкою сайту')
  const settings = parseSettings(value.settings)
  if (!settings) return void report?.('зіпсовано правила гри')
  const templateSettings = parseTemplateSettings(value.templateSettings)
  if (!templateSettings)
    return void report?.('зіпсовано власні правила шаблону')
  const { setId, template } = value
  if (!isId(template)) return void report?.('не вказано шаблон')
  if (!isId(setId)) return void report?.('не вказано набір завдань')
  return { ...saved, setId, template, settings, templateSettings }
}

export function parseGameWithSet(value: unknown): GameWithSet | undefined {
  if (!isRecord(value)) return
  const game = parseGame(value.game)
  const set = parseSet(value.set)
  return game && set && game.setId === set.id ? { game, set } : undefined
}
