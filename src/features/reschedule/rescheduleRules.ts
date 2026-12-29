import { toKyivFields } from '../../lib/dates.ts'

/** За скільки годин до уроку ще можна просити. Те саме перевіряє база. */
export const askHours = 12

type LessonTime = { type: string; status: string; starts_at: string }

/**
 * Чи можна просити перенести: yes, late — до уроку лишилося замало,
 * no — такі уроки так не переносять.
 */
export function canAsk(lesson: LessonTime, now = Date.now()) {
  const left = Date.parse(lesson.starts_at) - now
  if (lesson.type !== 'individual' || lesson.status !== 'planned' || left <= 0)
    return 'no'
  return left < askHours * 3_600_000 ? 'late' : 'yes'
}

/** Вільний час за київськими днями: «2027-01-04» → моменти. */
export function slotsByDay(slots: string[]) {
  const days = new Map<string, string[]>()
  for (const slot of [...slots].sort((a, b) => Date.parse(a) - Date.parse(b))) {
    const { date } = toKyivFields(slot)
    days.set(date, [...(days.get(date) ?? []), slot])
  }
  return days
}
