import { reportRequest } from './errorReport'
import { supabase, supabaseKey, supabaseUrl } from './supabase'

export const homeworkFileTypes = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]
const maxBytes = 10 * 1024 * 1024
/** library — матеріали бібліотеки: ті самі типи й розмір, але окреме сховище. */
export type FileBucket = 'homework' | 'library'
const homeworkStorage = (bucket: FileBucket = 'homework') =>
  supabase?.storage.from(bucket)

export function homeworkFileError(file: File) {
  if (!homeworkFileTypes.includes(file.type))
    return 'Виберіть файл JPEG, PNG, WebP або PDF.'
  if (file.size > maxBytes) return 'Файл має бути до 10 МБ.'
}

export async function uploadHomeworkFile(
  path: string,
  file: File,
  bucket?: FileBucket,
) {
  const validation = homeworkFileError(file)
  if (validation) throw new Error(validation)
  const answer = await homeworkStorage(bucket)?.upload(path, file, {
    contentType: file.type,
  })
  if (!answer || answer.error)
    throw new Error(
      'Не вдалося завантажити файл. Перевірте інтернет і спробуйте ще раз.',
    )
}

/** Скільки чекаємо, коли завантаження не рухається. */
const stalledAfter = 45_000

/** Те саме, що uploadHomeworkFile, але повідомляє хід від 0 до 100. */
export async function uploadWithProgress(
  path: string,
  file: File,
  onProgress: (percent: number) => void,
) {
  const answer = await supabase?.auth.getSession()
  const token = answer?.data.session?.access_token
  if (!token) throw new Error('Немає звʼязку. Перевір інтернет.')

  await new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest()
    let timer: number | undefined
    const fail = (message: string) => {
      window.clearTimeout(timer)
      reject(new Error(message))
    }
    const watch = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => request.abort(), stalledAfter)
    }
    const address = `${supabaseUrl}/storage/v1/object/homework/${path}`
    request.open('POST', address)
    request.setRequestHeader('Authorization', `Bearer ${token}`)
    request.setRequestHeader('apikey', supabaseKey)
    request.setRequestHeader('Content-Type', file.type)
    request.upload.onprogress = (event) => {
      watch()
      if (event.lengthComputable)
        onProgress(Math.round((event.loaded / event.total) * 100))
    }
    request.onload = () => {
      if (request.status !== 200) {
        reportRequest('POST', address, request.status)
        return fail('Файл не прийнято. Спробуй ще раз або вибери інший.')
      }
      window.clearTimeout(timer)
      resolve()
    }
    request.onerror = () => {
      reportRequest('POST', address, 0)
      fail('Не завантажено. Перевір інтернет.')
    }
    request.onabort = request.onerror
    watch()
    request.send(file)
  })
}

export function homeworkFilePath(
  folder: 'assignments' | 'submissions',
  id: string,
) {
  return `${folder}/${id}/${crypto.randomUUID()}`
}

// Той самий текст бачать і учень, і викладач.
const openError =
  'Файл не відкрився. Варто перевірити інтернет і натиснути ще раз.'

export async function homeworkFileUrl(
  path: string,
  fileName: string,
  bucket?: FileBucket,
) {
  const answer = await homeworkStorage(bucket)?.createSignedUrl(path, 60, {
    download: fileName,
  })
  if (!answer || answer.error) throw new Error(openError)
  return answer.data.signedUrl
}

/** Скільки секунд діє посилання для перегляду на сторінці. */
export const viewSeconds = 300

/** Посилання, щоб показати файл, а не завантажити його. */
export async function homeworkViewUrl(path: string, bucket?: FileBucket) {
  const answer = await homeworkStorage(bucket)?.createSignedUrl(
    path,
    viewSeconds,
  )
  if (!answer || answer.error) throw new Error(openError)
  return answer.data.signedUrl
}

export async function removeHomeworkFiles(
  paths: string[],
  bucket?: FileBucket,
) {
  if (!paths.length) return true
  const answer = await homeworkStorage(bucket)?.remove(paths)
  return !!answer && !answer.error
}

/** Відкриває файл за тимчасовим посиланням. */
export async function openHomeworkFile(
  path: string,
  fileName: string,
  bucket?: FileBucket,
) {
  const link = document.createElement('a')
  link.href = await homeworkFileUrl(path, fileName, bucket)
  link.click()
}

/** Показує файл у новій вкладці, не завантажуючи його. */
export async function viewHomeworkFile(path: string, bucket?: FileBucket) {
  // Вкладку відкриваємо одразу: після очікування телефон її заблокує.
  const tab = window.open('', '_blank')
  try {
    const url = await homeworkViewUrl(path, bucket)
    if (!tab) return window.location.assign(url)
    tab.opener = null
    tab.location.href = url
  } catch (error) {
    tab?.close()
    throw error
  }
}
