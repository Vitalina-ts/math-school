import {
  homeworkFilePath,
  removeHomeworkFiles,
  uploadHomeworkFile,
} from '../../lib/homeworkFiles'
import { refusalText, signedOutText } from '../../lib/errorText'
import { supabase } from '../../lib/supabase'

export type HomeworkMaterial = { id: string; title: string; file_name: string }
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
  assignment_materials: { materials: HomeworkMaterial }[]
}

export async function getHomeworkList() {
  const answer = await supabase?.rpc('teacher_homework')
  return answer && !answer.error ? (answer.data as HomeworkRow[]) : null
}

/** null — завдання немає або його вже не можна змінити. */
export async function getHomeworkForm(id?: string) {
  if (!supabase)
    throw new Error('Сайт ще не налаштовано. Зверніться до адміністратора.')
  if (!id) {
    const { data, error } = await supabase.rpc('homework_targets')
    if (error)
      throw new Error(
        'Не вдалося завантажити учнів і групи. Перевірте інтернет.',
      )
    return { targets: data as HomeworkTarget[], task: null }
  }

  const [rows, { data, error }] = await Promise.all([
    getHomeworkList(),
    supabase
      .from('assignments')
      .select(
        'title, description, due_at, link_url, assignment_files(path, file_name), assignment_materials(materials(id, title, file_name))',
      )
      .eq('id', id)
      .maybeSingle(),
  ])
  if (error || !rows)
    throw new Error('Не вдалося завантажити завдання. Перевірте інтернет.')
  if (!data || !rows.some((row) => row.id === id && row.editable)) {
    return null
  }
  return { targets: [], task: data as unknown as HomeworkDetails }
}

type SaveHomework = Omit<
  HomeworkDetails,
  'assignment_files' | 'assignment_materials'
> & {
  id: string
  create: boolean
  target?: HomeworkTarget
  uploads: File[]
  remove: string[]
  /** Номери всіх матеріалів завдання. */
  materials: string[]
}

export async function saveHomework(task: SaveHomework) {
  if (!supabase)
    throw new Error('Сайт ще не налаштовано. Зверніться до адміністратора.')
  if (task.create) {
    const answer = await supabase.rpc('reserve_homework', { p_id: task.id })
    if (answer.error)
      throw new Error(
        'Не вдалося зберегти. Перевірте інтернет і спробуйте ще раз.',
      )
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
    p_materials: task.materials,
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
        ? refusalText(error.message, signedOutText)
        : 'Не вдалося підтвердити збереження. Перевірте інтернет і спробуйте ще раз.',
    )
  }
  return removeHomeworkFiles(task.remove)
}

export async function deleteHomework(id: string) {
  if (!supabase)
    throw new Error('Сайт ще не налаштовано. Зверніться до адміністратора.')
  const { data, error } = await supabase.rpc('delete_homework', { p_id: id })
  if (error)
    throw new Error(
      'Не вдалося видалити завдання. Перевірте інтернет або оновіть сторінку: можливо, його вже здали.',
    )
  return removeHomeworkFiles(data as string[])
}

export async function cleanAbandonedHomeworkUploads() {
  const answer = await supabase?.rpc('abandoned_homework_uploads')
  if (answer && !answer.error)
    await removeHomeworkFiles(answer.data as string[])
}
