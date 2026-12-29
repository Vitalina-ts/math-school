import { refusalText, signedOutText } from '../../lib/errorText'
import {
  removeHomeworkFiles,
  uploadHomeworkFile,
} from '../../lib/homeworkFiles'
import { supabase } from '../../lib/supabase'
import { connectionError } from '../accounts/accounts'
import {
  assignedMaterials,
  type Material,
  type MaterialFields,
} from './materials'

const columns =
  'id, title, topic, grade_from, grade_to, level, kind, source, file_name'
const pageRows = 1000

/** Уся бібліотека без прибраного. null — не вдалося завантажити. */
export async function fetchLibrary() {
  const materials: Material[] = []
  // Сервер віддає не більше 1000 рядків за раз.
  for (;;) {
    const answer = await supabase
      ?.from('materials')
      .select(columns)
      .is('archived_at', null)
      .order('created_at', { ascending: false })
      .order('id')
      .range(materials.length, materials.length + pageRows - 1)
    if (!answer || answer.error) return null
    materials.push(...(answer.data as Material[]))
    if (answer.data.length < pageRows) return materials
  }
}

/** Матеріали із завдань учня. null — не вдалося завантажити. */
export async function fetchMyMaterials() {
  const answer = await supabase
    ?.from('submissions')
    .select(
      `id, assignments!inner(title, created_at, assignment_materials(materials(${columns})))`,
    )
  return answer && !answer.error
    ? assignedMaterials(
        answer.data as unknown as Parameters<typeof assignedMaterials>[0],
      )
    : null
}

/** Повертає текст помилки або undefined, якщо збережено. */
export async function updateMaterial(
  id: string,
  change: Partial<MaterialFields> & { archived_at?: string },
) {
  const answer = await supabase
    ?.from('materials')
    .update(change)
    .eq('id', id)
    .select('id')
  if (!answer || answer.error) return `Не вдалося зберегти. ${connectionError}`
  if (!answer.data.length) return signedOutText
}

/**
 * id вигадує форма. Якщо відповідь загубилася, повтор із тим самим id
 * не створить другого матеріалу.
 */
export async function addMaterial(
  id: string,
  fields: MaterialFields,
  file: File,
) {
  const failed = `Не вдалося додати матеріал. ${connectionError}`
  if (!supabase) return failed
  const saved = await supabase.from('materials').select('id').eq('id', id)
  if (saved.error) return failed
  if (saved.data.length) return updateMaterial(id, fields)

  try {
    // Залишок попередньої спроби цієї ж форми.
    await removeHomeworkFiles([id], 'library')
    await uploadHomeworkFile(id, file, 'library')
  } catch (error) {
    return (error as Error).message
  }
  const { error, status } = await supabase
    .from('materials')
    .insert({ id, ...fields, file_name: file.name })
  if (!error) return
  // Після обриву звʼязку запис ще міг відбутися: файл прибере наступне відкриття.
  if (status < 400 || status >= 500) return failed
  await removeHomeworkFiles([id], 'library')
  return refusalText(error.message, signedOutText)
}

/** Файли, до яких матеріал так і не зберігся. */
export async function cleanAbandonedLibraryFiles() {
  const answer = await supabase?.rpc('abandoned_library_uploads')
  if (answer && !answer.error)
    await removeHomeworkFiles(answer.data as string[], 'library')
}
