import type { Speed } from '../../engine/game'

/** Де траса, кнопки й нітро. Без React, щоб перевіряти числами. */

export type Box = { x: number; y: number; width: number; height: number }
export type Layout = {
  /** side — кнопки праворуч від траси, grid — 2 × 2 унизу, row — ряд. */
  kind: 'side' | 'grid' | 'row'
  scene: Box
  /** Місце у перегонах і швидкість. */
  status: Box
  /** Чи є в status місце для спідометра. */
  gauge: boolean
  nitro: Box
  buttons: Box[]
}

const gap = 8
/** Рамка кнопки й поля всередині неї: що лишається під текст. */
export const inset = { x: 17, y: 13 }

const clamp = (least: number, value: number, most: number) =>
  Math.round(Math.max(least, Math.min(value, most)))

/** Два стовпці. Третя кнопка з трьох — на всю ширину. */
function pairs(area: Box, count: number): Box[] {
  const rows = Math.ceil(count / 2)
  const half = Math.floor((area.width - gap) / 2)
  const height = Math.floor((area.height - gap * (rows - 1)) / rows)
  return Array.from({ length: count }, (_, i) => ({
    x: area.x + (i % 2) * (half + gap),
    y: area.y + Math.floor(i / 2) * (height + gap),
    width: i === count - 1 && i % 2 === 0 ? area.width : half,
    height,
  }))
}

export function planRace(width: number, height: number, count: number): Layout {
  if (height < 300 && width > height) {
    const panel = Math.round(width * 0.52)
    const left = width - panel
    const row = 56
    return {
      kind: 'side',
      scene: { x: 0, y: 0, width: left, height: height - row },
      status: { x: 0, y: height - row, width: left - 162, height: row },
      gauge: false,
      nitro: { x: left - 162, y: height - row + 5, width: 156, height: 46 },
      buttons: pairs(
        {
          x: left + gap,
          y: gap,
          width: panel - gap * 2,
          height: height - gap * 2,
        },
        count,
      ),
    }
  }
  if (width >= 960) {
    const button = clamp(76, height * 0.17, 112)
    const panel = button + 40
    const top = height - panel
    const whole = Math.min(width, 1240) - 32
    const left = Math.round((width - whole) / 2)
    // Вужче спідометр забрав би місце у відповідей: тоді підпис під нітро.
    const gauge = width >= 1100 ? 140 : 0
    const side = 180
    const nitro = { x: left + whole - side, y: top + 20 }
    const space = whole - gauge - side - gap * 2
    const size = Math.floor((space - gap * 2 * (count - 1)) / count)
    return {
      kind: 'row',
      scene: { x: 0, y: 0, width, height: top },
      status: gauge
        ? { x: left, y: top, width: gauge, height: panel }
        : { x: nitro.x, y: nitro.y + 66, width: side, height: panel - 86 },
      gauge: gauge > 0,
      nitro: { ...nitro, width: side, height: 48 },
      buttons: Array.from({ length: count }, (_, i) => ({
        x: left + gauge + i * (size + gap * 2),
        y: top + 20,
        width: size,
        height: button,
      })),
    }
  }
  const button = clamp(60, height * 0.16, 84)
  const row = 46
  const panel = button * 2 + gap * 3 + row + gap - 2
  const top = height - panel
  return {
    kind: 'grid',
    scene: { x: 0, y: 0, width, height: top },
    status: { x: gap, y: top + gap - 2, width: width - 166 - gap, height: row },
    // Вужче поруч зі спідометром підпис не вміщається.
    gauge: width >= 350,
    nitro: {
      x: width - gap - 156,
      y: top + gap - 2,
      width: 156,
      height: row,
    },
    buttons: pairs(
      {
        x: gap,
        y: top + gap - 2 + row + gap,
        width: width - gap * 2,
        height: button * 2 + gap,
      },
      count,
    ),
  }
}

/** Смуги й місто всередині сцени. */
export function planScene({
  width,
  height,
}: {
  width: number
  height: number
}) {
  const strip = 26
  const road = Math.round(Math.min(height - strip, Math.max(78, height * 0.6)))
  const lane = road / 3
  return {
    strip,
    /** Верхній край дороги. Вище — небо й місто. */
    road: height - road,
    lane,
    city: height - road - strip >= 20,
    scale: Math.min(1.25, (lane * 1.08) / carSize.height, width / 480),
  }
}
export const carSize = { width: 144, height: 72 }

/** Наскільки видно відрив. Далеких машин не губимо, порядок не змінюється. */
export const shownLead = (difference: number) =>
  Math.sign(difference) * (1 - Math.exp(-Math.abs(difference) / 7)) * 0.42

/** Ривок після правильної відповіді. Швидкість — лише темп, не відстань. */
const burstMs: Record<Speed, number> = { calm: 1800, normal: 1400, fast: 1000 }
export const motionMs = (speed: Speed, correct: boolean) =>
  correct ? burstMs[speed] : 1200
/** Стільки нове завдання не приймає натискань: подвійний дотик не спрацює. */
export const guardMs = 400
