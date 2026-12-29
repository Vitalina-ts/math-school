import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/**
 * Клієнт Supabase повторює невдале читання ще 7 секунд. Без інтернету це
 * марно: AbortError зупиняє повтори, і сторінка одразу каже, що робити.
 */
const fetchOrStop: typeof fetch = async (input, init) => {
  try {
    return await fetch(input, init)
  } catch (error) {
    if (navigator.onLine) throw error
    throw new DOMException('Немає інтернету', 'AbortError')
  }
}

/** null, доки змінні середовища не задано: решта сайту має працювати й без бази. */
export const supabase =
  url && key ? createClient(url, key, { global: { fetch: fetchOrStop } }) : null

/** Для завантаження файлів із показом ходу: клієнт Supabase цього не вміє. */
export const supabaseUrl = url ?? ''
export const supabaseKey = key ?? ''
