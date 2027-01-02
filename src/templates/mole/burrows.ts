import type { Speed, TemplateSettings } from '../../engine/game'

/**
 * Хто з кротів стоїть і що вже показано. Усе рахується з порядку появи й
 * номера виходу turn: часу, розміру екрана й правильної відповіді тут немає.
 */

/** Завжди видно, по дві, по одній. */
export type Signs = 'all' | 'two' | 'one'

/** Чого бракує або що невідоме — таблички завжди видно. */
export const readSigns = ({ signs }: TemplateSettings): Signs =>
  signs === 'two' || signs === 'one' ? signs : 'all'

/** Скільки кротів виходить разом. undefined — таблички лишаються. */
export function crowdOf(signs: Signs, count: number) {
  if (signs === 'all') return undefined
  // За двох відповідей «по дві» показало б усе одразу.
  return signs === 'two' && count > 2 ? 2 : 1
}

/** Порядок появи. Один на завдання: нора відповіді не змінюється. */
export function shuffled(count: number, random: () => number) {
  const order = Array.from({ length: count }, (_, i) => i)
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order
}

/** up — хто стоїть, shown — чию табличку вже показали, отже, можна обрати. */
export function turnAt(
  order: number[],
  crowd: number | undefined,
  turn: number,
) {
  const count = order.length
  if (crowd === undefined)
    return {
      // Цей і попередній: один виходить, другий тим часом іще стоїть.
      up: [...new Set(turn ? [turn - 1, turn] : [0])].map(
        (one) => order[one % count],
      ),
      shown: order.slice(0, turn + 1),
    }
  const group = turn % Math.ceil(count / crowd)
  return {
    up: order.slice(group * crowd, (group + 1) * crowd),
    shown: order.slice(0, (turn + 1) * crowd),
  }
}

/** Наскільки визирає кріт hole, від 0 до 1. part — частка руху цього виходу. */
export function heightAt(
  order: number[],
  crowd: number | undefined,
  turn: number,
  part: number,
  hole: number,
) {
  const now = turnAt(order, crowd, turn).up.includes(hole)
  const was = turn > 0 && turnAt(order, crowd, turn - 1).up.includes(hole)
  if (now === was) return now ? 1 : 0
  if (crowd === undefined || turn === 0) return now ? part : 1 - part
  // Спершу ховаються старі, тоді виходять нові.
  return now ? Math.max(0, part * 2 - 1) : Math.max(0, 1 - part * 2)
}

/** Нові таблички вже поставлено: одразу або після того, як сховалися старі. */
export const signsOut = (
  crowd: number | undefined,
  turn: number,
  part: number,
) => crowd === undefined || turn === 0 || part >= 0.5

const rise: Record<Speed, number> = { calm: 500, normal: 400, fast: 300 }
/** Від появи одного до появи наступного, доки вийшли не всі. */
const step: Record<Speed, number> = { calm: 900, normal: 700, fast: 500 }
const read: Record<Speed, number> = { calm: 6000, normal: 4500, fast: 3000 }
const idle = 1500
/** +1 с за кожні 20 знаків. */
const perLetter = 50

/**
 * Скільки триває рух цього виходу й скільки потім кроти стоять, мс.
 * longest — найдовша відповідь завдання: свою довжину кріт не видає.
 */
export function lengths(
  crowd: number | undefined,
  turn: number,
  count: number,
  speed: Speed,
  longest: number,
) {
  if (crowd !== undefined)
    return {
      move: rise[speed] * (turn ? 2 : 1),
      stand: read[speed] + perLetter * longest,
    }
  const move = rise[speed]
  return { move, stand: turn < count - 1 ? step[speed] - move : idle }
}

/** Рух після відповіді. Сама відповідь уже зарахована. */
const caughtMs: Record<Speed, number> = { calm: 1200, normal: 1000, fast: 800 }
export const resultMs = (speed: Speed, correct: boolean) =>
  correct ? caughtMs[speed] : 1200
