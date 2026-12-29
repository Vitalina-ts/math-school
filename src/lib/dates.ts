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

const wall = new Intl.DateTimeFormat('sv-SE', {
  timeZone,
  dateStyle: 'short',
  timeStyle: 'short',
})

/** Дата й час за Києвом у вигляді, який розуміють поля вводу. */
export function toKyivFields(moment: string | Date) {
  const [date, time] = wall.format(new Date(moment)).split(' ')
  return { date, time }
}

/**
 * Київські дата й час («2027-01-04», «16:00») → момент у UTC. Пояс компʼютера
 * не важливий. null — такого часу немає: його пропустило переведення
 * годинника. Восени з двох однакових годин беремо першу.
 */
export function fromKyivFields(date: string, time: string) {
  const asUtc = Date.parse(`${date}T${time}:00Z`)
  if (Number.isNaN(asUtc)) return null
  const hour = 3_600_000
  // Різниця з UTC за добу до й після: у день переведення вони різні.
  const offsets = [-24 * hour, 24 * hour].map((shift) => {
    const near = new Date(asUtc + shift)
    const fields = toKyivFields(near)
    return Date.parse(`${fields.date}T${fields.time}:00Z`) - near.getTime()
  })
  for (const offset of offsets.sort((a, b) => b - a)) {
    const moment = new Date(asUtc - offset)
    const fields = toKyivFields(moment)
    if (fields.date === date && fields.time === time) return moment
  }
  return null
}

/**
 * Той самий київський час через кілька тижнів. Додаємо дні календаря, а не
 * 7 × 24 години: інакше після переведення годинника урок зсунувся б.
 */
export function addKyivWeeks(iso: string, weeks: number) {
  const { date, time } = toKyivFields(iso)
  const next = new Date(`${date}T00:00:00Z`)
  next.setUTCDate(next.getUTCDate() + 7 * weeks)
  return fromKyivFields(next.toISOString().slice(0, 10), time)
}

/** «понеділок, 4 січня 2027 р., 16:00» за Києвом. */
export function formatStart(moment: string | Date) {
  const date = new Date(moment)
  return `${longDay.format(date)}, ${time.format(date)}`
}

/** «2027-01-31» і 1 → «2027-02-01». */
export function addDays(date: string, days: number) {
  const next = new Date(`${date}T00:00:00Z`)
  next.setUTCDate(next.getUTCDate() + days)
  return next.toISOString().slice(0, 10)
}

const plainDay = new Intl.DateTimeFormat('uk-UA', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

/** «понеділок, 4 січня 2027 р.» для «2027-01-04». */
export const formatDay = (date: string) =>
  plainDay.format(new Date(`${date}T00:00:00Z`))

/** Те саме для «2027-03-28T03:30»: такого моменту може й не бути. */
export function formatKyivFields(local: string) {
  const [date, time] = local.split('T')
  return `${plainDay.format(new Date(`${date}T00:00:00Z`))}, ${time}`
}

/** «сьогодні», «завтра» або «понеділок, 4 січня 2027 р.» за Києвом. */
export function dayName(iso: string, now = new Date()) {
  const { date } = toKyivFields(iso)
  const today = toKyivFields(now).date
  if (date === today) return 'сьогодні'
  // Наступний день календаря, а не +24 години: доба буває 23 і 25 годин.
  const next = new Date(`${today}T00:00:00Z`)
  next.setUTCDate(next.getUTCDate() + 1)
  if (date === next.toISOString().slice(0, 10)) return 'завтра'
  return longDay.format(new Date(iso))
}

/** «16:00–17:00» за Києвом. */
export const formatTimes = (startIso: string, endIso: string) =>
  `${time.format(new Date(startIso))}–${time.format(new Date(endIso))}`
