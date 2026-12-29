import { lastAttempt } from './score.ts'

type Work = {
  id: string
  status: string
  submission_attempts: {
    number: number
    submitted_at: string
    reviewed_at: string | null
  }[]
}

const last = (work: Work) => lastAttempt(work.submission_attempts)
const time = (iso?: string | null) => (iso ? Date.parse(iso) : 0)

/** Черга на перевірку: хто здав раніше, того перевіряємо першим. */
export const toReview = <T extends Work>(works: T[]) =>
  works
    .filter(({ status }) => status === 'submitted')
    .sort((a, b) => time(last(a)?.submitted_at) - time(last(b)?.submitted_at))

/** Повернуті або перевірені: останні зверху. */
export const handled = <T extends Work>(
  works: T[],
  status: 'returned' | 'reviewed',
) =>
  works
    .filter((work) => work.status === status)
    .sort((a, b) => time(last(b)?.reviewed_at) - time(last(a)?.reviewed_at))

/** Призначені роботи, зібрані за завданням: групове завдання — один запис. */
export function byAssignment<T extends { assignment_id: string }>(works: T[]) {
  const groups = new Map<string, T[]>()
  for (const work of works) {
    const group = groups.get(work.assignment_id)
    if (group) group.push(work)
    else groups.set(work.assignment_id, [work])
  }
  return [...groups.values()]
}
