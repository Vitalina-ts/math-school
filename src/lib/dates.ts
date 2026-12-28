const timeZone = 'Europe/Kyiv'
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
