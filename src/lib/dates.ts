export const timeZone = 'Europe/Kyiv'
const day = new Intl.DateTimeFormat('uk-UA', {
  timeZone,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})
const time = new Intl.DateTimeFormat('uk-UA', {
  timeZone,
  hour: '2-digit',
  minute: '2-digit',
})

/** Час із бази за Києвом: «сьогодні, 11:20» або «30.12.2026, 17:00». */
export function formatDateTime(iso: string, now = new Date()) {
  const date = new Date(iso)
  const isToday = day.format(date) === day.format(now)
  return `${isToday ? 'сьогодні' : day.format(date)}, ${time.format(date)}`
}

const longDay = new Intl.DateTimeFormat('uk-UA', {
  timeZone,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})
const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone,
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
})

/** День за Києвом: однаковий рядок для моментів того самого дня. */
export const kyivDay = (iso: string) => day.format(new Date(iso))

/** Хвилини від київської півночі. */
export function kyivMinutes(iso: string) {
  const [hours, minutes] = clock.format(new Date(iso)).split(':').map(Number)
  return hours * 60 + minutes
}

/** «понеділок, 4 січня 2027 р., 16:00–17:00» за Києвом. */
export function formatPeriod(startIso: string, endIso: string) {
  const start = new Date(startIso)
  const end = new Date(endIso)
  const endText =
    day.format(start) === day.format(end)
      ? time.format(end)
      : `${longDay.format(end)}, ${time.format(end)}`
  return `${longDay.format(start)}, ${time.format(start)}–${endText}`
}
