import { mergeConfig } from 'vite'
import base from '../../vite.config.ts'

/**
 * Пробна сторінка для тестів. Кеш свій: поруч може працювати `npm run dev`,
 * а два сервери Vite на одному кеші заважають один одному.
 */
export default mergeConfig(base, {
  cacheDir: base.cacheDir ?? 'node_modules/.vite-tests',
  server: { port: 5175 },
})
