import { kyivDay, kyivMinutes } from '../../lib/dates.ts'

const clock = (hour: number) => `${String(hour).padStart(2, '0')}:00:00`

/**
 * Години, які показує «Тиждень»: з 8 до 21, а якщо є раніший чи пізніший
 * урок — ширше, щоб жоден не сховався.
 */
export function visibleHours(
  lessons: { starts_at: string; ends_at: string }[],
) {
  let min = 8
  let max = 21
  for (const { starts_at, ends_at } of lessons) {
    min = Math.min(min, Math.floor(kyivMinutes(starts_at) / 60))
    const lastMoment = new Date(Date.parse(ends_at) - 1).toISOString()
    if (kyivDay(starts_at) === kyivDay(lastMoment)) {
      max = Math.max(max, Math.floor(kyivMinutes(lastMoment) / 60) + 1)
    } else {
      // Урок через північ видно у двох днях.
      min = 0
      max = 24
    }
  }
  return { min: clock(min), max: clock(max) }
}
