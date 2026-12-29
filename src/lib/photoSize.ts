const maxSide = 2000

/** Розмір після зменшення: довша сторона до 2000 пікселів. Малі не збільшуємо. */
export function fitPhoto(width: number, height: number) {
  const scale = Math.min(1, maxSide / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

/** «IMG_1.HEIC» → «IMG_1.jpg»: після стискання фото завжди JPEG. */
export const jpegName = (name: string) =>
  `${name.replace(/\.[^.]*$/, '') || 'Фото'}.jpg`
