import { homeworkFileError } from './homeworkFiles'
import { fitPhoto, jpegName } from './photoSize'

const targetBytes = 1024 * 1024

const isPdf = (file: File) =>
  file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
const isHeic = (file: File) =>
  /^image\/hei[cf]/.test(file.type) || /\.hei[cf]$/i.test(file.name)

function toJpeg(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', quality),
  )
}

/**
 * Перемальовує фото: браузер сам повертає його правильно, а новий файл не має
 * прихованих даних, зокрема місця зйомки.
 */
export async function compressPhoto(file: File, maxSide?: number) {
  const url = URL.createObjectURL(file)
  const image = new Image()
  image.src = url
  try {
    await image.decode()
  } catch {
    throw new Error(
      isHeic(file)
        ? 'Цей браузер не відкриває фото HEIC. Вибери JPEG або PNG чи зроби знімок екрана з цим фото. На iPhone можна ввімкнути «Параметри → Камера → Формати → Найсумісніший».'
        : 'Не вдалося відкрити файл. Вибери фото або PDF.',
    )
  } finally {
    URL.revokeObjectURL(url)
  }

  const { width, height } = fitPhoto(
    image.naturalWidth,
    image.naturalHeight,
    maxSide,
  )
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context)
    throw new Error(
      'Не вдалося підготувати фото. Спробуй ще раз або вибери інше.',
    )
  // Прозоре тло PNG у JPEG стало б чорним.
  context.fillStyle = 'white'
  context.fillRect(0, 0, width, height)
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, width, height)

  let blob: Blob | null = null
  for (const quality of [0.85, 0.75, 0.65, 0.5]) {
    blob = await toJpeg(canvas, quality)
    if (blob && blob.size <= targetBytes) break
  }
  // Safari тримає памʼять полотна, доки його не зменшити.
  canvas.width = canvas.height = 0
  if (!blob)
    throw new Error(
      'Не вдалося підготувати фото. Спробуй ще раз або вибери інше.',
    )
  return new File([blob], jpegName(file.name), { type: 'image/jpeg' })
}

/** Готує вибраний файл до надсилання: PDF лишає як є, фото стискає. */
export async function prepareWorkFile(file: File) {
  const ready = isPdf(file)
    ? new File([file], file.name, { type: 'application/pdf' })
    : await compressPhoto(file)
  const error = homeworkFileError(ready)
  if (error) throw new Error(error)
  return ready
}
