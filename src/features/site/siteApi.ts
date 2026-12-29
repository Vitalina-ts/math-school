import { refusalText, signedOutText } from '../../lib/errorText'
import { compressPhoto } from '../../lib/photos'
import { supabase } from '../../lib/supabase'
import { connectionError } from '../accounts/accounts'
import { photoPaths, readSite, type SiteContent } from './site'

const storage = () => supabase?.storage.from('site')

/** Опублікована головна. null — ще не публікували або база не відповіла. */
export async function fetchPublishedSite() {
  const answer = await supabase?.rpc('published_site')
  return answer && !answer.error ? readSite(answer.data) : null
}

/** Тимчасові посилання: сховище закрите, чернетка там поруч з опублікованим. */
export async function fetchPhotoUrls(paths: string[]) {
  if (!paths.length) return {}
  const answer = await storage()?.createSignedUrls(paths, 6 * 60 * 60)
  return Object.fromEntries(
    (answer?.data ?? []).flatMap(({ path, signedUrl }) =>
      path && signedUrl ? [[path, signedUrl]] : [],
    ),
  ) as Record<string, string>
}

/* ───────────── Редактор ───────────── */

export type SiteVersion = {
  id: string
  content: SiteContent
  revision: number
  updated_at: string
  published_at: string | null
  author: { first_name: string; last_name: string } | null
}

/** Скільки версій показуємо. Старіші лишаються в базі. */
export const shownVersions = 30

/** Чернетка й останні версії, новіші вище. null — не вдалося завантажити. */
export async function fetchSiteVersions(): Promise<SiteVersion[] | null> {
  const answer = await supabase
    ?.from('site_versions')
    .select(
      'id, content, revision, updated_at, published_at, author:profiles(first_name, last_name)',
    )
    .order('revision', { ascending: false })
    .limit(shownVersions)
  if (!answer || answer.error) return null
  return (answer.data as unknown as SiteVersion[]).flatMap((version) => {
    const content = readSite(version.content)
    return content ? { ...version, content } : []
  })
}

/** Фото, яких ще немає у сховищі. Ключ — майбутня назва файлу. */
export type NewPhotos = Record<string, { file: File; url: string }>

/** Зберігає чернетку або публікує. seen — остання revision, яку бачила форма. */
export async function saveSite(
  content: SiteContent,
  photos: NewPhotos,
  seen: number,
  publish: boolean,
): Promise<{ revision: number } | { error: string }> {
  const failed = `${publish ? 'Не вдалося опублікувати' : 'Не вдалося зберегти'}. ${connectionError}`
  for (const path of photoPaths(content)) {
    const photo = photos[path]
    if (!photo) continue
    const answer = await storage()?.upload(path, photo.file, {
      contentType: photo.file.type,
    })
    // Уже там після попередньої спроби: назву вигадано для цього самого фото.
    const exists =
      answer?.error &&
      'statusCode' in answer.error &&
      String(answer.error.statusCode) === '409'
    if (!answer || (answer.error && !exists))
      return { error: `Фото не завантажилося. ${connectionError}` }
  }
  const answer = await supabase?.rpc(
    publish ? 'publish_site' : 'save_site_draft',
    { p_content: content, p_seen: seen },
  )
  if (!answer) return { error: failed }
  const { error, status, data } = answer
  if (!error) return { revision: Number(data) }
  if (status < 400 || status >= 500) return { error: failed }
  return { error: refusalText(error.message, signedOutText) }
}

const photoTypes = ['image/jpeg', 'image/png', 'image/webp']
export const photoAccept = photoTypes.join(',')
const maxBytes = 10 * 1024 * 1024

/** Перевіряє й стискає вибране фото. Кидає помилку з текстом для людини. */
export async function prepareSitePhoto(file: File) {
  if (!photoTypes.includes(file.type))
    throw new Error('Виберіть фото JPEG, PNG або WebP.')
  if (file.size > maxBytes) throw new Error('Фото має бути до 10 МБ.')
  try {
    return await compressPhoto(file, 1400)
  } catch {
    throw new Error('Фото не відкрилося. Виберіть інше.')
  }
}

/** Прибирає фото, яких немає в жодній версії. */
export async function cleanAbandonedPhotos() {
  const answer = await supabase?.rpc('abandoned_site_photos')
  const paths = answer && !answer.error ? (answer.data as string[]) : []
  if (paths.length) await storage()?.remove(paths)
}
