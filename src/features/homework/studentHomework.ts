import { supabase } from '../../lib/supabase'
import type { HomeworkDetails, HomeworkFile } from './homework'
import type { WorkStatus } from './workStatus'

export type WorkRow = {
  id: string
  status: WorkStatus
  assignments: { title: string; due_at: string | null }
}
export type WorkAttempt = {
  number: number
  student_comment: string | null
  submitted_at: string
  result: 'returned' | 'reviewed' | null
  teacher_comment: string | null
  submission_files: (HomeworkFile & { position: number })[]
}
export type WorkDetails = {
  id: string
  status: WorkStatus
  assignments: HomeworkDetails
  submission_attempts: WorkAttempt[]
}

/** Роботи учня. null — не вдалося завантажити. Чужих рядків база не віддає. */
export async function getMyWorks() {
  const answer = await supabase
    ?.from('submissions')
    .select('id, status, assignments!inner(title, due_at)')
  return answer && !answer.error ? (answer.data as unknown as WorkRow[]) : null
}

export async function getMyWork(id: string) {
  const answer = await supabase
    ?.from('submissions')
    .select(
      `id, status,
      assignments!inner(title, description, due_at, link_url, assignment_files(path, file_name)),
      submission_attempts(number, student_comment, submitted_at, result, teacher_comment,
        submission_files(path, file_name, position))`,
    )
    .eq('id', id)
    .order('number', { referencedTable: 'submission_attempts' })
    .maybeSingle()
  // 22P02 — в адресі не номер роботи.
  if (answer?.error?.code === '22P02') return 'missing'
  if (!answer || answer.error) return null
  return answer.data ? (answer.data as unknown as WorkDetails) : 'missing'
}

export type SubmitAnswer =
  | { state: 'sent' }
  /** Відповіді немає: робота могла надіслатися, повторити треба той самий запит. */
  | { state: 'unknown' }
  /** Завантажені файли вже прибрано: їх треба завантажити знову. */
  | { state: 'filesGone' }
  | { state: 'refused'; message: string }

export async function submitWork(
  id: string,
  attemptId: string,
  comment: string,
  files: HomeworkFile[],
): Promise<SubmitAnswer> {
  if (!supabase) return { state: 'refused', message: 'База даних недоступна.' }
  const { error, status } = await supabase.rpc('submit_work', {
    p_submission_id: id,
    p_attempt_id: attemptId,
    p_comment: comment,
    p_files: files,
  })
  if (!error) return { state: 'sent' }
  if (error.code === 'P0002') return { state: 'filesGone' }
  if (['22023', '42501'].includes(error.code))
    return { state: 'refused', message: error.message }
  if (status >= 400 && status < 500)
    return {
      state: 'refused',
      message: 'Не вдалося надіслати роботу. Спробуй ще раз.',
    }
  return { state: 'unknown' }
}
