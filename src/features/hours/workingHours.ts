import { addDays, fromKyivFields, toKyivFields } from '../../lib/dates.ts'

/** Проміжок звичайного тижня. Час — київський: «10:00», кінець дня — «24:00». */
export type WorkingHour = {
  /** 1 — понеділок, 7 — неділя. */
  weekday: number
  starts_at: string
  ends_at: string
}
/** Відпустка або вихідні: «2027-01-04», обидва дні включно. */
export type TimeOff = { id: string; starts_on: string; ends_on: string }

export type Schedule = {
  /** Порожньо — години ще не задано, тож і неробочих немає. */
  hours: WorkingHour[]
  timeOff: TimeOff[]
}

export type OffReason = 'time_off' | 'hours'
/** Урок поза робочими годинами. at — початок. */
export type OffLesson = { at: string; reason: OffReason }

const dayEnd = 24 * 60
const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}
const toTime = (minutes: number) =>
  [Math.floor(minutes / 60), minutes % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':')

/** День тижня для «2027-01-04»: 1 — понеділок. */
const weekdayOf = (date: string) =>
  new Date(`${date}T00:00:00Z`).getUTCDay() || 7

type Span = { from: number; to: number }

/** Неробочі проміжки одного дня, у хвилинах від півночі. */
function offSpans(schedule: Schedule, date: string): Span[] {
  if (isTimeOff(schedule, date)) return [{ from: 0, to: dayEnd }]
  if (schedule.hours.length === 0) return []
  const weekday = weekdayOf(date)
  const work = schedule.hours
    .filter((hour) => hour.weekday === weekday)
    .map((hour) => ({
      from: toMinutes(hour.starts_at),
      to: toMinutes(hour.ends_at),
    }))
    .sort((a, b) => a.from - b.from)
  const off: Span[] = []
  let free = 0
  for (const { from, to } of work) {
    if (from > free) off.push({ from: free, to: from })
    free = to
  }
  if (free < dayEnd) off.push({ from: free, to: dayEnd })
  return off
}

const isTimeOff = ({ timeOff }: Schedule, date: string) =>
  timeOff.some(({ starts_on, ends_on }) => starts_on <= date && date <= ends_on)

/** Чому урок не вкладається в робочі години. null — вкладається. */
export function offReason(
  schedule: Schedule,
  start: string,
  end: string,
): OffReason | null {
  const from = toKyivFields(start)
  const to = toKyivFields(end)
  let reason: OffReason | null = null
  for (let date = from.date; date <= to.date; date = addDays(date, 1)) {
    const lesson = {
      from: date === from.date ? toMinutes(from.time) : 0,
      to: date === to.date ? toMinutes(to.time) : dayEnd,
    }
    const overlaps = offSpans(schedule, date).some(
      (off) => off.from < lesson.to && lesson.from < off.to,
    )
    if (!overlaps) continue
    if (isTimeOff(schedule, date)) return 'time_off'
    reason = 'hours'
  }
  return reason
}

/** Лише ті уроки, що не вкладаються в робочі години. */
export const offLessons = (
  schedule: Schedule,
  lessons: { starts_at: string; ends_at: string }[],
): OffLesson[] =>
  lessons.flatMap(({ starts_at, ends_at }) => {
    const reason = offReason(schedule, starts_at, ends_at)
    return reason ? [{ at: starts_at, reason }] : []
  })

/**
 * Неробочий час у періоді для фону календаря. Дні — «2027-01-04», останній не
 * входить. wholeDays — лише повністю неробочі дні: для вигляду «Місяць».
 */
export function offPeriods(
  schedule: Schedule,
  firstDay: string,
  lastDay: string,
  wholeDays: boolean,
) {
  const periods: { start: string; end: string }[] = []
  for (let date = firstDay; date < lastDay; date = addDays(date, 1)) {
    const next = addDays(date, 1)
    for (const { from, to } of offSpans(schedule, date)) {
      const whole = from === 0 && to === dayEnd
      if (wholeDays) {
        if (whole) periods.push({ start: date, end: next })
        continue
      }
      // Години, якої немає через переведення годинника, просто не малюємо.
      const start = fromKyivFields(date, toTime(from))
      const end =
        to === dayEnd
          ? fromKyivFields(next, '00:00')
          : fromKyivFields(date, toTime(to))
      if (start && end) {
        periods.push({ start: start.toISOString(), end: end.toISOString() })
      }
    }
  }
  return periods
}

/**
 * Куди перейдуть уроки серії, коли змінюють «Цей і наступні»: стільки ж днів
 * уперед чи назад і той самий новий час. Так само рахує update_lesson_series.
 */
export function movedLessons(
  lessons: { starts_at: string; ends_at: string }[],
  before: { starts_at: string; ends_at: string },
  after: { starts_at: string; ends_at: string },
) {
  const old = toKyivFields(before.starts_at)
  const next = toKyivFields(after.starts_at)
  const days =
    (Date.parse(`${next.date}T00:00:00Z`) -
      Date.parse(`${old.date}T00:00:00Z`)) /
    86_400_000
  const length = (item: typeof before) =>
    Date.parse(item.ends_at) - Date.parse(item.starts_at)
  const sameLength = length(before) === length(after)
  return lessons.flatMap((lesson) => {
    const own = toKyivFields(lesson.starts_at)
    const start = fromKyivFields(
      addDays(own.date, days),
      next.time === old.time ? own.time : next.time,
    )
    if (!start) return []
    const duration = length(sameLength ? lesson : after)
    return [
      {
        starts_at: start.toISOString(),
        ends_at: new Date(start.getTime() + duration).toISOString(),
      },
    ]
  })
}

// ───────────── Форма ─────────────

export type Interval = { from: string; to: string }
/** Сім днів від понеділка. Порожній день — вихідний. */
export type WeekDraft = Interval[][]

export function toWeekDraft(hours: WorkingHour[]): WeekDraft {
  const short = (time: string) => time.slice(0, 5)
  return Array.from({ length: 7 }, (_, index) =>
    hours
      .filter(({ weekday }) => weekday === index + 1)
      .map(({ starts_at, ends_at }) => ({
        from: short(starts_at),
        // Поле часу не знає «24:00»: кінець дня показуємо як 00:00.
        to: short(ends_at) === '24:00' ? '00:00' : short(ends_at),
      }))
      .sort((a, b) => a.from.localeCompare(b.from)),
  )
}

const endMinutes = (to: string) => (to === '00:00' ? dayEnd : toMinutes(to))

/** Помилка проміжку або нічого. Впритул один до одного ставити можна. */
export function intervalError(day: Interval[], index: number) {
  const { from, to } = day[index]
  if (!from || !to) return 'Вкажіть початок і кінець'
  if (toMinutes(from) >= endMinutes(to)) return 'Кінець має бути після початку'
  const overlaps = day.some(
    (other, position) =>
      position !== index &&
      other.from &&
      other.to &&
      toMinutes(other.from) < endMinutes(to) &&
      toMinutes(from) < endMinutes(other.to),
  )
  return overlaps ? 'Проміжки накладаються' : undefined
}

export const fromWeekDraft = (week: WeekDraft): WorkingHour[] =>
  week.flatMap((day, index) =>
    day.map(({ from, to }) => ({
      weekday: index + 1,
      starts_at: from,
      ends_at: to === '00:00' ? '24:00' : to,
    })),
  )
