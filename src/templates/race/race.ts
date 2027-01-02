import type { TemplateSettings } from '../../engine/game'
import type { Past } from '../template'

/**
 * Правила перегонів. Усе рахується з історії відповідей: часу, розміру екрана
 * й випадковості тут немає. Відстань — у чвертях відрізка, щоб не округлювати.
 */

export const nitroMark = 'nitro'
/** Скільки правильних поспіль заряджають нітро. */
export const streakForNitro = 3
/** Відрізок, бонус нітро й помилка. */
const right = 4
const bonus = 1
const wrong = 2

/** Частка правильних відповідей суперників, у відсотках. Перший — сильніший. */
const even = [70, 50]
/** Map, а не обʼєкт: у ньому немає чужих ключів на кшталт constructor. */
const levels = new Map<unknown, number[]>([
  ['none', []],
  ['easy', [50, 30]],
  ['even', even],
  ['strong', [90, 70]],
])

export type Rules = { rivals: number[]; nitro: boolean; place: boolean }

/** Чого бракує або що невідоме — як спочатку в конструкторі. */
export const readRules = (settings: TemplateSettings): Rules => ({
  rivals: levels.get(settings.rivals) ?? even,
  nitro: settings.nitro !== 'off',
  place: settings.place === true,
})

/** До 3 завдань нітро не встигає придатися. */
export const nitroPossible = ({ nitro }: Rules, total: number) =>
  nitro && total > streakForNitro

export type Drive = {
  distance: number
  /** Правильних поспіль до наступного заряду. */
  streak: number
  charged: boolean
  /** Остання відповідь витратила заряд. */
  boosted: boolean
}

export function drive(history: Past[], nitro: boolean): Drive {
  let distance = 0
  let streak = 0
  let charged = false
  let boosted = false
  for (const { correct, mark } of history) {
    // Позначка без заряду нічого не дає.
    boosted = nitro && charged && mark === nitroMark
    if (boosted) charged = false
    distance += correct ? right + (boosted ? bonus : 0) : wrong
    // Заряд один: доки він є, нова серія не рахується.
    if (!correct) streak = 0
    else if (nitro && !charged) streak++
    if (streak === streakForNitro) {
      charged = true
      streak = 0
    }
  }
  return { distance, streak, charged, boosted }
}

/** Де суперник після done завдань із total. Від учня не залежить. */
export function rivalAt(done: number, total: number, percent: number) {
  const all = Math.round((total * percent) / 100)
  return wrong * done + (right - wrong) * Math.floor((all * done) / total)
}

/** Місце учня. За однакової відстані попереду учень. */
export const placeOf = (distance: number, rivals: number[]) =>
  1 + rivals.filter((rival) => rival > distance).length

export type Race = {
  you: Drive
  rivals: number[]
  place: number
}

/** Стан перегонів після цих відповідей. */
export function raceAt(history: Past[], total: number, rules: Rules): Race {
  const you = drive(history, rules.nitro)
  const rivals = rules.rivals.map((percent) =>
    rivalAt(history.length, total, percent),
  )
  return { you, rivals, place: placeOf(you.distance, rivals) }
}

/** Частка траси. Нітро не веде далі за прапор. */
export const trackShare = (distance: number, total: number) =>
  Math.min(1, distance / (right * total))

export function longestStreak(history: Past[]) {
  let best = 0
  let now = 0
  for (const { correct } of history) {
    now = correct ? now + 1 : 0
    best = Math.max(best, now)
  }
  return best
}
