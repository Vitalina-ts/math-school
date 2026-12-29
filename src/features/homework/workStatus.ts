export const workStatuses = {
  assigned: { label: 'Призначено', tone: 'yel' },
  returned: { label: 'Повернуто', tone: 'pink' },
  submitted: { label: 'Надіслано', tone: 'lav' },
  reviewed: { label: 'Перевірено', tone: 'mint' },
} as const

export type WorkStatus = keyof typeof workStatuses
type Work = { status: WorkStatus; assignments: { due_at: string | null } }

/** Чи може учень здати роботу зараз. Остаточно вирішує база. */
export const canSubmit = (status: WorkStatus) =>
  status === 'assigned' || status === 'returned'

export const isOverdue = (work: Work, now = Date.now()) =>
  canSubmit(work.status) &&
  work.assignments.due_at !== null &&
  Date.parse(work.assignments.due_at) < now

const dueTime = (work: Work) =>
  work.assignments.due_at ? Date.parse(work.assignments.due_at) : Infinity

/** Що треба зробити: повернуті зверху, далі за терміном, без терміну — в кінці. */
export function worksToDo<T extends Work>(works: T[]) {
  return works
    .filter(({ status }) => canSubmit(status))
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'returned' ? -1 : 1
      const [left, right] = [dueTime(a), dueTime(b)]
      return left === right ? 0 : left - right
    })
}

/** Надіслані або перевірені: спершу з найпізнішим терміном. */
export function worksWith<T extends Work>(works: T[], status: WorkStatus) {
  return works
    .filter((work) => work.status === status)
    .sort((a, b) => {
      const [left, right] = [dueTime(a), dueTime(b)]
      return left === right ? 0 : right - left
    })
}
