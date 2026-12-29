import {
  homeworkFilePath,
  removeHomeworkFiles,
  uploadHomeworkFile,
} from '../../lib/homeworkFiles'
import { supabase } from '../../lib/supabase'

export type HomeworkFile = { path: string; file_name: string }
export type HomeworkTarget = {
  id: string
  kind: 'student' | 'group'
  label: string
}
export type HomeworkRow = {
  id: string
  title: string
  recipient: string | null
  due_at: string | null
  editable: boolean
}
export type HomeworkDetails = {
  title: string
  description: string | null
  due_at: string | null
  link_url: string | null
  assignment_files: HomeworkFile[]
}

export async function getHomeworkList() {
  const answer = await supabase?.rpc('teacher_homework')
  return answer && !answer.error ? (answer.data as HomeworkRow[]) : null
}

export async function getHomeworkForm(id?: string) {
  if (!supabase) throw new Error('База даних недоступна.')
  if (!id) {
    const { data, error } = await supabase.rpc('homework_targets')
    if (error) throw new Error('Не вдалося завантажити учнів і групи.')
    return { targets: data as HomeworkTarget[], task: null }
  }

  const [rows, { data, error }] = await Promise.all([
    getHomeworkList(),
    supabase
      .from('assignments')
      .select(
        'title, description, due_at, link_url, assignment_files(path, file_name)',
      )
      .eq('id', id)
      .maybeSingle(),
  ])
  if (error || !rows) throw new Error('Не вдалося завантажити завдання.')
  if (!data || !rows.some((row) => row.id === id && row.editable)) {
    throw new Error('Це завдання недоступне для редагування.')
  }
  return { targets: [], task: data as HomeworkDetails }
}

type SaveHomework = Omit<HomeworkDetails, 'assignment_files'> & {
  id: string
  create: boolean
  target?: HomeworkTarget
  uploads: File[]
  remove: string[]
}

export async function saveHomework(task: SaveHomework) {
  if (!supabase) throw new Error('База даних недоступна.')
  if (task.create) {
    const answer = await supabase.rpc('reserve_homework', { p_id: task.id })
    if (answer.error)
      throw new Error('Не вдалося підготувати збереження. Спробуйте ще раз.')
    // Попередня спроба могла завершитися, навіть якщо відповідь загубилася.
    if (answer.data === false) return true
  }

  const files: HomeworkFile[] = []
  try {
    for (const file of task.uploads) {
      const path = homeworkFilePath('assignments', task.id)
      files.push({ path, file_name: file.name })
      await uploadHomeworkFile(path, file)
    }
  } catch (error) {
    await removeHomeworkFiles(files.map(({ path }) => path))
    throw error
  }

  const { error, status } = await supabase.rpc('save_homework', {
    p_id: task.id,
    p_create: task.create,
    p_student_id: task.target?.kind === 'student' ? task.target.id : null,
    p_group_id: task.target?.kind === 'group' ? task.target.id : null,
    p_title: task.title,
    p_description: task.description,
    p_due_at: task.due_at,
    p_link_url: task.link_url,
    p_files: files,
    p_remove: task.remove,
  })
  if (error) {
    // Після обриву звʼязку транзакція ще може тривати. Тоді очищення
    // відбудеться через список покинутих файлів, коли результат уже відомий.
    if (status >= 400 && status < 500) {
      await removeHomeworkFiles(files.map(({ path }) => path))
    }
    const expected = ['22023', '42501'].includes(error.code)
    throw new Error(
      expected
        ? error.message
        : 'Не вдалося підтвердити збереження. Спробуйте ще раз.',
    )
  }
  return removeHomeworkFiles(task.remove)
}

export async function deleteHomework(id: string) {
  if (!supabase) throw new Error('База даних недоступна.')
  const { data, error } = await supabase.rpc('delete_homework', { p_id: id })
  if (error)
    throw new Error('Не вдалося видалити завдання. Можливо, його вже здали.')
  return removeHomeworkFiles(data as string[])
}

export async function cleanAbandonedHomeworkUploads() {
  const answer = await supabase?.rpc('abandoned_homework_uploads')
  if (answer && !answer.error)
    await removeHomeworkFiles(answer.data as string[])
}
