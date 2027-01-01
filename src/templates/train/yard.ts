import type { Speed } from '../../engine/game'

/** Розміри станції та місця на коліях. Лише числа: без React і браузера. */

export const locoSize = { width: 92, height: 72 }
/** Відстань між зчепленими вагонами. */
export const gap = 10

export type Yard = {
  width: number
  height: number
  kind: 'wide' | 'phone' | 'flat'
  rowHeight: number
  /** Висота рейок кожної колії. */
  rails: number[]
  /** Висота рейок головної колії. */
  main: number
  wagon: { x: number; width: number; height: number; wheel: number }
  /** Де колія починає повертати і де зливається з головною. */
  curve: { from: number; to: number }
  loco: { x: number; width: number; scale: number }
  /** Скільки зчеплених вагонів видно поруч із паровозом. */
  shown: number
}

export type Point = { x: number; y: number; angle: number }

/** controls — чи є внизу смужка потяга й кнопка. */
export function planYard(
  width: number,
  height: number,
  count: number,
  controls: boolean,
): Yard {
  const kind = height < 300 ? 'flat' : width < 640 ? 'phone' : 'wide'
  const wide = kind === 'wide'
  const flat = kind === 'flat'
  const inner = Math.min(width, 1240)
  const left = (width - inner) / 2

  const bottom = !controls || flat ? 0 : wide ? 88 : 108
  const free = height - bottom
  const rowHeight = Math.min(free / count, wide ? 112 : 96)
  const top = (free - rowHeight * count) / 2
  const wagonHeight = Math.min(rowHeight - (flat ? 13 : 22), wide ? 64 : 58)
  const rails = Array.from(
    { length: count },
    (_, i) => top + rowHeight * (i + 1) - (flat ? 5 : 9),
  )

  const wagonWidth = wide
    ? inner < 1000
      ? 170
      : 200
    : flat
      ? 170
      : Math.min(170, width * 0.4)
  const wagonX = left + (wide ? (inner < 1000 ? 20 : 56) : 10)
  const from = wagonX + wagonWidth + (wide ? 34 : 6)
  const scale = wide ? 1.7 : flat ? 1.1 : 1
  const locoWidth = locoSize.width * scale
  const right = left + inner - (wide ? 24 : 6)
  // На телефоні поворот займає все, що лишилося до паровоза.
  const to = wide
    ? from + (inner < 1000 ? 110 : 260)
    : flat
      ? from + 100
      : right - locoWidth - 4
  const slot = wagonWidth + gap
  const shown = wide
    ? Math.max(0, Math.min(2, Math.floor((right - to - locoWidth) / slot)))
    : 0

  return {
    width,
    height,
    kind,
    rowHeight,
    rails,
    main: rails.reduce((sum, y) => sum + y, 0) / count,
    wagon: {
      x: wagonX,
      width: wagonWidth,
      height: wagonHeight,
      wheel: wagonHeight * 0.15,
    },
    curve: { from, to },
    loco: { x: to + 4 + shown * slot, width: locoWidth, scale },
    shown,
  }
}

const parts = 24

/** Точки повороту. Крива та сама, що в railPath. */
function curvePoints(yard: Yard, row: number) {
  const { from, to } = yard.curve
  const middle = (from + to) / 2
  return Array.from({ length: parts + 1 }, (_, i) => {
    const t = i / parts
    const u = 1 - t
    return {
      x: from * u ** 3 + 3 * middle * u * t + to * t ** 3,
      y:
        yard.rails[row] * (u ** 3 + 3 * u * u * t) +
        yard.main * (3 * u * t * t + t ** 3),
    }
  })
}

export function railPath(yard: Yard, row: number) {
  const { from, to } = yard.curve
  const middle = (from + to) / 2
  const y = yard.rails[row]
  return `M0 ${y}H${from}C${middle} ${y} ${middle} ${yard.main} ${to} ${yard.main}H${yard.width}`
}

/** Колія як лінія: відстань уздовж неї ↔ точка на екрані. */
export function trackOf(yard: Yard, row: number) {
  const { from, to } = yard.curve
  const points = curvePoints(yard, row)
  const lengths = [0]
  for (let i = 1; i < points.length; i++)
    lengths.push(
      lengths[i - 1] +
        Math.hypot(
          points[i].x - points[i - 1].x,
          points[i].y - points[i - 1].y,
        ),
    )
  const curve = lengths[parts]

  return {
    /** Відстань для місця на головній колії. */
    onMain: (x: number) => x - to + from + curve,
    at(distance: number): Point {
      if (distance <= from) return { x: distance, y: yard.rails[row], angle: 0 }
      const past = distance - from
      if (past >= curve) return { x: to + past - curve, y: yard.main, angle: 0 }
      const i = lengths.findIndex((length) => length > past)
      const share = (past - lengths[i - 1]) / (lengths[i] - lengths[i - 1])
      const [a, b] = [points[i - 1], points[i]]
      const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
      return {
        x: a.x + (b.x - a.x) * share,
        y: a.y + (b.y - a.y) * share,
        // Крутий поворот на телефоні: вагон лише нахиляється.
        angle: Math.max(-18, Math.min(18, angle)),
      }
    },
  }
}

/** Скільки мілісекунд триває кожна частина зчеплення. */
export const timing: Record<
  Speed,
  { back: number; clank: number; forward: number }
> = {
  calm: { back: 800, clank: 300, forward: 700 },
  normal: { back: 600, clank: 300, forward: 500 },
  fast: { back: 400, clank: 300, forward: 300 },
}

export const motionMs = (speed: Speed) => {
  const { back, clank, forward } = timing[speed]
  return back + clank + forward
}

/** Розклад: за скільки секунд вагон встигає «вчасно». */
export const scheduleSeconds: Record<Speed, number> = {
  calm: 40,
  normal: 25,
  fast: 15,
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2)
const share = (value: number, length: number) =>
  Math.max(0, Math.min(1, value / length))

export type Car = Point & { opacity: number }

/**
 * Де все стоїть на мить ms від «Зчепити».
 * coupled — скільки вагонів було зчеплено до цього.
 */
export function placeTrain(
  yard: Yard,
  row: number,
  coupled: number,
  ms: number,
  speed: Speed,
  correct: boolean,
) {
  const { back, clank, forward } = timing[speed]
  const track = trackOf(yard, row)
  const { wagon, loco, shown } = yard
  const slot = wagon.width + gap
  const cars = Math.min(coupled, shown)
  const tail = track.onMain(loco.x) - cars * slot

  const reach = tail - gap - (wagon.x + wagon.width)
  const away = ease(share(ms, back))
  const home = ease(share(ms - back - clank, forward))
  const behind = reach * away * (1 - home)
  // Видно не більше shown вагонів: найстаріший ховається за паровоз.
  // Якщо місця немає зовсім, паровоз вивозить вагон за край поля.
  const push = correct && cars === shown ? slot * home : 0

  const car = (distance: number, opacity = 1): Car => ({
    ...track.at(distance),
    opacity,
  })
  const shake =
    !correct && ms > back && ms < back + clank ? Math.sin(ms / 12) * 3 : 0
  return {
    loco: car(
      track.onMain(loco.x + loco.width / 2) - behind + (shown === 0 ? push : 0),
    ),
    /** Від паровоза до хвоста. */
    cars: Array.from({ length: cars }, (_, i) =>
      car(
        track.onMain(loco.x) - (i + 1) * slot + wagon.width / 2 - behind + push,
        push > 0 && i === 0 ? 1 - home : 1,
      ),
    ),
    /** Вагон, до якого їде потяг. */
    picked: car(
      wagon.x + wagon.width / 2 + shake + (correct ? reach * home + push : 0),
    ),
    moving: ms > 0 && ms < back + clank + forward,
    hooked: correct && ms >= back,
  }
}
