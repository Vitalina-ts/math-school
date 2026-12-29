import { supabase } from './supabase'

export const homeworkFileTypes = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]
const maxBytes = 10 * 1024 * 1024
export const homeworkStorage = () => supabase?.storage.from('homework')

export function homeworkFileError(file: File) {
  if (!homeworkFileTypes.includes(file.type))
    return 'Виберіть файл JPEG, PNG, WebP або PDF.'
  if (file.size > maxBytes) return 'Файл має бути до 10 МБ.'
}

export async function uploadHomeworkFile(path: string, file: File) {
  const validation = homeworkFileError(file)
  if (validation) throw new Error(validation)
  const answer = await homeworkStorage()?.upload(path, file, {
    contentType: file.type,
  })
  if (!answer || answer.error)
    throw new Error('Не вдалося завантажити файл. Спробуйте ще раз.')
}

export function homeworkFilePath(
  folder: 'assignments' | 'submissions',
  id: string,
) {
  return `${folder}/${id}/${crypto.randomUUID()}`
}

export async function homeworkFileUrl(path: string, fileName: string) {
  const answer = await homeworkStorage()?.createSignedUrl(path, 60, {
    download: fileName,
  })
  if (!answer || answer.error) throw new Error('Не вдалося відкрити файл.')
  return answer.data.signedUrl
}

export async function removeHomeworkFiles(paths: string[]) {
  if (!paths.length) return true
  const answer = await homeworkStorage()?.remove(paths)
  return !!answer && !answer.error
}
