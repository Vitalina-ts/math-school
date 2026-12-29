import { createContext, useContext } from 'react'
import { refusalText, signedOutText } from '../../lib/errorText'
import { supabase } from '../../lib/supabase'
import { getHomeworkList, type HomeworkRow } from './homework'
import {
  workColumns,
  type WorkAttempt,
  type WorkDetails,
} from './studentHomework'
import type { WorkStatus } from './workStatus'

type Student = { person: { first_name: string; last_name: string } }
const studentColumns =
  'student:students!inner(person:profiles!students_id_fkey!inner(first_name, last_name))'

/** Робота одного учня у списках викладача. */
export type TeacherWork = {
  id: string
  assignment_id: string
  status: WorkStatus
  student: Student
  assignments: { title: string; due_at: string | null }
  submission_attempts: Pick<
    WorkAttempt,
    'number' | 'score' | 'submitted_at' | 'reviewed_at'
  >[]
}
export type ReviewDetails = WorkDetails & { student: Student }
export type TeacherHomework = { works: TeacherWork[]; tasks: HomeworkRow[] }

export const studentName = ({ student }: { student: Student }) =>
  `${student.person.first_name} ${student.person.last_name}`

/** База віддає щонайбільше стільки рядків за раз. */
const pageSize = 1000

async function getTeacherWorks() {
  if (!supabase) return null
  const works: TeacherWork[] = []
  for (;;) {
    const { data, error } = await supabase
      .from('submissions')
      .select(
        `id, assignment_id, status, ${studentColumns}, assignments!inner(title, due_at),
        submission_attempts(number, score, submitted_at, reviewed_at)`,
      )
      .order('created_at', { ascending: false })
      .order('id')
      .range(works.length, works.length + pageSize - 1)
    if (error) return null
    works.push(...(data as unknown as TeacherWork[]))
    if (data.length < pageSize) return works
  }
}

/** Роботи своїх учнів і власні завдання. null — не вдалося завантажити. */
export async function getTeacherHomework(): Promise<TeacherHomework | null> {
  const [works, tasks] = await Promise.all([
    getTeacherWorks(),
    getHomeworkList(),
  ])
  return works && tasks ? { works, tasks } : null
}

export async function getReviewWork(id: string) {
  const answer = await supabase
    ?.from('submissions')
    .select(`${workColumns}, ${studentColumns}`)
    .eq('id', id)
    .order('number', { referencedTable: 'submission_attempts' })
    .maybeSingle()
  // 22P02 — в адресі не номер роботи.
  if (answer?.error?.code === '22P02') return 'missing'
  if (!answer || answer.error) return null
  return answer.data ? (answer.data as unknown as ReviewDetails) : 'missing'
}

export type Review =
  | { result: 'reviewed'; score: number; comment: string }
  | { result: 'returned'; score: null; comment: string }

/** null — збережено. outdated — робота змінилася, її треба завантажити знову. */
export async function reviewWork(
  workId: string,
  attemptId: string,
  review: Review,
): Promise<{ message: string; outdated: boolean } | null> {
  if (!supabase)
    return {
      message: 'Сайт ще не налаштовано. Зверніться до адміністратора.',
      outdated: false,
    }
  const { error } = await supabase.rpc('review_work', {
    p_submission_id: workId,
    p_attempt_id: attemptId,
    p_result: review.result,
    p_score: review.score,
    p_comment: review.comment,
  })
  if (!error) return null
  return ['22023', '42501'].includes(error.code)
    ? { message: refusalText(error.message, signedOutText), outdated: true }
    : {
        message: 'Не вдалося зберегти. Перевірте інтернет і спробуйте ще раз.',
        outdated: false,
      }
}

type Reviews = {
  /** undefined — завантажується, null — не вдалося. */
  homework: TeacherHomework | null | undefined
  reload: () => Promise<void>
}
export const ReviewsContext = createContext<Reviews | null>(null)

export function useReviews() {
  const reviews = useContext(ReviewsContext)
  if (!reviews) throw new Error('useReviews must be used inside TeacherCabinet')
  return reviews
}
