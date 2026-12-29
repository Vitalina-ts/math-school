import { formatPeriod, formatStart, toKyivFields } from '../../lib/dates.ts'
import type { Role } from '../auth/authContext'

type Person = { person: { first_name: string; last_name: string } }

export type Notification = {
  id: string
  kind:
    | 'lesson_new'
    | 'lesson_moved'
    | 'lesson_cancelled'
    | 'lesson_soon'
    | 'reschedule_asked'
    | 'reschedule_accepted'
    | 'reschedule_declined'
    | 'homework_new'
    | 'homework_due'
    | 'homework_reviewed'
    | 'homework_returned'
    | 'work_submitted'
    | 'student_new'
    | 'group_new'
    | 'lead_new'
  created_at: string
  read_at: string | null
  event_at: string | null
  event_ends_at: string | null
  lesson_count: number
  submission_id: string | null
  lead_id: string | null
  // Порожні, якщо людина вже не має доступу до цього рядка.
  submission: {
    student: Person | null
    assignments: { title: string; due_at: string | null } | null
  } | null
  student: Person | null
  group: { name: string } | null
  lead: { name: string } | null
}

const titles: Record<Notification['kind'], string> = {
  lesson_new: 'Новий урок',
  lesson_moved: 'Змінено час уроку',
  lesson_cancelled: 'Урок скасовано',
  lesson_soon: 'Скоро урок',
  reschedule_asked: 'Просять перенести урок',
  reschedule_accepted: 'Урок перенесено',
  reschedule_declined: 'Перенести урок не погодились',
  homework_new: 'Нове домашнє завдання',
  homework_due: 'Скоро термін домашнього завдання',
  homework_reviewed: 'Роботу перевірено',
  homework_returned: 'Роботу повернено на доопрацювання',
  work_submitted: 'Здано роботу',
  student_new: 'Новий учень',
  group_new: 'Вам передали групу',
  lead_new: 'Нова заявка',
}
const seriesTitles: Partial<Record<Notification['kind'], string>> = {
  lesson_new: 'Нові щотижневі уроки',
  lesson_moved: 'Змінено час щотижневих уроків',
  lesson_cancelled: 'Щотижневі уроки скасовано',
}

const fullName = (student: Person | null | undefined) =>
  student && `${student.person.first_name} ${student.person.last_name}`

/** Заголовок і рядки під ним. Оцінок і коментарів тут немає. */
export function notificationText(item: Notification) {
  const lines: (string | null | undefined)[] = []
  let title = titles[item.kind]

  if (item.event_at && item.event_ends_at) {
    const period = formatPeriod(item.event_at, item.event_ends_at)
    if (item.lesson_count > 1) {
      title = seriesTitles[item.kind] ?? title
      lines.push(`Уроків: ${item.lesson_count}. Перший: ${period}`)
    } else if (item.kind === 'reschedule_asked') {
      lines.push(`Новий час: ${period}`)
    } else if (item.kind === 'reschedule_declined') {
      lines.push(`Урок лишається: ${period}`)
    } else lines.push(period)
  }
  const { submission } = item
  if (submission) {
    if (item.kind === 'work_submitted') lines.push(fullName(submission.student))
    lines.push(submission.assignments?.title)
    const due = submission.assignments?.due_at
    if (due && (item.kind === 'homework_new' || item.kind === 'homework_due')) {
      lines.push(`Здати до: ${formatStart(due)}`)
    }
  }
  lines.push(fullName(item.student))
  if (item.group) lines.push(`Група «${item.group.name}»`)
  lines.push(item.lead?.name)
  return { title, lines: lines.filter((line): line is string => !!line) }
}

/** Куди веде кнопка сповіщення. */
export function notificationLink(item: Notification, role: Role) {
  if (item.lead_id) {
    return { to: `/admin/leads/${item.lead_id}`, label: 'Відкрити заявку' }
  }
  if (item.submission_id) {
    return {
      to: `/${role}/homework/${item.submission_id}`,
      label: role === 'teacher' ? 'Відкрити роботу' : 'Відкрити завдання',
    }
  }
  if (item.kind === 'reschedule_asked') {
    // Відповідають на головній: там усі запити.
    return { to: `/${role}`, label: 'Відкрити запит' }
  }
  const date = item.event_at && toKyivFields(item.event_at).date
  return {
    to: `/${role}/calendar${date ? `?date=${date}` : ''}`,
    label: 'Відкрити календар',
  }
}
