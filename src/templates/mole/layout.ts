/** Де стоять нори й таблички. Без React, щоб перевіряти числами. */

const gap = 8
/** Рамка таблички й поля всередині неї: що лишається під текст. */
const inset = { x: 17, y: 13 }

const clamp = (least: number, value: number, most: number) =>
  Math.round(Math.max(least, Math.min(value, most)))

export type Layout = {
  /** Телефон боком: нори в ряд, урожаю немає. */
  low: boolean
  /** Смуга внизу: урожай і «Наступні». */
  bar: number
  /** Середина кожної нори й нижній край її таблички. */
  holes: { x: number; bottom: number }[]
  sign: { width: number; height: number }
  /** Скільки крота видно над табличкою. */
  head: number
  text: { width: number; height: number }
}

/** turns — таблички ховаються, тож потрібна кнопка «Наступні». */
export function planField(
  width: number,
  height: number,
  count: number,
  turns: boolean,
): Layout {
  const low = height < 300 && width > height
  const bar = low && !turns ? 0 : 48
  const columns = low ? count : 2
  const rows = Math.ceil(count / columns)
  const inner = Math.min(width, 1040)
  // Місце однакове за будь-якої кількості відповідей.
  const cell = {
    width: Math.floor(low ? width / 4 : inner / 2),
    height: Math.floor((height - bar) / (low ? 1 : 2)),
  }
  const sign = {
    width: Math.min(cell.width - gap, 300),
    height: low
      ? clamp(80, cell.height * 0.4, 110)
      : clamp(60, cell.height * 0.38, 96),
  }
  return {
    low,
    bar,
    holes: Array.from({ length: count }, (_, i) => {
      const row = Math.floor(i / columns)
      const inRow = Math.min(columns, count - row * columns)
      return {
        x: width / 2 + ((i % columns) - (inRow - 1) / 2) * cell.width,
        // Дві нори стоять посередині поля.
        bottom:
          (row + 1) * cell.height +
          (rows === 1 && !low ? cell.height / 2 : 0) -
          gap,
      }
    }),
    sign,
    head: Math.min(cell.height - sign.height - gap * 2, low ? 90 : 120),
    text: { width: sign.width - inset.x, height: sign.height - inset.y },
  }
}

/** Крота намальовано заввишки 80 і завширшки 70. */
export const moleScale = ({ head, sign }: Layout) =>
  Math.min((head - 2) / 72, sign.width / 100, 1.5)

/** Сцена фіналу: кошик посередині, кроти обабіч. */
export function planHarvest(width: number, height: number) {
  const wide = width >= 560
  return {
    spots: (wide ? [0.14, 0.3, 0.7, 0.86] : [0.18, 0.82]).map(
      (part) => part * width,
    ),
    ground: height * 0.7,
    basket: { x: width / 2, y: height * 0.78 },
    scale: Math.min(width / (wide ? 775 : 456), height / 200, 1.7),
  }
}
